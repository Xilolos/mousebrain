import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SoundEngine } from './audio';
import {
  GAME_CONFIG,
  KITCHEN_ZONES,
  STORAGE_HIGH_SCORE_KEY,
  STORAGE_MUTE_KEY,
  type GameMode,
  type HatId,
  type HudSnapshot,
} from './config';
import { CatController, MouseController } from './entities';
import {
  createImpactPostPass,
  resetImpactPostUniforms,
  setImpactTargetWorldPos,
} from './ImpactPostPass';
import { KitchenWorld } from './kitchenWorld';
import { ObstacleSpawner, type ObstacleEntity, type ObstacleKind } from './obstacles';
import { ProgressionManager } from './progression';
import { createKitchenTextures, type KitchenTextures } from './textures';
import { VfxSystem } from './vfx';

export interface MouseBrainTestHooks {
  getState: () => HudSnapshot & {
    playerX: number;
    playerY: number;
    speed: number;
    loadedMouse: boolean;
    loadedCat: boolean;
    mouseClips: string[];
    mouseMorphs: string[];
    obstacleCount: number;
    collectibleCount: number;
    postProcessingActive: boolean;
  };
  startRun: () => void;
  inspectModel: () => void;
  openShop: () => void;
  equipHat: (id: HatId) => void;
  grantCheese: (n: number) => void;
  setZone: (idx: number) => void;
  setInspectAnim: (name: string) => void;
  setInspectYaw: (yaw: number) => void;
  triggerJump: () => void;
  triggerSlide: () => void;
  fireLaser: () => boolean;
  fireMegaLaser: () => boolean;
  spawnTestObstacle: (kind: ObstacleKind, aheadOffset: number) => void;
  triggerGameOver: () => void;
  advanceSim: (seconds: number) => void;
  getRendererStats: () => { calls: number; triangles: number; geometries: number; textures: number };
}

declare global {
  interface Window {
    __THREE_GAME_TEST_HOOKS__?: MouseBrainTestHooks;
  }
}

