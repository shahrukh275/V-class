#!/usr/bin/env python3
"""Render the V-Class icon from its SVG source into every size the app and installer need.

Run from the repository root:

    python3 scripts/make-icons.py

Needs `cairosvg` and `pillow` (image build tools, not runtime dependencies of the app):

    pip install cairosvg pillow

The SVG is the single source of truth: editing `assets/icon.svg` and re-running this script updates
the window icon, the favicon and the installer's .ico together, so they can never drift apart.
"""
from pathlib import Path

import cairosvg
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SVG = ROOT / "assets" / "icon.svg"
PUBLIC = ROOT / "apps" / "web" / "public"
PNG_SIZES = (512, 256, 128, 64, 32)
ICO_SIZES = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]


def render(size: int, out: Path) -> Path:
    cairosvg.svg2png(url=str(SVG), write_to=str(out), output_width=size, output_height=size)
    return out


def main() -> None:
    made = []
    for size in PNG_SIZES:
        made.append(render(size, ROOT / "assets" / f"icon-{size}.png"))

    # Windows wants a real multi-resolution .ico; one bitmap scaled by the shell looks blurry.
    big = Image.open(ROOT / "assets" / "icon-256.png")
    big.save(ROOT / "assets" / "icon.ico", sizes=ICO_SIZES)
    made.append(ROOT / "assets" / "icon.ico")

    # the web app and the PWA manifest
    render(512, PUBLIC / "icon-512.png")
    render(192, PUBLIC / "icon-192.png")
    render(32, PUBLIC / "favicon-32.png")
    Image.open(PUBLIC / "favicon-32.png").save(PUBLIC / "favicon.ico", sizes=[(16, 16), (32, 32)])
    made += [PUBLIC / "icon-512.png", PUBLIC / "icon-192.png", PUBLIC / "favicon.ico"]

    # maskable: a launcher may crop to a circle, so the artwork sits inside the safe area and the
    # background bleeds to every edge instead of keeping the rounded corners
    square = Image.new("RGB", (512, 512), "#0b2136")
    art = Image.open(render(410, ROOT / "assets" / ".maskable-art.png")).convert("RGBA")
    square.paste(art, ((512 - art.width) // 2, (512 - art.height) // 2), art)
    square.save(PUBLIC / "icon-512-maskable.png", optimize=True)
    (ROOT / "assets" / ".maskable-art.png").unlink()
    made.append(PUBLIC / "icon-512-maskable.png")

    for path in made:
        print(f"{path.relative_to(ROOT)}  {path.stat().st_size} bytes")


if __name__ == "__main__":
    main()
