# MouseBrain: FAAHHH!

A playful **2.5D endless kitchen counter runner** built with **Three.js + Vite + TypeScript**, starring a faithful rigged **Blender 4.5.9 LTS** 3D model of a hand-drawn MS Paint mouse — complete with a giant exposed pink brain, strained temple veins, golden vest, blue collared shirt, **sculpted running legs with 3-toed feet**, brain lasers, cheese pickups, a chasing ginger tabby cat, and an interactive **3D MODEL** viewer.

> **Using Antigravity on another machine?** Start with **[`ANTIGRAVITY_GUIDE.md`](./ANTIGRAVITY_GUIDE.md)** (and [`AGENTS.md`](./AGENTS.md)). All 11 workspace skills are already bundled in `.agents/skills/`.

## Quickstart
```bash
npm install
npm run dev      # http://localhost:5173
```

## Build & QA
```bash
npx tsc --noEmit && npm run build
node scripts/verify_game.mjs   # Playwright headless WebGL checks + screenshots in artifacts/qa/
```

## Controls
- **Jump / Double-Jump**: `Space` / `W` / `ArrowUp` (or mobile `JUMP` / swipe up)
- **Slide / Fast-Fall**: `S` / `ArrowDown` (or mobile `SLIDE` / swipe down)
- **Brain Laser (`FAAHHH!`)**: `F` / `E` / `J` / `Shift` / Left-Click (or mobile `ZAP!`)
- **Pause / Mute**: `P` / `Esc`, `M`

## Features
- **Faithful Rigged 3D Hero (`public/assets/models/mouse_brain.glb`)**: 6 animations (`Idle`, `Run`, `Jump`, `Slide`, `LaserFire`, `Stumble`), comic ink outlines, glowing magenta brain pulse, and sculpted 3-toed cartoon legs.
- **Chasing Ginger Tabby Cat (`public/assets/models/kitchen_cat.glb`)**: 3 animations (`Run`, `Lunge`, `Pounce`) and floating **`fih 🐟`** thought bubble when distracted by toy decoy fish!
- **Endless Sunlit 3D Kitchen**: Recycled counter chunks with subway tiles, windows & sunbeams, copper pots, steaming stovetop pot, retro mint fridge, kettle, microwave, basil pot, and dust motes.
- **Obstacles & Collectibles**: Wooden mousetraps, toasters, milk puddles, overhead utensil racks, elevated cookbook stacks, **destructible pickle jar stacks, `CRUNCH!` cereal boxes, and glass cheese cloches** (revealing a Golden Crown Cheese jackpot!), plus spinning Swiss cheese and rare **`fih`** decoy fish.
- **3D Model Inspector**: Click **3D MODEL** on the title or game-over screen to drag-rotate MouseBrain and preview every animation up close.

## Rebuilding the 3D Models
Requires **Blender 4.2+** (tested on 4.5.9 LTS) and Python 3 with Pillow (`pip install pillow`):
```bash
python3 assets/blender/CH_MouseBrain/build/00_textures.py
blender --background --python assets/blender/CH_MouseBrain/build/01_build_mouse.py

python3 assets/blender/CH_KitchenCat/build/00_textures.py
blender --background --python assets/blender/CH_KitchenCat/build/01_build_cat.py
```
