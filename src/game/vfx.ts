import * as THREE from 'three';
import type { KitchenTextures } from './textures';

interface LaserBeamFx {
  group: THREE.Group;
  light: THREE.PointLight;
  plasmaMat: THREE.ShaderMaterial;
  coreMesh: THREE.Mesh;
  helixMesh: THREE.Mesh;
  impactRing: THREE.Mesh;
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

  private readonly geoUnitBox = new THREE.BoxGeometry(1, 1, 1);
  private readonly geoUnitSphere = new THREE.SphereGeometry(1, 8, 6);

  constructor(scene: THREE.Scene, textures: KitchenTextures) {
    this.textures = textures;
    scene.add(this.group);

    // Subtle psychic Overcharge halo ring behind MouseBrain
    this.overchargeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 10, 32),
      new THREE.MeshBasicMaterial({
        color: '#FF3BA7',
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.overchargeRing.visible = false;
    this.group.add(this.overchargeRing);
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

  /** Multi-layered AAA Brain Laser: hot white core + scrolling plasma GLSL tube + helical ribbon + FAAHHH! burst! */
  public spawnBrainLaser(origin: THREE.Vector3, target: THREE.Vector3, overcharge: boolean, hitTarget: boolean): void {
    const dir = new THREE.Vector3().subVectors(target, origin);
    const len = Math.max(0.8, dir.length());
    const mid = new THREE.Vector3().addVectors(origin, target).multiplyScalar(0.5);

    const beamGroup = new THREE.Group();
    beamGroup.position.copy(mid);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );
    beamGroup.quaternion.copy(quat);

    // 1. White-hot core beam
    const coreRadius = overcharge ? 0.14 : 0.10;
    const coreMat = new THREE.MeshBasicMaterial({
      color: overcharge ? '#FFF0FA' : '#FFFFFF',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(new THREE.CylinderGeometry(coreRadius, coreRadius * 1.15, len, 12), coreMat);
    beamGroup.add(coreMesh);

    // 2. Custom GLSL scrolling neon-pink psychic plasma outer sheath
    const plasmaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 1.0 },
        uColorA: { value: new THREE.Color(overcharge ? '#FF8CE0' : '#FF3BA7') },
        uColorB: { value: new THREE.Color(overcharge ? '#7BE8FF' : '#FF1E70') },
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
          float wave = 0.5 + 0.5 * sin(vUv.y * 26.0 - uTime * 34.0 + sin(vUv.x * 18.84));
          float pulse = 0.65 + 0.35 * sin(vUv.y * 10.0 - uTime * 48.0);
          vec3 col = mix(uColorB, uColorA, wave);
          float alpha = uAlpha * (0.45 + 0.45 * wave) * pulse;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outerMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(coreRadius * 2.5, coreRadius * 2.8, len, 16, 1, true),
      plasmaMat
    );
    beamGroup.add(outerMesh);

    // 3. Helical psychic energy ribbon wrapping around the beam!
    const helixPts: THREE.Vector3[] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = (t - 0.5) * len;
      const ang = t * Math.PI * 6;
      const r = coreRadius * 2.9;
      helixPts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    }
    const helixGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 28, 0.045, 6, false);
    const helixMesh = new THREE.Mesh(
      helixGeo,
      new THREE.MeshBasicMaterial({
        color: '#FFE066',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    beamGroup.add(helixMesh);

    // 4. Muzzle burst ring at brain crown (facing camera!)
    const muzzle = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.04, 8, 20),
      new THREE.MeshBasicMaterial({
        color: '#FF70C8',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    muzzle.position.copy(origin);
    beamGroup.position.copy(mid);

    // 5. Impact shockwave ring placed in world space facing camera (NO edge-on vertical bar!)
    const impactRing = new THREE.Mesh(
      new THREE.TorusGeometry(hitTarget ? 0.56 : 0.28, 0.055, 8, 24),
      new THREE.MeshBasicMaterial({
        color: '#FFF2A6',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    impactRing.position.set(0, len * 0.5, 0);
    // Align ring to face world +Z camera by undoing beamGroup rotation on Z!
    impactRing.quaternion.copy(quat).invert();
    beamGroup.add(impactRing);

    const muzzleLocal = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.038, 8, 20),
      new THREE.MeshBasicMaterial({
        color: '#FF8CE0',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    muzzleLocal.position.set(0, -len * 0.5, 0);
    muzzleLocal.quaternion.copy(quat).invert();
    beamGroup.add(muzzleLocal);
    void muzzle;

    this.group.add(beamGroup);

    const light = new THREE.PointLight('#FF3BA7', overcharge ? 7 : 4.5, 10);
    light.position.copy(origin).lerp(target, hitTarget ? 0.78 : 0.25);
    this.group.add(light);

    this.lasers.push({
      group: beamGroup,
      light,
      plasmaMat,
      coreMesh,
      helixMesh,
      impactRing,
      life: 0,
      maxLife: 0.30,
    });

    // Iconic MS-Paint "FAAHHH!" comic popup framed cleanly above the mouse head!
    this.spawnComicPopup(
      this.textures.fahhhDecal,
      new THREE.Vector3(origin.x + 1.05, origin.y + 0.92, origin.z + 0.65),
      2.55,
      1.10,
      0.72
    );
  }

  public spawnComicPopup(
    tex: THREE.Texture,
    pos: THREE.Vector3,
    scaleX: number,
    scaleY: number,
    maxLife = 0.72
  ): void {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      })
    );
    sprite.position.copy(pos);
    sprite.scale.set(scaleX * 0.25, scaleY * 0.25, 1);
    this.group.add(sprite);
    this.popups.push({
      sprite,
      velY: 1.15,
      life: 0,
      maxLife,
      baseScaleX: scaleX,
      baseScaleY: scaleY,
    });
  }

  public spawnShatterBurst(pos: THREE.Vector3, colorHex: string, count = 18, secondaryHex = '#FFE066'): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? secondaryHex : colorHex,
        roughness: 0.3,
        metalness: i % 4 === 0 ? 0.5 : 0.05,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.geoUnitBox, mat);
      const sx = 0.09 + Math.random() * 0.20;
      const sy = 0.09 + Math.random() * 0.20;
      const sz = 0.05 + Math.random() * 0.14;
      mesh.scale.set(sx, sy, sz);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.6,
        pos.y + Math.random() * 0.85,
        pos.z + (Math.random() - 0.5) * 0.45
      );
      this.group.add(mesh);
      this.debris.push({
        mesh,
        vel: new THREE.Vector3(
          2.0 + Math.random() * 9.5,
          3.2 + Math.random() * 7.8,
          (Math.random() - 0.5) * 6.5
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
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
        opacity: 0.65,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.geoUnitSphere, mat);
      m.scale.setScalar(0.11 + Math.random() * 0.08);
      m.position.set(pos.x + (Math.random() - 0.5) * 0.35, pos.y + 0.08, (Math.random() - 0.5) * 0.35);
      this.group.add(m);
      this.dust.push({
        mesh: m,
        vel: new THREE.Vector3(-1.8 - Math.random() * 1.8, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 1.4),
        life: 0,
        maxLife: 0.36 + Math.random() * 0.16,
      });
    }
  }

  public update(dt: number, time: number, playerPos: THREE.Vector3, overcharge: boolean): void {
    // Update Overcharge aura halo behind MouseBrain
    this.overchargeRing.visible = overcharge;
    if (overcharge) {
      this.overchargeRing.position.set(playerPos.x, playerPos.y + 0.92, playerPos.z - 0.35);
      this.overchargeRing.rotation.z = time * 4.0;
      const s = 1.0 + Math.sin(time * 14) * 0.12;
      this.overchargeRing.scale.setScalar(s);
    }

    // Lasers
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
      const fade = 1 - t * t;
      l.plasmaMat.uniforms.uTime.value = l.life;
      l.plasmaMat.uniforms.uAlpha.value = fade;
      (l.coreMesh.material as THREE.MeshBasicMaterial).opacity = fade;
      l.coreMesh.scale.set(1 + t * 0.4, 1, 1 + t * 0.4);
      l.helixMesh.rotation.y = l.life * 22;
      (l.helixMesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.9;
      l.impactRing.scale.setScalar(0.8 + t * 2.2);
      (l.impactRing.material as THREE.MeshBasicMaterial).opacity = fade;
      l.light.intensity = fade * 7;
    }

    // Debris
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
      const mat = d.mesh.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
      mat.opacity = 1 - Math.pow(t, 2);
    }

    // Comic popups ("FAAHHH!")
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
      // Punchy comic pop-in overshoot!
      const pop = t < 0.16 ? 0.35 + (t / 0.16) * 0.85 : 1.2 - ((t - 0.16) / 0.84) * 0.25;
      p.sprite.scale.set(p.baseScaleX * pop, p.baseScaleY * pop, 1);
      (p.sprite.material as THREE.SpriteMaterial).opacity = t > 0.65 ? (1 - t) / 0.35 : 1;
    }

    // Dust puffs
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
      const s = 1 + t * 1.4;
      u.mesh.scale.multiplyScalar(1 + dt * 1.5);
      (u.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.55;
      void s;
    }
  }
}
