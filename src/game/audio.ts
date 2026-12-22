/** Web Audio procedural cartoon SFX & cheerful upbeat kitchen-chase groove. */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private grooveTimer: number | null = null;
  private stepIdx = 0;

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
    if (this.grooveTimer !== null) return;
    this.grooveTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      this.playGrooveStep(this.stepIdx++);
    }, 155);
  }

  public stopGroove(): void {
    if (this.grooveTimer !== null) {
      clearInterval(this.grooveTimer);
      this.grooveTimer = null;
    }
  }

  private playGrooveStep(step: number): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Playful Tom-&-Jerry bouncy bass walking pattern
    const bassNotes = [130.81, 0, 164.81, 196.0, 220.0, 0, 196.0, 164.81, 146.83, 0, 174.61, 220.0, 196.0, 0, 164.81, 146.83];
    const freq = bassNotes[step % bassNotes.length];
    if (freq > 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.14);
    }
    // Crisp woodblock tick on offbeats
    if (step % 2 === 1) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(step % 4 === 3 ? 980 : 720, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.035);
      g.gain.setValueAtTime(0.035, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.045);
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
    const startF = doubleJump ? 390 : 250;
    const endF = doubleJump ? 820 : 540;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(endF, now + 0.14);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 0.17);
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

  /** Iconic psychic Brain Laser blast + playful formant "FAAHHH!" sweep! */
  public playLaser(overcharge = false): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;

    // 1. Zap carrier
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

    // 2. Comedic "FAAHHH" formant sweep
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
    vg.gain.setValueAtTime(0.14, now);
    vg.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    voice.connect(f1).connect(vg).connect(out);
    voice.start(now);
    voice.stop(now + 0.34);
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
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
    noise.connect(hp).connect(g).connect(out);
    noise.start(now);

    // High glass tinkle ping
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
    const base = 523.25 * Math.pow(1.06, Math.min(12, combo - 1));
    const notes = golden ? [base, base * 1.25, base * 1.5, base * 2] : [base, base * 1.25];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = golden ? 'triangle' : 'sine';
      const t = now + idx * (golden ? 0.055 : 0.045);
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(golden ? 0.22 : 0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + 0.19);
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
    // Angry cat chirp!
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
