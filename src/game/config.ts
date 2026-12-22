export type GameMode = 'TITLE' | 'INSPECT' | 'PLAYING' | 'PAUSED' | 'GAMEOVER';

export const GAME_CONFIG = {
  // Endless runner track runs along +X on Y = 0, Z = 0
  laneZ: 0,
  startSpeed: 10.2,
  maxSpeed: 21.5,
  speedRampPerSec: 0.22,

  // Player jump / double-jump / slide physics
  gravity: -38.0,
  jumpVel: 13.8,
  doubleJumpVel: 12.6,
  fastFallVel: -24.0,
  coyoteTime: 0.10,
  jumpBufferTime: 0.12,
  slideDuration: 0.62,
  playerBaseHeight: 1.55,
  playerHalfWidth: 0.34,
  playerSlideHeight: 0.72,
  invulnAfterStumble: 1.15,

  // Brain laser & Overcharge
  maxEnergy: 100,
  laserCost: 30,
  energyRegenPerSec: 12.5,
  cheeseEnergyGain: 20,
  goldenEnergyGain: 55,
  laserCooldown: 0.24,
  laserRange: 17.5,
  overchargeStreakTarget: 5,
  overchargeDuration: 5.5,

  // Chasing cat dynamics
  catMaxDist: 5.5,
  catStartDist: 3.9,
  catWarnDist: 2.35,
  catCatchDist: 0.90,
  catRecoverPerSec: 0.36,
  catStumblePush: 1.85,
  catFishPush: 2.95,
  catFishDistractTime: 3.2,

  // World chunk recycling
  chunkLength: 16,
  chunkCount: 7,
  counterMinZ: -2.4,
  counterMaxZ: 1.85,

  // Scoring
  distScorePerMeter: 5,
  cheeseScore: 50,
  goldenCheeseScore: 500,
  fishScore: 300,
  shatterScore: 150,
  comboTimeout: 3.6,
} as const;

export interface HudSnapshot {
  mode: GameMode;
  score: number;
  highScore: number;
  distance: number;
  cheese: number;
  zapped: number;
  combo: number;
  energy: number;
  maxEnergy: number;
  overcharge: boolean;
  overchargeRatio: number;
  catProximity: number; // 0 = safe/far, 1 = right on tail!
  catDistracted: boolean;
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
