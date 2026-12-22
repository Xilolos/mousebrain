export type GameMode = 'TITLE' | 'INSPECT' | 'SHOP' | 'PLAYING' | 'PAUSED' | 'GAMEOVER';

export type HatId = 'none' | 'chef_toque' | 'tinfoil_booster' | 'cheese_crown' | 'neon_brain';

export interface HatDef {
  id: HatId;
  name: string;
  cost: number;
  desc: string;
  badge: string;
}

export const HAT_CATALOG: readonly HatDef[] = [
  { id: 'none', name: 'Classic Brain', cost: 0, desc: 'Pure exposed MS Paint glory.', badge: '🧠' },
  { id: 'chef_toque', name: 'Chef Toque', cost: 15, desc: 'Crisp tall kitchen hat perched on the brain.', badge: '👨‍🍳' },
  { id: 'tinfoil_booster', name: 'Tin-Foil Booster', cost: 30, desc: 'Focuses psychic waves with a pink antenna!', badge: '📡' },
  { id: 'cheese_crown', name: 'Cheese Crown', cost: 60, desc: 'Royal golden Swiss wedges for true champs.', badge: '👑' },
  { id: 'neon_brain', name: 'Cyber Overclock', cost: 90, desc: 'Hyper-charged neon cyan/pink brain glow!', badge: '⚡' },
] as const;

export interface KitchenZone {
  id: 'morning' | 'stovetop' | 'sink' | 'midnight';
  name: string;
  bgHex: string;
  fogHex: string;
  veilHex: string;
  veilOpacity: number;
  hemiSky: string;
  hemiGround: string;
  hemiInt: number;
  sunColor: string;
  sunInt: number;
  brainLightInt: number;
}

export const KITCHEN_ZONES: readonly KitchenZone[] = [
  {
    id: 'morning',
    name: 'Morning Prep Counter',
    bgHex: '#9DCBE8',
    fogHex: '#DDD1BD',
    veilHex: '#E5DAC8',
    veilOpacity: 0.28,
    hemiSky: '#FFF9EC',
    hemiGround: '#9B7550',
    hemiInt: 0.66,
    sunColor: '#FFEED0',
    sunInt: 1.38,
    brainLightInt: 0.55,
  },
  {
    id: 'stovetop',
    name: 'Stovetop Sizzle Zone',
    bgHex: '#E4BD97',
    fogHex: '#D8B796',
    veilHex: '#E8C9AA',
    veilOpacity: 0.28,
    hemiSky: '#FFE8C7',
    hemiGround: '#945630',
    hemiInt: 0.62,
    sunColor: '#FFCA8A',
    sunInt: 1.48,
    brainLightInt: 0.85,
  },
  {
    id: 'sink',
    name: 'Dish-Sink Rapids',
    bgHex: '#8ECBD6',
    fogHex: '#B6D9E0',
    veilHex: '#C5E3E9',
    veilOpacity: 0.28,
    hemiSky: '#D6F5FF',
    hemiGround: '#4F7A88',
    hemiInt: 0.68,
    sunColor: '#E4F7FF',
    sunInt: 1.32,
    brainLightInt: 0.85,
  },
  {
    id: 'midnight',
    name: 'Midnight Fridge Raid',
    bgHex: '#121B32',
    fogHex: '#16203B',
    veilHex: '#1D2A4A',
    veilOpacity: 0.36,
    hemiSky: '#6C94E8',
    hemiGround: '#1B2235',
    hemiInt: 0.34,
    sunColor: '#98B8FA',
    sunInt: 0.48,
    brainLightInt: 5.5,
  },
] as const;

export const GAME_CONFIG = {
  // Endless runner track runs along +X on Y = 0, Z = 0
  laneZ: 0,
  // Manageable, readable pacing curve
  startSpeed: 7.4,
  maxSpeed: 14.5,
  speedRampPerSec: 0.11,
  espressoBoostSpeed: 3.4,
  zoneLengthMeters: 200,

  // Player jump / double-jump / apex hang-time / slide physics
  gravity: -34.0,
  apexGravityScale: 0.72,
  apexVelThreshold: 2.4,
  jumpVel: 13.4,
  doubleJumpVel: 12.2,
  catapultVel: 18.2,
  bubbleBounceVel: 15.6,
  fastFallVel: -22.0,
  coyoteTime: 0.12,
  jumpBufferTime: 0.14,
  slideDuration: 0.66,
  playerBaseHeight: 1.56,
  playerHalfWidth: 0.34,
  playerSlideHeight: 0.72,
  invulnAfterStumble: 1.65,

  // Brain laser, Hold-to-Charge MEGA FAAHHH!, & Overcharge
  maxEnergy: 100,
  laserCost: 26,
  megaLaserCost: 52,
  energyRegenPerSec: 15.0,
  cheeseEnergyGain: 22,
  goldenEnergyGain: 60,
  laserCooldown: 0.22,
  laserRange: 18.5,
  megaLaserRange: 23.0,
  chargeMinTime: 0.40,
  chargeMaxTime: 0.85,
  overchargeStreakTarget: 5,
  overchargeDuration: 5.5,

  // Power-ups
  magnetDuration: 8.5,
  magnetRange: 7.5,
  espressoDuration: 5.0,

  // Forgiving, readable chasing cat dynamics
  catMaxDist: 6.4,
  catStartDist: 4.6,
  catWarnDist: 2.9,
  catCatchDist: 1.0,
  catRecoverPerSec: 0.42,
  catStumblePush: 1.60,
  catMegaKnockback: 1.35,
  catFishPush: 3.1,
  catFishDistractTime: 3.6,
  catThrowCooldown: 6.5,

  // Clear depth separation layout
  chunkLength: 16,
  chunkCount: 7,
  counterMinZ: -3.55,
  counterMaxZ: 1.95,
  runnerLaneHalfZ: 0.74,
  bgWallZ: -3.45,
  depthVeilZ: -1.65,

  // Scoring
  distScorePerMeter: 5,
  cheeseScore: 50,
  goldenCheeseScore: 500,
  fishScore: 300,
  shatterScore: 150,
  megaShatterScore: 250,
  comboTimeout: 4.0,
} as const;

export interface MissionView {
  id: string;
  label: string;
  progress: number;
  target: number;
  reward: number;
  done: boolean;
}

export interface HudSnapshot {
  mode: GameMode;
  score: number;
  highScore: number;
  distance: number;
  cheese: number;
  bankedCheese: number;
  zapped: number;
  combo: number;
  multiplier: number;
  energy: number;
  maxEnergy: number;
  chargeRatio: number;
  overcharge: boolean;
  overchargeRatio: number;
  magnetTime: number;
  espressoTime: number;
  catProximity: number;
  catDistracted: boolean;
  zoneName: string;
  zoneIndex: number;
  zoneToast: string | null;
  missionToast: string | null;
  equippedHat: HatId;
  unlockedHats: HatId[];
  missions: MissionView[];
  muted: boolean;
  inspectAnim: string;
}

export class SeededRng {
  private s: number;
  constructor(seed = 1337) {
    this.s = seed >>> 0;
  }
  reset(seed = 1337): void {
    this.s = seed >>> 0;
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }
}

export const STORAGE_HIGH_SCORE_KEY = 'mousebrain_runner_high_score_v1';
export const STORAGE_MUTE_KEY = 'mousebrain_runner_muted_v1';
export const STORAGE_PROGRESSION_KEY = 'mousebrain_runner_progression_v1';
