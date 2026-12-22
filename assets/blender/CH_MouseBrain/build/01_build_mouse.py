#!/usr/bin/env python3
"""
Build, rig, animate, pack, save, and export CH_MouseBrain in Blender 4.5.9 LTS.
Faithful 3D realization of the user's MS Paint MouseBrain drawing:
  - Giant elongated bubblegum-pink exposed brain (two-humped rear/crown bulge, NO mouse ears)
  - Cool medium-grey skull with strained branching veins on both temples/cheeks
  - Long sleek upturned pointed snout + dark charcoal oval button nose
  - Narrow horizontal white oval cartoon eyes + dark pupils
  - Wide smug open grin + prominent white buck tooth
  - Cerulean blue collared shirt + sketchy black-on-white throat frill + cerulean blue sleeves
  - Slightly hunched pear-shaped golden-mustard vest + dark round front buttons
  - Inferred lower body: dark charcoal shorts, grey legs, pinkish-grey feet & curved tail
"""
import math
import os
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

ASSET_DIR = Path(__file__).resolve().parents[1]
TEX_DIR = ASSET_DIR / "textures"
REPO_ROOT = ASSET_DIR.parents[2]
BLEND_OUT = ASSET_DIR / "CH_MouseBrain_master.blend"
GLB_OUT = REPO_ROOT / "public" / "assets" / "models" / "mouse_brain.glb"


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_collection(name: str, parent=None):
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, col) -> None:
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def smooth_shade(obj) -> None:
    if obj.type != "MESH" or not obj.data.polygons:
        return
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.data.update()


def load_img(name: str, colorspace: str = "sRGB"):
    path = TEX_DIR / name
    img = bpy.data.images.load(str(path), check_existing=True)
    img.colorspace_settings.name = colorspace
    return img


