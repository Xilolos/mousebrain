ASSET      CH_MouseBrain
CATEGORY   character (cartoon biped runner, stylized MS-Paint faithful 3D hero)
VIEWS      ref/mouse_profile_raw.png: right-facing side profile (facing +X in game, -Y in Blender with +90° Y-rot for runner). Waist-up view cropped from Paint monitor photo.
SCALE      1 unit = 1 m (Blender Z-up). Normalized to ~1.55 m tall in Three.js game space (full body incl. inferred legs & feet). Upper body (reference waist-up) ≈ 1.05 m; full height ≈ 1.48 m in Blender.
PROPORTIONS (measured from right-facing profile reference)
           - Upper-body height (brain crown to vest bottom) = 1.00 (ref)
           - Giant brain length (back of rear lobe to front brow) ≈ 0.56 of upper height (extends well behind neck!)
           - Giant brain height ≈ 0.30 of upper height (tall puffy bubblegum-pink dome, NO mouse ears)
           - Snout protrusion ahead of brain front edge ≈ 0.36 of upper height (long upturned sleek cone)
           - Head + brain combined height ≈ 0.52 of upper height
           - Vest torso width (front-to-back belly to hunched back) ≈ 0.68 of upper height
           - Blue collar + throat frill sit at neck seam ≈ 0.50–0.56 height from vest bottom
           - Blue sleeve runs along side center of vest curving slightly backward then down
PARTS      (construction & overlap order)
           1. Mesh_Brain (separate, rigid/pulsing, attaches to brain bone): giant elongated pink dome w/ gyri & sulci grooves + rear occipital bulge, NO ears
           2. Mesh_Head (separate, attaches to head bone): cool medium-grey skull/cheek flowing into long upturned pointed snout, strained branching veins on both temples/cheeks
           3. Mesh_Nose (separate, attaches to head bone): glossy dark charcoal oval button nose at snout tip
           4. Mesh_Eye_L / Mesh_Eye_R + Pupils + Brows (separate, head bone): white oval cartoon eyes w/ dark ink rim & creased brows
           5. Mesh_MouthCavity + Mesh_LowerLip + Mesh_BuckTooth (separate, head bone): wide smug grin curving back + single prominent white buck tooth hanging from upper front lip
           6. Mesh_Collar (separate, neck bone): upturned cerulean blue shirt collar
           7. Mesh_ChestFrill (separate, chest bone): sketchy white/ink ruffled cravat placket at throat
           8. Mesh_Vest (separate, spine/chest/pelvis): pear-shaped slightly hunched golden-mustard waistcoat
           9. Mesh_Buttons (separate, chest/spine): 4 small dark round buttons down front edge
           10. Mesh_Arm_L / Mesh_Arm_R (cerulean blue sleeves, arm/forearm bones) + Mesh_Hand_L / Mesh_Hand_R (grey paws)
           11. Mesh_Shorts (inferred, pelvis): dark charcoal shorts peeking beneath vest hem
           12. Mesh_Leg_L / Mesh_Leg_R (inferred, thigh/shin bones): cool grey cartoon legs
           13. Mesh_Foot_L / Mesh_Foot_R (inferred, foot bones): pinkish-grey cartoon mouse feet
           14. Mesh_Tail (inferred, tail_1..3 bones): long curved pinkish-grey tail extending behind
SILHOUETTE 1. Massive elongated bubblegum-pink brain overhanging the back of the head (NO ears!)
           2. Long sleek upturned grey snout with dark button nose & single protruding white buck tooth
           3. Hunched pear-shaped golden-mustard vest over vibrant cerulean blue collared shirt & sleeves
           4. Strained dark squiggly veins beneath the brain edge across the grey temples
MATERIALS  - Brain: bubblegum pink #F39BB9, matte-organic roughness 0.48, subtle rose creases + neon pink #FF3BA7 emissive veins for laser firing/overcharge
           - Head / Paws / Legs: cool medium grey #A3A8B0, roughness 0.72, dark hand-drawn veins #22252C
           - Nose: dark charcoal #1F2229, glossy roughness 0.22
           - Vest: golden-mustard #EAA90D, matte fabric roughness 0.78, dark ink trim
           - Shirt / Collar / Sleeves: cerulean blue #1CA2F3, roughness 0.65
           - Frill: off-white #ECEFF3 w/ black sketchy ruffles
           - Shorts / Buttons: dark charcoal #2C313C
           - Tail / Feet: warm pinkish-grey #C898A2
ARTICULATION Rig RIG_DEF (20 bones), socket_brain_laser at front-upper brain crown.
           Actions: Idle (32f loop), Run (20f loop), Jump (16f), Slide (16f), LaserFire (20f), Stumble (16f).
INFERRED   Front/back symmetry, lower body (charcoal shorts, grey legs, pinkish-grey feet), hands/paws, and curved mouse tail are inferred from the waist-up right-facing profile drawing.
TARGET     Three.js WebGL (GLB, Y-up, embedded textures & actions). ~12k triangles budget. Side-scrolling 2.5D camera showing right-facing profile running left-to-right (+X).
