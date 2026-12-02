"""Build six independent 96px pixel-art currency SVGs for the asset manifest."""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "assets" / "currency"
PREVIEW = ROOT / "work" / "currency-preview"
COLORS = {
    "plum": "#2b1038",
    "shadow": "#551548",
    "pink": "#f44f9d",
    "light_pink": "#ff9bc6",
    "cream": "#fff3df",
    "gold": "#ffc65b",
    "orange": "#f79a57",
    "coral": "#f06770",
    "lavender": "#ae84e8",
    "violet": "#7252ba",
    "mint": "#80e6cc",
    "green": "#67c88d",
    "dark_green": "#247466",
    "white": "#ffffff",
}


def box(draw: ImageDraw.ImageDraw, xy: tuple[int, int, int, int], color: str) -> None:
    draw.rectangle(xy, fill=COLORS[color])


def polygon(draw: ImageDraw.ImageDraw, points: list[tuple[int, int]], color: str) -> None:
    draw.polygon(points, fill=COLORS[color])


def base(face: str) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    image = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    for bounds, color in [
        ((3, 3, 28, 28), "plum"),
        ((4, 4, 27, 27), "shadow"),
        ((5, 5, 26, 26), "pink"),
        ((7, 7, 24, 24), "plum"),
        ((8, 8, 23, 23), face),
    ]:
        draw.ellipse(bounds, fill=COLORS[color])
    box(draw, (8, 5, 10, 5), "light_pink")
    box(draw, (6, 8, 6, 10), "light_pink")
    box(draw, (22, 26, 24, 26), "light_pink")
    box(draw, (26, 21, 26, 23), "light_pink")
    return image, draw


def btc() -> Image.Image:
    image, d = base("gold")
    box(d, (10, 11, 11, 20), "orange")
    box(d, (14, 10, 15, 21), "plum")
    box(d, (12, 12, 19, 13), "plum")
    box(d, (19, 14, 20, 15), "plum")
    box(d, (12, 16, 19, 17), "plum")
    box(d, (20, 18, 21, 19), "plum")
    box(d, (12, 20, 19, 21), "plum")
    box(d, (17, 14, 18, 15), "cream")
    box(d, (17, 18, 19, 19), "cream")
    box(d, (13, 9, 13, 11), "plum")
    box(d, (17, 9, 17, 11), "plum")
    box(d, (13, 22, 13, 23), "plum")
    box(d, (17, 22, 17, 23), "plum")
    return image


def eth() -> Image.Image:
    image, d = base("violet")
    polygon(d, [(16, 7), (9, 17), (16, 19)], "cream")
    polygon(d, [(16, 7), (23, 17), (16, 19)], "light_pink")
    polygon(d, [(9, 18), (16, 24), (16, 20)], "lavender")
    polygon(d, [(23, 18), (16, 24), (16, 20)], "plum")
    polygon(d, [(16, 9), (12, 16), (16, 17)], "light_pink")
    box(d, (16, 8, 16, 14), "white")
    return image


def sol() -> Image.Image:
    image, d = base("plum")
    polygon(d, [(11, 10), (23, 10), (20, 13), (8, 13)], "mint")
    polygon(d, [(8, 15), (20, 15), (23, 18), (11, 18)], "pink")
    polygon(d, [(11, 20), (23, 20), (20, 23), (8, 23)], "lavender")
    box(d, (12, 10, 20, 10), "cream")
    box(d, (10, 20, 18, 20), "light_pink")
    return image


def doge() -> Image.Image:
    image, d = base("gold")
    polygon(d, [(9, 11), (7, 9), (8, 17), (11, 18)], "orange")
    polygon(d, [(23, 11), (25, 9), (24, 17), (21, 18)], "orange")
    d.ellipse((10, 9, 22, 22), fill=COLORS["orange"])
    polygon(d, [(11, 15), (16, 17), (21, 15), (20, 22), (12, 22)], "cream")
    box(d, (12, 13, 13, 14), "plum")
    box(d, (19, 13, 20, 14), "plum")
    box(d, (15, 17, 17, 18), "plum")
    box(d, (16, 19, 16, 20), "plum")
    box(d, (13, 20, 14, 20), "light_pink")
    box(d, (19, 20, 20, 20), "light_pink")
    return image


def shib() -> Image.Image:
    image, d = base("plum")
    polygon(d, [(8, 16), (10, 7), (15, 12)], "coral")
    polygon(d, [(24, 16), (22, 7), (17, 12)], "coral")
    polygon(d, [(10, 13), (11, 9), (13, 13)], "light_pink")
    polygon(d, [(22, 13), (21, 9), (19, 13)], "light_pink")
    d.ellipse((8, 11, 24, 24), fill=COLORS["coral"])
    polygon(d, [(10, 17), (16, 14), (22, 17), (20, 23), (12, 23)], "cream")
    box(d, (11, 15, 13, 16), "plum")
    box(d, (19, 15, 21, 16), "plum")
    box(d, (15, 18, 17, 19), "plum")
    box(d, (16, 20, 16, 21), "plum")
    return image


def pepe() -> Image.Image:
    image, d = base("plum")
    d.ellipse((7, 12, 24, 24), fill=COLORS["green"])
    d.ellipse((8, 8, 14, 16), fill=COLORS["mint"])
    d.ellipse((18, 8, 24, 16), fill=COLORS["mint"])
    box(d, (11, 10, 12, 13), "plum")
    box(d, (20, 10, 21, 13), "plum")
    box(d, (10, 17, 11, 17), "dark_green")
    box(d, (22, 17, 23, 17), "dark_green")
    box(d, (12, 20, 20, 20), "dark_green")
    box(d, (14, 21, 18, 21), "dark_green")
    box(d, (14, 19, 18, 19), "light_pink")
    return image


ART = {"btc": btc, "eth": eth, "sol": sol, "doge": doge, "shib": shib, "pepe": pepe}


def write_svg(name: str, image: Image.Image) -> None:
    pixels = image.load()
    lines = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96" shape-rendering="crispEdges">',
        f"  <title>{name.upper()} pixel icon</title>",
    ]
    for y in range(32):
        x = 0
        while x < 32:
            color = pixels[x, y]
            if color[3] == 0:
                x += 1
                continue
            end = x + 1
            while end < 32 and pixels[end, y] == color:
                end += 1
            lines.append(
                f'  <rect x="{x * 3}" y="{y * 3}" width="{(end - x) * 3}" height="3" fill="#{color[0]:02x}{color[1]:02x}{color[2]:02x}"/>'
            )
            x = end
    lines.append("</svg>")
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{name}.svg").write_text("\n".join(lines) + "\n", encoding="utf-8")
    PREVIEW.mkdir(parents=True, exist_ok=True)
    image.resize((384, 384), Image.Resampling.NEAREST).save(PREVIEW / f"{name}.png")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("currency", choices=ART)
    args = parser.parse_args()
    write_svg(args.currency, ART[args.currency]())


if __name__ == "__main__":
    main()
