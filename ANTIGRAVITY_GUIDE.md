# Antigravity Handoff Guide — MouseBrain (`Xilolos/mousebrain`)

This guide lets **another instance of Antigravity on any machine** (Windows, macOS, or Linux) pick up this project immediately with zero lost context, rebuild both rigged 3D models from source, run the game, verify visual/functional QA, and extend features safely.

---

## 1. Project Summary & Reference Drawing Contract

**MouseBrain: FAAHHH!** is a playable **2.5D endless kitchen counter runner** built with **Three.js + Vite + TypeScript**, featuring two rigged **Blender 4.5.9 LTS** glTF models (`mouse_brain.glb` and `kitchen_cat.glb`), procedural Web Audio SFX/groove, custom GLSL Brain Laser VFX, mobile touch controls, and an interactive **3D MODEL** turntable inspector.

### Faithful Character Contract (`assets/blender/CH_MouseBrain/ref/original_photo.jpg`)
When modifying or regenerating `CH_MouseBrain`, preserve every signature element from the user's MS Paint drawing:
- **Giant exposed bubblegum-pink brain** (`#F39BB9`) — elongated double-humped silhouette overhanging the back of the skull, organic wavy gyri/sulci folds (NOT a grid!), glowing neon-pink emissive channels (`#FF3BA7`). **NO traditional mouse ears** — the exposed brain IS the crown silhouette.
- **Cool medium-grey skull** (`#A3A8B0`) with **branching dark strained veins** radiating down across both temples/cheeks beneath the brain edge.
- **Long sleek upturned pointed snout** ending in a **glossy dark charcoal/black oval button nose** (`#1F2229`).
- **Narrow horizontal white oval cartoon eyes** with dark ink rims and forward-looking pupils (NO heavy angry block eyebrows).
- **Wide smug open grin** curving back into the cheek (recessed — NO protruding duck lips) with a **single prominent white rectangular buck tooth** hanging straight down from the upper front lip.
- **Cerulean blue collared shirt** (`#1CA2F3`) with sharp upturned collar, **cerulean blue sleeves**, and a **sketchy black-on-white ruffled throat frill/cravat** tucked inside the front V opening.
- **Golden-mustard pear-shaped vest / waistcoat** (`#EAA90D`), slightly hunched back and forward-sloping belly, with **4 small dark round buttons** along the front edge.
- **Inferred running lower body** (explicitly requested by user: *"give the mouse legs ofcourse"*): dark charcoal shorts (`#1F2330`), **sculpted cartoon grey legs** (rounded thighs, slightly bent knees, slender ankles), **3 distinct sculpted toes** per pinkish-grey foot flat on `Y = 0`, and a smooth tapering pinkish-grey tail anchored inside the shorts.
- **Comic meme callbacks from the drawing**:
  - **`FAAHHH!`** hand-drawn starburst popup triggered every time the Brain Laser fires.
  - **`fih` + hand-drawn fish (`><o>`)** thought bubble floating above the chasing cat on the title screen and whenever distracted by a decoy toy fish pickup.

### Reference Matte & Silhouette Gate
- `assets/blender/CH_MouseBrain/ref/original_photo.jpg` — original uploaded Paint monitor photo.
- `assets/blender/CH_MouseBrain/ref/mouse_profile_raw.png` — tightly cropped right-facing profile.
- `assets/blender/CH_MouseBrain/ref/mouse_profile_matte.png` — flood-filled RGBA silhouette matte (internal white eye/tooth/frill preserved).
- `assets/blender/CH_MouseBrain/asset-brief.md` — Phase 0 brief with proportions, parts, materials, articulation, and inferred lower body notes.

---

## 2. Skills & Plugins

### Already Bundled in This Repo (`.agents/skills/` — 19 skills)
Antigravity automatically discovers workspace skills under `.agents/skills/`:
- **Blender 3D** (`majidmanzarpour/blender-game-skills` + `arjun988/blender-skills`):
  - `blender-image-to-3d`
  - `cartoon-style`
  - `rigging`
  - `stylized-style`
