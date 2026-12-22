import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GAME_CONFIG } from './config';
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
    outline.scale.setScalar(1); // slight offset via vertex shader or skip heavy dupes
    // Offset along normals slightly via onBeforeCompile for clean comic hull!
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

export class MouseController {
  public readonly root = new THREE.Group();
  public readonly modelContainer = new THREE.Group();
  public readonly shadowMesh: THREE.Mesh;
  public loaded = false;

  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentAction: string | null = null;
  private brainMaterial: THREE.MeshStandardMaterial | null = null;
  private brainSocket: THREE.Object3D | null = null;
  private baseScale = 1;
  private laserFlash = 0;

  // Fallback world position if socket missing
  private readonly fallbackSocketOffset = new THREE.Vector3(0.18, 1.48, 0);

  constructor(scene: THREE.Scene, textures: KitchenTextures) {
    this.root.add(this.modelContainer);
    // Rotate +90° around Y so Blender -Y (glTF +Z) faces +X right-facing profile!
    this.modelContainer.rotation.y = Math.PI * 0.5;
    scene.add(this.root);

    this.shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 0.92),
      new THREE.MeshBasicMaterial({
        map: textures.shadowBlob,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    this.shadowMesh.rotation.x = -Math.PI * 0.5;
    this.shadowMesh.position.y = 0.014;
    scene.add(this.shadowMesh);
  }

  public async load(url = '/assets/models/mouse_brain.glb'): Promise<void> {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    const model = gltf.scene;

    // Normalize height cleanly to GAME_CONFIG.playerBaseHeight & snap feet to Y = 0
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const height = Math.max(0.01, size.y);
    this.baseScale = GAME_CONFIG.playerBaseHeight / height;
    model.scale.setScalar(this.baseScale);
    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.y -= scaledBox.min.y;

    const outlinesToAdd: Array<{ parent: THREE.Object3D; outline: THREE.Object3D }> = [];
    model.traverse((node) => {
      if (node.name === 'socket_brain_laser') {
        this.brainSocket = node;
      }
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;

        // Track brain material for glowing emissive pulse during LaserFire / Overcharge
        if (mesh.name.includes('Mesh_Brain') && mesh.material instanceof THREE.MeshStandardMaterial) {
          this.brainMaterial = mesh.material;
          this.brainMaterial.emissive = new THREE.Color('#FF3BA7');
          this.brainMaterial.emissiveIntensity = 0.25;
        }

        // Crisp subtle comic ink outline on key hero silhouette parts!
        if (/Mesh_(Brain|Head|LowerJaw|Vest|Collar|Arm_|Leg_|Foot_|Tail)/.test(mesh.name)) {
          const outline = makeOutlineForMesh(mesh);
          if (outline && mesh.parent) {
            outlinesToAdd.push({ parent: mesh.parent, outline });
          }
        }
      }
    });

    for (const { parent, outline } of outlinesToAdd) {
      parent.add(outline);
    }

    this.modelContainer.add(model);

    // Setup animation clips
    if (gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) {
        const action = this.mixer.clipAction(clip);
        if (clip.name === 'Jump' || clip.name === 'Slide' || clip.name === 'Stumble') {
          action.setLoop(THREE.LoopRepeat, Infinity);
        }
        this.actions.set(clip.name, action);
      }
      this.play('Idle', 0.01);
    }
    this.loaded = true;
  }

  public getClipNames(): string[] {
    return Array.from(this.actions.keys());
  }

  public play(name: string, fade = 0.12, timeScale = 1): void {
    if (!this.mixer) return;
    const target = this.actions.get(name);
    if (!target) return;
    target.timeScale = timeScale;
    if (this.currentAction === name) return;
    const prev = this.currentAction ? this.actions.get(this.currentAction) : null;
    target.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (prev && prev !== target) {
      prev.fadeOut(fade);
    }
    this.currentAction = name;
  }

  public triggerLaserPulse(): void {
    this.laserFlash = 1.0;
  }

  public getLaserOrigin(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    // Use mouse root + calibrated front-upper brain crown position so beam ALWAYS erupts from the glowing pink brain!
    const px = this.root.position.x;
    const py = this.root.position.y;
    const pz = this.root.position.z;
    void this.brainSocket;
    void this.fallbackSocketOffset;
    return out.set(px + 0.14, py + 1.38, pz + 0.02);
  }

  public update(dt: number, time: number, groundY: number, overcharge: boolean, invulnTimer: number): void {
    if (this.mixer) this.mixer.update(dt);

    // Dynamic glowing brain pulse on laser fire & Overcharge!
    this.laserFlash = Math.max(0, this.laserFlash - dt * 2.8);
    if (this.brainMaterial) {
      const base = overcharge ? 1.15 + Math.sin(time * 16) * 0.4 : 0.22 + Math.sin(time * 3.5) * 0.08;
      this.brainMaterial.emissiveIntensity = base + this.laserFlash * 1.9;
    }

    // Invulnerability blink after stumbling
    this.modelContainer.visible = invulnTimer <= 0 || Math.floor(time * 18) % 2 === 0;

    // Grounded contact blob shadow scaling with height above counter/platform
    const airH = Math.max(0, this.root.position.y - groundY);
    this.shadowMesh.position.set(this.root.position.x, groundY + 0.015, this.root.position.z);
    const s = Math.max(0.42, 1.0 - airH * 0.16);
    this.shadowMesh.scale.set(s, s, 1);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0.18, 0.72 - airH * 0.14);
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

  constructor(scene: THREE.Scene, textures: KitchenTextures) {
    this.root.add(this.modelContainer);
    // Rotate +90° around Y so Blender -Y faces +X chasing left-to-right!
    this.modelContainer.rotation.y = Math.PI * 0.5;
    scene.add(this.root);

    this.shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.25),
      new THREE.MeshBasicMaterial({
        map: textures.shadowBlob,
        transparent: true,
        depthWrite: false,
        opacity: 0.68,
      })
    );
    this.shadowMesh.rotation.x = -Math.PI * 0.5;
    this.shadowMesh.position.y = 0.014;
    scene.add(this.shadowMesh);

    // Floating MS-Paint-authentic "fih 🐟" thought bubble above cat's head when distracted!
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

  public async load(url = '/assets/models/kitchen_cat.glb'): Promise<void> {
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

    model.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
      }
    });

    this.modelContainer.add(model);

    if (gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) {
        this.actions.set(clip.name, this.mixer.clipAction(clip));
      }
      this.play('Run', 0.01, 1.3);
    }
    this.loaded = true;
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
    this.shadowMesh.position.set(this.root.position.x, 0.014, this.root.position.z);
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
