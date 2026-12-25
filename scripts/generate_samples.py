#!/usr/bin/env python3
"""Generate bundled sample images for Glyph."""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

OUT = Path(__file__).resolve().parents[1] / "public" / "samples"
OUT.mkdir(parents=True, exist_ok=True)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def mix(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return (
        int(lerp(c1[0], c2[0], t)),
        int(lerp(c1[1], c2[1], t)),
        int(lerp(c1[2], c2[2], t)),
    )


def portrait() -> Image.Image:
    w, h = 900, 1100
    img = Image.new("RGB", (w, h), (4, 4, 6))
    px = img.load()
    cx, cy = w * 0.50, h * 0.40

    for y in range(h):
        for x in range(w):
            nx = (x - cx) / (w * 0.34)
            ny = (y - cy) / (h * 0.30)
            r = math.sqrt(nx * nx + ny * ny * 0.92)
            # studio vignette
            vx = (x / w - 0.5) * 1.4
            vy = (y / h - 0.42) * 1.2
            vig = max(0.0, 1.0 - math.sqrt(vx * vx + vy * vy))
            light = max(0.0, 1.0 - math.sqrt(((x / w) - 0.38) ** 2 + ((y / h) - 0.28) ** 2) * 1.55)
            base = 8 + int(18 * vig)

            # head
            if r < 1.02:
                shade = 0.16 + 0.84 * light
                # cheek hollow
                cheek = math.exp(-((nx + 0.28) ** 2 * 8 + (ny - 0.18) ** 2 * 10))
                shade *= 1.0 - 0.28 * cheek
                # forehead highlight
                brow = math.exp(-(nx * nx * 6 + (ny + 0.42) ** 2 * 14))
                shade = min(1.0, shade + 0.28 * brow)
                # jaw shadow
                jaw = max(0.0, ny - 0.35) * 0.45
                shade = max(0.08, shade - jaw)
                skin = mix((28, 18, 16), (244, 214, 186), shade)
                # hair mass
                hair_r = math.sqrt(((x - cx) / (w * 0.38)) ** 2 + ((y - (cy - 40)) / (h * 0.34)) ** 2)
                if y < cy - 20 and hair_r < 1.08 and r > 0.78:
                    hair = mix((12, 10, 12), (48, 40, 38), light * 0.7)
                    px[x, y] = hair
                    continue
                if y < cy - 70 and r < 0.98:
                    hair = mix((10, 8, 10), (56, 46, 42), light)
                    px[x, y] = hair
                    continue
                px[x, y] = skin
            else:
                # shoulders
                sx = (x - cx) / (w * 0.46)
                sy = (y - h * 0.78) / (h * 0.22)
                if y > h * 0.62 and sx * sx + sy * sy * 0.55 < 1.05:
                    cloth = mix((10, 10, 14), (38, 40, 52), light * 0.55 + 0.15)
                    px[x, y] = cloth
                else:
                    px[x, y] = (base, base, base + 2)

    draw = ImageDraw.Draw(img, "RGBA")
    # eyes
    for ex, ey in ((cx - 78, cy - 18), (cx + 78, cy - 18)):
        draw.ellipse((ex - 28, ey - 14, ex + 28, ey + 16), fill=(236, 228, 220, 255))
        draw.ellipse((ex - 12, ey - 12, ex + 12, ey + 14), fill=(42, 58, 72, 255))
        draw.ellipse((ex - 5, ey - 6, ex + 5, ey + 6), fill=(8, 8, 10, 255))
        draw.ellipse((ex + 3, ey - 8, ex + 8, ey - 3), fill=(255, 255, 255, 210))
    # brows
    draw.arc((cx - 118, cy - 62, cx - 38, cy - 18), 200, 340, fill=(48, 32, 28, 255), width=6)
    draw.arc((cx + 38, cy - 62, cx + 118, cy - 18), 200, 340, fill=(48, 32, 28, 255), width=6)
    # nose
    draw.polygon(
        [(cx, cy - 8), (cx - 16, cy + 62), (cx + 16, cy + 62)],
        fill=(168, 122, 104, 90),
    )
    draw.ellipse((cx - 18, cy + 52, cx - 4, cy + 68), fill=(92, 58, 50, 180))
    draw.ellipse((cx + 4, cy + 52, cx + 18, cy + 68), fill=(92, 58, 50, 180))
    # lips
    draw.ellipse((cx - 42, cy + 108, cx + 42, cy + 142), fill=(148, 72, 78, 230))
    draw.arc((cx - 40, cy + 112, cx + 40, cy + 138), 10, 170, fill=(92, 36, 42, 255), width=3)
    # neck
    draw.rectangle((cx - 38, cy + 168, cx + 38, h * 0.70), fill=(186, 142, 122, 255))

    img = img.filter(ImageFilter.GaussianBlur(radius=0.8))
    img = ImageEnhance.Contrast(img).enhance(1.18)
    img = ImageEnhance.Sharpness(img).enhance(1.2)
    return img


def landscape() -> Image.Image:
    w, h = 1200, 800
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        t = y / (h - 1)
        if t < 0.52:
            sky = mix((18, 22, 48), (232, 146, 78), t / 0.52)
            sky = mix(sky, (255, 214, 150), max(0.0, 1.0 - abs(t - 0.42) * 6) * 0.35)
        else:
            sky = mix((46, 38, 42), (12, 14, 18), (t - 0.52) / 0.48)
        for x in range(w):
            px[x, y] = sky

    draw = ImageDraw.Draw(img, "RGBA")
    # sun
    draw.ellipse((760, 150, 980, 370), fill=(255, 214, 120, 255))
    draw.ellipse((790, 180, 950, 340), fill=(255, 236, 180, 255))

    def mountain(points, color):
        draw.polygon(points, fill=color)

    mountain([(0, 430), (180, 250), (340, 390), (520, 210), (760, 400), (980, 260), (1200, 390), (1200, 800), (0, 800)], (28, 32, 48, 255))
    mountain([(0, 500), (220, 340), (410, 470), (640, 300), (860, 480), (1080, 360), (1200, 450), (1200, 800), (0, 800)], (18, 22, 32, 255))
    mountain([(0, 590), (260, 470), (500, 560), (740, 430), (980, 560), (1200, 500), (1200, 800), (0, 800)], (10, 12, 16, 255))

    # water reflection bands
    for i, y in enumerate(range(620, 800, 8)):
        alpha = 40 + (i % 3) * 18
        draw.line((0, y, w, y + 2), fill=(255, 186, 110, alpha), width=2)

    img = img.filter(ImageFilter.GaussianBlur(radius=0.6))
    img = ImageEnhance.Contrast(img).enhance(1.12)
    return img


def neon() -> Image.Image:
    w, h = 1000, 1000
    img = Image.new("RGB", (w, h), (6, 4, 12))
    px = img.load()
    for y in range(h):
        for x in range(w):
            nx, ny = x / w, y / h
            v = 10 + int(18 * (1 - math.hypot(nx - 0.5, ny - 0.5)))
            px[x, y] = (v, v // 2, v + 8)

    draw = ImageDraw.Draw(img, "RGBA")
    # concentric rings
    colors = [
        (255, 56, 120, 230),
        (255, 168, 48, 230),
        (48, 220, 196, 230),
        (88, 120, 255, 230),
        (220, 80, 255, 230),
    ]
    cx, cy = 500, 500
    for i, col in enumerate(colors):
        r = 120 + i * 70
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=col, width=28)

    # geometric shards
    draw.polygon([(120, 180), (280, 80), (240, 260)], fill=(255, 72, 96, 230))
    draw.polygon([(760, 140), (920, 220), (800, 340)], fill=(48, 210, 255, 230))
    draw.polygon([(140, 760), (300, 700), (260, 900)], fill=(255, 196, 48, 230))
    draw.polygon([(720, 740), (900, 680), (860, 900)], fill=(120, 255, 140, 230))
    draw.regular_polygon((500, 500, 92), 6, rotation=18, fill=(255, 255, 255, 240))
    draw.regular_polygon((500, 500, 48), 6, rotation=18, fill=(12, 8, 20, 255))

    img = img.filter(ImageFilter.GaussianBlur(radius=0.7))
    img = ImageEnhance.Contrast(img).enhance(1.15)
    img = ImageEnhance.Color(img).enhance(1.2)
    return img


def main() -> None:
    portrait().save(OUT / "retrato.png", optimize=True)
    landscape().save(OUT / "paisagem.png", optimize=True)
    neon().save(OUT / "neon.png", optimize=True)
    print(f"wrote samples to {OUT}")


if __name__ == "__main__":
    main()
