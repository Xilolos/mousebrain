#!/usr/bin/env python3
"""
Build, rig, animate, pack, save, and export CH_KitchenCat in Blender 4.5.9 LTS.
Cartoon-stylized chunky ginger-orange tabby kitchen cat chasing MouseBrain:
  - Muscular striped body with cream belly chest bib
  - Expressive angry predator head, tufted pointed ears, blazing yellow-green eyes w/ vertical slit pupils
  - Pink triangle nose, black whiskers, open hissing mouth w/ sharp fangs
  - Articulated 4 paws/legs & long curved striped tail
  - Actions: Run (18f bounding gallop), Lunge (16f swipe), Pounce (20f catch leap)
"""
import math
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector, Euler

ASSET_DIR = Path(__file__).resolve().parents[1]
TEX_DIR = ASSET_DIR / "textures"
REPO_ROOT = ASSET_DIR.parents[2]
BLEND_OUT = ASSET_DIR / "CH_KitchenCat_master.blend"
GLB_OUT = REPO_ROOT / "public" / "assets" / "models" / "kitchen_cat.glb"


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_col(name: str):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def link(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def smooth(obj):
    if obj.type == "MESH" and obj.data.polygons:
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.data.update()


def make_solid_mat(name, rgba, roughness=0.55, specular=0.35, emit=None, emit_str=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = rgba
    b.inputs["Roughness"].default_value = roughness
    b.inputs["Specular IOR Level"].default_value = specular
    if emit is not None:
        b.inputs["Emission Color"].default_value = emit
        b.inputs["Emission Strength"].default_value = emit_str
    return m


def make_tabby_mat(name, tex_file: str):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.72
    bsdf.inputs["Specular IOR Level"].default_value = 0.25
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(TEX_DIR / tex_file), check_existing=True)
    tex.image.colorspace_settings.name = "sRGB"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def uv_side(obj, y_min, y_max, z_min, z_max):
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uv = me.uv_layers.active.data
    dy = max(1e-5, y_max - y_min)
    dz = max(1e-5, z_max - z_min)
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv[li].uv = ((y_max - co.y) / dy, (co.z - z_min) / dz)


def create_loft(name, rings, mat, col, segs=20):
    bm = bmesh.new()
    rv = []
    n = len(rings)
    for i, (center, rx, r2) in enumerate(rings):
        tang = (rings[min(i + 1, n - 1)][0] - rings[max(i - 1, 0)][0]).normalized()
        if tang.length < 1e-6:
            tang = Vector((0, -1, 0))
        ref = Vector((1, 0, 0)) if abs(tang.x) < 0.85 else Vector((0, 0, 1))
        up_a = tang.cross(ref).normalized()
        side_a = up_a.cross(tang).normalized()
        verts = []
        for s in range(segs):
            a = s * math.tau / segs
            verts.append(bm.verts.new(center + side_a * (math.cos(a) * rx) + up_a * (math.sin(a) * r2)))
        rv.append(verts)
    for i in range(n - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rv[i][s], rv[i][sn], rv[i + 1][sn], rv[i + 1][s]))
    bm.faces.new(list(reversed(rv[0])))
    bm.faces.new(rv[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.data.materials.append(mat)
    link(o, col)
    smooth(o)
    return o


def add_sphere(name, loc, scale, mat, col, rot=(0, 0, 0), segs=18, rings=12):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc
    o.scale = scale
    o.rotation_euler = rot
    o.data.materials.append(mat)
    link(o, col)
    smooth(o)
    return o


def add_cone(name, loc, r1, r2, depth, mat, col, rot=(0, 0, 0), segs=14):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc
    o.rotation_euler = rot
    o.data.materials.append(mat)
    link(o, col)
    smooth(o)
    return o


def add_bone(arm_data, name, head, tail, parent=None):
    b = arm_data.edit_bones.new(name)
    b.head = Vector(head)
    b.tail = Vector(tail)
    if parent:
        b.parent = arm_data.edit_bones[parent]
    return b


def bind_rigid(obj, arm_obj, bone_name):
    vg = obj.vertex_groups.get(bone_name) or obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    obj.parent = arm_obj
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj


def bind_grad(obj, arm_obj, fn):
    obj.parent = arm_obj
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    for v in obj.data.vertices:
        ws = fn(v.co)
        tot = sum(ws.values())
        if tot <= 1e-6:
            continue
        for bn, w in ws.items():
            if w > 1e-4:
                vg = obj.vertex_groups.get(bn) or obj.vertex_groups.new(name=bn)
                vg.add([v.index], w / tot, "REPLACE")


def set_rot(pb, rx=0.0, ry=0.0, rz=0.0):
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = Euler((math.radians(rx), math.radians(ry), math.radians(rz)), "XYZ")


def reset_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)


def key_all(arm_obj, f):
    for pb in arm_obj.pose.bones:
        pb.keyframe_insert(data_path="rotation_euler", frame=f)
        pb.keyframe_insert(data_path="location", frame=f)


def make_action(arm_obj, name, end_f, fn):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm_obj.animation_data_create()
    arm_obj.animation_data.action = act
    for f in fn.frames:
        reset_pose(arm_obj)
        fn(arm_obj.pose.bones, f)
        key_all(arm_obj, f)
    tr = arm_obj.animation_data.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, 1, act)
    st.action_frame_start = 1
    st.action_frame_end = end_f
    tr.mute = True


