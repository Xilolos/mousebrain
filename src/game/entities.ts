import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GAME_CONFIG, type HatId } from './config';
import type { KitchenTextures } from './textures';

function makeOutlineForMesh(source: THREE.Mesh, color = '#1B1E26', scale = 1.032): THREE.Object3D | null {
  if (!source.geometry) return null;
  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  if ((source as THREE.SkinnedMesh).isSkinnedMesh) {
    const sm = source as THREE.SkinnedMesh;
    const outline = new THREE.SkinnedMesh(sm.geometry, mat);
    outline.bind(sm.skeleton, sm.bindMatrix);
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed += objectNormal * 0.011;'
      );
    };
    outline.castShadow = false;
    outline.receiveShadow = false;
    outline.frustumCulled = false;
    return outline;
  }
  const m = new THREE.Mesh(source.geometry, mat);
  m.scale.setScalar(scale);
  return m;
}

interface MorphEntry {
  mesh: THREE.Mesh;
  index: number;
}

export class MouseController {
  public readonly root = new THREE.Group();
  public readonly modelContainer = new THREE.Group();
  public readonly shadowMesh: THREE.Mesh;
  public readonly brainLight: THREE.PointLight;
  public loaded = false;

  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentAction: string | null = null;
  private brainMaterial: THREE.MeshStandardMaterial | null = null;
  private laserFlash = 0;

  // Facial/brain glTF morph targets!
  private morphMouth: MorphEntry[] = [];
  private morphBrain: MorphEntry[] = [];
  private morphEyes: MorphEntry[] = [];

  // Springy squash & stretch
  private squashX = 1;
  private squashY = 1;

  // Wardrobe hats perched on MouseBrain's pink brain crown!
  private hatGroup = new THREE.Group();
  private hatMeshes = new Map<HatId, THREE.Group>();
  private equippedHat: HatId = 'none';

  // Power-up visual auras
  private readonly magnetRing: THREE.Mesh;
  private readonly espressoAura: THREE.Mesh;

  constructor(scene: THREE.Scene, textures: KitchenTextures) {
    this.root.add(this.modelContainer);
    this.modelContainer.rotation.y = Math.PI * 0.5;
    scene.add(this.root);

    // Subtle glowing pink brain light that illuminates Midnight Fridge Raid!
    this.brainLight = new THREE.PointLight('#FF4BA8', 0.4, 9.5);
    this.brainLight.position.set(0.25, 1.55, 0.45);
    this.root.add(this.brainLight);

    // Wardrobe hat anchor positioned at crown of MouseBrain
    this.hatGroup.position.set(-0.10, 1.44, 0);
    this.buildHats();
    this.root.add(this.hatGroup);

    // Cheddar Magnet ring aura
    this.magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.045, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#FFE047', transparent: true, opacity: 0.78 })
    );
    this.magnetRing.position.set(0, 0.85, 0);
    this.magnetRing.rotation.x = Math.PI * 0.5;
    this.magnetRing.visible = false;
    this.root.add(this.magnetRing);

