#!/usr/bin/env python3
"""Generate faithful MS-Paint-inspired 1024x1024 procedural textures for CH_MouseBrain."""
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / "textures"
OUT.mkdir(parents=True, exist_ok=True)
SIZE = 1024


def smooth_curve(pts: list[tuple[float, float]], samples_per_seg: int = 12) -> list[tuple[float, float]]:
    """Catmull-Rom spline interpolation for organic hand-drawn curves."""
    if len(pts) < 2:
        return pts
    ext = [pts[0]] + list(pts) + [pts[-1]]
    out: list[tuple[float, float]] = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for s in range(samples_per_seg):
            t = s / samples_per_seg
            t2 = t * t
            t3 = t2 * t
            x = 0.5 * (
                (2 * p1[0])
                + (-p0[0] + p2[0]) * t
                + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
            )
            y = 0.5 * (
                (2 * p1[1])
                + (-p0[1] + p2[1]) * t
                + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
            )
            out.append((x, y))
    out.append(pts[-1])
    return out


def make_brain_textures() -> None:
    """Bubblegum pink brain with smooth organic wavy gyri folds + neon pink emissive veins."""
    albedo = Image.new("RGB", (SIZE, SIZE), (242, 160, 188))  # #F2A0BC
    bump = Image.new("L", (SIZE, SIZE), 215)
    emissive = Image.new("RGB", (SIZE, SIZE), (16, 4, 10))

    ad = ImageDraw.Draw(albedo)
    bd = ImageDraw.Draw(bump)
    ed = ImageDraw.Draw(emissive)

    rng = random.Random(42)

    # Soft organic pink tone mottling
    soft_layer = Image.new("RGB", (SIZE, SIZE), (242, 160, 188))
    sd = ImageDraw.Draw(soft_layer)
    for _ in range(90):
        cx = rng.randint(0, SIZE)
        cy = rng.randint(0, SIZE)
        rx = rng.randint(40, 120)
        ry = rng.randint(35, 110)
        col = (
            rng.randint(232, 250),
            rng.randint(145, 174),
            rng.randint(176, 200),
        )
        sd.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=col)
    albedo = soft_layer.filter(ImageFilter.GaussianBlur(radius=18))
    ad = ImageDraw.Draw(albedo)

    # Characteristic wavy hand-drawn vertical brain folds (matching the Paint drawing!)
    num_cols = 10
    for i in range(num_cols):
        base_x = (i + 0.5) * (SIZE / num_cols)
        pts = []
        steps = 140
        phase = rng.uniform(0, math.tau)
        for s in range(steps + 1):
            t = s / steps
            y = t * SIZE
            x = (
                base_x
                + math.sin(t * math.pi * 6.0 + phase) * 16.0
                + math.sin(t * math.pi * 11.0 + i * 1.7) * 7.5
            )
            pts.append((x, y))
        # Wide rounded shading groove
        ad.line(pts, fill=(214, 112, 148), width=18, joint="curve")
        bd.line(pts, fill=100, width=26, joint="curve")
        # Crisp dark hand-drawn sulcus crease
        ad.line(pts, fill=(76, 42, 58), width=6, joint="curve")
        bd.line(pts, fill=35, width=9, joint="curve")
        # Glowing neon magenta channel
        ed.line(pts, fill=(255, 52, 165), width=11, joint="curve")
        ed.line(pts, fill=(255, 185, 230), width=4, joint="curve")

    # Staggered organic partial-width sulci arcs connecting between wavy vertical gyri (NOT a grid!)
    for _ in range(18):
        x0 = rng.randint(40, SIZE - 140)
        y0 = rng.randint(40, SIZE - 40)
        span = rng.randint(85, 190)
        arc_h = rng.uniform(-34, 34)
        ctrl = [
            (x0, y0),
            (x0 + span * 0.35, y0 + arc_h),
            (x0 + span * 0.72, y0 - arc_h * 0.65),
            (x0 + span, y0 + rng.uniform(-16, 16)),
        ]
        pts = smooth_curve(ctrl, 16)
        ad.line(pts, fill=(212, 112, 148), width=16, joint="curve")
        ad.line(pts, fill=(78, 42, 58), width=5, joint="curve")
        bd.line(pts, fill=55, width=18, joint="curve")
        ed.line(pts, fill=(255, 62, 172), width=8, joint="curve")

    bump = bump.filter(ImageFilter.GaussianBlur(radius=5)).convert("RGB")
    emissive = emissive.filter(ImageFilter.GaussianBlur(radius=2))

    albedo.save(OUT / "brain_albedo.png")
    bump.save(OUT / "brain_bump.png")
    emissive.save(OUT / "brain_emissive.png")