def apply_subsurf(obj, levels=1):
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Subsurf")
    smooth(obj)
    return obj


def main() -> None:
    clear_scene()
    col_low = make_col("LOW")
    col_rig = make_col("RIG_DEF")

    mat_tabby = make_tabby_mat("Mat_CatTabby", "cat_tabby.png")
    mat_cream = make_solid_mat("Mat_CatCream", (0.97, 0.88, 0.75, 1.0), roughness=0.72)
    mat_stripe = make_solid_mat("Mat_CatStripe", (0.58, 0.21, 0.05, 1.0), roughness=0.72)
    mat_nose = make_solid_mat("Mat_CatNose", (0.92, 0.42, 0.48, 1.0), roughness=0.30, specular=0.6)
    mat_eye = make_solid_mat("Mat_CatEye", (0.86, 0.96, 0.20, 1.0), roughness=0.14, specular=0.85, emit=(0.86, 0.96, 0.18, 1.0), emit_str=0.45)
    mat_ink = make_solid_mat("Mat_CatInk", (0.04, 0.04, 0.05, 1.0), roughness=0.35)
    mat_mouth = make_solid_mat("Mat_CatMouth", (0.28, 0.06, 0.08, 1.0), roughness=0.50)
    mat_fang = make_solid_mat("Mat_CatFang", (0.98, 0.97, 0.93, 1.0), roughness=0.22)

    # Chunky muscular predator torso facing -Y (Subsurf-smoothed!)
    body_rings = [
        (Vector((0.0, 0.88, 0.78)), 0.20, 0.22),
        (Vector((0.0, 0.62, 0.80)), 0.36, 0.34),
        (Vector((0.0, 0.20, 0.78)), 0.38, 0.35),
        (Vector((0.0, -0.22, 0.82)), 0.41, 0.39),
        (Vector((0.0, -0.56, 0.88)), 0.36, 0.35),
        (Vector((0.0, -0.78, 0.96)), 0.28, 0.28),
    ]
    body = create_loft("Cat_Body", body_rings, mat_tabby, col_low, segs=24)
    apply_subsurf(body, 1)
    uv_side(body, -0.90, 1.00, 0.42, 1.25)
    belly = add_sphere("Cat_Belly", (0.0, -0.10, 0.64), (0.30, 0.62, 0.22), mat_cream, col_low)
    bib = add_sphere("Cat_ChestBib", (0.0, -0.66, 0.82), (0.24, 0.22, 0.24), mat_cream, col_low)

    # Expressive big cartoon tabby head
    head = add_sphere("Cat_Head", (0.0, -0.96, 1.12), (0.40, 0.38, 0.35), mat_tabby, col_low, segs=24, rings=18)
    uv_side(head, -1.40, -0.55, 0.74, 1.50)
    muzzle = add_sphere("Cat_Muzzle", (0.0, -1.24, 1.01), (0.23, 0.19, 0.14), mat_cream, col_low)
    jaw = add_sphere("Cat_Jaw", (0.0, -1.16, 0.89), (0.19, 0.20, 0.10), mat_cream, col_low)
    mouth = add_sphere("Cat_Mouth", (0.0, -1.24, 0.95), (0.16, 0.14, 0.08), mat_mouth, col_low)
    nose = add_cone("Cat_Nose", (0.0, -1.40, 1.05), 0.068, 0.02, 0.075, mat_nose, col_low, rot=(math.radians(-85), 0, 0), segs=6)

    # Crisp Fangs!
    fang_L = add_cone("Cat_Fang_L", (-0.085, -1.33, 0.96), 0.030, 0.004, 0.12, mat_fang, col_low, rot=(math.radians(175), 0, 0), segs=10)
    fang_R = add_cone("Cat_Fang_R", (0.085, -1.33, 0.96), 0.030, 0.004, 0.12, mat_fang, col_low, rot=(math.radians(175), 0, 0), segs=10)

    # Smooth pointed tabby ears + pink inner triangles
    ear_objs = []
    for side in (-1, 1):
        tag = "R" if side > 0 else "L"
        ear = add_cone(f"Cat_Ear_{tag}", (0.26 * side, -0.90, 1.48), 0.14, 0.022, 0.36, mat_tabby, col_low, rot=(math.radians(14), math.radians(-18 * side), 0), segs=16)
        apply_subsurf(ear, 1)
        uv_side(ear, -1.1, -0.7, 1.25, 1.70)
        inner = add_cone(f"Cat_EarInner_{tag}", (0.26 * side, -0.96, 1.46), 0.085, 0.015, 0.25, mat_nose, col_low, rot=(math.radians(14), math.radians(-18 * side), 0), segs=12)
        ear_objs.extend([ear, inner])

    # Blazing fierce predator eyes + slit pupils + mischievous DOWN-angled furrowed brows!
    eye_objs = []
    for side in (-1, 1):
        tag = "R" if side > 0 else "L"
        eye = add_sphere(f"Cat_Eye_{tag}", (0.175 * side, -1.24, 1.18), (0.095, 0.068, 0.092), mat_eye, col_low, rot=(0, 0, math.radians(-16 * side)))
        pupil = add_sphere(f"Cat_Pupil_{tag}", (0.185 * side, -1.298, 1.18), (0.026, 0.026, 0.072), mat_ink, col_low)
        brow = add_sphere(f"Cat_Brow_{tag}", (0.185 * side, -1.25, 1.275), (0.14, 0.055, 0.036), mat_stripe, col_low, rot=(0, math.radians(-26 * side), math.radians(10 * side)))
        eye_objs.extend([eye, pupil, brow])

    # Whiskers
    whisker_objs = []
    for side in (-1, 1):
        for k, ang_z in enumerate((-12, 0, 12)):
            w = add_cone(
                f"Cat_Whisker_{'R' if side > 0 else 'L'}_{k}",
                (0.32 * side, -1.28, 1.01 + k * 0.035 - 0.03),
                0.008, 0.002, 0.36, mat_ink, col_low,
                rot=(0, math.radians(90 * side), math.radians(ang_z * side)), segs=6
            )
            whisker_objs.append(w)

    # 4 Smooth muscular legs + rounded shoulder/haunch joints + cream paws
    legs_front = {}
    legs_back = {}
    for side in (-1, 1):
        tag = "R" if side > 0 else "L"
        sh = add_sphere(f"Cat_Shoulder_{tag}", (0.26 * side, -0.50, 0.75), (0.17, 0.19, 0.19), mat_tabby, col_low)
        uv_side(sh, -0.75, -0.25, 0.50, 1.00)
        fl_rings = [
            (Vector((0.26 * side, -0.52, 0.74)), 0.135, 0.145),
            (Vector((0.26 * side, -0.58, 0.44)), 0.105, 0.115),
            (Vector((0.26 * side, -0.64, 0.12)), 0.088, 0.098),
        ]
        fl = create_loft(f"Cat_LegF_{tag}", fl_rings, mat_tabby, col_low, segs=16)
        apply_subsurf(fl, 1)
        uv_side(fl, -0.8, -0.3, 0.0, 0.85)
        fp = add_sphere(f"Cat_PawF_{tag}", (0.26 * side, -0.70, 0.11), (0.118, 0.148, 0.098), mat_cream, col_low)
        legs_front[tag] = (fl, fp)
        ear_objs.append(sh)  # also parent shoulder nicely (re-bound below via explicit name)

        hp = add_sphere(f"Cat_Hip_{tag}", (0.27 * side, 0.54, 0.76), (0.20, 0.24, 0.24), mat_tabby, col_low)
        uv_side(hp, 0.25, 0.85, 0.48, 1.05)
        bl_rings = [
            (Vector((0.27 * side, 0.56, 0.76)), 0.165, 0.195),
            (Vector((0.27 * side, 0.68, 0.44)), 0.125, 0.135),
            (Vector((0.27 * side, 0.58, 0.12)), 0.095, 0.105),
        ]
        bl = create_loft(f"Cat_LegB_{tag}", bl_rings, mat_tabby, col_low, segs=16)
        apply_subsurf(bl, 1)
        uv_side(bl, 0.3, 0.95, 0.0, 0.90)
        bp = add_sphere(f"Cat_PawB_{tag}", (0.27 * side, 0.52, 0.11), (0.118, 0.148, 0.098), mat_cream, col_low)
        legs_back[tag] = (bl, bp)
        sh.name = f"Cat_Shoulder_{tag}"
        hp.name = f"Cat_Hip_{tag}"
        ear_objs.pop()  # keep ear_objs pure for head binding!
        legs_front[tag] = (fl, fp, sh)
        legs_back[tag] = (bl, bp, hp)

    # Long expressive striped tail sweeping high behind (Subsurf-smoothed!)
    tail_rings = [
        (Vector((0.0, 0.84, 0.86)), 0.095, 0.095),
        (Vector((0.0, 1.15, 1.06)), 0.088, 0.088),
        (Vector((0.0, 1.40, 1.38)), 0.078, 0.078),
        (Vector((0.0, 1.48, 1.72)), 0.070, 0.070),
        (Vector((0.0, 1.38, 1.98)), 0.056, 0.056),
    ]
    tail = create_loft("Cat_Tail", tail_rings, mat_tabby, col_low, segs=16)
    apply_subsurf(tail, 1)
    uv_side(tail, 0.8, 1.6, 0.8, 2.05)

    # Rig armature
    arm_data = bpy.data.armatures.new("CAT_RIG_Data")
    arm_obj = bpy.data.objects.new("CAT_RIG", arm_data)
    link(arm_obj, col_rig)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    add_bone(arm_data, "root", (0, 0, 0), (0, -0.3, 0))
    add_bone(arm_data, "pelvis", (0, 0.56, 0.78), (0, 0.25, 0.78), "root")
    add_bone(arm_data, "spine", (0, 0.25, 0.78), (0, -0.45, 0.84), "pelvis")
    add_bone(arm_data, "head", (0, -0.68, 0.96), (0, -1.08, 1.18), "spine")
    add_bone(arm_data, "jaw", (0, -1.02, 0.94), (0, -1.28, 0.90), "head")

    for side in (-1, 1):
        tag = "R" if side > 0 else "L"
        add_bone(arm_data, f"legF_{tag}", (0.26 * side, -0.52, 0.72), (0.26 * side, -0.64, 0.14), "spine")
        add_bone(arm_data, f"legB_{tag}", (0.27 * side, 0.56, 0.74), (0.27 * side, 0.58, 0.14), "pelvis")

    add_bone(arm_data, "tail_1", (0, 0.84, 0.86), (0, 1.25, 1.20), "pelvis")
    add_bone(arm_data, "tail_2", (0, 1.25, 1.20), (0, 1.42, 1.92), "tail_1")

    bpy.ops.object.mode_set(mode="OBJECT")

    bind_grad(body, arm_obj, lambda co: {"pelvis": max(0.05, co.y + 0.25), "spine": max(0.05, 0.55 - co.y)})
    bind_rigid(belly, arm_obj, "spine")
    bind_rigid(bib, arm_obj, "spine")
    for o in [head, muzzle, nose, mouth] + ear_objs + eye_objs + whisker_objs:
        bind_rigid(o, arm_obj, "head")
    for o in [jaw, fang_L, fang_R]:
        bind_rigid(o, arm_obj, "head")
    for tag in ("L", "R"):
        fl, fp, sh = legs_front[tag]
        bl, bp, hp = legs_back[tag]
        bind_rigid(fl, arm_obj, f"legF_{tag}")
        bind_rigid(fp, arm_obj, f"legF_{tag}")
        bind_rigid(sh, arm_obj, "spine")
        bind_rigid(bl, arm_obj, f"legB_{tag}")
        bind_rigid(bp, arm_obj, f"legB_{tag}")
        bind_rigid(hp, arm_obj, "pelvis")
    bind_grad(tail, arm_obj, lambda co: {"tail_1": max(0.05, 1.45 - co.z), "tail_2": max(0.05, co.z - 1.05)})

    # 1. Run (18f bounding predator gallop)
    def run_fn(pb, f):
        t = (f - 1) / 18.0 * math.tau
        pb["pelvis"].location = (0, 0, math.sin(t) * 0.14)
        set_rot(pb["spine"], rx=math.cos(t) * 14)
        set_rot(pb["head"], rx=-math.cos(t) * 10 - 6)
        set_rot(pb["legF_L"], rx=math.sin(t) * 46)
        set_rot(pb["legF_R"], rx=math.sin(t + 0.45) * 46)
        set_rot(pb["legB_L"], rx=-math.sin(t + 0.2) * 48)
        set_rot(pb["legB_R"], rx=-math.sin(t + 0.65) * 48)
        set_rot(pb["tail_1"], rx=math.sin(t) * 18, rz=math.cos(t * 0.5) * 20)
        set_rot(pb["tail_2"], rx=math.sin(t - 0.8) * 22, rz=math.cos(t * 0.5 - 0.6) * 28)
    run_fn.frames = [1, 5, 10, 14, 19]
    make_action(arm_obj, "Run", 19, run_fn)

    # 2. Lunge (16f menacing reach swipe!)
    def lunge_fn(pb, f):
        t = (f - 1) / 15.0
        k = math.sin(t * math.pi)
        pb["pelvis"].location = (0, -0.25 * k, 0.22 * k)
        set_rot(pb["spine"], rx=-14 * k)
        set_rot(pb["head"], rx=12 * k)
        set_rot(pb["legF_R"], rx=76 * k)
        set_rot(pb["legF_L"], rx=40 * k)
        set_rot(pb["legB_L"], rx=-45 * k)
        set_rot(pb["legB_R"], rx=-45 * k)
        set_rot(pb["tail_1"], rx=-22 * k)
    lunge_fn.frames = [1, 5, 9, 13, 16]
    make_action(arm_obj, "Lunge", 16, lunge_fn)

    # 3. Pounce (20f catch leap!)
    def pounce_fn(pb, f):
        t = (f - 1) / 19.0
        k = math.sin(t * math.pi)
        pb["pelvis"].location = (0, -0.55 * k, 0.42 * k)
        set_rot(pb["spine"], rx=-18 * k)
        set_rot(pb["legF_L"], rx=82 * k)
        set_rot(pb["legF_R"], rx=82 * k)
        set_rot(pb["legB_L"], rx=-56 * k)
        set_rot(pb["legB_R"], rx=-56 * k)
    pounce_fn.frames = [1, 6, 11, 16, 20]
    make_action(arm_obj, "Pounce", 20, pounce_fn)

    arm_obj.animation_data.action = bpy.data.actions["Run"]
    bpy.context.scene.frame_set(1)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_OUT))

    tris = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in col_low.objects if o.type == "MESH")
    print(f"Saved {BLEND_OUT} | meshes={len(col_low.objects)} | tris={tris}")

    bpy.ops.object.select_all(action="DESELECT")
    for o in list(col_low.objects) + [arm_obj]:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.export_scene.gltf(
        filepath=str(GLB_OUT),
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_skins=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
    )
    print(f"Exported {GLB_OUT} ({GLB_OUT.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