- **Three.js Game Suite** (`majidmanzarpour/threejs-game-skills`):
  - `threejs-game-director` (entrypoint / router)
  - `threejs-gameplay-systems`
  - `threejs-aaa-graphics-builder`
  - `threejs-aaa-vfx-builder`
  - `threejs-game-ui-designer`
  - `threejs-debug-profiler`
  - `threejs-qa-release`
  - `threejs-3d-generator`
  - `threejs-image-generator`
  - `threejs-audio-generator`
- **Three.js Best Practices** (`emalorenzo/three-agent-skills`):
  - `three-best-practices`
- **Game Dev Craft** (`gamedev-skills/awesome-gamedev-agent-skills`):
  - `game-feel`
  - `audio-design`
  - `level-design`
  - `shader-programming`

Optional: to mirror these skills globally on a new machine:
```bash
# macOS / Linux
mkdir -p ~/.gemini/config/skills && cp -R .agents/skills/* ~/.gemini/config/skills/

# Windows PowerShell
New-Item -ItemType Directory -Force "$HOME\.gemini\config\skills" | Out-Null
Copy-Item -Recurse -Force .agents\skills\* "$HOME\.gemini\config\skills\"
```

### API Keys & Optional Plugins
- **None required!** Everything runs 100% locally using Blender 4.5 + Pillow/Canvas procedural textures + Web Audio API.
- If you want to check optional external generation keys (`TRIPO_API_KEY`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`), run:
  ```bash
  bash .agents/skills/threejs-game-director/scripts/probe_asset_credentials.sh
  ```
- Optional Antigravity catalog plugins (`tripo-3d`, `meshy`) exist for cloud image-to-3D generation, but are not needed for this Blender-driven pipeline.

---

## 3. Environment Setup (Windows / macOS / Linux)

### Required to Run & Edit the Game
- **Node.js 22+** and `npm`
- Install packages and verify build:
  ```bash
  npm install
  npx tsc --noEmit
  npm run build
  ```

### Required to Rebuild / Re-export 3D Models from Blender Source
- **Blender 4.2+ (tested on Blender 4.5.9 LTS)** — set `BLENDER_BIN` if not on `PATH`:
  - **Linux**: download `blender-4.5.9-linux-x64.tar.xz` from `https://download.blender.org/release/Blender4.5/`, extract, and symlink `blender` onto `PATH`.
  - **macOS**: install Blender 4.5 LTS (`brew install --cask blender` or DMG; binary at `/Applications/Blender.app/Contents/MacOS/Blender`).
  - **Windows**: install Blender 4.5 LTS (`winget install BlenderFoundation.Blender` or MSI; binary typically at `C:\Program Files\Blender Foundation\Blender 4.5\blender.exe`).
- **Python 3.10+ with Pillow** (for procedural textures & silhouette compare sheets):
  ```bash
  python3 -m pip install pillow
  ```

### Required for Headless Browser QA (`scripts/verify_game.mjs`)
`scripts/verify_game.mjs` checks `CHROME_PATH`, then `/usr/bin/google-chrome`, and otherwise uses Playwright's bundled Chromium:
```bash
npx playwright install chromium
```

---

## 4. Repository Map

```text
mousebrain/
├── .agents/skills/                  # 19 bundled Antigravity skills
├── AGENTS.md                        # Short auto-discovered rules for Antigravity
├── ANTIGRAVITY_GUIDE.md             # This full cross-machine handoff guide
├── README.md                        # Human quickstart & controls
├── index.html                       # Entry HTML + inline SVG MouseBrain favicon
├── package.json                     # Vite 8, Three.js 0.184, TS 6, Playwright
├── vite.config.ts                   # Dev server on port 5173 (host 0.0.0.0)
├── public/assets/models/
│   ├── mouse_brain.glb              # 831 KB WebP, 32 meshes, 6 clips, 3 shape keys
│   └── kitchen_cat.glb              # ~502 KB, 39 meshes, 3 clips
├── assets/blender/
│   ├── CH_MouseBrain/
│   │   ├── asset-brief.md
│   │   ├── CH_MouseBrain_master.blend
│   │   ├── ref/                     # original_photo.jpg, cropped raw & RGBA matte
│   │   ├── scripts/prep_reference.py
│   │   ├── build/00_textures.py     # Smooth Pillow textures (brain_bump.png saved as RGB!)
│   │   ├── build/01_build_mouse.py  # Sculpt, UV, rig (20 bones), 6 actions, 3 morphs, WebP GLB
│   │   ├── textures/
│   │   └── review/                  # Cycles renders & compare_profile*.png sheets
│   └── CH_KitchenCat/
│       ├── CH_KitchenCat_master.blend
│       ├── build/00_textures.py     # Ginger tabby stripes texture
│       ├── build/01_build_cat.py    # Subsurf body/legs/tail, fierce brows, 3 actions, GLB export
│       ├── textures/
│       └── review/
├── scripts/
│   ├── verify_game.mjs              # Cross-platform Playwright QA + 8 screenshots
│   └── inspect-threejs-canvas.mjs   # Canvas pixel & render budget inspector
└── src/
    ├── main.ts                      # App wiring
    ├── styles.css                   # Sunlit cartoon-kitchen CSS + Wardrobe + responsive mobile UI
    ├── ui/hud.ts                    # Title, 3D Inspect, Wardrobe Hats Shop, Micro-Missions, HUD, Pause, Game Over
    └── game/
        ├── config.ts                # Pacing, fg/bg Z zones, 4 KITCHEN_ZONES, HAT_CATALOG, HudSnapshot
        ├── progression.ts           # Persistent banked cheese, hat unlocks/equip, 3 rotating micro-missions
        ├── audio.ts                 # Adaptive tempo-scaling Web Audio groove + SFX
        ├── ImpactPostPass.ts        # Bundled optical shockwave + chromatic fringe pass
        ├── textures.ts              # CanvasTextures (runner lane, muted tiles, cereal, cheese, FAAHHH!, MEGA, fih)
        ├── kitchenWorld.ts          # Chunk-recycled kitchen, depthVeil, InstancedMesh cabinets, 4-zone lerp
        ├── entities.ts              # MouseController (morphs, squash, 3D hats, power-up auras) & CatController
        ├── obstacles.ts             # Traps, toasters, milk, racks, jars, boxes, cloche, pin, catapult, flame, steam, bubble, tomato, power-ups
        ├── vfx.ts                   # Muzzle-glued GLSL Brain Laser, charge orb, MEGA FAAHHH! beam, shatter debris
        └── game.ts                  # Main loop, RoomEnvironment IBL, Bloom+ImpactPass composer, camera rig, input, test hooks
```

---

## 5. Reproducible Blender 3D Pipeline

### Rebuild Textures, Models & GLBs
```bash
BLENDER="${BLENDER_BIN:-blender}"

# 1. Rebuild CH_MouseBrain (mouse_brain.glb)
python3 assets/blender/CH_MouseBrain/build/00_textures.py
"$BLENDER" --background --python assets/blender/CH_MouseBrain/build/01_build_mouse.py

# 2. Rebuild CH_KitchenCat (kitchen_cat.glb)
python3 assets/blender/CH_KitchenCat/build/00_textures.py
"$BLENDER" --background --python assets/blender/CH_KitchenCat/build/01_build_cat.py
```

### Render Cycles Previews & Measure Silhouette IoU
On headless Linux without a GPU, always pass `--engine cycles` to `review_render.py` (Workbench requires a display server).
```bash
SKILL=".agents/skills/blender-image-to-3d/scripts"
BLENDER="${BLENDER_BIN:-blender}"

# Render MouseBrain profile, 3/4, and posed Run/LaserFire views
"$BLENDER" --background --python "$SKILL/review_render.py" -- \
  --blend assets/blender/CH_MouseBrain/CH_MouseBrain_master.blend \
  --out assets/blender/CH_MouseBrain/review/latest \
  --collections LOW --views left,threequarter --mode material --engine cycles --samples 16 --res 512

# Render upper body only for exact silhouette comparison vs waist-up reference matte
UPPER="Mesh_Brain,Mesh_Head,Mesh_LowerJaw,Mesh_Nose,Mesh_Eye_L,Mesh_Eye_R,Mesh_EyeRim_L,Mesh_EyeRim_R,Mesh_Pupil_L,Mesh_Pupil_R,Mesh_Brow_L,Mesh_Brow_R,Mesh_MouthCavity,Mesh_BuckTooth,Mesh_ToothLine,Mesh_Collar,Mesh_ChestFrill,Mesh_Vest,Mesh_Button_0,Mesh_Button_1,Mesh_Button_2,Mesh_Button_3,Mesh_Arm_L,Mesh_Arm_R"
"$BLENDER" --background --python "$SKILL/review_render.py" -- \
  --blend assets/blender/CH_MouseBrain/CH_MouseBrain_master.blend \
  --out assets/blender/CH_MouseBrain/review/latest_upper --only "$UPPER" \
  --views left --mode material --engine cycles --samples 16 --res 512

python3 "$SKILL/compose_review.py" \
  --ref assets/blender/CH_MouseBrain/ref/mouse_profile_matte.png \
  --render assets/blender/CH_MouseBrain/review/latest_upper/material_left.png \
  --out assets/blender/CH_MouseBrain/review/compare_latest.png --measure --gameplay-px 128
```

### Critical Blender 4.5 & Axis Invariants
- **Blender orientation**: `Z`-up, characters face **`-Y`**.
  - In `review_render.py`, `--views left` (camera at `-X` looking toward `+X`) renders the **right-facing profile** matching the MS Paint drawing.
  - On glTF export (`export_yup=True`), Blender `-Y` becomes Three.js **`+Z`**.
  - In `src/game/entities.ts`, rotating `modelContainer.rotation.y = Math.PI * 0.5` points the character along **`+X`** (running left-to-right), showing the right-facing profile to the `+Z` camera.
- **Animation pitch sign**: For a `-Y`-facing rig in Blender, **negative `rx_deg` tilts the head UP** (used in `LaserFire` `"FAAHHH!"`), and **positive `rx_deg` tilts DOWN/FORWARD** (used in `Run` torso lean).
- **Blender 4.5 API**: Do **NOT** use removed `mesh.use_auto_smooth`. Use Principled BSDF socket names `'Base Color'`, `'Roughness'`, `'Specular IOR Level'`, `'Emission Color'`, `'Emission Strength'`.
- **WebP export grayscale rule**: Blender 4.5 glTF export with `export_image_format="WEBP"` fails with `WebP: Unsupported bytes per pixel: 1` on grayscale (`L`) images. Always convert bump/roughness images (e.g. `brain_bump.png`) to `RGB` in `00_textures.py` so `mouse_brain.glb` stays compact (~831 KB) with zero warnings.
- **Shape keys (morph targets)**: Export with `export_morph=True` and `export_morph_normal=True`. `CH_MouseBrain` exports 3 morphs driven live in `MouseController.update()`: `Mouth_FAAHHH` (`Mesh_LowerJaw`, `Mesh_MouthCavity`), `Brain_Overload` (`Mesh_Brain`), and `Eyes_Strain` (`Mesh_Eye_*`, `Mesh_EyeRim_*`).
- **Actions export**: Keep every action pushed onto a muted NLA track with `use_fake_user = True` and export with `export_animation_mode="ACTIONS"` so all 6 mouse clips (`Idle`, `Run`, `Jump`, `Slide`, `LaserFire`, `Stumble`) and all 3 cat clips (`Run`, `Lunge`, `Pounce`) arrive in Three.js.
- **Subsurf ordering**: Always apply `SUBSURF` modifiers **before** binding vertex groups/armature so weights stay clean and normalized.

---

## 6. Running, Building & Testing the Game

### Dev Server & Production Build
```bash
npm run dev          # Starts Vite at http://localhost:5173 (host 0.0.0.0)
npx tsc --noEmit     # Strict TS check (noUnusedLocals, noUnusedParameters)
npm run build        # Outputs production bundle to dist/
```

### Automated Playwright Visual & Functional QA
Start `npm run dev` in one terminal, then run:
```bash
node scripts/verify_game.mjs
```
On Windows/macOS/Linux with a custom Chrome binary, pass `CHROME_PATH=/path/to/chrome node scripts/verify_game.mjs`.
This script checks `0` console/page errors, verifies both GLBs, all 6 mouse animation clips, all 3 shape keys, `postProcessingActive: true`, tests gameplay progression (running, zapping, MEGA laser, zone switching, Wardrobe shop, game over, restart), and writes 8 screenshots to `artifacts/qa/` (gitignored):
1. `01_title_desktop.png` (1280×720) — title screen, missions strip, fg/bg depth separation
2. `02_inspect_mouse_closeup.png` (1280×720) — 3D model turntable with Chef Toque hat
3. `03_playing_running.png` (1280×720) — active chase pacing, cat-mouse-obstacle spacing
4. `04_mega_laser_firing.png` (1280×720) — piercing `MEGA FAAHHH!` beam, shockwave, starburst decal
5. `05_zone_midnight.png` (1280×720) — Midnight Fridge Raid zone lit by pink brain PointLight
6. `06_shop_modal.png` (1280×720) — Wardrobe Hats Shop with Cheese Crown live preview
7. `07_gameover.png` (1280×720) — Game Over card + verified restart check
8. `08_mobile_playing.png` (390×844) — portrait mobile touch UI & framing

### Deterministic Test Hooks (`window.__THREE_GAME_TEST_HOOKS__`)
Defined in `src/game/game.ts`:
- `getState()` — returns full `HudSnapshot` + `playerX`, `playerY`, `speed`, `loadedMouse`, `loadedCat`, `mouseClips`, `mouseMorphs`, `obstacleCount`, `collectibleCount`, `postProcessingActive`.
- `startRun()` / `inspectModel()` / `openShop()` / `equipHat(id)` / `grantCheese(n)` / `setZone(idx)`
- `setInspectAnim(name)` / `setInspectYaw(yaw)`
- `triggerJump()` / `triggerSlide()` / `fireLaser()` / `fireMegaLaser()`
- `spawnTestObstacle(kind, aheadOffset)` — `kind`: `'mousetrap' | 'toaster' | 'milk_puddle' | 'utensil_rack' | 'pickle_jars' | 'cereal_box' | 'cheese_cloche' | 'cookbook_platform' | 'rolling_pin' | 'catapult_board' | 'gas_flame' | 'steam_updraft' | 'soap_bubble' | 'cat_tomato'`
- `triggerGameOver()` / `advanceSim(seconds)` / `getRendererStats()`

---

## 7. Already-Solved Pitfalls (Do Not Reintroduce!)

1. **Laser origin bone offset & tracking**: Blender's `socket_brain_laser` bone `matrix_parent_inverse` exported slightly behind the mouse; `MouseController.getLaserOrigin()` computes the front-upper brain crown reliably from `root.position` (`px + 0.16, py + 1.38 * squashY, pz + 0.02`), and `VfxSystem.update()` aligns active beams every frame so they stay glued while sprinting.
2. **Laser impact ring orientation**: `TorusGeometry` rotated by `rotation.x = Math.PI * 0.5` inside the `+X`-aligned beam group appeared edge-on as a vertical white column. Both impact and muzzle rings now invert the beam quaternion (`quaternion.copy(quat).invert()`) so they face the camera cleanly.
3. **Selective bloom & exposure washout**: `UnrealBloomPass` with low threshold (`~1.08`) + high exposure (`1.05`) + `AdditiveBlending` laser sheaths blew out white marble, hats, and cat muzzles into milky fog. Keep `toneMappingExposure = 0.86`, `UnrealBloomPass` at `(strength: 0.22, radius: 0.26, threshold: 1.48)`, `RoomEnvironment` `environmentIntensity` at `0.24` (daytime) / `0.08` (midnight), and use `NormalBlending` on the outer plasma cylinder so magenta/cyan stays vivid while only the HDR core/helix blooms.
4. **Optical shockwave chromatic smearing**: Keep `ImpactPostPass` `uChroma` conservative (`impactDecay * 0.12` during decay, `strength * 0.16` on trigger) so the `MEGA FAAHHH!` starburst text and ink outlines stay sharp.
5. **Figure-ground separation**: Keep the active runner lane inside `Z ∈ [-0.74, +0.74]` with crisp trim edges and dark contact shadows, put a seamless atmospheric `depthVeil` plane at `Z = -1.65` (`renderOrder = -1`), and recess muted background appliances to `Z ∈ [-2.85, -2.66]` with no `castShadow`.
6. **Non-vanishing invulnerability feedback**: Never toggle `modelContainer.visible = false` during `invulnTimer` (causes players and QA screenshots to lose sight of the hero). Keep it always visible and pulse the brain emissive / `PointLight` shimmer instead.
7. **Portrait mobile framing**: Check `const isPortrait = this.camera.aspect < 0.85` in `updateCamera()` so narrow screens (`390×844`) pull back (`z = 16.4`) and keep MouseBrain (including tail) comfortably framed with clear obstacle sightline ahead.
8. **WebP grayscale export error**: `export_image_format="WEBP"` throws `Unsupported bytes per pixel: 1` on `L`-mode PNGs; save `brain_bump.png` as `RGB`.
9. **Playwright SwiftShader contention**: In `scripts/verify_game.mjs`, always `await context.close()` on the desktop context before opening `mobileCtx` so two WebGL post-processing composers don't compete on CPU SwiftShader and time out.
10. **Chest frill UV bug**: `build_sphere` creates unit spheres (`[-1, 1]`) before scaling; always pass `(-1.0, 1.0, -1.0, 1.0)` when side-projecting unit spheres like `Mesh_ChestFrill`.
11. **Fridge/cabinet overlap**: In chunk variant 1 (`src/game/kitchenWorld.ts`), the retro mint fridge sits at `x = 2.0`, so the first upper cabinet must stay at `x = 6.2` (not `3.2`).
12. **Favicon 404**: `index.html` uses an inline data-URI SVG favicon so browsers produce **0** console errors.
13. **Mobile HUD spacing**: `.meter-head` needs `gap: 10px` and `white-space: nowrap` so `BRAIN LASER` and `100%` never collide at `390px` width.

---

## 8. Suggested Next Steps for Extensions
- **Static hosting / deploy**: Configured for GitHub Pages (`https://xilolos.github.io/mousebrain/`) via `base: './'` in `vite.config.ts`, `import.meta.env.BASE_URL` asset loading, and `.github/workflows/deploy-pages.yml`.
- **Recorded audio upgrade**: Drop real recorded `"FAAHHH!"` voice clip or kitchen ambience into `public/assets/audio/` and load them via Web Audio buffer in `src/game/audio.ts`.
- **Achievements & daily seed leaderboard**: Persist daily seeded runs (`SeededRng`) with personal bests per Kitchen Zone and shareable run codes.
- **Extra hats & brain trails**: Add particle ribbon trails unlocked alongside future Wardrobe hats.
