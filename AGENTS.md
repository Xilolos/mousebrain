# AGENTS.md — MouseBrain: FAAHHH!

Read **`ANTIGRAVITY_GUIDE.md`** first for full context, architecture, Blender 3D pipeline, solved pitfalls, and cross-machine setup.

## Quick Commands
- Install & build: `npm install && npx tsc --noEmit && npm run build`
- Dev server: `npm run dev` (Vite at `http://localhost:5173`, host `0.0.0.0`)
- Automated Playwright QA + screenshots: `node scripts/verify_game.mjs` (writes to `artifacts/qa/`)
- Rebuild MouseBrain GLB: `python3 assets/blender/CH_MouseBrain/build/00_textures.py && blender --background --python assets/blender/CH_MouseBrain/build/01_build_mouse.py`
- Rebuild KitchenCat GLB: `python3 assets/blender/CH_KitchenCat/build/00_textures.py && blender --background --python assets/blender/CH_KitchenCat/build/01_build_cat.py`

## Skills (`.agents/skills/`)
11 skills are bundled directly in this repo (`blender-image-to-3d` + all 10 `threejs-*` skills). Route broad game work through `threejs-game-director` and 3D model changes through `blender-image-to-3d`.

## Key Invariants
- Faithful to `assets/blender/CH_MouseBrain/ref/original_photo.jpg`: giant double-humped pink brain (NO mouse ears), strained dark temple veins, upturned snout, black button nose, white buck tooth, cerulean blue collar/sleeves, sketchy white throat frill, golden-mustard buttoned vest, **sculpted running legs with 3 toes per foot**, charcoal shorts, tapering tail, plus `"FAAHHH!"` & `"fih 🐟"` decals.
- Blender assets are Z-up facing `-Y`; glTF export uses `export_yup=True` and `export_animation_mode="ACTIONS"`; Three.js rotates `modelContainer.rotation.y = Math.PI * 0.5` so characters run along `+X` showing the right-facing profile.
- Always pass `--engine cycles` to `review_render.py` on headless Linux without a GPU.
- Never reintroduce `mesh.use_auto_smooth` (removed in Blender 4.5) or hardcoded `/home/...` paths.