    // Espresso turbo flame ring
    this.espressoAura = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.055, 8, 24),
      new THREE.MeshBasicMaterial({
        color: '#5CE7FF',
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.espressoAura.position.set(-0.35, 0.85, 0);
    this.espressoAura.rotation.y = Math.PI * 0.5;
    this.espressoAura.visible = false;
    this.root.add(this.espressoAura);

    this.shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.96),
      new THREE.MeshBasicMaterial({
        map: textures.shadowBlob,
        transparent: true,
        depthWrite: false,
        opacity: 0.76,
      })
    );
    this.shadowMesh.rotation.x = -Math.PI * 0.5;
    this.shadowMesh.position.y = 0.015;
    scene.add(this.shadowMesh);
  }

  private buildHats(): void {
    const matInk = new THREE.MeshBasicMaterial({ color: '#1F2229', side: THREE.BackSide });

    // 1. Chef Toque
    const chef = new THREE.Group();
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.22, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: '#FFFDF8', roughness: 0.65 })
    );
    band.position.y = 0.05;
    const puff1 = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.7 })
    );
    puff1.scale.set(1.15, 0.85, 1.0);
    puff1.position.y = 0.24;
    const outline = new THREE.Mesh(puff1.geometry, matInk);
    outline.position.copy(puff1.position);
    outline.scale.set(1.21, 0.91, 1.06);
    chef.add(band, puff1, outline);
    chef.rotation.z = 0.18;
    chef.visible = false;
    this.hatMeshes.set('chef_toque', chef);
    this.hatGroup.add(chef);

    // 2. Tin-Foil Brain Booster Hat
    const foil = new THREE.Group();
    const matFoil = new THREE.MeshStandardMaterial({ color: '#D4DBE6', roughness: 0.22, metalness: 0.78 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.44, 10), matFoil);
    cone.position.y = 0.18;
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.26, 6), matFoil);
    antenna.position.y = 0.48;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#FF3BA7' })
    );
    orb.position.y = 0.62;
    foil.add(cone, antenna, orb);
    foil.rotation.z = 0.16;
    foil.visible = false;
    this.hatMeshes.set('tinfoil_booster', foil);
    this.hatGroup.add(foil);

    // 3. Golden Cheese Crown
    const crown = new THREE.Group();
    const matGold = new THREE.MeshStandardMaterial({
      color: '#FFD438',
      roughness: 0.24,
      metalness: 0.65,
      emissive: '#FFAA00',
      emissiveIntensity: 0.25,
    });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.24, 0.16, 12), matGold);
    ring.position.y = 0.06;
    crown.add(ring);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.20, 4), matGold);
      spike.position.set(Math.cos(a) * 0.22, 0.22, Math.sin(a) * 0.22);
      crown.add(spike);
    }
    crown.rotation.z = 0.14;
    crown.visible = false;
    this.hatMeshes.set('cheese_crown', crown);
    this.hatGroup.add(crown);
  }

  public setHat(hatId: HatId): void {
    this.equippedHat = hatId;
    for (const [id, mesh] of this.hatMeshes.entries()) {
      mesh.visible = id === hatId;
    }
  }

  public triggerSquash(sx: number, sy: number): void {
    this.squashX = sx;
    this.squashY = sy;
  }

  public async load(url = `${import.meta.env.BASE_URL}assets/models/mouse_brain.glb`): Promise<void> {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    const model = gltf.scene;

    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const scale = GAME_CONFIG.playerBaseHeight / Math.max(0.01, size.y);
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.y -= scaledBox.min.y;

    const outlinesToAdd: Array<{ parent: THREE.Object3D; outline: THREE.Object3D }> = [];
    model.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;

        if (mesh.name.includes('Mesh_Brain') && mesh.material instanceof THREE.MeshStandardMaterial) {
          this.brainMaterial = mesh.material;
          this.brainMaterial.emissive = new THREE.Color('#FF3BA7');
          this.brainMaterial.emissiveIntensity = 0.28;
        }

        // Register Blender Shape Keys (morphTargets)!
        if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
          const d = mesh.morphTargetDictionary;
          if (d['Mouth_FAAHHH'] !== undefined) this.morphMouth.push({ mesh, index: d['Mouth_FAAHHH'] });
          if (d['Brain_Overload'] !== undefined) this.morphBrain.push({ mesh, index: d['Brain_Overload'] });
          if (d['Eyes_Strain'] !== undefined) this.morphEyes.push({ mesh, index: d['Eyes_Strain'] });
        }

        if (/Mesh_(Brain|Head|LowerJaw|Vest|Collar|Arm_|Leg_|Foot_|Tail)/.test(mesh.name)) {
          const outline = makeOutlineForMesh(mesh);
          if (outline && mesh.parent) outlinesToAdd.push({ parent: mesh.parent, outline });
        }
      }
    });

    for (const { parent, outline } of outlinesToAdd) parent.add(outline);
    this.modelContainer.add(model);

    if (gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) {
        this.actions.set(clip.name, this.mixer.clipAction(clip));
      }
      this.play('Idle', 0.01);
    }
    this.loaded = true;
  }

  public getClipNames(): string[] {
    return Array.from(this.actions.keys());
  }

  public getMorphNames(): string[] {
    const out: string[] = [];
    if (this.morphMouth.length) out.push('Mouth_FAAHHH');
    if (this.morphBrain.length) out.push('Brain_Overload');
    if (this.morphEyes.length) out.push('Eyes_Strain');
    return out;
  }

  public play(name: string, fade = 0.12, timeScale = 1): void {
    if (!this.mixer) return;
    const target = this.actions.get(name);
    if (!target) return;
    target.timeScale = timeScale;
    if (this.currentAction === name) return;
    const prev = this.currentAction ? this.actions.get(this.currentAction) : null;
    target.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (prev && prev !== target) prev.fadeOut(fade);
    this.currentAction = name;
  }

  public triggerLaserPulse(mega = false): void {
    this.laserFlash = mega ? 1.65 : 1.0;
  }

  public getLaserOrigin(out = new THREE.Vector3()): THREE.Vector3 {
    const px = this.root.position.x;
    const py = this.root.position.y;
    const pz = this.root.position.z;
    return out.set(px + 0.16, py + 1.38 * this.squashY, pz + 0.02);
  }

  public update(
    dt: number,
    time: number,
    groundY: number,
    overcharge: boolean,
    invulnTimer: number,
    chargeRatio: number,
    zoneBrainLightInt: number,
    magnetActive: boolean,
    espressoActive: boolean
  ): void {
    if (this.mixer) this.mixer.update(dt);

    // Smoothly return squash-and-stretch to 1
    const sk = 1 - Math.exp(-13 * dt);
    this.squashX += (1 - this.squashX) * sk;
    this.squashY += (1 - this.squashY) * sk;
    this.modelContainer.scale.set(this.squashX, this.squashY, this.squashX);
    this.hatGroup.position.y = 1.44 * this.squashY + Math.sin(time * 8) * 0.012;

    // Drive facial & brain shape keys!
    this.laserFlash = Math.max(0, this.laserFlash - dt * 2.5);
    const mouthVal = Math.max(0, Math.min(1, this.laserFlash * 1.15 + chargeRatio * 0.65));
    const brainVal = Math.max(0, Math.min(1, chargeRatio * 0.95 + this.laserFlash * 0.8 + (overcharge ? 0.55 : 0)));
    const eyeVal = Math.max(0, Math.min(1, chargeRatio * 0.9 + this.laserFlash * 0.7));
    for (const m of this.morphMouth) m.mesh.morphTargetInfluences![m.index] = mouthVal;
    for (const m of this.morphBrain) m.mesh.morphTargetInfluences![m.index] = brainVal;
    for (const m of this.morphEyes) m.mesh.morphTargetInfluences![m.index] = eyeVal;

    // Dynamic glowing brain emissive + Midnight Fridge Raid PointLight!
    const invulnPulse = invulnTimer > 0 && Math.floor(time * 16) % 2 === 0 ? 0.9 : 0;
    if (this.brainMaterial) {
      const neonSkin = this.equippedHat === 'neon_brain';
      this.brainMaterial.emissive.set(
        neonSkin ? (Math.sin(time * 12) > 0 ? '#00E5FF' : '#FF2E9F') : '#FF3BA7'
      );
      const base = overcharge || neonSkin ? 1.0 + Math.sin(time * 14) * 0.3 : 0.20 + Math.sin(time * 3.5) * 0.06;
      this.brainMaterial.emissiveIntensity = base + chargeRatio * 1.15 + this.laserFlash * 1.35 + invulnPulse;
    }
    this.brainLight.intensity = zoneBrainLightInt + chargeRatio * 2.8 + this.laserFlash * 3.8 + (overcharge ? 2.2 : 0) + invulnPulse * 1.6;

    // Power-up visuals
    this.magnetRing.visible = magnetActive;
    if (magnetActive) {
      this.magnetRing.scale.setScalar(0.95 + Math.sin(time * 9) * 0.14);
      this.magnetRing.rotation.z = time * 4;
    }
    this.espressoAura.visible = espressoActive;
    if (espressoActive) {
      this.espressoAura.scale.setScalar(0.9 + Math.sin(time * 18) * 0.18);
    }

    // Never hide the hero during invulnerability — pulse the brain shimmer & tiny hop-bounce instead!
    this.modelContainer.visible = true;

    // Grounded contact blob shadow
    const airH = Math.max(0, this.root.position.y - groundY);
    this.shadowMesh.position.set(this.root.position.x, groundY + 0.016, this.root.position.z);
    const s = Math.max(0.42, 1.0 - airH * 0.15);
    this.shadowMesh.scale.set(s, s, 1);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0.20, 0.76 - airH * 0.13);
  }

  public dispose(): void {
    this.mixer?.stopAllAction();
  }
}

