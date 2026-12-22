import * as THREE from 'three';
import type { KitchenTextures } from './textures';

interface LaserBeamFx {
  group: THREE.Group;
  light: THREE.PointLight;
  plasmaMat: THREE.ShaderMaterial;
  coreMesh: THREE.Mesh;
  outerMesh: THREE.Mesh;
  helixMesh: THREE.Mesh;
  impactRing: THREE.Mesh;
  muzzleRing: THREE.Mesh;
  targetWorld: THREE.Vector3;
  baseLen: number;
  isMega: boolean;
  life: number;
  maxLife: number;
}

interface DebrisPiece {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  bounce: number;
}

interface PopupSprite {
  sprite: THREE.Sprite;
  velY: number;
  life: number;
  maxLife: number;
  baseScaleX: number;
  baseScaleY: number;
}

interface DustPuff {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class VfxSystem {
  public readonly group = new THREE.Group();
  private readonly textures: KitchenTextures;
  private readonly lasers: LaserBeamFx[] = [];
  private readonly debris: DebrisPiece[] = [];
  private readonly popups: PopupSprite[] = [];
  private readonly dust: DustPuff[] = [];
  private readonly overchargeRing: THREE.Mesh;
  private readonly chargeOrb: THREE.Mesh;
  private readonly chargeRing: THREE.Mesh;