def make_textured_mat(
    name: str,
    albedo_file: str,
    roughness: float = 0.65,
    specular: float = 0.35,
    bump_file: str | None = None,
    bump_strength: float = 0.35,
    emissive_file: str | None = None,
    emissive_strength: float = 0.0,
):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (520, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (180, 0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = specular
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.location = (-260, 180)
    tex.image = load_img(albedo_file, "sRGB")
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if bump_file:
        btex = nt.nodes.new("ShaderNodeTexImage")
        btex.location = (-260, -140)
        btex.image = load_img(bump_file, "Non-Color")
        bump = nt.nodes.new("ShaderNodeBump")
        bump.location = (-20, -140)
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.02
        nt.links.new(btex.outputs["Color"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    if emissive_file:
        etex = nt.nodes.new("ShaderNodeTexImage")
        etex.location = (-260, -400)
        etex.image = load_img(emissive_file, "sRGB")
        nt.links.new(etex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emissive_strength

    return mat


def make_solid_mat(name: str, rgba: tuple[float, float, float, float], roughness: float = 0.55, specular: float = 0.4):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = specular
    return mat


def uv_project_side(obj, y_min: float, y_max: float, z_min: float, z_max: float) -> None:
    """Planar side projection: u maps from back (+Y) = 0 to front (-Y) = 1; v maps bottom (z_min) = 0 to top (z_max) = 1."""
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uv_layer = me.uv_layers.active.data
    dy = max(1e-5, y_max - y_min)
    dz = max(1e-5, z_max - z_min)
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            u = (y_max - co.y) / dy
            v = (co.z - z_min) / dz
            uv_layer[li].uv = (max(0.0, min(1.0, u)), max(0.0, min(1.0, v)))


def uv_project_spherical(obj, center: Vector) -> None:
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uv_layer = me.uv_layers.active.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co - center
            ang = math.atan2(v.x, -v.y)
            u = (ang + math.pi) / math.tau
            lat = math.atan2(v.z, math.hypot(v.x, v.y))
            vv = (lat + math.pi * 0.5) / math.pi
            uv_layer[li].uv = (u, vv)


def create_profile_loft(name: str, rings: list[tuple[Vector, float, float]], mat, col, segs: int = 24, cap_ends: bool = True):
    """Create a smooth organic loft along a list of (center, rx, rz_or_ry) ellipses in Y-vertical or Z-vertical orientation."""
    bm = bmesh.new()
    ring_verts = []
    n = len(rings)
    for i, (center, rx, r2) in enumerate(rings):
        # Estimate tangent direction along loft spine
        if i == 0:
            tang = (rings[1][0] - rings[0][0]).normalized()
        elif i == n - 1:
            tang = (rings[-1][0] - rings[-2][0]).normalized()
        else:
            tang = (rings[i + 1][0] - rings[i - 1][0]).normalized()
        if tang.length < 1e-6:
            tang = Vector((0, -1, 0))
        # Build orthonormal frame with +X as primary side axis whenever possible
        ref = Vector((1, 0, 0)) if abs(tang.x) < 0.85 else Vector((0, 0, 1))
        up_axis = tang.cross(ref).normalized()
        side_axis = up_axis.cross(tang).normalized()
        verts = []
        for s in range(segs):
            a = s * math.tau / segs
            p = center + side_axis * (math.cos(a) * rx) + up_axis * (math.sin(a) * r2)
            verts.append(bm.verts.new(p))
        ring_verts.append(verts)

    for i in range(n - 1):
        r0, r1 = ring_verts[i], ring_verts[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap_ends:
        bm.faces.new(list(reversed(ring_verts[0])))
        bm.faces.new(ring_verts[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mat)
    link_obj(obj, col)
    smooth_shade(obj)
    return obj


def build_brain(col, mat_brain) -> bpy.types.Object:
    """
    Giant elongated bubblegum-pink exposed brain:
    - Prominent two-humped crown silhouette (big bulging rear occipital lobe + wide front-mid lobe)
    - Tilted diagonally backward off the head, NO mouse ears!
    - Real sculpted gyri ripples + bilateral hemisphere midline groove
    """
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=1.0)

    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        sx = x * 0.275
        sy = y * 0.405
        sz = z * 0.215

        if z < 0.0:
            sz *= 0.58

        # Prominent bulging rear occipital lobe matching the drawing!
        if y > 0.15:
            rear_k = (y - 0.15) / 0.85
            sz += 0.055 * math.sin(rear_k * math.pi)
            sy += 0.025 * rear_k

        # Crisp double-hump notch along the upper silhouette
        if z > 0.12:
            notch = math.exp(-((y - 0.22) / 0.14) ** 2) * (z - 0.12)
            sz -= 0.075 * notch
            crown = math.exp(-((y + 0.18) / 0.42) ** 2) * z
            sz += 0.068 * crown

        # Longitudinal fissure separating left and right brain hemispheres
        mid_groove = math.exp(-((x / 0.15) ** 2)) * max(0.0, z + 0.25)
        sz -= 0.032 * mid_groove

        # Gentle puffy organic gyri ripples
        gyri = (
            math.sin(sy * 30.0 + math.sin(sx * 16.0) * 1.4) * 0.012
            + math.cos(sx * 26.0 + sy * 12.0) * 0.008
        )
        gyri *= max(0.0, min(1.0, (z + 0.35) / 0.85))
        n = v.co.normalized()
        sx += n.x * gyri
        sy += n.y * gyri
        sz += n.z * gyri * 1.25

        # Tilt brain diagonally (~34 deg: rear hangs down-back, front rises over brow)
        ang = math.radians(-33.0)
        ry = sy * math.cos(ang) - sz * math.sin(ang)
        rz = sy * math.sin(ang) + sz * math.cos(ang)

        v.co = Vector((sx, ry + 0.195, rz + 1.325))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Mesh_Brain")
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new("Mesh_Brain", me)
    obj.data.materials.append(mat_brain)
    link_obj(obj, col)
    smooth_shade(obj)
    uv_project_side(obj, -0.22, 0.62, 1.05, 1.60)
    return obj


def build_head(col, mat_head) -> bpy.types.Object:
    """
    Cool medium-grey skull flowing backward under the rear brain lobe AND forward into
    the sleek upturned pointed mouse snout!
    """
    rings = [
        (Vector((0.0, 0.39, 1.155)), 0.075, 0.048),  # rear skull ridge tip under brain bulge
        (Vector((0.0, 0.28, 1.168)), 0.165, 0.105),  # rear occipital base
        (Vector((0.0, 0.16, 1.182)), 0.205, 0.148),  # veined rear temple
        (Vector((0.0, 0.03, 1.195)), 0.212, 0.175),  # wide cranium / cheek
        (Vector((0.0, -0.08, 1.185)), 0.188, 0.162), # eye / forehead region
        (Vector((0.0, -0.17, 1.158)), 0.142, 0.125), # face transition into snout
        (Vector((0.0, -0.25, 1.166)), 0.098, 0.076), # sleek snout bridge start
        (Vector((0.0, -0.34, 1.174)), 0.068, 0.052), # narrow mid snout
        (Vector((0.0, -0.42, 1.198)), 0.045, 0.036), # upturned curve
        (Vector((0.0, -0.48, 1.248)), 0.026, 0.026), # pointed tip meeting button nose
    ]
    obj = create_profile_loft("Mesh_Head", rings, mat_head, col, segs=28, cap_ends=True)

    for v in obj.data.vertices:
        if v.co.y < -0.16 and v.co.z > 1.205:
            v.co.z -= 0.012 * min(1.0, (-0.16 - v.co.y) / 0.12)
        if -0.16 < v.co.y < 0.08 and v.co.z < 1.14:
            v.co.z -= 0.014 * (1.0 - abs(v.co.y + 0.04) / 0.12)
    obj.data.update()
    uv_project_side(obj, -0.50, 0.40, 0.90, 1.40)
    return obj


def build_jaw_and_neck(col, mat_head) -> bpy.types.Object:
    """Rounded smiling lower chin & grey neck connecting smoothly into the blue collar."""
    rings = [
        (Vector((0.0, -0.02, 0.91)), 0.115, 0.105),  # neck base inside collar
        (Vector((0.0, -0.04, 0.98)), 0.115, 0.112),  # mid neck
        (Vector((0.0, -0.11, 1.035)), 0.120, 0.095), # throat under jaw
        (Vector((0.0, -0.22, 1.045)), 0.092, 0.056), # lower jaw curve
        (Vector((0.0, -0.32, 1.055)), 0.058, 0.038), # rounded grinning chin
        (Vector((0.0, -0.36, 1.068)), 0.032, 0.022), # chin tip
    ]
    obj = create_profile_loft("Mesh_LowerJaw", rings, mat_head, col, segs=22, cap_ends=True)
    # Assign lower-plain UV region of head_albedo (no veins on chin/neck!)
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            me.uv_layers.active.data[li].uv = (0.85, 0.18)
    return obj


def build_sphere(name: str, loc: tuple[float, float, float], scale: tuple[float, float, float], mat, col, segs=20, rings=14, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.location = loc
    obj.scale = scale
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    link_obj(obj, col)
    smooth_shade(obj)
    return obj


def build_box(name: str, loc: tuple[float, float, float], scale: tuple[float, float, float], mat, col, bevel: float = 0.008, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.location = loc
    obj.scale = scale
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    link_obj(obj, col)
    smooth_shade(obj)
    return obj


def build_vest(col, mat_vest) -> bpy.types.Object:
    """
    Slightly hunched pear-shaped golden-mustard waistcoat matching the drawing's exact silhouette:
    - Narrow shoulders hugging the blue collar
    - Pronounced rounded hunchback curving out toward +Y
    - Diagonal forward-sloping belly edge toward -Y
    """
    # Vertical loft from vest hem (z = 0.44) up to collar seam (z = 0.90)
    # Build explicit rings with (front_y, back_y, half_width_x, z) for super faithful profile!
    sections = [
        # (front_y, back_y, half_x, z)
        (-0.325, 0.285, 0.258, 0.44),  # wide pear bottom hem matching drawing!
        (-0.285, 0.305, 0.268, 0.50),  # rounded lower-back bulge
        (-0.238, 0.282, 0.258, 0.58),  # pot-belly mid
        (-0.188, 0.242, 0.240, 0.67),  # lower chest
        (-0.145, 0.188, 0.218, 0.76),  # upper chest
        (-0.105, 0.132, 0.182, 0.84),  # sloped hunched shoulders
        (-0.080, 0.088, 0.135, 0.90),  # tight collar opening
    ]
    bm = bmesh.new()
    segs = 28
    ring_verts = []
    for fy, by, hx, z in sections:
        cy = 0.5 * (fy + by)
        hy = 0.5 * (by - fy)
        verts = []
        for s in range(segs):
            a = s * math.tau / segs
            x = math.cos(a) * hx
            y = cy + math.sin(a) * hy
            # Subtle flat chest front slightly indented in upper V for the throat frill
            if z >= 0.73 and math.sin(a) < -0.5:
                y += 0.012 * (-math.sin(a) - 0.5)
            verts.append(bm.verts.new((x, y, z)))
        ring_verts.append(verts)

    for i in range(len(ring_verts) - 1):
        r0, r1 = ring_verts[i], ring_verts[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    bm.faces.new(list(reversed(ring_verts[0])))
    bm.faces.new(ring_verts[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    me = bpy.data.meshes.new("Mesh_Vest")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("Mesh_Vest", me)
    obj.data.materials.append(mat_vest)
    link_obj(obj, col)
    apply_subsurf(obj, 1)
    uv_project_side(obj, -0.34, 0.32, 0.43, 0.92)
    return obj


def build_collar(col, mat_shirt) -> bpy.types.Object:
    """Crisp upturned cerulean blue shirt collar wrapping the neck opening."""
    bm = bmesh.new()
    segs = 26
    bot_verts = []
    top_verts = []
    for s in range(segs):
        a = s * math.tau / segs
        # Gap at the very front (-Y) for the throat frill V opening!
        frontness = -math.sin(a)
        x = math.cos(a) * 0.132
        y = 0.005 + math.sin(a) * 0.118
        z_bot = 0.855 - 0.025 * max(0.0, frontness)
        z_top = 0.955 - 0.042 * max(0.0, frontness)
        flare = 1.0 + 0.14 * max(0.0, -frontness + 0.6)
        bot_verts.append(bm.verts.new((x, y, z_bot)))
        top_verts.append(bm.verts.new((x * flare, y * flare, z_top)))

    for s in range(segs):
        sn = (s + 1) % segs
        bm.faces.new((bot_verts[s], bot_verts[sn], top_verts[sn], top_verts[s]))
    # Solidify cleanly for thickness
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Mesh_Collar")
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new("Mesh_Collar", me)
    obj.data.materials.append(mat_shirt)
    link_obj(obj, col)
    mod = obj.modifiers.new("Solidify", "SOLIDIFY")
    mod.thickness = 0.022
    mod.offset = 0.5
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Solidify")
    smooth_shade(obj)
    uv_project_side(obj, -0.18, 0.18, 0.82, 0.98)
    return obj


def build_arm(side: int, col, mat_shirt, mat_head) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Cerulean blue sleeve curving smoothly down the side of the hunched vest + cool grey mouse paw."""
    tag = "R" if side > 0 else "L"
    sx = 0.195 * side
    rings = [
        (Vector((sx * 0.84, 0.045, 0.805)), 0.068, 0.072),  # shoulder hump
        (Vector((sx * 1.12, 0.075, 0.725)), 0.078, 0.078),  # upper sleeve
        (Vector((sx * 1.24, 0.092, 0.625)), 0.074, 0.072),  # elbow curve
        (Vector((sx * 1.22, 0.030, 0.525)), 0.062, 0.060),  # lower sleeve angling slightly forward
        (Vector((sx * 1.16, -0.025, 0.445)), 0.052, 0.050), # cuff
    ]
    sleeve = create_profile_loft(f"Mesh_Arm_{tag}", rings, mat_shirt, col, segs=20, cap_ends=True)
    uv_project_side(sleeve, -0.10, 0.20, 0.42, 0.88)

    paw = build_sphere(
        f"Mesh_Hand_{tag}",
        (sx * 1.15, -0.045, 0.415),
        (0.052, 0.062, 0.048),
        mat_head,
        col,
        segs=16,
        rings=12,
    )
    return sleeve, paw


def apply_subsurf(obj: bpy.types.Object, levels: int = 1) -> None:
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Subsurf")
    smooth_shade(obj)


def build_leg(side: int, col, mat_head, mat_pink_grey) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Expressive cartoon mouse leg: rounded thigh, slightly bent knee, slender ankle, and 3-toed pinkish-grey foot flat on Z = 0."""
    tag = "R" if side > 0 else "L"
    lx = 0.125 * side
    rings = [
        (Vector((lx, 0.015, 0.44)), 0.068, 0.072),  # hip / upper thigh socket
        (Vector((lx, 0.005, 0.35)), 0.062, 0.068),  # rounded muscular thigh
        (Vector((lx, -0.028, 0.25)), 0.048, 0.052), # slightly forward bent knee!
        (Vector((lx, 0.008, 0.16)), 0.040, 0.044),  # calf taper
        (Vector((lx, 0.022, 0.085)), 0.032, 0.034), # slender ankle
        (Vector((lx, 0.016, 0.042)), 0.030, 0.032), # ankle joining foot
    ]
    leg = create_profile_loft(f"Mesh_Leg_{tag}", rings, mat_head, col, segs=18, cap_ends=True)
    apply_subsurf(leg, 1)

    # Build cute rounded cartoon foot pad + 3 distinct sculpted toes joined into one mesh
    bm = bmesh.new()
    # Main foot pad (elongated forward toward -Y)
    m_pad = Matrix.Translation((lx, -0.058, 0.042)) @ Matrix.Diagonal((0.060, 0.118, 0.042, 1.0))
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1.0, matrix=m_pad)
    # Heel bulb
    m_heel = Matrix.Translation((lx, 0.028, 0.042)) @ Matrix.Diagonal((0.042, 0.046, 0.040, 1.0))
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=1.0, matrix=m_heel)
    # 3 expressive rounded cartoon toes!
    for tx_off, ty_off, tr in ((-0.040, -0.155, 0.024), (0.0, -0.172, 0.026), (0.040, -0.155, 0.024)):
        m_toe = Matrix.Translation((lx + tx_off, ty_off, 0.030)) @ Matrix.Diagonal((tr, tr * 1.38, tr * 1.05, 1.0))
        bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=1.0, matrix=m_toe)

    # Flatten sole cleanly to Z = 0.0
    for v in bm.verts:
        if v.co.z < 0.008:
            v.co.z = 0.0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(f"Mesh_Foot_{tag}")
    bm.to_mesh(me)
    bm.free()
    foot = bpy.data.objects.new(f"Mesh_Foot_{tag}", me)
    foot.data.materials.append(mat_pink_grey)
    link_obj(foot, col)
    smooth_shade(foot)
    return leg, foot


def build_tail(col, mat_pink_grey) -> bpy.types.Object:
    """Inferred tapering bouncy pinkish-grey mouse tail sweeping backward (+Y) with Subsurf smoothing."""
    rings = [
        (Vector((0.0, 0.14, 0.42)), 0.042, 0.042),
        (Vector((0.0, 0.28, 0.39)), 0.034, 0.034),
        (Vector((0.0, 0.46, 0.44)), 0.025, 0.025),
        (Vector((0.0, 0.62, 0.52)), 0.018, 0.018),
        (Vector((0.0, 0.76, 0.58)), 0.011, 0.011),
        (Vector((0.0, 0.86, 0.56)), 0.005, 0.005),
    ]
    tail = create_profile_loft("Mesh_Tail", rings, mat_pink_grey, col, segs=16, cap_ends=True)
    apply_subsurf(tail, 1)
    return tail


def add_bone(arm_data, name: str, head: tuple[float, float, float], tail: tuple[float, float, float], parent_name: str | None = None):
    b = arm_data.edit_bones.new(name)
    b.head = Vector(head)
    b.tail = Vector(tail)
    if parent_name:
        b.parent = arm_data.edit_bones[parent_name]
    return b


def bind_rigid(obj: bpy.types.Object, arm_obj: bpy.types.Object, bone_name: str) -> None:
    """Parent mesh to armature with 100% weight on a single bone (clean crisp cartoon deformation)."""
    vg = obj.vertex_groups.get(bone_name) or obj.vertex_groups.new(name=bone_name)
    idxs = list(range(len(obj.data.vertices)))
    vg.add(idxs, 1.0, "REPLACE")
    obj.parent = arm_obj
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj


def bind_graduated(obj: bpy.types.Object, arm_obj: bpy.types.Object, bone_weights_fn) -> None:
    obj.parent = arm_obj
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    for v in obj.data.vertices:
        weights = bone_weights_fn(v.co)
        total = sum(weights.values())
        if total <= 1e-6:
            continue
        for bname, w in weights.items():
            if w <= 1e-4:
                continue
            vg = obj.vertex_groups.get(bname) or obj.vertex_groups.new(name=bname)
            vg.add([v.index], w / total, "REPLACE")


def set_pose_rot(pb, rx_deg=0.0, ry_deg=0.0, rz_deg=0.0) -> None:
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = Euler((math.radians(rx_deg), math.radians(ry_deg), math.radians(rz_deg)), "XYZ")


def key_all_bones(arm_obj, frame: int) -> None:
    for pb in arm_obj.pose.bones:
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        pb.keyframe_insert(data_path="location", frame=frame)
        pb.keyframe_insert(data_path="scale", frame=frame)


def reset_pose(arm_obj) -> None:
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)


def create_action(arm_obj, name: str, frame_end: int, pose_fn) -> bpy.types.Action:
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm_obj.animation_data_create()
    arm_obj.animation_data.action = act
    for f in sorted(pose_fn.frames):
        reset_pose(arm_obj)
        pose_fn(arm_obj.pose.bones, f)
        key_all_bones(arm_obj, f)
    # Push onto NLA track muted so Blender glTF exporter exports every action cleanly
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, act)
    strip.action_frame_start = 1
    strip.action_frame_end = frame_end
    track.mute = True
    return act


def build_actions(arm_obj) -> None:
    # 1. Idle (32f loop)
    def idle_pose(pb, f):
        t = (f - 1) / 32.0 * math.tau
        pb["pelvis"].location = (0, 0, math.sin(t) * 0.025)
        set_pose_rot(pb["chest"], rx_deg=math.sin(t) * 2.5)
        set_pose_rot(pb["head"], rx_deg=-math.sin(t) * 2.0, rz_deg=math.sin(t * 0.5) * 3.0)
        s = 1.0 + 0.03 * math.sin(t * 2.0)
        pb["brain"].scale = (s, s, s)
        set_pose_rot(pb["arm_L"], rx_deg=4 + math.sin(t) * 4)
        set_pose_rot(pb["arm_R"], rx_deg=4 - math.sin(t) * 4)
        set_pose_rot(pb["tail_1"], rz_deg=math.sin(t) * 14, rx_deg=math.cos(t) * 6)
        set_pose_rot(pb["tail_2"], rz_deg=math.sin(t - 0.8) * 18)
        set_pose_rot(pb["tail_3"], rz_deg=math.sin(t - 1.5) * 22)
    idle_pose.frames = [1, 9, 17, 25, 33]
    create_action(arm_obj, "Idle", 33, idle_pose)

    # 2. Run (20f loop - energetic forward-leaning kitchen counter sprint!)
    def run_pose(pb, f):
        t = (f - 1) / 20.0 * math.tau
        bob = abs(math.sin(t)) * 0.075
        pb["pelvis"].location = (0, 0, bob - 0.02)
        set_pose_rot(pb["spine"], rx_deg=10 + math.sin(t * 2) * 3)
        set_pose_rot(pb["chest"], rx_deg=5 + math.cos(t * 2) * 3, rz_deg=math.sin(t) * 8)
        set_pose_rot(pb["head"], rx_deg=-10 + math.sin(t * 2) * 4)
        bs = 1.0 + 0.035 * math.sin(t * 2 - 0.6)
        pb["brain"].scale = (bs, 1.0 / math.sqrt(bs), bs)
        set_pose_rot(pb["brain"], rx_deg=math.sin(t * 2 - 0.5) * 4)
        swing = math.sin(t)
        set_pose_rot(pb["thigh_L"], rx_deg=swing * 48)
        set_pose_rot(pb["shin_L"], rx_deg=max(0, -swing) * -42 - 12)
        set_pose_rot(pb["thigh_R"], rx_deg=-swing * 48)
        set_pose_rot(pb["shin_R"], rx_deg=max(0, swing) * -42 - 12)
        set_pose_rot(pb["arm_L"], rx_deg=-swing * 30, ry_deg=-24)
        set_pose_rot(pb["arm_R"], rx_deg=swing * 30, ry_deg=24)
        set_pose_rot(pb["tail_1"], rx_deg=-10 + math.sin(t * 2) * 10, rz_deg=math.cos(t) * 20)
        set_pose_rot(pb["tail_2"], rx_deg=math.sin(t * 2 - 0.7) * 14, rz_deg=math.cos(t - 0.7) * 24)
        set_pose_rot(pb["tail_3"], rz_deg=math.cos(t - 1.4) * 28)
    run_pose.frames = [1, 6, 11, 16, 21]
    create_action(arm_obj, "Run", 21, run_pose)

    # 3. Jump (16f airborne tucked leap)
    def jump_pose(pb, f):
        t = (f - 1) / 15.0
        k = math.sin(t * math.pi)
        pb["pelvis"].location = (0, 0, 0.06 * k)
        set_pose_rot(pb["spine"], rx_deg=12 * k)
        set_pose_rot(pb["head"], rx_deg=-14 * k)
        set_pose_rot(pb["thigh_L"], rx_deg=44 * k)
        set_pose_rot(pb["shin_L"], rx_deg=-52 * k)
        set_pose_rot(pb["thigh_R"], rx_deg=-26 * k)
        set_pose_rot(pb["shin_R"], rx_deg=-40 * k)
        set_pose_rot(pb["arm_L"], rx_deg=-38 * k)
        set_pose_rot(pb["arm_R"], rx_deg=26 * k)
        set_pose_rot(pb["tail_1"], rx_deg=-22 * k)
        set_pose_rot(pb["tail_2"], rx_deg=-14 * k)
        pb["brain"].scale = (1.0 + 0.04 * k, 1.0, 1.0 + 0.05 * k)
    jump_pose.frames = [1, 5, 9, 13, 16]
    create_action(arm_obj, "Jump", 16, jump_pose)

    # 4. Slide (16f low streamlined counter skid!)
    def slide_pose(pb, f):
        pb["pelvis"].location = (0, 0, -0.26)
        set_pose_rot(pb["spine"], rx_deg=-34)
        set_pose_rot(pb["chest"], rx_deg=-14)
        set_pose_rot(pb["head"], rx_deg=26)
        set_pose_rot(pb["thigh_L"], rx_deg=72)
        set_pose_rot(pb["shin_L"], rx_deg=-12)
        set_pose_rot(pb["thigh_R"], rx_deg=60)
        set_pose_rot(pb["shin_R"], rx_deg=-32)
        set_pose_rot(pb["arm_L"], rx_deg=-48)
        set_pose_rot(pb["arm_R"], rx_deg=-48)
        set_pose_rot(pb["tail_1"], rx_deg=22)
    slide_pose.frames = [1, 8, 16]
    create_action(arm_obj, "Slide", 16, slide_pose)

    # 5. LaserFire (20f iconic "FAAHHH!" upward-tilted psychic blast!)
    def laser_pose(pb, f):
        t = (f - 1) / 19.0
        pulse = math.sin(t * math.pi)
        set_pose_rot(pb["spine"], rx_deg=-5 * pulse)
        set_pose_rot(pb["chest"], rx_deg=-6 * pulse)
        # Negative rx tilts head UP-back in Blender Z-up/-Y-forward!
        set_pose_rot(pb["head"], rx_deg=-16 * pulse)
        bs = 1.0 + 0.22 * pulse
        pb["brain"].scale = (bs, bs, bs)
        set_pose_rot(pb["arm_L"], rx_deg=28 * pulse, ry_deg=0)
        set_pose_rot(pb["arm_R"], rx_deg=28 * pulse, ry_deg=0)
        set_pose_rot(pb["tail_1"], rx_deg=14 * pulse)
    laser_pose.frames = [1, 5, 10, 15, 20]
    create_action(arm_obj, "LaserFire", 20, laser_pose)

    # 6. Stumble (16f dizzy recoil!)
    def stumble_pose(pb, f):
        t = (f - 1) / 15.0
        k = math.sin(t * math.pi)
        set_pose_rot(pb["spine"], rx_deg=22 * k, rz_deg=math.sin(t * math.tau * 2) * 14)
        set_pose_rot(pb["head"], rx_deg=-18 * k, ry_deg=math.sin(t * math.tau * 2) * 18)
        set_pose_rot(pb["arm_L"], rx_deg=42 * k, ry_deg=-36 * k)
        set_pose_rot(pb["arm_R"], rx_deg=-35 * k, ry_deg=36 * k)
    stumble_pose.frames = [1, 5, 9, 13, 16]
    create_action(arm_obj, "Stumble", 16, stumble_pose)

    # Leave Run as active action for nice default pose
    arm_obj.animation_data.action = bpy.data.actions["Run"]


def main() -> None:
    clear_scene()
    col_low = make_collection("LOW")
    col_rig = make_collection("RIG_DEF")
    col_sock = make_collection("SOCKETS")

    # Materials faithful to PXL_20261221_125317514.jpg
    mat_brain = make_textured_mat(
        "Mat_Brain",
        "brain_albedo.png",
        roughness=0.46,
        specular=0.42,
        bump_file="brain_bump.png",
        bump_strength=0.42,
        emissive_file="brain_emissive.png",
        emissive_strength=0.22,
    )
    mat_head = make_textured_mat("Mat_Head", "head_albedo.png", roughness=0.70, specular=0.28)
    mat_vest = make_textured_mat("Mat_Vest", "vest_albedo.png", roughness=0.78, specular=0.22)
    mat_shirt = make_textured_mat("Mat_Shirt", "shirt_albedo.png", roughness=0.62, specular=0.30)
    mat_frill = make_textured_mat("Mat_Frill", "frill_albedo.png", roughness=0.80, specular=0.20)
    mat_nose = make_solid_mat("Mat_Nose", (0.045, 0.048, 0.058, 1.0), roughness=0.20, specular=0.75)
    mat_eye_w = make_solid_mat("Mat_EyeWhite", (0.98, 0.98, 0.99, 1.0), roughness=0.22, specular=0.65)
    mat_ink = make_solid_mat("Mat_InkDark", (0.035, 0.038, 0.048, 1.0), roughness=0.45, specular=0.35)
    mat_mouth = make_solid_mat("Mat_Mouth", (0.14, 0.05, 0.07, 1.0), roughness=0.55, specular=0.25)
    mat_tooth = make_solid_mat("Mat_Tooth", (0.97, 0.95, 0.89, 1.0), roughness=0.26, specular=0.55)
    mat_shorts = make_solid_mat("Mat_Shorts", (0.12, 0.14, 0.19, 1.0), roughness=0.75, specular=0.20)
    mat_pink_grey = make_solid_mat("Mat_PinkGrey", (0.76, 0.56, 0.62, 1.0), roughness=0.66, specular=0.26)

    # Build character geometry
    brain = build_brain(col_low, mat_brain)
    head = build_head(col_low, mat_head)
    jaw = build_jaw_and_neck(col_low, mat_head)

    # Glossy dark oval button nose perched on upturned snout tip
    nose = build_sphere("Mesh_Nose", (0.0, -0.495, 1.278), (0.036, 0.050, 0.032), mat_nose, col_low, rot=(math.radians(-22), 0, 0))

    # Expressive narrow horizontal white oval cartoon eyes with crisp dark outline rim (NO heavy angry block brows!)
    eye_parts = []
    for side in (-1, 1):
        tag = "R" if side > 0 else "L"
        rim = build_sphere(f"Mesh_EyeRim_{tag}", (0.105 * side, -0.178, 1.224), (0.036, 0.068, 0.030), mat_ink, col_low, rot=(0, math.radians(-8 * side), math.radians(-18 * side)))
        ew = build_sphere(f"Mesh_Eye_{tag}", (0.116 * side, -0.184, 1.224), (0.030, 0.058, 0.023), mat_eye_w, col_low, rot=(0, math.radians(-8 * side), math.radians(-18 * side)))
        pupil = build_sphere(f"Mesh_Pupil_{tag}", (0.132 * side, -0.214, 1.224), (0.017, 0.017, 0.016), mat_ink, col_low)
        # Subtle thin dark crease matching the hand-drawn eyelid line
        brow = build_box(f"Mesh_Brow_{tag}", (0.112 * side, -0.180, 1.250), (0.022, 0.095, 0.006), mat_ink, col_low, bevel=0.002, rot=(math.radians(8), 0, math.radians(-18 * side)))
        eye_parts.extend([rim, ew, pupil, brow])

    # Recessed dark grinning mouth cavity (tucked inside cheek so NO duck lips!) + prominent white buck tooth hanging clearly!
    mouth = build_sphere("Mesh_MouthCavity", (0.0, -0.232, 1.100), (0.072, 0.110, 0.024), mat_mouth, col_low, rot=(math.radians(4), 0, 0))
    tooth = build_box("Mesh_BuckTooth", (0.0, -0.376, 1.102), (0.032, 0.026, 0.056), mat_tooth, col_low, bevel=0.005, rot=(math.radians(8), 0, 0))
    tooth_split = build_box("Mesh_ToothLine", (0.0, -0.388, 1.102), (0.004, 0.008, 0.050), mat_ink, col_low, bevel=0.001, rot=(math.radians(8), 0, 0))

    # Outfit: cerulean collar + crisp white sketchy throat frill (proper unit-sphere UVs!) + golden-mustard pear vest + 4 dark buttons
    collar = build_collar(col_low, mat_shirt)
    frill = build_sphere("Mesh_ChestFrill", (0.0, -0.132, 0.805), (0.068, 0.058, 0.118), mat_frill, col_low, rot=(math.radians(-22), 0, 0))
    uv_project_side(frill, -1.0, 1.0, -1.0, 1.0)
    vest = build_vest(col_low, mat_vest)

    buttons = []
    for i, (by, bz) in enumerate([(-0.165, 0.725), (-0.205, 0.640), (-0.252, 0.555), (-0.298, 0.475)]):
        buttons.append(build_sphere(f"Mesh_Button_{i}", (0.0, by, bz), (0.020, 0.018, 0.020), mat_ink, col_low, segs=12, rings=8))

    # Cerulean blue sleeves + grey paws
    arm_L_s, hand_L = build_arm(-1, col_low, mat_shirt, mat_head)
    arm_R_s, hand_R = build_arm(1, col_low, mat_shirt, mat_head)

    # Inferred lower body
    shorts = build_sphere("Mesh_Shorts", (0.0, -0.01, 0.42), (0.215, 0.215, 0.105), mat_shorts, col_low)
    leg_L, foot_L = build_leg(-1, col_low, mat_head, mat_pink_grey)
    leg_R, foot_R = build_leg(1, col_low, mat_head, mat_pink_grey)
    tail = build_tail(col_low, mat_pink_grey)

    # Build RIG_DEF armature (20 bones)
    arm_data = bpy.data.armatures.new("RIG_DEF_Data")
    arm_obj = bpy.data.objects.new("RIG_DEF", arm_data)
    link_obj(arm_obj, col_rig)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    add_bone(arm_data, "root", (0, 0, 0), (0, -0.2, 0))
    add_bone(arm_data, "pelvis", (0, 0, 0.44), (0, 0, 0.56), "root")
    add_bone(arm_data, "spine", (0, 0, 0.56), (0, 0, 0.72), "pelvis")
    add_bone(arm_data, "chest", (0, 0, 0.72), (0, 0, 0.88), "spine")
    add_bone(arm_data, "neck", (0, 0, 0.88), (0, -0.02, 1.02), "chest")
    add_bone(arm_data, "head", (0, -0.02, 1.02), (0, -0.05, 1.24), "neck")
    add_bone(arm_data, "brain", (0, 0.08, 1.22), (0, 0.16, 1.46), "head")

    for side in (-1, 1):
        tag = "R" if side > 0 else "L"
        add_bone(arm_data, f"arm_{tag}", (0.165 * side, 0.04, 0.80), (0.24 * side, 0.09, 0.62), "chest")
        add_bone(arm_data, f"forearm_{tag}", (0.24 * side, 0.09, 0.62), (0.22 * side, -0.03, 0.42), f"arm_{tag}")
        add_bone(arm_data, f"thigh_{tag}", (0.115 * side, 0.02, 0.42), (0.115 * side, 0.02, 0.24), "pelvis")
        add_bone(arm_data, f"shin_{tag}", (0.115 * side, 0.02, 0.24), (0.115 * side, 0.01, 0.05), f"thigh_{tag}")
        add_bone(arm_data, f"foot_{tag}", (0.115 * side, 0.01, 0.05), (0.115 * side, -0.14, 0.04), f"shin_{tag}")

    add_bone(arm_data, "tail_1", (0, 0.20, 0.42), (0, 0.42, 0.41), "pelvis")
    add_bone(arm_data, "tail_2", (0, 0.42, 0.41), (0, 0.62, 0.51), "tail_1")
    add_bone(arm_data, "tail_3", (0, 0.62, 0.51), (0, 0.82, 0.56), "tail_2")

    bpy.ops.object.mode_set(mode="OBJECT")

    # Bind meshes cleanly
    bind_rigid(brain, arm_obj, "brain")
    for obj in [head, jaw, nose, mouth, tooth, tooth_split] + eye_parts:
        bind_rigid(obj, arm_obj, "head")
    bind_rigid(collar, arm_obj, "neck")
    bind_rigid(frill, arm_obj, "chest")
    for b in buttons:
        bind_rigid(b, arm_obj, "chest" if b.location.z > 0.60 else "spine")
    bind_graduated(
        vest,
        arm_obj,
        lambda co: (
            {"pelvis": max(0.0, 0.56 - co.z), "spine": max(0.0, 1.0 - abs(co.z - 0.62) / 0.20), "chest": max(0.0, co.z - 0.66)}
        ),
    )
    bind_graduated(arm_L_s, arm_obj, lambda co: {"arm_L": max(0.05, co.z - 0.56), "forearm_L": max(0.05, 0.68 - co.z)})
    bind_graduated(arm_R_s, arm_obj, lambda co: {"arm_R": max(0.05, co.z - 0.56), "forearm_R": max(0.05, 0.68 - co.z)})
    bind_rigid(hand_L, arm_obj, "forearm_L")
    bind_rigid(hand_R, arm_obj, "forearm_R")
    bind_rigid(shorts, arm_obj, "pelvis")
    bind_graduated(leg_L, arm_obj, lambda co: {"thigh_L": max(0.05, co.z - 0.18), "shin_L": max(0.05, 0.30 - co.z)})
    bind_graduated(leg_R, arm_obj, lambda co: {"thigh_R": max(0.05, co.z - 0.18), "shin_R": max(0.05, 0.30 - co.z)})
    bind_rigid(foot_L, arm_obj, "foot_L")
    bind_rigid(foot_R, arm_obj, "foot_R")
    bind_graduated(
        tail,
        arm_obj,
        lambda co: {
            "tail_1": max(0.01, 0.50 - co.y),
            "tail_2": max(0.01, 0.25 - abs(co.y - 0.52)),
            "tail_3": max(0.01, co.y - 0.54),
        },
    )

    # Create laser socket Empty parented cleanly to brain bone
    sock = bpy.data.objects.new("socket_brain_laser", None)
    sock.empty_display_type = "ARROWS"
    sock.empty_display_size = 0.08
    sock.location = (0.0, -0.14, 1.38)
    link_obj(sock, col_sock)
    sock.parent = arm_obj
    sock.parent_type = "BONE"
    sock.parent_bone = "brain"
    sock.matrix_parent_inverse = (arm_obj.matrix_world @ Matrix.Translation(arm_obj.data.bones["brain"].tail_local)).inverted()

    # Add expressive glTF facial & brain Shape Keys (Morph Targets)!
    def add_shape_key(obj, key_name: str, transform_fn) -> None:
        if obj.data.shape_keys is None:
            obj.shape_key_add(name="Basis", from_mix=False)
        sk = obj.shape_key_add(name=key_name, from_mix=False)
        for i, v in enumerate(obj.data.vertices):
            sk.data[i].co = transform_fn(v.co.copy())
        sk.value = 0.0

    # 1. Mouth_FAAHHH: drop lower jaw & open mouth cavity wide for shouting FAAHHH!
    add_shape_key(jaw, "Mouth_FAAHHH", lambda p: Vector((p.x, p.y - (0.025 if p.y < -0.15 else 0.0), p.z - 0.068 * max(0.0, min(1.0, (-p.y - 0.08) / 0.25)))))
    add_shape_key(mouth, "Mouth_FAAHHH", lambda p: Vector((p.x * 1.12, p.y * 1.08, p.z * 2.15 - 0.008)))

    # 2. Brain_Overload: swell giant pink brain radially +15% during charge/laser/overcharge!
    brain_center = Vector((0.0, 0.17, 1.32))
    add_shape_key(brain, "Brain_Overload", lambda p: brain_center + (p - brain_center) * 1.15)

    # 3. Eyes_Strain: intense squint under psychic strain!
    for ep in eye_parts:
        if "Eye_" in ep.name or "EyeRim_" in ep.name:
            add_shape_key(ep, "Eyes_Strain", lambda p: Vector((p.x, p.y, p.z * 0.56)))

    # Author all 6 gameplay actions
    build_actions(arm_obj)

    # Reset scene frame to rest/neutral pose before saving & pack all textures
    arm_obj.animation_data.action = bpy.data.actions["Idle"]
    bpy.context.scene.frame_set(1)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_OUT))

    # Count triangles in LOW
    tri_count = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in col_low.objects if o.type == "MESH")
    print(f"Saved {BLEND_OUT} | LOW meshes={len(col_low.objects)} | tris={tri_count}")

    # Export GLB with all actions, morph shape keys, and WebP-compressed packed textures
    GLB_OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in list(col_low.objects) + [arm_obj, sock]:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    bpy.ops.export_scene.gltf(
        filepath=str(GLB_OUT),
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_skins=True,
        export_morph=True,
        export_morph_normal=True,
        export_image_format="WEBP",
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
    )
    print(f"Exported {GLB_OUT} ({GLB_OUT.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
