#!/usr/bin/env python3
"""Crop the drawn MouseBrain character from the Paint monitor photo and build a clean RGBA silhouette matte."""
from collections import deque
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "ref" / "original_photo.jpg"
RAW_OUT = ROOT / "ref" / "mouse_profile_raw.png"
MATTE_OUT = ROOT / "ref" / "mouse_profile_matte.png"


def main() -> None:
    img = Image.open(SRC).convert("RGB")
    w, h = img.size
    # In the 2000x1505 photo, the drawn mouse sits in roughly the lower-right-center of the Paint canvas.
    # Crop generously first so nothing of the brain, snout, or vest bottom is clipped.
    crop_box = (int(w * 0.43), int(h * 0.365), int(w * 0.745), int(h * 0.733))
    cropped = img.crop(crop_box)
    cropped.save(RAW_OUT)

    # Flood-fill the off-white/light-grey Paint canvas background from all border pixels.
    # Keep colored pixels (pink brain, yellow vest, blue shirt), medium grey head, and dark ink outlines.
    # Also keep enclosed whites (eye, buck tooth, chest frill) because flood-fill only traverses exterior background.
    cw, ch = cropped.size
    px = cropped.load()

    def is_bg(r: int, g: int, b: int) -> bool:
        sat = max(r, g, b) - min(r, g, b)
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        # Monitor photo of white Paint canvas has cool/neutral light tint (~155..245 lum, low saturation).
        # Keep the mouse head grey (with ink border) and avoid stray moire fringe streaks.
        return sat < 28 and lum > 152

    visited = bytearray(cw * ch)
    bg_mask = bytearray(cw * ch)
    q: deque[tuple[int, int]] = deque()

    for x in range(cw):
        for y in (0, ch - 1):
            idx = y * cw + x
            if not visited[idx]:
                visited[idx] = 1
                q.append((x, y))
    for y in range(ch):
        for x in (0, cw - 1):
            idx = y * cw + x
            if not visited[idx]:
                visited[idx] = 1
                q.append((x, y))

    while q:
        x, y = q.popleft()
        r, g, b = px[x, y]
        if not is_bg(r, g, b):
            continue
        idx = y * cw + x
        bg_mask[idx] = 1
        if x > 0 and not visited[idx - 1]:
            visited[idx - 1] = 1
            q.append((x - 1, y))
        if x + 1 < cw and not visited[idx + 1]:
            visited[idx + 1] = 1
            q.append((x + 1, y))
        if y > 0 and not visited[idx - cw]:
            visited[idx - cw] = 1
            q.append((x, y - 1))
        if y + 1 < ch and not visited[idx + cw]:
            visited[idx + cw] = 1
            q.append((x, y + 1))

    rgba = cropped.convert("RGBA")
    apx = rgba.load()
    min_x, min_y, max_x, max_y = cw, ch, 0, 0
    for y in range(ch):
        for x in range(cw):
            idx = y * cw + x
            if bg_mask[idx]:
                apx[x, y] = (0, 0, 0, 0)
            else:
                if x < min_x:
                    min_x = x
                if y < min_y:
                    min_y = y
                if x > max_x:
                    max_x = x
                if y > max_y:
                    max_y = y

    # Also remove tiny stray MS Paint cursor diamond / dust speckles disconnected from the main character
    # by keeping only the largest 4-connected opaque component (with small 2px dilation tolerance).
    fg = bytearray(cw * ch)
    for y in range(ch):
        for x in range(cw):
            if apx[x, y][3] > 0:
                fg[y * cw + x] = 1

    comp_vis = bytearray(cw * ch)
    best_comp: list[int] = []
    for y in range(ch):
        for x in range(cw):
            start = y * cw + x
            if not fg[start] or comp_vis[start]:
                continue
            stack = [start]
            comp_vis[start] = 1
            comp = []
            while stack:
                cur = stack.pop()
                comp.append(cur)
                cx = cur % cw
                cy = cur // cw
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < cw and 0 <= ny < ch:
                        nidx = ny * cw + nx
                        if fg[nidx] and not comp_vis[nidx]:
                            comp_vis[nidx] = 1
                            stack.append(nidx)
            if len(comp) > len(best_comp):
                best_comp = comp

    keep = bytearray(cw * ch)
    for idx in best_comp:
        keep[idx] = 1

    min_x, min_y, max_x, max_y = cw, ch, 0, 0
    for y in range(ch):
        for x in range(cw):
            idx = y * cw + x
            if not keep[idx]:
                apx[x, y] = (0, 0, 0, 0)
            else:
                if x < min_x:
                    min_x = x
                if y < min_y:
                    min_y = y
                if x > max_x:
                    max_x = x
                if y > max_y:
                    max_y = y

    # Tighten crop with clean 24px padding
    pad = 24
    tight = (
        max(0, min_x - pad),
        max(0, min_y - pad),
        min(cw, max_x + pad),
        min(ch, max_y + pad),
    )
    matte = rgba.crop(tight)
    # Soften 1px fringe slightly
    alpha = matte.getchannel("A").filter(ImageFilter.MedianFilter(3))
    matte.putalpha(alpha)
    matte.save(MATTE_OUT)
    cropped.crop(tight).save(RAW_OUT)
    print(f"Saved {RAW_OUT} ({matte.size}) and {MATTE_OUT} ({matte.size})")


if __name__ == "__main__":
    main()