def make_head_texture() -> None:
    """Cool medium-grey mouse head texture with organic hand-drawn strained forehead/temple veins."""
    img = Image.new("RGB", (SIZE, SIZE), (168, 173, 181))  # #A8ADB5
    d = ImageDraw.Draw(img)

    # Smooth top-to-bottom subtle shading (darker slightly right under brain rim)
    for y in range(SIZE):
        t = y / SIZE
        delta = int((0.46 - t) * 14)
        rim = max(0.0, 1.0 - y / 95.0) * 16
        c_r = max(0, min(255, int(168 + delta - rim)))
        c_g = max(0, min(255, int(173 + delta - rim)))
        c_b = max(0, min(255, int(181 + delta - rim)))
        d.line([(0, y), (SIZE, y)], fill=(c_r, c_g, c_b))

    vein_ink = (26, 28, 34)
    vein_halo = (118, 122, 132)

    # UV layout for planar side projection on Mesh_Head:
    # u = 0.0 (back of skull) -> u = 1.0 (snout tip)
    # Pillow y = 0 (top under brain) -> y = 1024 (chin/neck)
    # Place bold iconic squiggly dark veins across u ∈ [0.16, 0.56], y ∈ [190, 560] so ALL veins are clearly visible below the brain!
    curves = [
        # Rear skull squiggle (under brain rear bulge)
        [(185, 360), (212, 342), (206, 398), (238, 420), (226, 468), (258, 488)],
        [(212, 345), (255, 336), (265, 372)],
        # Main temple bulging vein
        [(295, 255), (288, 315), (322, 348), (300, 405), (336, 448), (312, 495), (346, 528)],
        [(288, 315), (254, 345), (264, 386)],
        [(322, 348), (358, 362), (372, 402)],
        [(308, 440), (274, 468), (282, 505)],
        # Mid-cheek fork
        [(402, 235), (388, 290), (420, 326), (398, 385), (432, 430), (414, 472)],
        [(388, 290), (356, 310)],
        [(420, 326), (456, 348), (446, 392)],
        # Forehead strained veins above & behind eye
        [(486, 200), (478, 250), (508, 282), (488, 332), (522, 360)],
        [(508, 282), (546, 296), (558, 328)],
        [(478, 250), (448, 268), (456, 300)],
    ]

    for ctrl in curves:
        pts = smooth_curve(ctrl, 16)
        d.line(pts, fill=vein_halo, width=15, joint="curve")
    for ctrl in curves:
        pts = smooth_curve(ctrl, 16)
        d.line(pts, fill=vein_ink, width=8, joint="curve")

    img = img.filter(ImageFilter.SMOOTH)
    img.save(OUT / "head_albedo.png")


def make_vest_texture() -> None:
    """Golden-mustard yellow waistcoat fabric texture with subtle shading and dark ink trim."""
    img = Image.new("RGB", (SIZE, SIZE), (236, 172, 14))  # #ECAC0E
    d = ImageDraw.Draw(img)
    rng = random.Random(7)
    for y in range(0, SIZE, 4):
        shade = rng.randint(-5, 5)
        d.line([(0, y), (SIZE, y)], fill=(236 + shade, 172 + shade, max(0, 14 + shade)), width=2)
    for y in range(SIZE):
        t = y / SIZE
        if t > 0.65:
            k = (t - 0.65) / 0.35
            d.line([(0, y), (SIZE, y)], fill=(int(236 - 20 * k), int(172 - 20 * k), int(14 - 4 * k)))
    d.rectangle((0, SIZE - 16, SIZE, SIZE), fill=(30, 26, 22))
    img.save(OUT / "vest_albedo.png")


def make_shirt_texture() -> None:
    """Vibrant cerulean blue shirt texture with crisp ink edge detail."""
    img = Image.new("RGB", (SIZE, SIZE), (28, 162, 243))  # #1CA2F3
    d = ImageDraw.Draw(img)
    rng = random.Random(19)
    for y in range(0, SIZE, 6):
        s = rng.randint(-4, 4)
        d.line(
            [(0, y), (SIZE, y)],
            fill=(max(0, min(255, 28 + s)), max(0, min(255, 162 + s)), max(0, min(255, 243 + s))),
            width=3,
        )
    d.rectangle((0, SIZE - 16, SIZE, SIZE), fill=(24, 34, 52))
    img.save(OUT / "shirt_albedo.png")


def make_frill_texture() -> None:
    """Crisp bright white ruffled throat cravat/placket with sketchy black ink crosshatch lines."""
    img = Image.new("RGB", (SIZE, SIZE), (248, 250, 254))
    d = ImageDraw.Draw(img)
    rng = random.Random(101)
    for i in range(0, SIZE, 84):
        pts = [(i + rng.randint(-12, 12), y) for y in range(0, SIZE + 1, 32)]
        d.line(smooth_curve(pts, 8), fill=(20, 24, 30), width=12, joint="curve")
    for _ in range(75):
        x = rng.randint(0, SIZE)
        y = rng.randint(0, SIZE)
        w = rng.randint(48, 120)
        h = rng.randint(28, 65)
        d.arc((x, y, x + w, y + h), start=rng.randint(0, 180), end=rng.randint(190, 360), fill=(18, 22, 28), width=10)
    img.save(OUT / "frill_albedo.png")


def main() -> None:
    make_brain_textures()
    make_head_texture()
    make_vest_texture()
    make_shirt_texture()
    make_frill_texture()
    print(f"Generated smooth hand-drawn textures in {OUT}")


if __name__ == "__main__":
    main()
