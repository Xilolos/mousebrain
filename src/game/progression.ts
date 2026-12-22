import { HAT_CATALOG, STORAGE_PROGRESSION_KEY, type HatId, type MissionView } from './config';

export type MissionEvent = 'zap' | 'mega' | 'cheese' | 'fih' | 'powerup' | 'distance';

interface MissionTemplate {
  id: string;
  event: MissionEvent;
  label: string;
  target: number;
  reward: number;
}

const MISSION_POOL: readonly MissionTemplate[] = [
  { id: 'zap_3', event: 'zap', label: 'Zap 3 obstacles', target: 3, reward: 20 },
  { id: 'cheese_12', event: 'cheese', label: 'Gather 12 cheese', target: 12, reward: 20 },
  { id: 'dist_120', event: 'distance', label: 'Run 120m', target: 120, reward: 20 },
  { id: 'fih_1', event: 'fih', label: 'Distract cat with fih', target: 1, reward: 25 },
  { id: 'mega_1', event: 'mega', label: 'Fire MEGA FAAHHH!', target: 1, reward: 25 },
  { id: 'pwr_1', event: 'powerup', label: 'Grab a power-up', target: 1, reward: 20 },
];

interface PersistedData {
  bankedCheese: number;
  unlockedHats: HatId[];
  equippedHat: HatId;
  completedCount: number;
  missionSeed: number;
}

interface ActiveMission extends MissionTemplate {
  progress: number;
  done: boolean;
}

export class ProgressionManager {
  private data: PersistedData;
  private active: ActiveMission[] = [];
  public toastText: string | null = null;
  public toastTimer = 0;

  constructor() {
    this.data = this.load();
    this.rollMissions();
  }

  private load(): PersistedData {
    try {
      const raw = localStorage.getItem(STORAGE_PROGRESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedData>;
        return {
          bankedCheese: typeof parsed.bankedCheese === 'number' ? parsed.bankedCheese : 0,
          unlockedHats: Array.isArray(parsed.unlockedHats) && parsed.unlockedHats.length ? parsed.unlockedHats : ['none'],
          equippedHat: parsed.equippedHat || 'none',
          completedCount: typeof parsed.completedCount === 'number' ? parsed.completedCount : 0,
          missionSeed: typeof parsed.missionSeed === 'number' ? parsed.missionSeed : 0,
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      bankedCheese: 0,
      unlockedHats: ['none'],
      equippedHat: 'none',
      completedCount: 0,
      missionSeed: 0,
    };
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_PROGRESSION_KEY, JSON.stringify(this.data));
    } catch {
      // ignore
    }
  }

  private rollMissions(): void {
    this.active = [];
    for (let i = 0; i < 3; i++) {
      const tpl = MISSION_POOL[(this.data.missionSeed + i * 2) % MISSION_POOL.length];
      this.active.push({ ...tpl, progress: 0, done: false });
    }
  }

  public startRunMissions(): void {
    for (const m of this.active) {
      if (m.done) {
        this.data.missionSeed = (this.data.missionSeed + 1) % MISSION_POOL.length;
      }
    }
    this.rollMissions();
    this.save();
  }

  public getBankedCheese(): number {
    return this.data.bankedCheese;
  }

  public getUnlockedHats(): HatId[] {
    return [...this.data.unlockedHats];
  }

  public getEquippedHat(): HatId {
    return this.data.equippedHat;
  }

  public getScoreMultiplier(): number {
    return 1 + Math.min(2.0, this.data.completedCount * 0.15);
  }

  public getMissionViews(): MissionView[] {
    return this.active.map((m) => ({
      id: m.id,
      label: m.label,
      progress: Math.min(m.target, Math.floor(m.progress)),
      target: m.target,
      reward: m.reward,
      done: m.done,
    }));
  }

  public addCheese(count: number): void {
    this.data.bankedCheese += Math.max(0, Math.floor(count));
    this.save();
  }

  public buyOrEquipHat(id: HatId): boolean {
    const def = HAT_CATALOG.find((h) => h.id === id);
    if (!def) return false;
    if (this.data.unlockedHats.includes(id)) {
      this.data.equippedHat = id;
      this.save();
      return true;
    }
    if (this.data.bankedCheese >= def.cost) {
      this.data.bankedCheese -= def.cost;
      this.data.unlockedHats.push(id);
      this.data.equippedHat = id;
      this.save();
      return true;
    }
    return false;
  }

  public recordEvent(event: MissionEvent, value = 1, isAbsolute = false): boolean {
    let completedAny = false;
    for (const m of this.active) {
      if (m.done || m.event !== event) continue;
      m.progress = isAbsolute ? Math.max(m.progress, value) : m.progress + value;
      if (m.progress >= m.target) {
        m.done = true;
        m.progress = m.target;
        this.data.bankedCheese += m.reward;
        this.data.completedCount++;
        this.toastText = `MISSION DONE! +${m.reward} 🧀 (${m.label})`;
        this.toastTimer = 2.8;
        completedAny = true;
        this.save();
      }
    }
    return completedAny;
  }

  public tick(dt: number): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastText = null;
      }
    }
  }
}