export class MouseBrainGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: KitchenTextures;
  private readonly world: KitchenWorld;
  private readonly mouse: MouseController;
  private readonly cat: CatController;
  private readonly spawner: ObstacleSpawner;
  private readonly vfx: VfxSystem;
  public readonly audio: SoundEngine;
  public readonly progression: ProgressionManager;

  // Post-processing (selective HDR bloom + ImpactPostPass optical shockwave)
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private impactPass: ShaderPass | null = null;
  private shockwaveProg = 0;
  private shockwaveActive = false;
  private impactDecay = 0;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private readonly onHudUpdate: (snap: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTs = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;

  // Core run state
  private mode: GameMode = 'TITLE';
  private playerX = 0;
  private playerY = 0;
  private playerVy = 0;
  private groundY = 0;
  private speed: number = GAME_CONFIG.startSpeed;
  private distance = 0;
  private score = 0;
  private bonusScore = 0;
  private highScore = 0;
  private cheese = 0;
  private zapped = 0;
  private combo = 1;
  private comboTimer = 0;
  private energy: number = GAME_CONFIG.maxEnergy;
  private overchargeTimer = 0;
  private overchargeStreak = 0;

  // Power-ups & zones
  private magnetTimer = 0;
  private espressoTimer = 0;
  private zoneIndex = 0;
  private zoneToast: string | null = null;
  private zoneToastTimer = 0;
  private forcedZone: number | null = null;

  // Hold-to-charge MEGA FAAHHH! state
  private laserHolding = false;
  private laserHoldTime = 0;
  private chargeTickAccum = 0;

  // Feel timers
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpsUsed = 0;
  private slideTimer = 0;
  private laserCooldown = 0;
  private laserPoseTimer = 0;
  private stumbleTimer = 0;
  private invulnTimer = 0;
  private hitstopTimer = 0;
  private shakeAmp = 0;
  private stepDustAccum = 0;

  // Cat chase state
  private catDist: number = GAME_CONFIG.catStartDist;
  private catDistractTimer = 0;
  private catPounceAnim = false;
  private catThrowTimer: number = GAME_CONFIG.catThrowCooldown;

  // Inspect / Shop turntable
  private inspectYaw = 0.25;
  private inspectAnim = 'Idle';
  private draggingInspect = false;
  private lastDragX = 0;
  private touchStartY = 0;
  private touchMoved = false;

  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly _tmpOrigin = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    this.onHudUpdate = onHudUpdate;

    try {
      this.highScore = Number(localStorage.getItem(STORAGE_HIGH_SCORE_KEY) || 0) || 0;
    } catch {
      this.highScore = 0;
    }
    let initialMuted = false;
    try {
      initialMuted = localStorage.getItem(STORAGE_MUTE_KEY) === '1';
    } catch {
      initialMuted = false;
    }
    this.audio = new SoundEngine(initialMuted);
    this.progression = new ProgressionManager();

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.86;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 130);

    // RoomEnvironment IBL reflections for gleaming copper pots, chrome toaster & glass jars!
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const room = new RoomEnvironment();
      this.envRT = pmrem.fromScene(room, 0.04);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0.24;
      room.dispose();
      pmrem.dispose();
    } catch (err) {
      console.warn('RoomEnvironment IBL unavailable:', err);
    }

    this.textures = createKitchenTextures();
    this.world = new KitchenWorld(this.scene, this.textures);
    this.mouse = new MouseController(this.scene, this.textures);
    this.cat = new CatController(this.scene, this.textures);
    this.spawner = new ObstacleSpawner(this.scene, this.textures);
    this.vfx = new VfxSystem(this.scene, this.textures);

    this.setupPostProcessing();
    this.bindEvents();
    this.registerTestHooks();
    this.resetWorldObjects();
    this.updateCamera(1);

    void Promise.all([
      this.mouse.load(`${import.meta.env.BASE_URL}assets/models/mouse_brain.glb`),
      this.cat.load(`${import.meta.env.BASE_URL}assets/models/kitchen_cat.glb`),
    ]).then(() => {
      this.mouse.setHat(this.progression.getEquippedHat());
      this.emitHud();
    }).catch((err) => {
      console.error('Failed to load GLB models:', err);
    });

    this.emitHud();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  private setupPostProcessing(): void {
    try {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      // Selective HDR bloom: high threshold so bright marble/hats/cat never wash out!
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.26, 1.48);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.impactPass = createImpactPostPass(w / h);
      resetImpactPostUniforms(this.impactPass);
      this.composer.addPass(this.impactPass);
    } catch (err) {
      console.warn('EffectComposer disabled, falling back to direct render:', err);
      this.composer = null;
      this.bloomPass = null;
      this.impactPass = null;
    }
  }

  private triggerImpactWave(worldPos: THREE.Vector3, strength = 0.015): void {
    if (!this.impactPass) return;
    if (setImpactTargetWorldPos(this.impactPass, worldPos, this.camera)) {
      this.shockwaveActive = true;
      this.shockwaveProg = 0.0;
      this.impactDecay = strength;
      this.impactPass.uniforms.uChroma.value = strength * 0.16;
    }
  }

  private resetWorldObjects(): void {
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.groundY = 0;
    this.speed = GAME_CONFIG.startSpeed;
    this.distance = 0;
    this.score = 0;
    this.bonusScore = 0;
    this.cheese = 0;
    this.zapped = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.energy = GAME_CONFIG.maxEnergy;
    this.overchargeTimer = 0;
    this.overchargeStreak = 0;
    this.magnetTimer = 0;
    this.espressoTimer = 0;
    this.zoneIndex = 0;
    this.forcedZone = null;
    this.world.snapZone(0);
    this.scene.environmentIntensity = 0.24;
    this.zoneToast = null;
    this.zoneToastTimer = 0;
    this.laserHolding = false;
    this.laserHoldTime = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpsUsed = 0;
    this.slideTimer = 0;
    this.laserCooldown = 0;
    this.laserPoseTimer = 0;
    this.stumbleTimer = 0;
    this.invulnTimer = 0;
    this.hitstopTimer = 0;
    this.shakeAmp = 0;
    this.catDist = GAME_CONFIG.catStartDist;
    this.catDistractTimer = 0;
    this.catPounceAnim = false;
    this.catThrowTimer = GAME_CONFIG.catThrowCooldown;

    this.mouse.root.position.set(0, 0, 0);
    this.mouse.modelContainer.rotation.y = Math.PI * 0.5;
    this.mouse.setHat(this.progression.getEquippedHat());
    this.cat.root.position.set(-this.catDist, 0, 0);
    this.spawner.reset();
    this.vfx.clear();
    if (this.impactPass) resetImpactPostUniforms(this.impactPass);
    this.shockwaveActive = false;
  }

  public startRun(): void {
    this.audio.unlock();
    this.resetWorldObjects();
    this.progression.startRunMissions();
    this.mode = 'PLAYING';
    this.mouse.play('Run', 0.08, 1.15);
    this.cat.play('Run', 0.08, 1.15);
    this.audio.startGroove();
    this.emitHud();
  }

  public enterInspect(): void {
    this.audio.unlock();
    this.audio.stopGroove();
    this.mode = 'INSPECT';
    this.inspectYaw = 0.28;
    this.inspectAnim = 'Idle';
    this.mouse.root.position.set(0, 0, 0);
    this.mouse.play('Idle', 0.12, 1.0);
    this.cat.root.position.set(-8.0, 0, 0);
    this.spawner.reset();
    this.vfx.clear();
    this.emitHud();
  }

  public openShop(): void {
    this.audio.unlock();
    this.audio.stopGroove();
    this.mode = 'SHOP';
    this.inspectYaw = 0.35;
    this.mouse.root.position.set(0, 0, 0);
    this.mouse.play('Idle', 0.12, 1.0);
    this.cat.root.position.set(-8.0, 0, 0);
    this.emitHud();
  }

  public buyOrEquipHat(id: HatId): void {
    if (this.progression.buyOrEquipHat(id)) {
      this.mouse.setHat(id);
      this.mouse.triggerSquash(1.14, 0.88);
      this.audio.playPowerup();
    }
    this.emitHud();
  }

  public exitToTitle(): void {
    this.mode = 'TITLE';
    this.mouse.modelContainer.rotation.y = Math.PI * 0.5;
    this.cat.root.position.set(-GAME_CONFIG.catStartDist, 0, 0);
    this.emitHud();
  }

  public setInspectAnim(name: string): void {
    this.inspectAnim = name;
    if (name === 'LaserFire') {
      this.mouse.triggerLaserPulse(false);
      const orig = this.mouse.getLaserOrigin();
      this.vfx.spawnBrainLaser(orig, new THREE.Vector3(orig.x + 6, orig.y + 0.05, orig.z), false, false, false);
    }
    this.mouse.play(name, 0.12, 1.0);
    this.emitHud();
  }

  public togglePause(): void {
    if (this.mode === 'PLAYING') {
      this.mode = 'PAUSED';
      this.laserHolding = false;
      this.audio.stopGroove();
      this.emitHud();
    } else if (this.mode === 'PAUSED') {
      this.mode = 'PLAYING';
      this.audio.startGroove();
      this.emitHud();
    }
  }

  public toggleMute(): void {
    const m = this.audio.toggleMute();
    try {
      localStorage.setItem(STORAGE_MUTE_KEY, m ? '1' : '0');
    } catch {
      // ignore
    }
    this.emitHud();
  }

  public triggerJump(): void {
    this.audio.unlock();
    if (this.mode === 'TITLE' || this.mode === 'GAMEOVER') {
      this.startRun();
      return;
    }
    if (this.mode !== 'PLAYING') return;
    this.jumpBufferTimer = GAME_CONFIG.jumpBufferTime;
  }

  public triggerSlide(): void {
    this.audio.unlock();
    if (this.mode !== 'PLAYING') return;
    if (this.playerY > this.groundY + 0.15) {
      this.playerVy = Math.min(this.playerVy, GAME_CONFIG.fastFallVel);
    }
    this.slideTimer = GAME_CONFIG.slideDuration;
    this.mouse.triggerSquash(1.22, 0.78);
    this.mouse.play('Slide', 0.08, 1.0);
    this.audio.playSlide();
    this.vfx.spawnDustPuff(this.mouse.root.position, 5);
  }

  public startLaserHold(): void {
    this.audio.unlock();
    if (this.mode !== 'PLAYING') return;
    if (!this.laserHolding) {
      this.laserHolding = true;
      this.laserHoldTime = 0;
      this.chargeTickAccum = 0;
    }
  }

  public releaseLaserHold(): void {
    if (!this.laserHolding) return;
    const held = this.laserHoldTime;
    this.laserHolding = false;
    this.laserHoldTime = 0;
    if (this.mode !== 'PLAYING') return;
    if (held >= GAME_CONFIG.chargeMinTime && (this.overchargeTimer > 0 || this.energy >= GAME_CONFIG.megaLaserCost)) {
      this.fireMegaLaser();
    } else {
      this.fireLaser();
    }
  }

  public fireLaser(): boolean {
    this.audio.unlock();
    if (this.mode !== 'PLAYING') return false;
    const isOver = this.overchargeTimer > 0;
    if (this.laserCooldown > 0) return false;
    if (!isOver && this.energy < GAME_CONFIG.laserCost) return false;

    this.laserCooldown = GAME_CONFIG.laserCooldown;
    this.laserPoseTimer = 0.34;
    if (!isOver) this.energy = Math.max(0, this.energy - GAME_CONFIG.laserCost);

    this.mouse.triggerLaserPulse(false);
    this.mouse.triggerSquash(0.92, 1.08);
    this.mouse.play('LaserFire', 0.06, 1.2);
    this.audio.playLaser(isOver);
    this.shakeAmp = Math.max(this.shakeAmp, isOver ? 0.22 : 0.13);

    const origin = this.mouse.getLaserOrigin();
    let bestTarget: ObstacleEntity | null = null;
    let bestDx: number = GAME_CONFIG.laserRange;
    for (const o of this.spawner.obstacles) {
      if (o.destroyed || !o.destructible) continue;
      const dx = o.x - this.playerX;
      if (dx > 0.25 && dx < bestDx) {
        bestDx = dx;
        bestTarget = o;
      }
    }

    if (bestTarget) {
      const targetPos = new THREE.Vector3(bestTarget.x, Math.max(0.55, (bestTarget.yMin + bestTarget.yMax) * 0.52), 0);
      this.vfx.spawnBrainLaser(origin, targetPos, isOver, true, false);
      this.shatterObstacle(bestTarget, targetPos, false);
      this.triggerImpactWave(targetPos, 0.016);
    } else {
      const endPos = new THREE.Vector3(origin.x + 12.0, origin.y - 0.14, 0);
      this.vfx.spawnBrainLaser(origin, endPos, isOver, false, false);
    }

    this.emitHud();
    return true;
  }

  /** Piercing MEGA FAAHHH! beam — vaporizes ALL destructible hazards ahead & knocks the cat back! */
  public fireMegaLaser(): boolean {
    this.audio.unlock();
    if (this.mode !== 'PLAYING') return false;
    const isOver = this.overchargeTimer > 0;
    if (!isOver && this.energy < GAME_CONFIG.megaLaserCost) return this.fireLaser();

    this.laserCooldown = 0.40;
    this.laserPoseTimer = 0.48;
    if (!isOver) this.energy = Math.max(0, this.energy - GAME_CONFIG.megaLaserCost);

    this.mouse.triggerLaserPulse(true);
    this.mouse.triggerSquash(1.18, 0.88);
    this.mouse.play('LaserFire', 0.05, 1.0);
    this.audio.playMegaLaser();
    this.shakeAmp = Math.max(this.shakeAmp, 0.34);
    this.hitstopTimer = 0.045;
    this.catDist = Math.min(GAME_CONFIG.catMaxDist, this.catDist + GAME_CONFIG.catMegaKnockback);
    if (this.progression.recordEvent('mega', 1)) this.audio.playMissionComplete();

    const origin = this.mouse.getLaserOrigin();
    const hits = this.spawner.obstacles.filter(
      (o) => !o.destroyed && o.destructible && o.x > this.playerX + 0.2 && o.x < this.playerX + GAME_CONFIG.megaLaserRange
    );
    const farEnd = new THREE.Vector3(this.playerX + GAME_CONFIG.megaLaserRange, origin.y - 0.10, 0);
    this.vfx.spawnBrainLaser(origin, farEnd, true, hits.length > 0, true);
    this.triggerImpactWave(hits.length > 0 ? new THREE.Vector3(hits[0].x, 1.2, 0) : new THREE.Vector3(origin.x + 6, origin.y, 0), 0.018);

    for (const o of hits) {
      this.shatterObstacle(o, new THREE.Vector3(o.x, Math.max(0.55, (o.yMin + o.yMax) * 0.52), 0), true);
    }

    this.emitHud();
    return true;
  }

  private shatterObstacle(o: ObstacleEntity, pos: THREE.Vector3, isMega: boolean): void {
    const color =
      o.kind === 'pickle_jars' ? '#7CE068'
      : o.kind === 'cheese_cloche' ? '#B8EEFF'
      : o.kind === 'cat_tomato' ? '#F03528'
      : o.kind === 'rolling_pin' ? '#DC9A55'
      : '#F2B42E';
    const sec = o.kind === 'pickle_jars' ? '#366E24' : o.kind === 'cheese_cloche' ? '#FFE055' : '#D94330';
    this.vfx.spawnShatterBurst(pos, color, isMega ? 24 : 18, sec);
    this.audio.playShatter();
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
    this.shakeAmp = Math.max(this.shakeAmp, 0.24);
    this.zapped++;
    this.addComboPoints(isMega ? GAME_CONFIG.megaShatterScore : GAME_CONFIG.shatterScore);
    if (this.progression.recordEvent('zap', 1)) this.audio.playMissionComplete();

    if (o.kind === 'cheese_cloche') {
      this.spawner.spawnCollectible('golden_cheese', o.x + 0.15, 0.88);
      this.vfx.spawnCheeseSparkle(pos, true);
    }
    this.spawner.removeObstacle(o);
  }

  private addComboPoints(base: number): void {
    const mult = this.progression.getScoreMultiplier();
    this.bonusScore += Math.floor(base * this.combo * mult);
    this.combo = Math.min(8, this.combo + 1);
    this.comboTimer = GAME_CONFIG.comboTimeout;
  }

  private handleStumble(pushCat = true): void {
    if (this.invulnTimer > 0 || this.espressoTimer > 0) return;
    this.invulnTimer = GAME_CONFIG.invulnAfterStumble;
    this.stumbleTimer = 0.40;
    this.combo = 1;
    this.comboTimer = 0;
    this.overchargeStreak = 0;
    this.audio.playStumble();
    this.shakeAmp = Math.max(this.shakeAmp, 0.30);
    this.mouse.triggerSquash(1.22, 0.80);
    this.mouse.play('Stumble', 0.06, 1.2);
    this.vfx.spawnDustPuff(this.mouse.root.position, 8);

    if (pushCat) {
      this.catDist = Math.max(GAME_CONFIG.catCatchDist - 0.05, this.catDist - GAME_CONFIG.catStumblePush);
      if (this.catDist <= GAME_CONFIG.catCatchDist) {
        this.triggerGameOver();
      }
    }
  }

  public triggerGameOver(): void {
    if (this.mode === 'GAMEOVER') return;
    this.mode = 'GAMEOVER';
    this.laserHolding = false;
    this.catPounceAnim = true;
    this.catDist = 1.15;
    this.cat.play('Pounce', 0.08, 1.0);
    this.mouse.play('Stumble', 0.08, 0.9);
    this.audio.stopGroove();
    this.audio.playGameOver();

    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem(STORAGE_HIGH_SCORE_KEY, String(this.highScore));
      } catch {
        // ignore
      }
    }
    this.emitHud();
  }

  private getChargeRatio(): number {
    if (!this.laserHolding) return 0;
    return Math.max(0, Math.min(1, this.laserHoldTime / GAME_CONFIG.chargeMinTime));
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;
    this.progression.tick(dt);
    if (this.zoneToastTimer > 0) {
      this.zoneToastTimer -= dt;
      if (this.zoneToastTimer <= 0) this.zoneToast = null;
    }

    // Decay optical ImpactPostPass shockwave
    if (this.impactPass) {
      if (this.shockwaveActive) {
        this.shockwaveProg += dt * 3.1;
        this.impactDecay = Math.max(0, this.impactDecay - dt * 0.065);
        this.impactPass.uniforms.uShockwaveProgress.value = this.shockwaveProg;
        this.impactPass.uniforms.uShockwaveStrength.value = this.impactDecay;
        this.impactPass.uniforms.uChroma.value = this.impactDecay * 0.12;
        if (this.shockwaveProg >= 1.0 || this.impactDecay <= 0.0005) {
          this.shockwaveActive = false;
          resetImpactPostUniforms(this.impactPass);
        }
      }
    }

    const activeZone = this.forcedZone !== null
      ? this.forcedZone
      : Math.floor(this.distance / GAME_CONFIG.zoneLengthMeters) % KITCHEN_ZONES.length;
    if (activeZone !== this.zoneIndex && this.mode === 'PLAYING') {
      this.zoneIndex = activeZone;
      this.zoneToast = KITCHEN_ZONES[this.zoneIndex].name;
      this.zoneToastTimer = 2.6;
    } else if (this.forcedZone !== null) {
      this.zoneIndex = this.forcedZone;
    }
    const zoneDef = KITCHEN_ZONES[this.zoneIndex];

    if (this.mode === 'TITLE') {
      this.playerX += 4.6 * dt;
      this.mouse.root.position.set(this.playerX, 0, 0);
      this.mouse.modelContainer.rotation.y = Math.PI * 0.5;
      this.mouse.play('Run', 0.15, 0.95);
      this.cat.root.position.set(this.playerX - 4.4, 0, 0);
      this.cat.play('Run', 0.15, 0.98);
      this.world.update(this.playerX, this.elapsed, dt, 0);
      this.spawner.ensureAhead(this.playerX, 7.4, 0);
      this.spawner.update(this.playerX, this.elapsed, dt);
      this.mouse.update(dt, this.elapsed, 0, false, 0, 0, zoneDef.brainLightInt, false, false);
      this.cat.update(dt, this.elapsed, false, true);
      this.vfx.update(dt, this.elapsed, this.mouse.root.position, this.mouse.getLaserOrigin(this._tmpOrigin), false, 0);
      this.updateCamera(dt);
      return;
    }

    if (this.mode === 'INSPECT' || this.mode === 'SHOP') {
      if (!this.draggingInspect) this.inspectYaw += dt * 0.50;
      this.mouse.root.position.set(0, 0, 0);
      this.mouse.modelContainer.rotation.y = Math.PI * 0.5 + this.inspectYaw;
      this.mouse.update(dt, this.elapsed, 0, this.inspectAnim === 'LaserFire', 0, 0, 0.7, false, false);
      this.world.update(0, this.elapsed, dt, 0);
      this.vfx.update(dt, this.elapsed, this.mouse.root.position, this.mouse.getLaserOrigin(this._tmpOrigin), false, 0);
      this.updateCamera(dt);
      return;
    }

    if (this.mode === 'PAUSED') {
      this.updateCamera(dt);
      return;
    }

    if (this.mode === 'GAMEOVER') {
      this.mouse.update(dt, this.elapsed, this.groundY, false, 0, 0, zoneDef.brainLightInt, false, false);
      this.cat.root.position.set(this.playerX - 1.25, 0, 0);
      this.cat.update(dt, this.elapsed, false, false);
      this.vfx.update(dt, this.elapsed, this.mouse.root.position, this.mouse.getLaserOrigin(this._tmpOrigin), false, 0);
      this.world.update(this.playerX, this.elapsed, dt, this.zoneIndex);
      this.updateCamera(dt);
      return;
    }

    // --- PLAYING ---
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.vfx.update(dt * 0.3, this.elapsed, this.mouse.root.position, this.mouse.getLaserOrigin(this._tmpOrigin), this.overchargeTimer > 0, this.getChargeRatio());
      this.updateCamera(dt);
      return;
    }

    // Hold-to-charge MEGA FAAHHH! tick
    if (this.laserHolding) {
      this.laserHoldTime += dt;
      this.chargeTickAccum += dt;
      if (this.chargeTickAccum > 0.11 && this.laserHoldTime < GAME_CONFIG.chargeMaxTime) {
        this.chargeTickAccum = 0;
        this.audio.playChargeTick(this.getChargeRatio());
      }
    }

    // Manageable speed curve (+ Espresso turbo boost!)
    this.speed = Math.min(GAME_CONFIG.maxSpeed, this.speed + GAME_CONFIG.speedRampPerSec * dt);
    const curSpeed = this.speed + (this.espressoTimer > 0 ? GAME_CONFIG.espressoBoostSpeed : 0);
    const dx = curSpeed * dt;
    this.playerX += dx;
    this.distance += dx;
    this.score = Math.floor(this.distance * GAME_CONFIG.distScorePerMeter * this.progression.getScoreMultiplier() + this.bonusScore);
    if (this.progression.recordEvent('distance', this.distance, true)) this.audio.playMissionComplete();

    // Adaptive audio groove speed
    const proxRaw = 1 - (this.catDist - GAME_CONFIG.catCatchDist) / (GAME_CONFIG.catMaxDist - GAME_CONFIG.catCatchDist);
    this.audio.updateGroove(dt, Math.max(0, Math.min(1, proxRaw)), this.espressoTimer > 0 || this.overchargeTimer > 0);

    // Timers
    if (this.overchargeTimer > 0) {
      this.overchargeTimer = Math.max(0, this.overchargeTimer - dt);
      this.energy = GAME_CONFIG.maxEnergy;
    } else {
      this.energy = Math.min(GAME_CONFIG.maxEnergy, this.energy + GAME_CONFIG.energyRegenPerSec * dt);
    }
    this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    this.espressoTimer = Math.max(0, this.espressoTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }
    this.laserCooldown = Math.max(0, this.laserCooldown - dt);
    this.laserPoseTimer = Math.max(0, this.laserPoseTimer - dt);
    this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.slideTimer = Math.max(0, this.slideTimer - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    // Platform ground height check
    let nextGround = 0;
    for (const o of this.spawner.obstacles) {
      if (!o.isPlatform || o.destroyed) continue;
      if (Math.abs(this.playerX - o.x) <= o.halfW + 0.18 && this.playerY >= o.yMax - 0.36) {
        nextGround = Math.max(nextGround, o.yMax);
      }
    }
    this.groundY = nextGround;

    const onGround = this.playerY <= this.groundY + 0.02 && this.playerVy <= 0;
    if (onGround) {
      this.coyoteTimer = GAME_CONFIG.coyoteTime;
      this.jumpsUsed = 0;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        this.playerVy = GAME_CONFIG.jumpVel;
        this.coyoteTimer = 0;
        this.jumpsUsed = 1;
        this.slideTimer = 0;
        this.jumpBufferTimer = 0;
        this.mouse.triggerSquash(0.86, 1.18);
        this.mouse.play('Jump', 0.06, 1.0);
        this.audio.playJump(false);
        this.vfx.spawnDustPuff(this.mouse.root.position, 5);
      } else if (this.jumpsUsed < 2) {
        this.playerVy = GAME_CONFIG.doubleJumpVel;
        this.jumpsUsed = 2;
        this.slideTimer = 0;
        this.jumpBufferTimer = 0;
        this.mouse.triggerSquash(0.84, 1.20);
        this.mouse.play('Jump', 0.06, 1.25);
        this.audio.playJump(true);
        this.vfx.spawnCheeseSparkle(this.mouse.root.position, false);
      }
    }

    // Apex hang-time gravity for responsive, forgiving jumping!
    const wasAir = this.playerY > this.groundY + 0.04;
    const effGrav = Math.abs(this.playerVy) < GAME_CONFIG.apexVelThreshold
      ? GAME_CONFIG.gravity * GAME_CONFIG.apexGravityScale
      : GAME_CONFIG.gravity;
    this.playerVy += effGrav * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY <= this.groundY) {
      this.playerY = this.groundY;
      if (wasAir && this.playerVy < -5) {
        this.mouse.triggerSquash(1.18, 0.84);
        this.vfx.spawnDustPuff(new THREE.Vector3(this.playerX, this.groundY, 0), 6);
      }
      this.playerVy = 0;
    }

    this.mouse.root.position.set(this.playerX, this.playerY, 0);

    // Character animations
    if (this.stumbleTimer > 0) {
      this.mouse.play('Stumble', 0.06, 1.2);
    } else if (this.laserPoseTimer > 0 || this.laserHolding) {
      this.mouse.play('LaserFire', 0.06, 1.15);
    } else if (this.slideTimer > 0) {
      this.mouse.play('Slide', 0.08, 1.0);
    } else if (this.playerY > this.groundY + 0.08) {
      this.mouse.play('Jump', 0.08, 1.0);
    } else {
      this.mouse.play('Run', 0.08, 1.05 + (curSpeed - GAME_CONFIG.startSpeed) * 0.045);
      this.stepDustAccum += dt;
      if (this.stepDustAccum > 0.18) {
        this.stepDustAccum = 0;
        this.vfx.spawnDustPuff(new THREE.Vector3(this.playerX - 0.25, this.groundY, 0), 1);
      }
    }

    this.spawner.ensureAhead(this.playerX, curSpeed, this.zoneIndex);
    this.spawner.update(this.playerX, this.elapsed, dt);

    // Collisions
    const pHalfW = GAME_CONFIG.playerHalfWidth;
    const pHeight = this.slideTimer > 0 ? GAME_CONFIG.playerSlideHeight : GAME_CONFIG.playerBaseHeight * 0.86;
    const pMinX = this.playerX - pHalfW;
    const pMaxX = this.playerX + pHalfW;
    const pMinY = this.playerY + 0.06;
    const pMaxY = this.playerY + pHeight;

    for (const o of this.spawner.obstacles) {
      if (o.destroyed || o.isPlatform || o.hit) continue;
      const overlapX = pMaxX > o.x - o.halfW && pMinX < o.x + o.halfW;
      const overlapY = pMaxY > o.yMin && pMinY < o.yMax;
      if (overlapX && overlapY) {
        if (o.isBounce === 'catapult') {
          o.hit = true;
          this.playerVy = GAME_CONFIG.catapultVel;
          this.jumpsUsed = 0;
          this.mouse.triggerSquash(0.80, 1.28);
          this.audio.playCatapult();
          this.vfx.spawnCheeseSparkle(new THREE.Vector3(o.x, 0.5, 0), true);
        } else if (o.isBounce === 'bubble') {
          o.hit = true;
          this.playerVy = GAME_CONFIG.bubbleBounceVel;
          this.jumpsUsed = 0;
          this.mouse.triggerSquash(0.82, 1.22);
          this.audio.playBubblePop();
          this.vfx.spawnCheeseSparkle(new THREE.Vector3(o.x, 0.8, 0), false);
          this.spawner.removeObstacle(o);
        } else if (o.isBounce === 'updraft') {
          this.playerVy = Math.max(this.playerVy, 10.5);
          this.jumpsUsed = 0;
        } else {
          o.hit = true;
          if ((this.overchargeTimer > 0 || this.espressoTimer > 0) && o.destructible) {
            this.shatterObstacle(o, new THREE.Vector3(o.x, (o.yMin + o.yMax) * 0.5, 0), false);
          } else {
            this.handleStumble(true);
          }
        }
      }
    }

    // Collectibles (+ Cheddar Magnet smooth pull!)
    const pCenterY = this.playerY + pHeight * 0.52;
    for (const c of this.spawner.collectibles) {
      if (c.collected) continue;
      if (this.magnetTimer > 0 && (c.kind === 'cheese' || c.kind === 'golden_cheese')) {
        const dMag = Math.hypot(c.x - this.playerX, c.y - pCenterY);
        if (dMag < GAME_CONFIG.magnetRange && dMag > 0.1) {
          c.x += ((this.playerX - c.x) / dMag) * 18.0 * dt;
          c.baseY += ((pCenterY - c.baseY) / dMag) * 18.0 * dt;
          c.mesh.position.x = c.x;
        }
      }
      const dist = Math.hypot(c.x - this.playerX, c.y - pCenterY);
      if (dist <= c.radius + 0.55) {
        c.collected = true;
        this.spawner.group.remove(c.mesh);
        if (c.kind === 'cheese') {
          this.cheese++;
          this.progression.addCheese(1);
          this.energy = Math.min(GAME_CONFIG.maxEnergy, this.energy + GAME_CONFIG.cheeseEnergyGain);
          this.addComboPoints(GAME_CONFIG.cheeseScore);
          if (this.progression.recordEvent('cheese', 1)) this.audio.playMissionComplete();
          this.overchargeStreak++;
          if (this.overchargeStreak >= GAME_CONFIG.overchargeStreakTarget && this.overchargeTimer <= 0) {
            this.overchargeTimer = GAME_CONFIG.overchargeDuration;
            this.overchargeStreak = 0;
          }
          this.audio.playCheese(this.combo, false);
          this.vfx.spawnCheeseSparkle(new THREE.Vector3(c.x, c.y, 0), false);
        } else if (c.kind === 'golden_cheese') {
          this.cheese += 5;
          this.progression.addCheese(5);
          this.energy = Math.min(GAME_CONFIG.maxEnergy, this.energy + GAME_CONFIG.goldenEnergyGain);
          this.addComboPoints(GAME_CONFIG.goldenCheeseScore);
          if (this.progression.recordEvent('cheese', 5)) this.audio.playMissionComplete();
          this.overchargeTimer = Math.max(this.overchargeTimer, GAME_CONFIG.overchargeDuration);
          this.audio.playCheese(this.combo, true);
          this.vfx.spawnCheeseSparkle(new THREE.Vector3(c.x, c.y, 0), true);
        } else if (c.kind === 'toy_fish') {
          this.addComboPoints(GAME_CONFIG.fishScore);
          if (this.progression.recordEvent('fih', 1)) this.audio.playMissionComplete();
          this.catDistractTimer = GAME_CONFIG.catFishDistractTime;
          this.catDist = Math.min(GAME_CONFIG.catMaxDist, this.catDist + GAME_CONFIG.catFishPush);
          this.audio.playFishDecoy();
          this.vfx.spawnComicPopup(this.textures.fihBubble, new THREE.Vector3(c.x, c.y + 0.9, 0.5), 2.1, 1.2, 0.95);
        } else if (c.kind === 'cheese_magnet') {
          this.magnetTimer = GAME_CONFIG.magnetDuration;
          this.audio.playPowerup();
          if (this.progression.recordEvent('powerup', 1)) this.audio.playMissionComplete();
          this.vfx.spawnCheeseSparkle(new THREE.Vector3(c.x, c.y, 0), true);
        } else if (c.kind === 'espresso_shot') {
          this.espressoTimer = GAME_CONFIG.espressoDuration;
          this.audio.playPowerup();
          if (this.progression.recordEvent('powerup', 1)) this.audio.playMissionComplete();
          this.vfx.spawnCheeseSparkle(new THREE.Vector3(c.x, c.y, 0), true);
        }
      }
    }

    // Chasing cat & telegraphed tomato lob when close!
    if (this.catDistractTimer > 0) {
      this.catDistractTimer = Math.max(0, this.catDistractTimer - dt);
    } else {
      this.catDist = Math.min(GAME_CONFIG.catMaxDist, this.catDist + GAME_CONFIG.catRecoverPerSec * dt);
    }
    this.cat.root.position.set(this.playerX - this.catDist, 0, 0);
    if (!this.catPounceAnim) {
      if (this.catDist < GAME_CONFIG.catWarnDist) {
        this.cat.play('Lunge', 0.12, 1.28);
        this.catThrowTimer -= dt;
        if (this.catThrowTimer <= 0 && this.catDistractTimer <= 0) {
          this.catThrowTimer = GAME_CONFIG.catThrowCooldown;
          this.cat.triggerThrowAnim();
          this.audio.playCatThrow();
          this.spawner.spawnCatTomato(this.cat.root.position.x, this.playerX + curSpeed * 1.15);
        }
      } else {
        this.cat.play('Run', 0.12, this.catDistractTimer > 0 ? 0.68 : 1.05 + (curSpeed - GAME_CONFIG.startSpeed) * 0.04);
      }
    }

    this.world.update(this.playerX, this.elapsed, dt, this.zoneIndex);
    const targetEnv = this.zoneIndex === 3 ? 0.08 : 0.24;
    this.scene.environmentIntensity += (targetEnv - this.scene.environmentIntensity) * (1 - Math.exp(-3 * Math.min(dt, 0.1)));
    this.mouse.update(
      dt,
      this.elapsed,
      this.groundY,
      this.overchargeTimer > 0,
      this.invulnTimer,
      this.getChargeRatio(),
      zoneDef.brainLightInt,
      this.magnetTimer > 0,
      this.espressoTimer > 0
    );
    this.cat.update(dt, this.elapsed, this.catDistractTimer > 0, false);
    this.vfx.update(
      dt,
      this.elapsed,
      this.mouse.root.position,
      this.mouse.getLaserOrigin(this._tmpOrigin),
      this.overchargeTimer > 0,
      this.getChargeRatio()
    );

    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.45);
    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    const lerpK = 1 - Math.exp(-8.0 * Math.min(dt, 0.1));
    let targetPos: THREE.Vector3;
    let targetLook: THREE.Vector3;

    const isPortrait = this.camera.aspect < 0.85;
    if (this.mode === 'INSPECT') {
      targetPos = new THREE.Vector3(0.22, 1.16, 4.18);
      targetLook = new THREE.Vector3(0.0, 0.96, 0.0);
    } else if (this.mode === 'SHOP') {
      targetPos = new THREE.Vector3(1.25, 1.18, 4.45);
      targetLook = new THREE.Vector3(0.72, 0.94, 0.0);
    } else if (this.mode === 'TITLE') {
      targetPos = isPortrait
        ? new THREE.Vector3(this.playerX + 0.3, 2.85, 14.8)
        : new THREE.Vector3(this.playerX + 1.4, 2.75, 11.4);
      targetLook = isPortrait
        ? new THREE.Vector3(this.playerX - 0.1, 1.4, -0.3)
        : new THREE.Vector3(this.playerX - 0.1, 1.45, -0.3);
    } else if (isPortrait) {
      targetPos = new THREE.Vector3(this.playerX + 2.2, 3.05, 16.4);
      targetLook = new THREE.Vector3(this.playerX + 1.9, 1.48, -0.35);
    } else {
      // Wider readable camera: cat on left, MouseBrain center-left, ~20m sightline ahead!
      targetPos = new THREE.Vector3(this.playerX + 4.8, 3.0, 12.6);
      targetLook = new THREE.Vector3(this.playerX + 3.6, 1.50, -0.35);
    }

    this.camPos.lerp(targetPos, lerpK);
    this.camLook.lerp(targetLook, lerpK);

    const sx = (Math.random() - 0.5) * this.shakeAmp;
    const sy = (Math.random() - 0.5) * this.shakeAmp;
    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  private renderFrame(): void {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private emitHud(): void {
    const proxRaw = 1 - (this.catDist - GAME_CONFIG.catCatchDist) / (GAME_CONFIG.catMaxDist - GAME_CONFIG.catCatchDist);
    this.onHudUpdate({
      mode: this.mode,
      score: this.score,
      highScore: Math.max(this.highScore, this.score),
      distance: Math.floor(this.distance),
      cheese: this.cheese,
      bankedCheese: this.progression.getBankedCheese(),
      zapped: this.zapped,
      combo: this.combo,
      multiplier: Number(this.progression.getScoreMultiplier().toFixed(2)),
      energy: this.energy,
      maxEnergy: GAME_CONFIG.maxEnergy,
      chargeRatio: this.getChargeRatio(),
      overcharge: this.overchargeTimer > 0,
      overchargeRatio: this.overchargeTimer / GAME_CONFIG.overchargeDuration,
      magnetTime: this.magnetTimer,
      espressoTime: this.espressoTimer,
      catProximity: Math.max(0, Math.min(1, proxRaw)),
      catDistracted: this.catDistractTimer > 0,
      zoneName: KITCHEN_ZONES[this.zoneIndex].name,
      zoneIndex: this.zoneIndex,
      zoneToast: this.zoneToast,
      missionToast: this.progression.toastText,
      equippedHat: this.progression.getEquippedHat(),
      unlockedHats: this.progression.getUnlockedHats(),
      missions: this.progression.getMissionViews(),
      muted: this.audio.isMuted(),
      inspectAnim: this.inspectAnim,
    });
  }

  private readonly loop = (ts: number): void => {
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.stepSimulation(dt);
    this.renderFrame();

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.06) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private readonly onResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 54 : 38;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }
    if (this.impactPass) {
      this.impactPass.uniforms.uAspect.value = w / h;
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const code = e.code;
    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      e.preventDefault();
      this.triggerJump();
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      e.preventDefault();
      this.triggerSlide();
    } else if (code === 'KeyF' || code === 'KeyE' || code === 'KeyJ' || code === 'ShiftLeft' || code === 'ShiftRight') {
      e.preventDefault();
      this.startLaserHold();
    } else if (code === 'KeyP' || code === 'Escape') {
      if (this.mode === 'INSPECT' || this.mode === 'SHOP') this.exitToTitle();
      else this.togglePause();
    } else if (code === 'KeyM') {
      this.toggleMute();
    } else if (code === 'Enter' && (this.mode === 'TITLE' || this.mode === 'GAMEOVER')) {
      this.startRun();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    if (code === 'KeyF' || code === 'KeyE' || code === 'KeyJ' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.releaseLaserHold();
    }
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.mode === 'INSPECT' || this.mode === 'SHOP') {
      this.draggingInspect = true;
      this.lastDragX = e.clientX;
      return;
    }
    if (this.mode === 'PLAYING') {
      this.touchStartY = e.clientY;
      this.touchMoved = false;
      if (e.pointerType === 'mouse' && e.target === this.canvas) {
        this.startLaserHold();
      }
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if ((this.mode === 'INSPECT' || this.mode === 'SHOP') && this.draggingInspect) {
      const dx = e.clientX - this.lastDragX;
      this.lastDragX = e.clientX;
      this.inspectYaw += dx * 0.012;
      return;
    }
    if (this.mode === 'PLAYING' && e.buttons > 0 && !this.touchMoved && e.pointerType !== 'mouse') {
      const dy = e.clientY - this.touchStartY;
      if (Math.abs(dy) > 36) {
        this.touchMoved = true;
        if (dy < 0) this.triggerJump();
        else this.triggerSlide();
      }
    }
  };

  private readonly onPointerUp = (): void => {
    this.draggingInspect = false;
    if (this.laserHolding) this.releaseLaserHold();
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.onResize();
  }

  private registerTestHooks(): void {
    window.__THREE_GAME_TEST_HOOKS__ = {
      getState: () => {
        const proxRaw = 1 - (this.catDist - GAME_CONFIG.catCatchDist) / (GAME_CONFIG.catMaxDist - GAME_CONFIG.catCatchDist);
        return {
          mode: this.mode,
          score: this.score,
          highScore: Math.max(this.highScore, this.score),
          distance: Math.floor(this.distance),
          cheese: this.cheese,
          bankedCheese: this.progression.getBankedCheese(),
          zapped: this.zapped,
          combo: this.combo,
          multiplier: Number(this.progression.getScoreMultiplier().toFixed(2)),
          energy: this.energy,
          maxEnergy: GAME_CONFIG.maxEnergy,
          chargeRatio: this.getChargeRatio(),
          overcharge: this.overchargeTimer > 0,
          overchargeRatio: this.overchargeTimer / GAME_CONFIG.overchargeDuration,
          magnetTime: this.magnetTimer,
          espressoTime: this.espressoTimer,
          catProximity: Math.max(0, Math.min(1, proxRaw)),
          catDistracted: this.catDistractTimer > 0,
          zoneName: KITCHEN_ZONES[this.zoneIndex].name,
          zoneIndex: this.zoneIndex,
          zoneToast: this.zoneToast,
          missionToast: this.progression.toastText,
          equippedHat: this.progression.getEquippedHat(),
          unlockedHats: this.progression.getUnlockedHats(),
          missions: this.progression.getMissionViews(),
          muted: this.audio.isMuted(),
          inspectAnim: this.inspectAnim,
          playerX: this.playerX,
          playerY: this.playerY,
          speed: this.speed,
          loadedMouse: this.mouse.loaded,
          loadedCat: this.cat.loaded,
          mouseClips: this.mouse.getClipNames(),
          mouseMorphs: this.mouse.getMorphNames(),
          obstacleCount: this.spawner.obstacles.length,
          collectibleCount: this.spawner.collectibles.length,
          postProcessingActive: this.composer !== null,
        };
      },
      startRun: () => this.startRun(),
      inspectModel: () => this.enterInspect(),
      openShop: () => this.openShop(),
      equipHat: (id) => this.buyOrEquipHat(id),
      grantCheese: (n) => {
        this.progression.addCheese(n);
        this.emitHud();
      },
      setZone: (idx) => {
        this.forcedZone = idx % KITCHEN_ZONES.length;
        this.zoneIndex = this.forcedZone;
        this.world.snapZone(this.zoneIndex);
        this.scene.environmentIntensity = this.zoneIndex === 3 ? 0.08 : 0.24;
        this.zoneToast = KITCHEN_ZONES[this.zoneIndex].name;
        this.zoneToastTimer = 2.6;
        this.emitHud();
      },
      setInspectAnim: (n) => this.setInspectAnim(n),
      setInspectYaw: (yaw) => {
        this.draggingInspect = true;
        this.inspectYaw = yaw;
      },
      triggerJump: () => this.triggerJump(),
      triggerSlide: () => this.triggerSlide(),
      fireLaser: () => this.fireLaser(),
      fireMegaLaser: () => this.fireMegaLaser(),
      spawnTestObstacle: (kind, aheadOffset) => {
        this.spawner.spawnForced(kind, this.playerX + aheadOffset);
      },
      triggerGameOver: () => this.triggerGameOver(),
      advanceSim: (seconds) => {
        const steps = Math.max(1, Math.ceil(seconds / 0.016));
        const stepDt = seconds / steps;
        for (let i = 0; i < steps; i++) this.stepSimulation(stepDt);
        this.renderFrame();
        this.emitHud();
      },
      getRendererStats: () => ({
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
      }),
    };
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.audio.dispose();
    this.mouse.dispose();
    this.cat.dispose();
    this.envRT?.dispose();
    this.textures.disposeAll();
    this.renderer.dispose();
  }
}
