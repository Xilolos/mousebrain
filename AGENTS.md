# AGENTS.md — MouseBrain: FAAHHH!

Read **`ANTIGRAVITY_GUIDE.md`** first for full context, architecture, Blender 3D pipeline, solved pitfalls, and cross-machine setup.

## Quick Commands
- Install & build: `npm install && npx tsc --noEmit && npm run build`
- Dev server: `npm run dev` (Vite at `http://localhost:5173`, host `0.0.0.0`)
- Automated Playwright QA + screenshots: `node scripts/verify_game.mjs` (writes to `artifacts/qa/`)
- Rebuild MouseBrain GLB: `python3 assets/blender/CH_MouseBrain/build/00_textures.py && blender --background --python assets/blender/CH_MouseBrain/build/01_build_mouse.py`
- Rebuild KitchenCat GLB: `python3 assets/blender/CH_KitchenCat/build/00_textures.py && blender --background --python assets/blender/CH_KitchenCat/build/01_build_cat.py`

## Skills (`.agents/skills/`)
19 skills are bundled directly in this repo:
- Blender 3D: `blender-image-to-3d`, `cartoon-style`, `rigging`, `stylized-style`
- Three.js suite (10): `threejs-game-director`, `threejs-gameplay-systems`, `threejs-aaa-graphics-builder`, `threejs-aaa-vfx-builder`, `threejs-game-ui-designer`, `threejs-debug-profiler`, `threejs-qa-release`, `threejs-3d-generator`, `threejs-image-generator`, `threejs-audio-generator`
- Architecture & craft: `three-best-practices`, `game-feel`, `audio-design`, `level-design`, `shader-programming`

Route broad game work through `threejs-game-director` and 3D model changes through `blender-image-to-3d`.

## Key Invariants
- Faithful to `assets/blender/CH_MouseBrain/ref/original_photo.jpg`: giant double-humped pink brain (NO mouse ears), strained dark temple veins, upturned snout, black button nose, white buck tooth, cerulean blue collar/sleeves, sketchy white throat frill, golden-mustard buttoned vest, **sculpted running legs with 3 toes per foot**, charcoal shorts, tapering tail, plus `"FAAHHH!"` & `"fih 🐟"` decals.
- Blender assets are Z-up facing `-Y`; glTF export uses `export_yup=True`, `export_animation_mode="ACTIONS"`, `export_image_format="WEBP"`, `export_morph=True`, and `export_morph_normal=True` (exports shape keys `Mouth_FAAHHH`, `Brain_Overload`, `Eyes_Strain`).
- WebP glTF export fails on grayscale (`L`) images (`WebP: Unsupported bytes per pixel: 1`) — always save bump/roughness textures (like `brain_bump.png`) as `RGB`.
- Three.js rotates `modelContainer.rotation.y = Math.PI * 0.5` so characters run along `+X` showing the right-facing profile.
- Strict figure-ground separation: active runner lane sits inside `Z ∈ [-0.74, +0.74]` (`runnerLaneHalfZ = 0.74`), separated from the muted recessed background (`bgWallZ = -3.45`, appliances around `Z ∈ [-2.85, -2.66]`, no background `castShadow`) by an atmospheric `depthVeil` plane at `Z = -1.65` (`depthVeilZ`).
- Always pass `--engine cycles` to `review_render.py` on headless Linux without a GPU.
- Never reintroduce `mesh.use_auto_smooth` (removed in Blender 4.5) or hardcoded `/home/...` paths.
