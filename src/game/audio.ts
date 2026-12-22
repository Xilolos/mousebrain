/** Adaptive Web Audio procedural cartoon SFX & tempo-scaling kitchen-chase groove. */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private grooveActive = false;
  private grooveAccum = 0;
  private stepIdx = 0;
  private intensity = 0; // 0 = relaxed, 1 = intense cat chase!

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.02);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public startGroove(): void {
    this.grooveActive = true;
    this.grooveAccum = 0;
  }

  public stopGroove(): void {
    this.grooveActive = false;
  }

  public updateGroove(dt: number, catProximity: number, boosted: boolean): void {
    if (!this.grooveActive || this.muted || !this.ctx || this.ctx.state !== 'running') return;
    this.intensity = Math.max(catProximity, boosted ? 0.85 : 0);
    // Smooth adaptive tempo: 185ms relaxed -> 126ms frantic!
    const stepDur = 0.185 - this.intensity * 0.059;
    this.grooveAccum += dt;
    if (this.grooveAccum >= stepDur) {
      this.grooveAccum -= stepDur;
      this.playGrooveStep(this.stepIdx++);
    }
  }

  private playGrooveStep(step: number): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const bassNotes = [130.81, 0, 164.81, 196.0, 220.0, 0, 196.0, 164.81, 146.83, 0, 174.61, 220.0, 196.0, 0, 164.81, 146.83];
    const freq = bassNotes[step % bassNotes.length];
    if (freq > 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.085, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.13);
    }
    if (step % 2 === 1) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(step % 4 === 3 ? 980 : 720, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.032);
      g.gain.setValueAtTime(0.032, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.04);
    }
    // Adaptive high staccato chase melody layer when cat is close or boosted!
    if (this.intensity > 0.55 && step % 2 === 0) {
      const lead = [523.25, 659.25, 587.33, 783.99, 698.46, 659.25, 587.33, 493.88];
      const f = lead[(step >> 1) % lead.length];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.025 * this.intensity, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(lp).connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.08);
    }
  }

  public playJump(doubleJump = false): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = doubleJump ? 'sine' : 'triangle';
    const j = (Math.random() - 0.5) * 28;
    osc.frequency.setValueAtTime((doubleJump ? 390 : 250) + j, now);
    osc.frequency.exponentialRampToValueAtTime((doubleJump ? 820 : 540) + j, now + 0.14);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playCatapult(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.24);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  public playBubblePop(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(1250, now + 0.08);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
    osc.connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playSlide(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.22);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.22);
    filter.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(filter).connect(g).connect(out);
    noise.start(now);
  }

  public playChargeTick(ratio: number): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320 + ratio * 660, now);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playLaser(overcharge = false): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(overcharge ? 1180 : 920, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.28);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3400, now);
    lp.frequency.exponentialRampToValueAtTime(600, now + 0.28);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    osc.connect(lp).connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 0.31);

    // Comedic "FAAHHH" formant sweep
    const voice = ctx.createOscillator();
    const f1 = ctx.createBiquadFilter();
    const vg = ctx.createGain();
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(340, now);
    voice.frequency.linearRampToValueAtTime(460, now + 0.08);
    voice.frequency.exponentialRampToValueAtTime(220, now + 0.30);
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(780, now);
    f1.frequency.linearRampToValueAtTime(1180, now + 0.14);
    f1.Q.value = 3.2;
    vg.gain.setValueAtTime(0.15, now);
    vg.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    voice.connect(f1).connect(vg).connect(out);
    voice.start(now);
    voice.stop(now + 0.34);
  }

  public playMegaLaser(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    // Huge chordal psychic beam blast!
    [140, 280, 620, 1240].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.25, now + 0.52);
      g.gain.setValueAtTime(idx === 0 ? 0.24 : 0.13, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.56);
    });
  }

  public playShatter(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.20);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1800, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.30, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
    noise.connect(hp).connect(g).connect(out);
    noise.start(now);

    [2200, 2940, 3520].forEach((freq, i) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, now + i * 0.02);
      og.gain.setValueAtTime(0.08, now + i * 0.02);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.14 + i * 0.02);
      o.connect(og).connect(out);
      o.start(now + i * 0.02);
      o.stop(now + 0.16 + i * 0.02);
    });
  }

  public playCheese(combo = 1, golden = false): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const base = 523.25 * Math.pow(1.055, Math.min(12, combo - 1));
    const notes = golden ? [base, base * 1.25, base * 1.5, base * 2] : [base, base * 1.25];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = golden ? 'triangle' : 'sine';
      const t = now + idx * (golden ? 0.055 : 0.045);
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(golden ? 0.22 : 0.17, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  public playPowerup(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      const t = now + i * 0.055;
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.20, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.20);
    });
  }

  public playMissionComplete(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      const t = now + i * 0.07;
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.28);
    });
  }

  public playFishDecoy(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.18);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  public playCatThrow(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(840, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.18);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 0.20);
  }

  public playStumble(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.24);
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 0.26);

    const cat = ctx.createOscillator();
    const cg = ctx.createGain();
    cat.type = 'triangle';
    cat.frequency.setValueAtTime(760, now + 0.08);
    cat.frequency.exponentialRampToValueAtTime(480, now + 0.30);
    cg.gain.setValueAtTime(0.14, now + 0.08);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    cat.connect(cg).connect(out);
    cat.start(now + 0.08);
    cat.stop(now + 0.33);
  }

  public playGameOver(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    [392, 349.23, 311.13, 261.63].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + idx * 0.11;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(lp).connect(g).connect(out);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public dispose(): void {
    this.stopGroove();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
