#!/usr/bin/env python3
from pathlib import Path

from PIL import Image

src = Path("/workspace/docs/screenshots/strawberry-binary-export.png")
img = Image.open(src).convert("RGB")
px = img.load()
w, h = img.size
min_x, min_y, max_x, max_y = w, h, 0, 0
for y in range(h):
    for x in range(w):
        r, g, b = px[x, y]
        if r + g + b > 18:
            min_x = min(min_x, x)
            min_y = min(min_y, y)
            max_x = max(max_x, x)
            max_y = max(max_y, y)

pad = 48
box = (
    max(0, min_x - pad),
    max(0, min_y - pad),
    min(w, max_x + pad + 1),
    min(h, max_y + pad + 1),
)
cropped = img.crop(box)
out = Path("/workspace/docs/screenshots/strawberry-binary.png")
cropped.save(out)
Path("/opt/cursor/artifacts/strawberry-binary.png").write_bytes(out.read_bytes())
print("cropped", cropped.size)
