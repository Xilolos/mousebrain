import * as THREE from 'three';
import { SoundEngine } from './audio';
import {
  GAME_CONFIG,
  STORAGE_HIGH_SCORE_KEY,
  STORAGE_MUTE_KEY,
  type GameMode,
  type HudSnapshot,
} from './config';
import { CatController, MouseController } from './entities';
import { KitchenWorld } from './kitchenWorld';
import { ObstacleSpawner, type ObstacleKind } from './obstacles';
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
    obstacleCount: number;
    collectibleCount: number;
  };
  startRun: () => void;
  inspectModel: () => void;
  setInspectAnim: (name: string) => void;
  setInspectYaw: (yaw: number) => void;
  triggerJump: () => void;
  triggerSlide: () => void;
  fireLaser: () => boolean;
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

  // Jump / Slide / Laser feel timers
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

  // Inspect 3D Mouse turntable state
  private inspectYaw = Math.PI * 0.12;
  private inspectAnim = 'Run';
  private draggingInspect = false;
  private lastDragX = 0;
  private touchStartY = 0;
  private touchStartX = 0;
  private touchMoved = false;

  // Camera smooth target vectors
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    this.onHudUpdate = onHudUpdate;

    // Load persisted high score & mute preference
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

    // WebGL Renderer with crisp shadows & filmic tone mapping
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 120);

    this.textures = createKitchenTextures();
    this.world = new KitchenWorld(this.scene, this.textures);
    this.mouse = new MouseController(this.scene, this.textures);
    this.cat = new CatController(this.scene, this.textures);
    this.spawner = new ObstacleSpawner(this.scene, this.textures);
    this.vfx = new VfxSystem(this.scene, this.textures);

    this.bindEvents();
    this.registerTestHooks();
    this.resetWorldObjects();
    this.updateCamera(1);

    // Load Blender-authored rigged GLBs asynchronously
    void Promise.all([
      this.mouse.load('/assets/models/mouse_brain.glb'),
      this.cat.load('/assets/models/kitchen_cat.glb'),
    ]).then(() => {
      this.emitHud();
    }).catch((err) => {
      console.error('Failed to load GLB models:', err);
    });

    this.emitHud();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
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

    this.mouse.root.position.set(0, 0, 0);
    this.mouse.modelContainer.rotation.y = Math.PI * 0.5;
    this.cat.root.position.set(-this.catDist, 0, 0);
    this.spawner.reset();
    this.vfx.clear();
  }

  public startRun(): void {
    this.audio.unlock();
    this.resetWorldObjects();
    this.mode = 'PLAYING';
    this.mouse.play('Run', 0.08, 1.25);
    this.cat.play('Run', 0.08, 1.25);
    this.audio.startGroove();
    this.emitHud();
  }

  public enterInspect(): void {
    this.audio.unlock();
    this.audio.stopGroove();
    this.mode = 'INSPECT';
    this.inspectYaw = -0.35;
    this.inspectAnim = 'Idle';
    this.mouse.root.position.set(0, 0, 0);
    this.mouse.play('Idle', 0.12, 1.0);
    this.cat.root.position.set(-6.0, 0, -0.6);
    this.spawner.reset();
    this.vfx.clear();
    this.emitHud();
  }

  public exitInspectToTitle(): void {
    this.mode = 'TITLE';
    this.mouse.modelContainer.rotation.y = Math.PI * 0.5;
    this.cat.root.position.set(-GAME_CONFIG.catStartDist, 0, 0);
    this.emitHud();
  }

  public setInspectAnim(name: string): void {
    this.inspectAnim = name;
    if (name === 'LaserFire') {
      this.mouse.triggerLaserPulse();
      const orig = this.mouse.getLaserOrigin();
      this.vfx.spawnBrainLaser(orig, new THREE.Vector3(orig.x + 6, orig.y + 0.1, orig.z), false, false);
    }
    this.mouse.play(name, 0.12, 1.0);
    this.emitHud();
  }

  public togglePause(): void {
    if (this.mode === 'PLAYING') {
      this.mode = 'PAUSED';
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
      // ignore storage errors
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
      // Fast-fall slam straight onto the counter!
      this.playerVy = Math.min(this.playerVy, GAME_CONFIG.fastFallVel);
    }
    this.slideTimer = GAME_CONFIG.slideDuration;
    this.mouse.play('Slide', 0.08, 1.0);
    this.audio.playSlide();
    this.vfx.spawnDustPuff(this.mouse.root.position, 5);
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

    this.mouse.triggerLaserPulse();
    this.mouse.play('LaserFire', 0.06, 1.2);
    this.audio.playLaser(isOver);
    this.shakeAmp = Math.max(this.shakeAmp, isOver ? 0.24 : 0.15);

    const origin = this.mouse.getLaserOrigin();
    let bestTarget = null;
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
      const targetPos = new THREE.Vector3(bestTarget.x, (bestTarget.yMin + bestTarget.yMax) * 0.52, 0);
      this.vfx.spawnBrainLaser(origin, targetPos, isOver, true);
      this.shatterObstacle(bestTarget, targetPos);
    } else {
      const endPos = new THREE.Vector3(origin.x + 12.5, origin.y - 0.18, 0);
      this.vfx.spawnBrainLaser(origin, endPos, isOver, false);
    }

    this.emitHud();
    return true;
  }

  private shatterObstacle(o: ReturnType<ObstacleSpawner['spawnForced']>, pos: THREE.Vector3): void {
    const color =
      o.kind === 'pickle_jars' ? '#7CE068' : o.kind === 'cheese_cloche' ? '#B8EEFF' : '#F2B42E';
    const sec = o.kind === 'pickle_jars' ? '#366E24' : o.kind === 'cheese_cloche' ? '#FFE055' : '#D94330';
    this.vfx.spawnShatterBurst(pos, color, 20, sec);
    this.audio.playShatter();
    this.hitstopTimer = 0.036;
    this.shakeAmp = Math.max(this.shakeAmp, 0.30);
    this.zapped++;
    this.addComboPoints(GAME_CONFIG.shatterScore);

    // Jackpot Golden Crown Cheese inside Cheese Cloche!
    if (o.kind === 'cheese_cloche') {
      this.spawner.spawnCollectible('golden_cheese', o.x + 0.15, 0.85);
      this.vfx.spawnCheeseSparkle(pos, true);
    }

    this.spawner.removeObstacle(o);
  }

  private addComboPoints(base: number): void {
    this.bonusScore += base * this.combo;
    this.combo = Math.min(8, this.combo + 1);
    this.comboTimer = GAME_CONFIG.comboTimeout;
  }

  private handleStumble(pushCat = true): void {
    if (this.invulnTimer > 0) return;
    this.invulnTimer = GAME_CONFIG.invulnAfterStumble;
    this.stumbleTimer = 0.42;
    this.combo = 1;
    this.comboTimer = 0;
    this.overchargeStreak = 0;
    this.audio.playStumble();
    this.shakeAmp = Math.max(this.shakeAmp, 0.36);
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
    this.catPounceAnim = true;
    this.catDist = 1.05;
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

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    if (this.mode === 'TITLE') {
      // Lively idle chase preview behind the title card!
      this.playerX += 5.2 * dt;
      this.mouse.root.position.set(this.playerX, 0, 0);
      this.mouse.modelContainer.rotation.y = Math.PI * 0.5;
      this.mouse.play('Run', 0.15, 1.0);
      this.cat.root.position.set(this.playerX - 3.65, 0, 0);
      this.cat.play('Run', 0.15, 1.05);
      this.world.update(this.playerX, this.elapsed);
      this.spawner.ensureAhead(this.playerX, 8);
      this.spawner.update(this.playerX, this.elapsed);
      this.mouse.update(dt, this.elapsed, 0, false, 0);
      this.cat.update(dt, this.elapsed, false, true);
      this.vfx.update(dt, this.elapsed, this.mouse.root.position, false);
      this.updateCamera(dt);
      return;
    }

    if (this.mode === 'INSPECT') {
      if (!this.draggingInspect) {
        this.inspectYaw += dt * 0.55;
      }
      this.mouse.root.position.set(0, 0, 0);
      this.mouse.modelContainer.rotation.y = Math.PI * 0.5 + this.inspectYaw;
      this.mouse.update(dt, this.elapsed, 0, this.inspectAnim === 'LaserFire', 0);
      this.world.update(0, this.elapsed);
      this.vfx.update(dt, this.elapsed, this.mouse.root.position, false);
      this.updateCamera(dt);
      return;
    }

    if (this.mode === 'PAUSED') {
      this.updateCamera(dt);
      return;
    }

    if (this.mode === 'GAMEOVER') {
      this.mouse.update(dt, this.elapsed, this.groundY, false, 0);
      this.cat.root.position.set(this.playerX - 1.15, 0, 0);
      this.cat.update(dt, this.elapsed, false, false);
      this.vfx.update(dt, this.elapsed, this.mouse.root.position, false);
      this.world.update(this.playerX, this.elapsed);
      this.updateCamera(dt);
      return;
    }

    // --- PLAYING ---
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.vfx.update(dt * 0.35, this.elapsed, this.mouse.root.position, this.overchargeTimer > 0);
      this.updateCamera(dt);
      return;
    }

    this.speed = Math.min(GAME_CONFIG.maxSpeed, this.speed + GAME_CONFIG.speedRampPerSec * dt);
    const dx = this.speed * dt;
    this.playerX += dx;
    this.distance += dx;
    this.score = Math.floor(this.distance * GAME_CONFIG.distScorePerMeter + this.bonusScore);

    // Energy & Overcharge timers
    if (this.overchargeTimer > 0) {
      this.overchargeTimer = Math.max(0, this.overchargeTimer - dt);
      this.energy = GAME_CONFIG.maxEnergy;
    } else {
      this.energy = Math.min(GAME_CONFIG.maxEnergy, this.energy + GAME_CONFIG.energyRegenPerSec * dt);
    }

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
      if (Math.abs(this.playerX - o.x) <= o.halfW + 0.18 && this.playerY >= o.yMax - 0.34) {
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

    // Buffered Jump & Double-Jump!
    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        this.playerVy = GAME_CONFIG.jumpVel;
        this.coyoteTimer = 0;
        this.jumpsUsed = 1;
        this.slideTimer = 0;
        this.jumpBufferTimer = 0;
        this.mouse.play('Jump', 0.06, 1.0);
        this.audio.playJump(false);
        this.vfx.spawnDustPuff(this.mouse.root.position, 5);
      } else if (this.jumpsUsed < 2) {
        this.playerVy = GAME_CONFIG.doubleJumpVel;
        this.jumpsUsed = 2;
        this.slideTimer = 0;
        this.jumpBufferTimer = 0;
        this.mouse.play('Jump', 0.06, 1.25);
        this.audio.playJump(true);
        this.vfx.spawnCheeseSparkle(this.mouse.root.position, false);
      }
    }

    // Vertical gravity integration
    const wasAir = this.playerY > this.groundY + 0.04;
    this.playerVy += GAME_CONFIG.gravity * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY <= this.groundY) {
      this.playerY = this.groundY;
      if (wasAir && this.playerVy < -5) {
        this.vfx.spawnDustPuff(new THREE.Vector3(this.playerX, this.groundY, 0), 6);
      }
      this.playerVy = 0;
    }

    this.mouse.root.position.set(this.playerX, this.playerY, 0);

    // Choose crisp character animation
    if (this.stumbleTimer > 0) {
      this.mouse.play('Stumble', 0.06, 1.2);
    } else if (this.laserPoseTimer > 0) {
      this.mouse.play('LaserFire', 0.06, 1.25);
    } else if (this.slideTimer > 0) {
      this.mouse.play('Slide', 0.08, 1.0);
    } else if (this.playerY > this.groundY + 0.08) {
      this.mouse.play('Jump', 0.08, 1.0);
    } else {
      this.mouse.play('Run', 0.08, 1.1 + (this.speed - GAME_CONFIG.startSpeed) * 0.045);
      this.stepDustAccum += dt;
      if (this.stepDustAccum > 0.16) {
        this.stepDustAccum = 0;
        this.vfx.spawnDustPuff(new THREE.Vector3(this.playerX - 0.25, this.groundY, 0), 1);
      }
    }

    // Update obstacles & collectibles
    this.spawner.ensureAhead(this.playerX, this.speed);
    this.spawner.update(this.playerX, this.elapsed);

    // Player collision AABB
    const pHalfW = GAME_CONFIG.playerHalfWidth;
    const pHeight = this.slideTimer > 0 ? GAME_CONFIG.playerSlideHeight : GAME_CONFIG.playerBaseHeight * 0.88;
    const pMinX = this.playerX - pHalfW;
    const pMaxX = this.playerX + pHalfW;
    const pMinY = this.playerY + 0.06;
    const pMaxY = this.playerY + pHeight;

    for (const o of this.spawner.obstacles) {
      if (o.destroyed || o.isPlatform || o.hit) continue;
      const overlapX = pMaxX > o.x - o.halfW && pMinX < o.x + o.halfW;
      const overlapY = pMaxY > o.yMin && pMinY < o.yMax;
      if (overlapX && overlapY) {
        o.hit = true;
        if (this.overchargeTimer > 0 && o.destructible) {
          // Overcharge rams right through destructible obstacles!
          this.shatterObstacle(o, new THREE.Vector3(o.x, (o.yMin + o.yMax) * 0.5, 0));
        } else {
          this.handleStumble(true);
        }
      }
    }

    // Collectible pickup check
    const pCenterY = this.playerY + pHeight * 0.52;
    for (const c of this.spawner.collectibles) {
      if (c.collected) continue;
      const dist = Math.hypot(c.x - this.playerX, c.y - pCenterY);
      if (dist <= c.radius + 0.52) {
        c.collected = true;
        this.spawner.group.remove(c.mesh);
        if (c.kind === 'cheese') {
          this.cheese++;
          this.energy = Math.min(GAME_CONFIG.maxEnergy, this.energy + GAME_CONFIG.cheeseEnergyGain);
          this.addComboPoints(GAME_CONFIG.cheeseScore);
          this.overchargeStreak++;
          if (this.overchargeStreak >= GAME_CONFIG.overchargeStreakTarget && this.overchargeTimer <= 0) {
            this.overchargeTimer = GAME_CONFIG.overchargeDuration;
            this.overchargeStreak = 0;
          }
          this.audio.playCheese(this.combo, false);
          this.vfx.spawnCheeseSparkle(new THREE.Vector3(c.x, c.y, 0), false);
        } else if (c.kind === 'golden_cheese') {
          this.cheese += 5;
          this.energy = Math.min(GAME_CONFIG.maxEnergy, this.energy + GAME_CONFIG.goldenEnergyGain);
          this.addComboPoints(GAME_CONFIG.goldenCheeseScore);
          this.overchargeTimer = Math.max(this.overchargeTimer, GAME_CONFIG.overchargeDuration);
          this.audio.playCheese(this.combo, true);
          this.vfx.spawnCheeseSparkle(new THREE.Vector3(c.x, c.y, 0), true);
        } else {
          // Rare "fih" decoy toy fish distracts the cat!
          this.addComboPoints(GAME_CONFIG.fishScore);
          this.catDistractTimer = GAME_CONFIG.catFishDistractTime;
          this.catDist = Math.min(GAME_CONFIG.catMaxDist, this.catDist + GAME_CONFIG.catFishPush);
          this.audio.playFishDecoy();
          this.vfx.spawnComicPopup(this.textures.fihBubble, new THREE.Vector3(c.x, c.y + 0.9, 0.5), 2.1, 1.2, 0.95);
        }
      }
    }

    // Update chasing cat!
    if (this.catDistractTimer > 0) {
      this.catDistractTimer = Math.max(0, this.catDistractTimer - dt);
    } else {
      this.catDist = Math.min(GAME_CONFIG.catMaxDist, this.catDist + GAME_CONFIG.catRecoverPerSec * dt);
    }
    this.cat.root.position.set(this.playerX - this.catDist, 0, 0);
    if (!this.catPounceAnim) {
      if (this.catDist < GAME_CONFIG.catWarnDist) {
        this.cat.play('Lunge', 0.12, 1.35);
      } else {
        this.cat.play('Run', 0.12, this.catDistractTimer > 0 ? 0.72 : 1.15 + (this.speed - GAME_CONFIG.startSpeed) * 0.04);
      }
    }

    this.world.update(this.playerX, this.elapsed);
    this.mouse.update(dt, this.elapsed, this.groundY, this.overchargeTimer > 0, this.invulnTimer);
    this.cat.update(dt, this.elapsed, this.catDistractTimer > 0, false);
    this.vfx.update(dt, this.elapsed, this.mouse.root.position, this.overchargeTimer > 0);

    // Decay subtle screenshake
    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.4);
    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    const lerpK = 1 - Math.exp(-8.5 * Math.min(dt, 0.1));
    let targetPos: THREE.Vector3;
    let targetLook: THREE.Vector3;

    if (this.mode === 'INSPECT') {
      targetPos = new THREE.Vector3(0.18, 0.96, 3.35);
      targetLook = new THREE.Vector3(0.0, 0.78, 0.0);
    } else if (this.mode === 'TITLE') {
      targetPos = new THREE.Vector3(this.playerX + 1.2, 2.55, 10.2);
      targetLook = new THREE.Vector3(this.playerX - 0.1, 1.45, -0.2);
    } else {
      targetPos = new THREE.Vector3(this.playerX + 4.0, 2.85, 11.4);
      targetLook = new THREE.Vector3(this.playerX + 3.0, 1.48, -0.35);
    }

    this.camPos.lerp(targetPos, lerpK);
    this.camLook.lerp(targetLook, lerpK);

    // Apply subtle impact camera shake
    const sx = (Math.random() - 0.5) * this.shakeAmp;
    const sy = (Math.random() - 0.5) * this.shakeAmp;
    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  private emitHud(): void {
    const proxRaw = 1 - (this.catDist - GAME_CONFIG.catCatchDist) / (GAME_CONFIG.catMaxDist - GAME_CONFIG.catCatchDist);
    this.onHudUpdate({
      mode: this.mode,
      score: this.score,
      highScore: Math.max(this.highScore, this.score),
      distance: Math.floor(this.distance),
      cheese: this.cheese,
      zapped: this.zapped,
      combo: this.combo,
      energy: this.energy,
      maxEnergy: GAME_CONFIG.maxEnergy,
      overcharge: this.overchargeTimer > 0,
      overchargeRatio: this.overchargeTimer / GAME_CONFIG.overchargeDuration,
      catProximity: Math.max(0, Math.min(1, proxRaw)),
      catDistracted: this.catDistractTimer > 0,
      muted: this.audio.isMuted(),
      inspectAnim: this.inspectAnim,
    });
  }

  private readonly loop = (ts: number): void => {
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);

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
    // Slightly widen FOV on narrow portrait viewports so mouse + cat + obstacle ahead stay readable!
    this.camera.fov = w < h ? 52 : 38;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      e.preventDefault();
      this.triggerJump();
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      e.preventDefault();
      this.triggerSlide();
    } else if (code === 'KeyF' || code === 'KeyE' || code === 'KeyJ' || code === 'ShiftLeft' || code === 'ShiftRight') {
      e.preventDefault();
      this.fireLaser();
    } else if (code === 'KeyP' || code === 'Escape') {
      if (this.mode === 'INSPECT') this.exitInspectToTitle();
      else this.togglePause();
    } else if (code === 'KeyM') {
      this.toggleMute();
    } else if (code === 'Enter' && (this.mode === 'TITLE' || this.mode === 'GAMEOVER')) {
      this.startRun();
    }
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.mode === 'INSPECT') {
      this.draggingInspect = true;
      this.lastDragX = e.clientX;
      return;
    }
    if (this.mode === 'PLAYING') {
      this.touchStartX = e.clientX;
      this.touchStartY = e.clientY;
      this.touchMoved = false;
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.mode === 'INSPECT' && this.draggingInspect) {
      const dx = e.clientX - this.lastDragX;
      this.lastDragX = e.clientX;
      this.inspectYaw += dx * 0.012;
      return;
    }
    if (this.mode === 'PLAYING' && e.buttons > 0 && !this.touchMoved) {
      const dy = e.clientY - this.touchStartY;
      if (Math.abs(dy) > 36) {
        this.touchMoved = true;
        if (dy < 0) this.triggerJump();
        else this.triggerSlide();
      }
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    this.draggingInspect = false;
    if (this.mode === 'PLAYING' && !this.touchMoved && e.target === this.canvas) {
      // Quick desktop click fires Brain Laser directly!
      if (e.pointerType === 'mouse' && Math.hypot(e.clientX - this.touchStartX, e.clientY - this.touchStartY) < 12) {
        this.fireLaser();
      }
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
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
          zapped: this.zapped,
          combo: this.combo,
          energy: this.energy,
          maxEnergy: GAME_CONFIG.maxEnergy,
          overcharge: this.overchargeTimer > 0,
          overchargeRatio: this.overchargeTimer / GAME_CONFIG.overchargeDuration,
          catProximity: Math.max(0, Math.min(1, proxRaw)),
          catDistracted: this.catDistractTimer > 0,
          muted: this.audio.isMuted(),
          inspectAnim: this.inspectAnim,
          playerX: this.playerX,
          playerY: this.playerY,
          speed: this.speed,
          loadedMouse: this.mouse.loaded,
          loadedCat: this.cat.loaded,
          mouseClips: this.mouse.getClipNames(),
          obstacleCount: this.spawner.obstacles.length,
          collectibleCount: this.spawner.collectibles.length,
        };
      },
      startRun: () => this.startRun(),
      inspectModel: () => this.enterInspect(),
      setInspectAnim: (n) => this.setInspectAnim(n),
      setInspectYaw: (yaw) => {
        this.draggingInspect = true;
        this.inspectYaw = yaw;
      },
      triggerJump: () => this.triggerJump(),
      triggerSlide: () => this.triggerSlide(),
      fireLaser: () => this.fireLaser(),
      spawnTestObstacle: (kind, aheadOffset) => {
        this.spawner.spawnForced(kind, this.playerX + aheadOffset);
      },
      triggerGameOver: () => this.triggerGameOver(),
      advanceSim: (seconds) => {
        const steps = Math.max(1, Math.ceil(seconds / 0.016));
        const stepDt = seconds / steps;
        for (let i = 0; i < steps; i++) this.stepSimulation(stepDt);
        this.renderer.render(this.scene, this.camera);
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
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.audio.dispose();
    this.mouse.dispose();
    this.cat.dispose();
    this.textures.disposeAll();
    this.renderer.dispose();
  }
}