  private readonly geoUnitBox = new THREE.BoxGeometry(1, 1, 1);
  private readonly geoUnitSphere = new THREE.SphereGeometry(1, 8, 6);
  private readonly _tmpDir = new THREE.Vector3();
  private readonly _tmpMid = new THREE.Vector3();
  private readonly _tmpQuat = new THREE.Quaternion();
  private readonly _upVec = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, textures: KitchenTextures) {
    this.textures = textures;
    scene.add(this.group);

    this.overchargeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 10, 32),
      new THREE.MeshBasicMaterial({
        color: '#FF3BA7',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.overchargeRing.visible = false;
    this.group.add(this.overchargeRing);

    // Hold-to-Charge MEGA FAAHHH! glowing brain orb & focus ring
    this.chargeOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 14, 12),
      new THREE.MeshBasicMaterial({
        color: '#FF70D0',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.chargeOrb.visible = false;
    this.group.add(this.chargeOrb);

    this.chargeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.05, 8, 24),
      new THREE.MeshBasicMaterial({
        color: '#FFE047',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.chargeRing.visible = false;
    this.group.add(this.chargeRing);
  }

  public clear(): void {
    for (const l of this.lasers) {
      this.group.remove(l.group);
      this.group.remove(l.light);
    }
    for (const d of this.debris) this.group.remove(d.mesh);
    for (const p of this.popups) this.group.remove(p.sprite);
    for (const u of this.dust) this.group.remove(u.mesh);
    this.lasers.length = 0;
    this.debris.length = 0;
    this.popups.length = 0;
    this.dust.length = 0;
  }

  /**
   * Muzzle-glued AAA Brain Laser (or piercing HDR MEGA FAAHHH! beam!).
   * Dynamically tracks MouseBrain's live laserOrigin every frame so it never detaches while sprinting!
   */
  public spawnBrainLaser(
    origin: THREE.Vector3,
    target: THREE.Vector3,
    overcharge: boolean,
    hitTarget: boolean,
    isMega = false
  ): void {
    const beamGroup = new THREE.Group();
    const baseLen = Math.max(1.0, origin.distanceTo(target));

    const coreRadius = isMega ? 0.105 : overcharge ? 0.095 : 0.075;
    const coreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(coreRadius, coreRadius * 1.12, 1, 12),
      new THREE.MeshBasicMaterial({
        color: isMega ? '#FFE066' : '#FFF0F7',
        transparent: true,
        opacity: 0.90,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    beamGroup.add(coreMesh);

    const plasmaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 1.0 },
        uColorA: { value: new THREE.Color(isMega ? '#00D8FF' : overcharge ? '#FF75D8' : '#FF2E9F') },
        uColorB: { value: new THREE.Color(isMega ? '#FF1F87' : overcharge ? '#5ADFFF' : '#E81166') },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          float wave = 0.5 + 0.5 * sin(vUv.y * 26.0 - uTime * 36.0 + sin(vUv.x * 18.84));
          float pulse = 0.72 + 0.28 * sin(vUv.y * 10.0 - uTime * 50.0);
          vec3 col = mix(uColorB, uColorA, wave) * 1.05;
          float alpha = uAlpha * (0.56 + 0.34 * wave) * pulse;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const outerMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(coreRadius * 2.0, coreRadius * 2.25, 1, 16, 1, true),
      plasmaMat
    );
    beamGroup.add(outerMesh);

    const helixPts: THREE.Vector3[] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = t - 0.5;
      const ang = t * Math.PI * (isMega ? 10 : 6);
      const r = coreRadius * 2.6;
      helixPts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    }
    const helixMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 28, isMega ? 0.048 : 0.036, 6, false),
      new THREE.MeshBasicMaterial({
        color: isMega ? '#FFE047' : '#FFF08A',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    beamGroup.add(helixMesh);

    // Camera-facing muzzle & impact shockwave rings!
    const muzzleRing = new THREE.Mesh(
      new THREE.TorusGeometry(isMega ? 0.36 : 0.23, isMega ? 0.05 : 0.035, 8, 20),
      new THREE.MeshBasicMaterial({
        color: isMega ? '#00E5FF' : '#FF7AD9',
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    beamGroup.add(muzzleRing);

    const impactRing = new THREE.Mesh(
      new THREE.TorusGeometry(isMega ? 0.72 : hitTarget ? 0.48 : 0.24, isMega ? 0.065 : 0.045, 8, 24),
      new THREE.MeshBasicMaterial({
        color: isMega ? '#FFE047' : '#FFF2A6',
        transparent: true,
        opacity: 0.90,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    beamGroup.add(impactRing);

    this.group.add(beamGroup);

    const light = new THREE.PointLight(isMega ? '#FF2E9F' : '#FF3BA7', isMega ? 3.8 : 2.2, 10);
    light.position.copy(origin).lerp(target, hitTarget ? 0.72 : 0.25);
    this.group.add(light);

    const fx: LaserBeamFx = {
      group: beamGroup,
      light,
      plasmaMat,
      coreMesh,
      outerMesh,
      helixMesh,
      impactRing,
      muzzleRing,
      targetWorld: target.clone(),
      baseLen,
      isMega,
      life: 0,
      maxLife: isMega ? 0.44 : 0.28,
    };
    this.alignLaser(fx, origin);
    this.lasers.push(fx);

    this.spawnComicPopup(
      isMega ? this.textures.megaFahhhDecal : this.textures.fahhhDecal,
      new THREE.Vector3(origin.x + 1.0, origin.y + (isMega ? 1.15 : 0.92), origin.z + 0.65),
      isMega ? 3.55 : 2.45,
      isMega ? 1.32 : 1.05,
      isMega ? 0.95 : 0.70
    );
  }

  private alignLaser(l: LaserBeamFx, liveOrigin: THREE.Vector3): void {
    // Keep beam glued to live brain origin while pointing cleanly forward at target!
    const tgt = l.targetWorld;
    if (tgt.x < liveOrigin.x + 1.5) tgt.x = liveOrigin.x + Math.max(3.5, l.baseLen * 0.6);
    this._tmpDir.subVectors(tgt, liveOrigin);
    const len = Math.max(1.2, this._tmpDir.length());
    this._tmpMid.addVectors(liveOrigin, tgt).multiplyScalar(0.5);
    this._tmpQuat.setFromUnitVectors(this._upVec, this._tmpDir.normalize());

    l.group.position.copy(this._tmpMid);
    l.group.quaternion.copy(this._tmpQuat);

    l.coreMesh.scale.y = len;
    l.outerMesh.scale.y = len;
    l.helixMesh.scale.y = len;
    l.muzzleRing.position.set(0, -len * 0.5, 0);
    l.muzzleRing.quaternion.copy(this._tmpQuat).invert();
    l.impactRing.position.set(0, len * 0.5, 0);
    l.impactRing.quaternion.copy(this._tmpQuat).invert();
  }

  public spawnComicPopup(tex: THREE.Texture, pos: THREE.Vector3, scaleX: number, scaleY: number, maxLife = 0.72): void {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    sprite.position.copy(pos);
    sprite.scale.set(scaleX * 0.25, scaleY * 0.25, 1);
    this.group.add(sprite);
    this.popups.push({ sprite, velY: 1.05, life: 0, maxLife, baseScaleX: scaleX, baseScaleY: scaleY });
  }

  public spawnShatterBurst(pos: THREE.Vector3, colorHex: string, count = 18, secondaryHex = '#FFE066'): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? secondaryHex : colorHex,
        roughness: 0.28,
        metalness: i % 4 === 0 ? 0.45 : 0.05,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.geoUnitBox, mat);
      mesh.scale.set(0.09 + Math.random() * 0.20, 0.09 + Math.random() * 0.20, 0.05 + Math.random() * 0.14);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.6,
        pos.y + Math.random() * 0.85,
        pos.z + (Math.random() - 0.5) * 0.45
      );
      this.group.add(mesh);
      this.debris.push({
        mesh,
        vel: new THREE.Vector3(2.0 + Math.random() * 9.0, 3.2 + Math.random() * 7.8, (Math.random() - 0.5) * 6.0),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
        life: 0,
        maxLife: 0.85 + Math.random() * 0.55,
        bounce: 0.42,
      });
    }
  }

  public spawnCheeseSparkle(pos: THREE.Vector3, golden = false): void {
    const count = golden ? 16 : 8;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#FFE14A' : golden ? '#FFFFFF' : '#FFAD29',
        transparent: true,
        opacity: 1,
        toneMapped: false,
      });
      const m = new THREE.Mesh(this.geoUnitSphere, mat);
      m.scale.setScalar(golden ? 0.09 : 0.065);
      m.position.copy(pos);
      const a = (i / count) * Math.PI * 2;
      this.group.add(m);
      this.debris.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * (2.5 + Math.random() * 2.5), Math.sin(a) * 3.0 + 2.2, (Math.random() - 0.5) * 2.2),
        rotVel: new THREE.Vector3(0, 0, 0),
        life: 0,
        maxLife: 0.48,
        bounce: 0.1,
      });
    }
  }

  public spawnDustPuff(pos: THREE.Vector3, count = 4): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#F5EBDC',
        transparent: true,
        opacity: 0.60,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.geoUnitSphere, mat);
      m.scale.setScalar(0.11 + Math.random() * 0.08);
      m.position.set(pos.x + (Math.random() - 0.5) * 0.35, pos.y + 0.08, (Math.random() - 0.5) * 0.35);
      this.group.add(m);
      this.dust.push({
        mesh: m,
        vel: new THREE.Vector3(-1.4 - Math.random() * 1.4, 0.8 + Math.random() * 1.1, (Math.random() - 0.5) * 1.2),
        life: 0,
        maxLife: 0.36 + Math.random() * 0.16,
      });
    }
  }

  public update(
    dt: number,
    time: number,
    playerPos: THREE.Vector3,
    liveLaserOrigin: THREE.Vector3,
    overcharge: boolean,
    chargeRatio: number
  ): void {
    this.overchargeRing.visible = overcharge;
    if (overcharge) {
      this.overchargeRing.position.set(playerPos.x, playerPos.y + 0.92, playerPos.z - 0.35);
      this.overchargeRing.rotation.z = time * 4.0;
      this.overchargeRing.scale.setScalar(1.0 + Math.sin(time * 14) * 0.12);
    }

    // Hold-to-charge focus orb right on MouseBrain's pink brain crown!
    const charging = chargeRatio > 0.05;
    this.chargeOrb.visible = charging;
    this.chargeRing.visible = charging;
    if (charging) {
      this.chargeOrb.position.copy(liveLaserOrigin);
      this.chargeOrb.scale.setScalar(0.45 + chargeRatio * 1.2 + Math.sin(time * 28) * 0.12);
      (this.chargeOrb.material as THREE.MeshBasicMaterial).color.set(chargeRatio >= 1 ? '#00E5FF' : '#FF55B8');
      this.chargeRing.position.copy(liveLaserOrigin);
      this.chargeRing.scale.setScalar(1.65 - chargeRatio * 0.85);
      this.chargeRing.rotation.z = time * 9;
    }

    // Update lasers glued cleanly to live origin!
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.life += dt;
      const t = l.life / l.maxLife;
      if (t >= 1) {
        this.group.remove(l.group);
        this.group.remove(l.light);
        this.lasers.splice(i, 1);
        continue;
      }
      this.alignLaser(l, liveLaserOrigin);
      const fade = 1 - t * t;
      l.plasmaMat.uniforms.uTime.value = l.life;
      l.plasmaMat.uniforms.uAlpha.value = fade;
      (l.coreMesh.material as THREE.MeshBasicMaterial).opacity = fade;
      const wScale = 1 + t * (l.isMega ? 0.55 : 0.35);
      l.coreMesh.scale.x = wScale;
      l.coreMesh.scale.z = wScale;
      l.outerMesh.scale.x = wScale;
      l.outerMesh.scale.z = wScale;
      l.helixMesh.rotation.y = l.life * 22;
      (l.helixMesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.9;
      l.impactRing.scale.setScalar(0.75 + t * (l.isMega ? 2.4 : 1.7));
      (l.impactRing.material as THREE.MeshBasicMaterial).opacity = fade;
      l.muzzleRing.scale.setScalar(0.8 + t * 0.9);
      (l.muzzleRing.material as THREE.MeshBasicMaterial).opacity = fade;
      l.light.intensity = fade * (l.isMega ? 9 : 5);
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life += dt;
      const t = d.life / d.maxLife;
      if (t >= 1) {
        this.group.remove(d.mesh);
        this.debris.splice(i, 1);
        continue;
      }
      d.vel.y -= 24 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      if (d.mesh.position.y < 0.08) {
        d.mesh.position.y = 0.08;
        d.vel.y = Math.abs(d.vel.y) * d.bounce;
        d.vel.x *= 0.72;
      }
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      d.mesh.rotation.z += d.rotVel.z * dt;
      (d.mesh.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial).opacity = 1 - Math.pow(t, 2);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life += dt;
      const t = p.life / p.maxLife;
      if (t >= 1) {
        this.group.remove(p.sprite);
        this.popups.splice(i, 1);
        continue;
      }
      p.sprite.position.y += p.velY * dt * (1 - t);
      const pop = t < 0.16 ? 0.35 + (t / 0.16) * 0.85 : 1.2 - ((t - 0.16) / 0.84) * 0.25;
      p.sprite.scale.set(p.baseScaleX * pop, p.baseScaleY * pop, 1);
      (p.sprite.material as THREE.SpriteMaterial).opacity = t > 0.65 ? (1 - t) / 0.35 : 1;
    }

    for (let i = this.dust.length - 1; i >= 0; i--) {
      const u = this.dust[i];
      u.life += dt;
      const t = u.life / u.maxLife;
      if (t >= 1) {
        this.group.remove(u.mesh);
        this.dust.splice(i, 1);
        continue;
      }
      u.mesh.position.addScaledVector(u.vel, dt);
      u.mesh.scale.multiplyScalar(1 + dt * 1.5);
      (u.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.55;
    }
  }
}