export class CatController {
  public readonly root = new THREE.Group();
  public readonly modelContainer = new THREE.Group();
  public readonly shadowMesh: THREE.Mesh;
  public readonly fihBubble: THREE.Sprite;
  public loaded = false;

  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentAction: string | null = null;
  private throwTimer = 0;

  constructor(scene: THREE.Scene, textures: KitchenTextures) {
    this.root.add(this.modelContainer);
    this.modelContainer.rotation.y = Math.PI * 0.5;
    scene.add(this.root);

    this.shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.25),
      new THREE.MeshBasicMaterial({
        map: textures.shadowBlob,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    this.shadowMesh.rotation.x = -Math.PI * 0.5;
    this.shadowMesh.position.y = 0.015;
    scene.add(this.shadowMesh);

    this.fihBubble = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.fihBubble,
        transparent: true,
        depthWrite: false,
      })
    );
    this.fihBubble.scale.set(2.3, 1.32, 1);
    this.fihBubble.position.set(0.15, 2.75, 0.25);
    this.fihBubble.visible = false;
    this.root.add(this.fihBubble);
  }

  public async load(url = `${import.meta.env.BASE_URL}assets/models/kitchen_cat.glb`): Promise<void> {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    const model = gltf.scene;

    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const scale = 2.02 / Math.max(0.01, size.y);
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.y -= scaledBox.min.y;

    const outlines: Array<{ parent: THREE.Object3D; outline: THREE.Object3D }> = [];
    model.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (/Cat_(Body|Head|Tail|Ear_)/.test(mesh.name)) {
          const outline = makeOutlineForMesh(mesh, '#231812', 1.028);
          if (outline && mesh.parent) outlines.push({ parent: mesh.parent, outline });
        }
      }
    });
    for (const { parent, outline } of outlines) parent.add(outline);

    this.modelContainer.add(model);

    if (gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) {
        this.actions.set(clip.name, this.mixer.clipAction(clip));
      }
      this.play('Run', 0.01, 1.25);
    }
    this.loaded = true;
  }

  public triggerThrowAnim(): void {
    this.throwTimer = 0.45;
    this.play('Lunge', 0.06, 1.45);
  }

  public play(name: string, fade = 0.14, timeScale = 1.2): void {
    if (!this.mixer) return;
    const target = this.actions.get(name);
    if (!target) return;
    target.timeScale = timeScale;
    if (this.currentAction === name) return;
    const prev = this.currentAction ? this.actions.get(this.currentAction) : null;
    target.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (prev && prev !== target) prev.fadeOut(fade);
    this.currentAction = name;
  }

  public update(dt: number, time: number, distracted: boolean, showTitleFih = false): void {
    if (this.mixer) this.mixer.update(dt);
    this.throwTimer = Math.max(0, this.throwTimer - dt);
    this.shadowMesh.position.set(this.root.position.x, 0.015, this.root.position.z);
    const show = distracted || showTitleFih;
    this.fihBubble.visible = show;
    if (show) {
      this.fihBubble.position.y = 2.75 + Math.sin(time * 5.0) * 0.12;
      this.fihBubble.rotation.z = Math.sin(time * 3.0) * 0.05;
    }
  }

  public dispose(): void {
    this.mixer?.stopAllAction();
  }
}
