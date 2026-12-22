# MouseBrain: FAAHHH!

**Play Live:** https://xilolos.github.io/mousebrain/

A playful **2.5D endless kitchen counter runner** built with **Three.js + Vite + TypeScript**, starring a faithful rigged **Blender 4.5.9 LTS** 3D model of a hand-drawn MS Paint mouse — complete with a giant exposed pink brain, strained temple veins, golden vest, blue collared shirt, **sculpted running legs with 3-toed feet**, brain lasers, cheese pickups, a chasing ginger tabby cat, and an interactive **3D MODEL** viewer.

> **Using Antigravity on another machine?** Start with **[`ANTIGRAVITY_GUIDE.md`](./ANTIGRAVITY_GUIDE.md)** (and [`AGENTS.md`](./AGENTS.md)). All 19 workspace skills are already bundled in `.agents/skills/`.

## Quickstart
```bash
npm install
npm run dev      # http://localhost:5173
```

## Build & QA
```bash
npx tsc --noEmit && npm run build
node scripts/verify_game.mjs   # Playwright headless WebGL checks + 8 screenshots in artifacts/qa/
```

## Controls
- **Jump / Double-Jump**: `Space` / `W` / `ArrowUp` (or mobile `JUMP` / swipe up)
- **Slide / Fast-Fall**: `S` / `ArrowDown` (or mobile `SLIDE` / swipe down)
- **Brain Laser / `MEGA FAAHHH!`**: Tap `F` / `E` / `J` / `Shift` / Left-Click (or mobile `ZAP!`) for a quick blast — **Hold** to charge and unleash a piercing **`MEGA FAAHHH!`** plasma beam!
- **Wardrobe Hats**: Open **HATS** on the title, game-over, or 3D model screens to unlock and equip hats with banked cheese
- **Pause / Mute**: `P` / `Esc`, `M`

## Features
- **Faithful Rigged 3D Hero (`public/assets/models/mouse_brain.glb`, 831 KB WebP)**: 6 animations (`Idle`, `Run`, `Jump`, `Slide`, `LaserFire`, `Stumble`), 3 facial/brain shape keys (`Mouth_FAAHHH`, `Brain_Overload`, `Eyes_Strain`), comic ink outlines, glowing magenta brain pulse, squash-and-stretch with apex jump hang-time, and sculpted 3-toed cartoon legs.
- **Chasing Ginger Tabby Cat (`public/assets/models/kitchen_cat.glb`)**: 3 animations (`Run`, `Lunge`, `Pounce`), telegraphed **tomato lobs** when close, and floating **`fih 🐟`** thought bubble when distracted by toy decoy fish!
- **Manageable Pacing & Clear Depth Separation**: Bright, crisp foreground runner lane (`Z ∈ [-0.74, +0.74]`) with dark contact shadows and a muted recessed kitchen backsplash separated by an atmospheric depth veil (`Z = -1.65`), `InstancedMesh` cabinet batching, and tuned speed/gap curves for comfortable sightlines.
- **AAA Lighting & Optical VFX**: `RoomEnvironment` IBL reflections, selective HDR `UnrealBloomPass` (threshold `1.48`), bundled `ImpactPostPass` shockwave refraction, live muzzle-glued brain laser tracking, and vivid `NormalBlending` magenta/cyan **`MEGA FAAHHH!`** beams.
- **4 Dynamic Kitchen Zones**: Smoothly morphing biomes every 200m — **Morning Prep Counter**, **Stovetop Sizzle Zone**, **Dish-Sink Rapids**, and **Midnight Fridge Raid** (dark moody indigo lit by the mouse's glowing pink brain!).
- **Obstacles, Set-Pieces & Power-Ups**: Wooden mousetraps, toasters, milk puddles, overhead utensil racks, cookbook stacks, rolling pins, catapult cutting boards, stove gas flames, steam updrafts, bouncy soap bubbles, telegraphed cat tomatoes, destructible **pickle jar stacks**, **`CRUNCH!` cereal boxes**, **glass cheese cloches** (revealing Golden Crown Cheese jackpots!), **Cheddar Magnet**, **Espresso Shot** turbo boost, spinning Swiss cheese, and rare **`fih`** decoy fish.
- **Wardrobe Hats Shop & Micro-Missions**: Spend persistent banked cheese on 5 styles (`Classic Brain`, `Chef Toque`, `Tin-Foil Booster`, `Cheese Crown`, `Cyber Overclock`) with a score multiplier, and complete 3 rotating micro-missions for bonus cheese rewards.
- **Adaptive Web Audio Groove**: Procedural chase synth groove that scales tempo and adds a lead synth layer as the cat closes in or during Espresso/Overcharge boosts.
- **3D Model Inspector**: Click **3D MODEL** on the title or game-over screen to drag-rotate MouseBrain, swap hats, and preview every animation up close.

## Rebuilding the 3D Models
Requires **Blender 4.2+** (tested on 4.5.9 LTS) and Python 3 with Pillow (`pip install pillow`):
```bash
python3 assets/blender/CH_MouseBrain/build/00_textures.py
blender --background --python assets/blender/CH_MouseBrain/build/01_build_mouse.py

python3 assets/blender/CH_KitchenCat/build/00_textures.py
blender --background --python assets/blender/CH_KitchenCat/build/01_build_cat.py
```
