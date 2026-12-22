#!/usr/bin/env python3
"""Generate rich stylized tabby fur textures for CH_KitchenCat."""
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / "textures"
OUT.mkdir(parents=True, exist_ok=True)
SIZE = 512


def make_cat_textures() -> None:
    rng = random.Random(314)
    img = Image.new("RGB", (SIZE, SIZE), (229, 122, 37))  # #E57A25 ginger orange
    d = ImageDraw.Draw(img)

    # Soft mottled orange coat
    for _ in range(140):
        x = rng.randint(0, SIZE)
        y = rng.randint(0, SIZE)
        rx = rng.randint(18, 60)
        ry = rng.randint(12, 40)
        col = (rng.randint(215, 244), rng.randint(108, 140), rng.randint(28, 52))
        d.ellipse((x - rx, y - ry, x + rx, y + ry), fill=col)

    # Bold darker ginger-brown tabby stripes
    for i in range(9):
        cx = int((i + 0.5) * SIZE / 9)
        pts = []
        for s in range(24):
            t = s / 23.0
            y = t * SIZE
            x = cx + math.sin(t * math.pi * 3.0 + i * 0.8) * 14
            pts.append((x, y))
        d.line(pts, fill=(156, 64, 16), width=rng.randint(16, 26), joint="curve")

    img = img.filter(ImageFilter.GaussianBlur(radius=3))
    img.save(OUT / "cat_tabby.png")
    print(f"Generated cat texture in {OUT}")


if __name__ == "__main__":
    make_cat_textures()
