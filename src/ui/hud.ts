import type { HudSnapshot } from '../game/config';

export interface HudCallbacks {
  onPlay: () => void;
  onInspect: () => void;
  onExitInspect: () => void;
  onInspectAnim: (name: string) => void;
  onPause: () => void;
  onMute: () => void;
  onJump: () => void;
  onSlide: () => void;
  onLaser: () => void;
}

export class GameHud {
  private readonly root: HTMLElement;
  private readonly cb: HudCallbacks;
  private lastMode: string | null = null;
  private lastInspectAnim = '';

  constructor(root: HTMLElement, cb: HudCallbacks) {
    this.root = root;
    this.cb = cb;
  }

  public render(snap: HudSnapshot): void {
    // Rebuild DOM cleanly only when mode changes; patch live numbers in-place during PLAYING!
    if (snap.mode !== this.lastMode || (snap.mode === 'INSPECT' && snap.inspectAnim !== this.lastInspectAnim)) {
      this.lastMode = snap.mode;
      this.lastInspectAnim = snap.inspectAnim;
      this.buildScreen(snap);
    }

    if (snap.mode === 'PLAYING' || snap.mode === 'PAUSED') {
      this.patchPlayingHud(snap);
    }
  }

  private buildScreen(snap: HudSnapshot): void {
    if (snap.mode === 'TITLE') {
      this.root.innerHTML = `
        <div class="title-screen">
          <div class="title-header">
            <h1 class="title-logo">MOUSEBRAIN</h1>
            <div class="title-sub">FAAHHH! KITCHEN RUN</div>
          </div>
          <div class="title-actions">
            <div class="title-btn-row">
              <button id="btn-play" class="comic-btn title-play-btn" type="button">PLAY</button>
              <button id="btn-inspect" class="comic-btn secondary" type="button">3D MODEL</button>
            </div>
            <div class="controls-strip" aria-label="Game controls">
              <span><span class="keycap">SPACE</span>/<span class="keycap">W</span> Jump ×2</span>
              <span><span class="keycap">S</span>/<span class="keycap">↓</span> Slide</span>
              <span><span class="keycap">F</span>/<span class="keycap">Click</span> Brain Laser</span>
              <span><span class="keycap">M</span> Sound</span>
            </div>
          </div>
        </div>
      `;
      this.root.querySelector('#btn-play')?.addEventListener('click', () => this.cb.onPlay());
      this.root.querySelector('#btn-inspect')?.addEventListener('click', () => this.cb.onInspect());
      return;
    }

    if (snap.mode === 'INSPECT') {
      const anims = ['Idle', 'Run', 'Jump', 'Slide', 'LaserFire', 'Stumble'];
      this.root.innerHTML = `
        <div class="inspect-ui">
          <div class="inspect-top">
            <div class="inspect-badge">MouseBrain 3D — Drag to Rotate</div>
            <div style="display:flex; gap:8px;">
              <button id="btn-inspect-play" class="comic-btn small" type="button">PLAY</button>
              <button id="btn-inspect-back" class="comic-btn small ghost" type="button">BACK</button>
            </div>
          </div>
          <div class="inspect-bar">
            ${anims
              .map(
                (a) =>
                  `<button class="comic-btn small ${a === snap.inspectAnim ? 'pink' : 'ghost'}" data-anim="${a}" type="button">${a}</button>`
              )
              .join('')}
          </div>
        </div>
      `;
      this.root.querySelector('#btn-inspect-play')?.addEventListener('click', () => this.cb.onPlay());
      this.root.querySelector('#btn-inspect-back')?.addEventListener('click', () => this.cb.onExitInspect());
      this.root.querySelectorAll('[data-anim]').forEach((el) => {
        el.addEventListener('click', () => {
          const anim = (el as HTMLElement).dataset.anim;
          if (anim) this.cb.onInspectAnim(anim);
        });
      });
      return;
    }

    if (snap.mode === 'GAMEOVER') {
      this.root.innerHTML = `
        <div class="modal-backdrop">
          <div class="comic-panel modal-card">
            <h2>CAUGHT!</h2>
            <p class="modal-sub">The kitchen cat got distracted by... wait, no fih left!</p>
            <div class="stats-grid">
              <div class="stat-tile"><div class="val">${snap.score.toLocaleString()}</div><div class="key">Score</div></div>
              <div class="stat-tile"><div class="val">${snap.highScore.toLocaleString()}</div><div class="key">Best</div></div>
              <div class="stat-tile"><div class="val">${snap.distance}m</div><div class="key">Distance</div></div>
              <div class="stat-tile"><div class="val">${snap.cheese} / ${snap.zapped}</div><div class="key">Cheese / Zapped</div></div>
            </div>
            <div class="modal-actions">
              <button id="btn-retry" class="comic-btn" type="button">RUN AGAIN</button>
              <button id="btn-go-inspect" class="comic-btn secondary small" type="button">3D MODEL</button>
            </div>
          </div>
        </div>
      `;
      this.root.querySelector('#btn-retry')?.addEventListener('click', () => this.cb.onPlay());
      this.root.querySelector('#btn-go-inspect')?.addEventListener('click', () => this.cb.onInspect());
      return;
    }

    // PLAYING or PAUSED
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-stats">
          <div class="hud-pill"><span class="lbl">Score</span><span id="hud-score">0</span></div>
          <div class="hud-pill"><span id="hud-dist">0m</span></div>
          <div class="hud-pill">🧀 <span id="hud-cheese">0</span></div>
          <div class="hud-pill combo" id="hud-combo" style="display:none;">×2</div>
        </div>
        <div class="hud-right-tools">
          <button id="btn-mute" class="icon-btn" type="button" aria-label="Toggle sound">${snap.muted ? '🔇' : '🔊'}</button>
          <button id="btn-pause" class="icon-btn" type="button" aria-label="Pause">${snap.mode === 'PAUSED' ? '▶' : '⏸'}</button>
        </div>
      </div>

      <div class="touch-controls">
        <div class="touch-left">
          <button id="touch-jump" class="touch-btn" type="button">JUMP</button>
          <button id="touch-slide" class="touch-btn" type="button">SLIDE</button>
        </div>
        <button id="touch-laser" class="touch-btn laser" type="button">ZAP!</button>
      </div>

      <div class="hud-bottom">
        <div class="meter-box" id="chase-box">
          <div class="meter-head">
            <span>Cat Chase</span>
            <span id="chase-label">SAFE</span>
          </div>
          <div class="chase-track">
            <div class="chase-danger-zone"></div>
            <span class="chase-icon" id="cat-marker" style="left:25%;">🐈</span>
            <span class="chase-icon mouse">🐭</span>
          </div>
        </div>

        <div class="meter-box">
          <div class="meter-head">
            <span id="brain-label">Brain Laser</span>
            <span id="brain-pct">100%</span>
          </div>
          <div class="meter-track">
            <div class="meter-fill brain" id="brain-fill" style="width:100%;"></div>
          </div>
        </div>
      </div>

      ${
        snap.mode === 'PAUSED'
          ? `
        <div class="modal-backdrop">
          <div class="comic-panel modal-card pause">
            <h2>PAUSED</h2>
            <p class="modal-sub">Take a breath — the cat is waiting.</p>
            <div class="modal-actions">
              <button id="btn-resume" class="comic-btn" type="button">RESUME</button>
              <button id="btn-restart" class="comic-btn secondary" type="button">RESTART</button>
            </div>
          </div>
        </div>`
          : ''
      }
    `;

    this.root.querySelector('#btn-mute')?.addEventListener('click', () => this.cb.onMute());
    this.root.querySelector('#btn-pause')?.addEventListener('click', () => this.cb.onPause());
    this.root.querySelector('#btn-resume')?.addEventListener('click', () => this.cb.onPause());
    this.root.querySelector('#btn-restart')?.addEventListener('click', () => this.cb.onPlay());
    this.root.querySelector('#touch-jump')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onJump();
    });
    this.root.querySelector('#touch-slide')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onSlide();
    });
    this.root.querySelector('#touch-laser')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onLaser();
    });
  }

  private patchPlayingHud(snap: HudSnapshot): void {
    const scoreEl = this.root.querySelector('#hud-score');
    if (scoreEl) scoreEl.textContent = snap.score.toLocaleString();
    const distEl = this.root.querySelector('#hud-dist');
    if (distEl) distEl.textContent = `${snap.distance}m`;
    const cheeseEl = this.root.querySelector('#hud-cheese');
    if (cheeseEl) cheeseEl.textContent = String(snap.cheese);

    const comboEl = this.root.querySelector('#hud-combo') as HTMLElement | null;
    if (comboEl) {
      comboEl.style.display = snap.combo > 1 ? 'inline-flex' : 'none';
      comboEl.textContent = `×${snap.combo}`;
    }

    const muteBtn = this.root.querySelector('#btn-mute');
    if (muteBtn) muteBtn.textContent = snap.muted ? '🔇' : '🔊';

    const brainFill = this.root.querySelector('#brain-fill') as HTMLElement | null;
    const brainLabel = this.root.querySelector('#brain-label');
    const brainPct = this.root.querySelector('#brain-pct');
    const pct = snap.overcharge ? Math.round(snap.overchargeRatio * 100) : Math.round((snap.energy / snap.maxEnergy) * 100);
    if (brainFill) {
      brainFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      brainFill.classList.toggle('overcharge', snap.overcharge);
    }
    if (brainLabel) brainLabel.textContent = snap.overcharge ? 'OVERCHARGE!' : 'Brain Laser';
    if (brainPct) brainPct.textContent = snap.overcharge ? 'FREE' : `${pct}%`;

    const catMarker = this.root.querySelector('#cat-marker') as HTMLElement | null;
    const chaseLabel = this.root.querySelector('#chase-label');
    const chaseBox = this.root.querySelector('#chase-box');
    const catPct = 10 + snap.catProximity * 72;
    if (catMarker) catMarker.style.left = `${catPct}%`;
    if (chaseLabel) {
      chaseLabel.textContent = snap.catDistracted ? 'FIH!' : snap.catProximity > 0.65 ? 'CLOSE!' : 'SAFE';
    }
    if (chaseBox) chaseBox.classList.toggle('alert', snap.catProximity > 0.68 && !snap.catDistracted);
  }
}
