"""Draws the home-screen icon: a cardboard box on a green square.

Writes icons/icon-512.png, icons/icon-192.png and icons/apple-touch-icon.png
(180 px; iPhone rounds the corners itself). Reads nothing.
Run: /users/dfriesen/miniforge3/envs/geoenv/bin/python tools/make_icons.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

ICON_DIR = Path(__file__).resolve().parent.parent / "icons"
SIZE = 512

GREEN = (31, 111, 99)
BOX = (214, 168, 108)
BOX_SHADE = (184, 138, 80)
TAPE = (240, 226, 196)

ICON_DIR.mkdir(exist_ok=True)
image = Image.new("RGB", (SIZE, SIZE), GREEN)
draw = ImageDraw.Draw(image)

# Box body, then a darker lid strip, then a strip of tape down the middle.
draw.rounded_rectangle((116, 156, 396, 396), radius=18, fill=BOX)
draw.rectangle((116, 156, 396, 216), fill=BOX_SHADE)
draw.rectangle((236, 156, 276, 300), fill=TAPE)

image.save(ICON_DIR / "icon-512.png")
image.resize((192, 192), Image.LANCZOS).save(ICON_DIR / "icon-192.png")
image.resize((180, 180), Image.LANCZOS).save(ICON_DIR / "apple-touch-icon.png")
print("Wrote icons to", ICON_DIR)
