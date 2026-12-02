"""Create deterministic pixel-art UI skins and quiet scene backgrounds."""

from __future__ import annotations

import json
import random
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public" / "assets"
PACK = ROOT / "work" / "ui-chart-supplement"
FORCE = "--force" in sys.argv

C = {
    "white": "#fffdfc",
    "cream": "#fff8fa",
    "paper": "#fff3f8",
    "pale": "#ffe7f1",
    "light": "#f9cadf",
    "pink": "#ee9ec4",
    "rose": "#d86b9e",
    "deep_rose": "#a94478",
    "plum": "#744665",
    "light_plum": "#b697ad",
    "gray": "#e8dce5",
    "mint_pale": "#e3f7ee",
    "mint": "#80cfb2",
    "mint_dark": "#4a9e85",
    "coral_pale": "#fff0f1",
    "coral": "#e27f91",
    "coral_dark": "#b3566b",
    "amber_pale": "#fff3dc",
    "amber": "#e5b65d",
    "amber_dark": "#b88438",
    "lavender": "#eee8f2",
    "violet": "#c6abcf",
}

GROUPS: list[dict] = []
CURRENT: dict | None = None


def group(number: int, name: str, note: str = "") -> None:
    global CURRENT
    CURRENT = {"number": number, "name": name, "note": note, "files": []}
    GROUPS.append(CURRENT)


def save(
    rel: str,
    image: Image.Image,
    *,
    slices: tuple[int, int, int, int] | None = None,
    inset: int = 0,
    repeat: str | None = None,
    anchor: str | None = None,
    states: str | None = None,
    alpha: bool | None = None,
) -> None:
    assert CURRENT is not None
    path = ASSETS / rel
    if path.exists() and not FORCE:
        raise FileExistsError(f"Refusing to overwrite existing asset: {path}")
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.suffix == ".webp":
        image.convert("RGB").save(path, "WEBP", lossless=True, method=6)
        has_alpha = False
    else:
        image.save(path, "PNG", optimize=True)
        has_alpha = image.mode == "RGBA" and image.getchannel("A").getextrema()[0] == 0
    if alpha is not None:
        assert has_alpha == alpha, rel
    entry: dict = {
        "path": rel.replace("\\", "/"),
        "size": list(image.size),
        "alpha": has_alpha,
    }
    if slices:
        entry["slice"] = list(slices)
        entry["content_inset"] = inset
    if repeat:
        entry["repeat"] = repeat
    if anchor:
        entry["anchor"] = anchor
    if states:
        entry["state"] = states
    CURRENT["files"].append(entry)


def rgba(size: tuple[int, int]) -> Image.Image:
    return Image.new("RGBA", size, (0, 0, 0, 0))


def box(d: ImageDraw.ImageDraw, xy: tuple[int, int, int, int], fill: str, outline: str | None = None) -> None:
    d.rectangle(xy, fill=C[fill], outline=C[outline] if outline else None, width=1)


def frame(
    size: tuple[int, int],
    margin: int,
    fill: str | None = "cream",
    edge: str = "pink",
    shadow: str = "plum",
    style: str = "plain",
    cuts: tuple[int, int, int, int] = (16, 16, 16, 16),
) -> Image.Image:
    w, h = size
    im = rgba(size)
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = margin, margin, w - margin - 1, h - margin - 1
    if fill:
        box(d, (x0 + 1, y0 + 1, x1 - 1, y1 - 1), fill)
    d.rectangle((x0, y0, x1, y1), outline=C[shadow], width=1)
    d.rectangle((x0 + 2, y0 + 2, x1 - 2, y1 - 2), outline=C[edge], width=1)
    if style in ("double", "ribbon"):
        d.line((x0 + cuts[0], y0 + 4, x1 - cuts[2], y0 + 4), fill=C["light"], width=1)
        d.line((x0 + cuts[0], y1 - 4, x1 - cuts[2], y1 - 4), fill=C["light"], width=1)
    if style == "ribbon":
        for x, y, dx, dy in (
            (x0 + 8, y0 + 8, 1, 1), (x1 - 8, y0 + 8, -1, 1),
            (x0 + 8, y1 - 8, 1, -1), (x1 - 8, y1 - 8, -1, -1),
        ):
            d.rectangle((x - 2, y - 2, x + 2, y + 2), fill=C["rose"])
            d.point((x + dx * 3, y + dy * 3), fill=C["plum"])
    if style == "warning":
        for x in range(x0 + cuts[0], x1 - cuts[2] + 1, 8):
            d.line((x, y0 + 1, x + 2, y0 + 1), fill=C["amber_dark"], width=1)
            d.line((x, y1 - 1, x + 2, y1 - 1), fill=C["amber_dark"], width=1)
        for y in range(y0 + cuts[1], y1 - cuts[3] + 1, 8):
            d.line((x0 + 1, y, x0 + 1, y + 2), fill=C["amber_dark"], width=1)
            d.line((x1 - 1, y, x1 - 1, y + 2), fill=C["amber_dark"], width=1)
    if style == "danger":
        for x in range(x0 + cuts[0], x1 - cuts[2] + 1, 8):
            d.line((x, y0 + 3, x + 2, y0 + 1), fill=C["coral_dark"], width=1)
            d.line((x, y1 - 1, x + 2, y1 - 3), fill=C["coral_dark"], width=1)
        for y in range(y0 + cuts[1], y1 - cuts[3] + 1, 8):
            d.line((x0 + 1, y, x0 + 3, y + 2), fill=C["coral_dark"], width=1)
            d.line((x1 - 3, y, x1 - 1, y + 2), fill=C["coral_dark"], width=1)
    if style == "receipt":
        for x in range(x0 + cuts[0], x1 - cuts[2] + 1, 4):
            d.point((x, y0), fill=(0, 0, 0, 0))
            d.point((x, y1), fill=(0, 0, 0, 0))
    return im


def button(size: tuple[int, int], kind: str, state: str) -> Image.Image:
    w, h = size
    im = rgba(size)
    d = ImageDraw.Draw(im)
    if kind == "primary":
        fill, edge = "rose", "deep_rose"
    elif kind == "long":
        fill, edge = "mint", "mint_dark"
    elif kind == "short":
        fill, edge = "coral", "coral_dark"
    else:
        fill, edge = "cream", "pink"
    if state == "hover":
        fill = {"primary": "pink", "long": "mint_pale", "short": "coral_pale"}.get(kind, "pale")
    if state == "disabled":
        fill, edge = "gray", "light_plum"
    top = 2
    bottom = h - 4
    box(d, (2, top, w - 3, bottom), fill, "plum")
    highlight_y = top + (3 if state == "pressed" else 2)
    d.line((4, highlight_y, w - 5, highlight_y),
           fill=C["white" if state == "hover" else edge], width=1)
    d.line((4, bottom - (2 if state == "pressed" else 1),
            w - 5, bottom - (2 if state == "pressed" else 1)),
           fill=C[edge], width=1)
    if kind == "long":
        d.line((7, top + 3, 15, top + 3), fill=C["mint_dark"], width=2)
    if kind == "short":
        d.line((7, bottom - 5, 15, bottom - 5), fill=C["coral_dark"], width=1)
        d.line((7, bottom - 3, 15, bottom - 3), fill=C["coral_dark"], width=1)
    return im


def scene(size: tuple[int, int], kind: str, scale: int) -> Image.Image:
    w, h = size[0] // scale, size[1] // scale
    base = {
        "trading": "cream", "portrait": "paper", "pause": "paper",
        "challenge": "paper", "failure": "gray", "settlement": "cream",
    }[kind]
    im = Image.new("RGB", (w, h), C[base])
    d = ImageDraw.Draw(im)
    rng = random.Random(len(kind) * 41)
    # Keep the data-bearing center flat; all scene props remain on the edges.
    edge = round(w * (0.12 if kind == "trading" else 0.18))
    if kind == "portrait":
        edge = 12
    if kind == "challenge":
        edge = round(w * 0.15)
    if kind == "settlement":
        edge = round(w * 0.16)
    for y in range(0, h, 9):
        color = "white" if y % 18 == 0 else base
        d.line((0, y, w - 1, y), fill=C[color], width=1)
    for i in range(40):
        x = rng.randrange(w)
        y = rng.randrange(h)
        if x < edge or x > w - edge or y < h // 10:
            d.point((x, y), fill=C["white" if i % 3 else "light"])

    if kind in ("trading", "pause", "portrait", "failure"):
        # Pixel window stays outside the central data region.
        x0 = w - edge + 5 if kind != "portrait" else w - 11
        x1 = w - 6 if kind != "portrait" else w - 3
        y0, y1 = (18, min(h - 24, 135)) if kind != "portrait" else (7, h - 17)
        box(d, (x0, y0, x1, y1), "pale", "plum")
        box(d, (x0 + 3, y0 + 3, x1 - 3, y1 - 3), "lavender", "pink")
        if kind != "portrait":
            d.rectangle((x0 + 4, y1 - 32, x1 - 4, y1 - 4), fill=C["pale"])
            for sx in range(x0 + 5, x1 - 4, 7):
                roof = y1 - 18 - (sx * 3) % 12
                d.rectangle((sx, roof, min(sx + 5, x1 - 4), y1 - 4), fill=C["violet"])
            d.polygon([(x0 + 3, y0 + 3), (x0 + 10, y0 + 3),
                       (x0 + 8, y1 - 4), (x0 + 3, y1 - 4)], fill=C["light"])
            d.polygon([(x1 - 3, y0 + 3), (x1 - 10, y0 + 3),
                       (x1 - 8, y1 - 4), (x1 - 3, y1 - 4)], fill=C["light"])
            d.line((x0 + 5, y0 + 5, x0 + 5, y1 - 6), fill=C["pink"], width=1)
            d.line((x1 - 5, y0 + 5, x1 - 5, y1 - 6), fill=C["pink"], width=1)
        d.line((x0 + 2, (y0 + y1) // 2, x1 - 2, (y0 + y1) // 2), fill=C["pink"], width=2)
        d.line(((x0 + x1) // 2, y0 + 2, (x0 + x1) // 2, y1 - 2), fill=C["pink"], width=2)
        if x1 - x0 > 9:
            for j in range(6):
                sx = rng.randrange(x0 + 4, x1 - 2)
                sy = rng.randrange(y0 + 5, y1 - 3)
                d.rectangle((sx, sy, sx + 1, sy + 1), fill=C["white"])
    if kind == "trading":
        box(d, (4, 35, edge - 7, h - 28), "pale", "light_plum")
        for y in range(52, h - 36, 41):
            d.line((7, y, edge - 10, y), fill=C["rose"], width=2)
            for x in range(11, edge - 15, 11):
                cover = ("violet", "light", "mint_pale")[(x + y) % 3]
                box(d, (x, y - 15 - (x % 3), x + 5, y - 2), cover, "light_plum")
                d.line((x + 2, y - 12, x + 2, y - 5), fill=C["white"], width=1)
        box(d, (0, h - 23, edge - 2, h - 1), "light", "rose")
        box(d, (w - edge + 2, h - 21, w - 1, h - 1), "light", "rose")
        box(d, (24, h - 33, 42, h - 21), "cream", "plum")
        d.arc((38, h - 32, 47, h - 23), -90, 90, fill=C["rose"], width=2)
        box(d, (w - 40, h - 35, w - 20, h - 21), "rose", "plum")
        d.line((w - 30, h - 35, w - 30, h - 50), fill=C["mint_dark"], width=2)
        for dx in (-8, 2, 8):
            d.rectangle((w - 30 + dx, h - 55 + abs(dx), w - 26 + dx, h - 49 + abs(dx)),
                        fill=C["mint"])
    elif kind == "portrait":
        box(d, (0, h - 12, w - 1, h - 1), "light", "rose")
        d.line((0, h - 13, w - 1, h - 13), fill=C["plum"], width=1)
    elif kind == "pause":
        box(d, (4, 38, edge - 10, h - 25), "pale", "light_plum")
        for y in (68, 109, 149):
            d.line((7, y, edge - 13, y), fill=C["rose"], width=2)
            box(d, (12, y - 22, 25, y - 2), "lavender", "pink")
            box(d, (29, y - 16, 43, y - 2), "white", "pink")
        box(d, (0, h - 21, edge - 1, h - 1), "light", "rose")
        box(d, (w - edge + 2, h - 21, w - 1, h - 1), "light", "rose")
        d.ellipse((w - 47, h - 31, w - 22, h - 20), fill=C["white"], outline=C["rose"])
        d.rectangle((w - 44, h - 37, w - 25, h - 23), fill=C["cream"], outline=C["plum"])
        d.arc((w - 28, h - 36, w - 19, h - 25), -90, 90, fill=C["rose"], width=2)
    elif kind == "challenge":
        box(d, (0, 0, edge - 12, 21), "light", "rose")
        box(d, (w - edge + 12, 0, w - 1, 21), "light", "rose")
        d.line((edge - 15, 0, edge - 15, h - 31), fill=C["light"], width=2)
        d.line((w - edge + 15, 0, w - edge + 15, h - 31), fill=C["light"], width=2)
        for side in (0, 1):
            x = 1 if side == 0 else w - 1
            sign = 1 if side == 0 else -1
            pts = [(x, 24), (x + sign * 14, 44), (x + sign * 8, 59),
                   (x + sign * 31, 81), (x + sign * 17, 112)]
            d.line(pts, fill=C["rose"], width=3)
            d.line([(px + sign * 3, py + 4) for px, py in pts], fill=C["light"], width=2)
            for y in (35, 89, 132):
                box(d, (x + sign * 17 - 2, y, x + sign * 17 + 2, y + 2),
                    "mint" if side == 0 else "coral")
        box(d, (0, h - 28, edge - 16, h - 1), "pale", "rose")
        box(d, (w - edge + 16, h - 28, w - 1, h - 1), "pale", "rose")
        d.line((0, h - 9, w - 1, h - 9), fill=C["pink"], width=2)
    elif kind == "failure":
        box(d, (0, 0, edge - 7, h - 20), "lavender", "light_plum")
        for x in range(5, edge - 12, 13):
            d.line((x, 0, x + 2, h - 25), fill=C["violet"], width=3)
        box(d, (0, h - 17, edge, h - 1), "light_plum", "plum")
        box(d, (w - edge + 6, h - 17, w - 1, h - 1), "light_plum", "plum")
        for x in (8, w - 37):
            d.polygon([(x, h - 27), (x + 21, h - 28), (x + 18, h - 17), (x + 1, h - 17)],
                      fill=C["white"], outline=C["light_plum"])
    elif kind == "settlement":
        d.rectangle((0, h - 16, w - 1, h - 1), fill=C["pale"])
        d.line((0, h - 17, w - 1, h - 17), fill=C["rose"], width=2)
        for x in (8, 16, 24):
            box(d, (x, h - 59 - (x % 8), x + 34, h - 19), "white", "pink")
        d.line((w - 50, h - 50, w - 16, h - 19), fill=C["plum"], width=3)
        d.line((w - 51, h - 53, w - 46, h - 48), fill=C["rose"], width=3)
        d.rectangle((w - 52, h - 20, w - 17, h - 18), fill=C["pink"])
    return im.resize(size, Image.Resampling.NEAREST)


def tile_paper() -> Image.Image:
    im = Image.new("RGB", (128, 128), C["cream"])
    d = ImageDraw.Draw(im)
    rng = random.Random(3301)
    for _ in range(78):
        x, y = rng.randrange(3, 125), rng.randrange(3, 125)
        d.line((x, y, x + rng.randrange(1, 4), y), fill=C["paper" if rng.randrange(3) else "lavender"])
    return im


def blank_icon(kind: str) -> Image.Image:
    im = rgba((128, 96))
    d = ImageDraw.Draw(im)
    if kind == "market":
        box(d, (42, 21, 68, 26), "pink", "plum")
        box(d, (45, 27, 65, 68), "white", "plum")
        d.polygon([(47, 29), (63, 29), (55, 43)], fill=C["light"])
        d.polygon([(55, 53), (47, 65), (63, 65)], fill=C["rose"])
        box(d, (42, 69, 68, 74), "pink", "plum")
        d.ellipse((74, 39, 97, 62), fill=C["white"], outline=C["plum"], width=2)
        d.line((94, 59, 105, 70), fill=C["plum"], width=3)
    elif kind == "ledger":
        box(d, (29, 20, 82, 75), "paper", "plum")
        box(d, (35, 25, 86, 73), "white", "rose")
        d.line((42, 32, 42, 68), fill=C["light"], width=2)
        d.line((91, 63, 105, 31), fill=C["plum"], width=4)
        d.line((89, 66, 91, 63), fill=C["pink"], width=2)
    else:
        box(d, (27, 19, 88, 72), "pale", "plum")
        box(d, (33, 25, 82, 66), "white", "pink")
        d.line((72, 70, 97, 45), fill=C["plum"], width=6)
        d.line((73, 68, 96, 45), fill=C["light_plum"], width=2)
        d.line((96, 45, 100, 35, 105, 32), fill=C["plum"], width=4)
        d.line((96, 45, 107, 44, 110, 39), fill=C["plum"], width=4)
    return im


def chart_piece(color: str, dark: str, part: str, width: int = 8) -> Image.Image:
    height = 2 if part in ("top", "bottom", "cap") else 1
    im = Image.new("RGBA", (width, height), C[color])
    d = ImageDraw.Draw(im)
    for y in range(height):
        d.point((0, y), fill=C[dark])
        d.point((width - 1, y), fill=C[dark])
    if part in ("top", "cap"):
        d.line((1, 0, width - 2, 0), fill=C["white"], width=1)
    if part == "bottom":
        d.line((1, height - 1, width - 2, height - 1), fill=C[dark], width=1)
    return im


def generate() -> None:
    group(1, "trading-room")
    save("ui/scenes/trading-room.webp", scene((1920, 1080), "trading", 4))

    group(2, "portrait-room")
    save("ui/scenes/portrait-room.webp", scene((384, 448), "portrait", 2))

    group(3, "pink-paper-tile")
    save("ui/textures/pink-paper-tile.png", tile_paper(), repeat="xy")

    group(4, "card-paper-9slice")
    save("ui/frames/card-paper-9slice.png",
         frame((96, 96), 4, "cream", "pink", "plum", "double"),
         slices=(16, 16, 16, 16), inset=12, repeat="9slice")

    group(5, "dialog-paper-9slice")
    save("ui/frames/dialog-paper-9slice.png",
         frame((144, 144), 6, "cream", "rose", "plum", "ribbon", (28, 28, 28, 28)),
         slices=(28, 28, 28, 28), inset=16, repeat="9slice")

    group(6, "dialogue")
    save("ui/frames/dialogue-9slice.png",
         frame((128, 96), 4, "cream", "pink", "plum", "double"),
         slices=(16, 16, 16, 16), inset=10, repeat="9slice")
    tail = rgba((20, 16))
    td = ImageDraw.Draw(tail)
    td.polygon([(18, 3), (4, 8), (18, 13)], fill=C["cream"])
    td.line((18, 3, 4, 8, 18, 13), fill=C["plum"], width=1)
    td.line((17, 5, 7, 8, 17, 11), fill=C["pink"], width=1)
    save("ui/frames/dialogue-tail.png", tail, anchor="right-center")

    group(7, "risk-frames")
    for state, color, style in (
        ("safe", "mint", "plain"), ("warning", "amber", "warning"),
        ("danger", "coral", "danger"),
    ):
        im = frame((96, 96), 4, None, color, "plum", style)
        if state == "safe":
            d = ImageDraw.Draw(im)
            d.line((7, 10, 14, 10), fill=C["mint_dark"], width=1)
        save(f"ui/frames/risk-{state}-9slice.png", im,
             slices=(16, 16, 16, 16), inset=10, repeat="9slice", states=state)

    group(8, "notice-frames")
    for state, color in (("normal", "pink"), ("warning", "coral")):
        im = frame((128, 96), 4, "cream", color, "plum", "plain", (20, 16, 20, 16))
        if state == "warning":
            d = ImageDraw.Draw(im)
            for x in (9, 118):
                d.line((x, 10, x + 5, 10), fill=C["coral_dark"], width=2)
        save(f"ui/frames/notice-{state}-9slice.png", im,
             slices=(20, 16, 20, 16), inset=12, repeat="9slice", states=state)

    for number, kind, size, cuts in (
        (9, "primary", (144, 48), (12, 10, 12, 10)),
        (10, "secondary", (96, 40), (10, 8, 10, 8)),
    ):
        group(number, f"button-{kind}")
        for state in ("idle", "hover", "pressed", "disabled"):
            save(f"ui/controls/button-{kind}-{state}.png", button(size, kind, state),
                 slices=cuts, inset=4, repeat="9slice", states=state)

    group(11, "trade-direction-buttons")
    for kind in ("long", "short"):
        for state in ("idle", "hover", "pressed", "disabled"):
            save(f"ui/controls/button-{kind}-{state}.png", button((144, 48), kind, state),
                 slices=(12, 10, 12, 10), inset=4, repeat="9slice", states=f"{kind}-{state}")

    group(12, "choice-states")
    for state in ("idle", "hover", "selected", "disabled"):
        fill = "pale" if state == "hover" else "gray" if state == "disabled" else "cream"
        edge = "deep_rose" if state == "selected" else "light_plum" if state == "disabled" else "pink"
        im = frame((112, 64), 2, fill, edge, "plum", "double" if state == "selected" else "plain",
                   (12, 10, 12, 10))
        if state == "selected":
            ImageDraw.Draw(im).rectangle((8, 57, 17, 59), fill=C["rose"])
        save(f"ui/controls/choice-{state}-9slice.png", im,
             slices=(12, 10, 12, 10), inset=8, repeat="9slice", states=state)

    group(13, "input-states")
    for state in ("idle", "focus", "error", "disabled"):
        fill = "gray" if state == "disabled" else "cream"
        edge = "deep_rose" if state == "focus" else "coral" if state == "error" else "pink"
        im = frame((160, 48), 2, fill, edge, "plum", "double" if state == "focus" else "plain",
                   (12, 10, 12, 10))
        if state == "error":
            d = ImageDraw.Draw(im)
            for x in range(12, 148, 6):
                d.line((x, 43, x + 2, 43), fill=C["coral_dark"], width=1)
        save(f"ui/controls/input-{state}-9slice.png", im,
             slices=(12, 10, 12, 10), inset=10, repeat="9slice", states=state)

    group(14, "select-states")
    for state in ("idle", "focus", "disabled"):
        im = frame((128, 48), 2, "gray" if state == "disabled" else "cream",
                   "deep_rose" if state == "focus" else "light_plum" if state == "disabled" else "pink",
                   "plum", "double" if state == "focus" else "plain", (12, 12, 12, 12))
        save(f"ui/controls/select-{state}-9slice.png", im,
             slices=(12, 12, 12, 12), inset=8, repeat="9slice", states=state)
    save("ui/controls/select-menu-9slice.png",
         frame((128, 96), 2, "paper", "pink", "plum", "plain", (12, 12, 12, 12)),
         slices=(12, 12, 12, 12), inset=8, repeat="9slice")

    group(15, "slider-parts", "Reserve only; not wired to leverage selection.")
    track = rgba((96, 8))
    box(ImageDraw.Draw(track), (1, 2, 94, 5), "pale", "pink")
    save("ui/controls/slider-track.png", track, slices=(4, 0, 4, 0), repeat="x")
    fill = Image.new("RGBA", (8, 4), C["rose"])
    save("ui/controls/slider-fill.png", fill, repeat="x")
    for state in ("idle", "focus", "disabled"):
        im = rgba((20, 24))
        color = "gray" if state == "disabled" else "deep_rose" if state == "focus" else "pink"
        d = ImageDraw.Draw(im)
        d.polygon([(10, 2), (17, 11), (10, 21), (3, 11)], fill=C[color], outline=C["plum"])
        d.line((8, 6, 10, 4, 12, 6), fill=C["white"], width=1)
        save(f"ui/controls/slider-thumb-{state}.png", im, anchor="center", states=state)

    group(16, "progress-parts")
    track = rgba((128, 16))
    box(ImageDraw.Draw(track), (1, 2, 126, 13), "pale", "rose")
    box(ImageDraw.Draw(track), (4, 5, 123, 10), "cream", "pink")
    save("ui/controls/progress-track.png", track, slices=(8, 0, 8, 0), repeat="x")
    for state, color in (("pink", "rose"), ("mint", "mint"), ("warning", "amber")):
        im = rgba((8, 8))
        ImageDraw.Draw(im).rectangle((0, 2, 7, 5), fill=C[color])
        save(f"ui/controls/progress-fill-{state}.png", im, repeat="x", states=state)

    group(17, "scrollbar-parts", "Reserve only; native scrolling remains active.")
    for state, color in (("track", "pale"), ("idle", "violet"), ("hover", "pink")):
        im = rgba((8, 32))
        box(ImageDraw.Draw(im), (1, 1, 6, 30), color, "light_plum" if state == "track" else "plum")
        path = "scroll-track.png" if state == "track" else f"scroll-thumb-{state}.png"
        save(f"ui/controls/{path}", im, slices=(0, 4, 0, 4), repeat="y", states=state)

    group(18, "tooltip-and-badge")
    save("ui/controls/tooltip-9slice.png",
         frame((96, 64), 2, "cream", "deep_rose", "plum", "plain", (10, 10, 10, 10)),
         slices=(10, 10, 10, 10), inset=6, repeat="9slice")
    save("ui/controls/badge-9slice.png",
         frame((80, 32), 2, "pale", "pink", "plum", "plain", (10, 10, 10, 10)),
         slices=(10, 10, 10, 10), inset=6, repeat="9slice")

    group(19, "chart-surface")
    save("market/chart/chart-surface-9slice.png",
         frame((128, 128), 2, "cream", "light", "light_plum", "plain", (12, 12, 12, 12)),
         slices=(12, 12, 12, 12), inset=8, repeat="9slice")

    group(20, "chart-grid-reference", "Visual reference only; renderer positions actual grid.")
    grid = rgba((64, 64))
    gd = ImageDraw.Draw(grid)
    for n in range(0, 64, 8):
        gd.line((n, 0, n + 3, 0), fill=C["light"], width=1)
        gd.line((0, n, 0, n + 3), fill=C["light"], width=1)
    save("market/chart/chart-grid-tile.png", grid, repeat="xy")

    for number, direction, color, dark in (
        (21, "up", "mint", "mint_dark"), (22, "down", "coral", "coral_dark"),
    ):
        group(number, f"candle-{direction}", "Skin only; actual OHLC remains Canvas-driven.")
        for part in ("top", "middle", "bottom"):
            save(f"market/chart/candle-{direction}-{part}.png",
                 chart_piece(color, dark, part), repeat="y" if part == "middle" else None,
                 states=part)

    group(23, "wick-colors", "Repeat one pixel according to actual high/low.")
    for direction, color in (("up", "mint_dark"), ("down", "coral_dark")):
        save(f"market/chart/wick-{direction}.png",
             Image.new("RGBA", (1, 1), C[color]), repeat="y", states=direction)

    for number, direction, color, dark in (
        (24, "up", "mint_pale", "mint_dark"), (25, "down", "coral_pale", "coral_dark"),
    ):
        group(number, f"volume-{direction}",
              "Skin reserve only. Do not render until real volume data and aggregation rules exist.")
        for part in ("cap", "middle", "base"):
            save(f"market/chart/volume-{direction}-{part}.png",
                 chart_piece(color, dark, part), repeat="y" if part == "middle" else None,
                 states=part)

    group(26, "price-labels")
    for state, fill, edge in (
        ("up", "mint_pale", "mint_dark"), ("down", "coral_pale", "coral_dark"),
        ("neutral", "pale", "rose"),
    ):
        im = frame((96, 32), 2, fill, edge, "plum", "plain", (12, 8, 8, 8))
        d = ImageDraw.Draw(im)
        d.polygon([(2, 16), (10, 9), (10, 23)], fill=C[fill], outline=C["plum"])
        save(f"market/chart/price-label-{state}-9slice.png", im,
             slices=(12, 8, 8, 8), inset=4, repeat="9slice", states=state)

    group(27, "position-labels")
    for state, edge, style in (
        ("long", "mint", "plain"), ("short", "coral", "plain"),
        ("liquidation", "coral", "danger"),
    ):
        im = frame((112, 32), 2, "cream", edge, "plum", style, (12, 8, 12, 8))
        d = ImageDraw.Draw(im)
        if state == "long":
            d.line((7, 10, 7, 21), fill=C["mint_dark"], width=2)
        elif state == "short":
            d.line((6, 10, 6, 21), fill=C["coral_dark"], width=1)
            d.line((9, 10, 9, 21), fill=C["coral_dark"], width=1)
        save(f"market/chart/position-label-{state}-9slice.png", im,
             slices=(12, 8, 12, 8), inset=4, repeat="9slice", states=state)

    group(28, "position-strips")
    for direction, color, dark in (
        ("long", "mint", "mint_dark"), ("short", "coral", "coral_dark"),
    ):
        im = frame((144, 64), 2, "cream", "pink", "plum", "plain", (20, 12, 12, 12))
        d = ImageDraw.Draw(im)
        for x in ((7,) if direction == "long" else (6, 9)):
            d.line((x, 22, x, 42), fill=C[dark], width=2)
        save(f"ui/frames/position-{direction}-9slice.png", im,
             slices=(20, 12, 12, 12), inset=10, repeat="9slice", states=direction)

    group(29, "empty-states")
    for kind in ("market", "ledger", "image"):
        save(f"ui/states/empty-{kind}.png", blank_icon(kind), anchor="center", states=kind)

    for number, kind, filename in (
        (30, "pause", "pause-room"), (31, "challenge", "challenge-backdrop"),
        (32, "failure", "failure-room"), (33, "settlement", "settlement-desk"),
    ):
        group(number, filename)
        save(f"ui/scenes/{filename}.webp", scene((1280, 720), kind, 4))

    group(34, "receipt")
    save("ui/frames/receipt-9slice.png",
         frame((128, 128), 4, "cream", "pink", "plum", "receipt", (16, 20, 16, 20)),
         slices=(16, 20, 16, 20), inset=12, repeat="9slice")

    group(35, "terminal-bars")
    for state, fill, edge in (
        ("top", "cream", "pink"), ("status", "paper", "violet"),
    ):
        im = frame((128, 64), 2, fill, edge, "light_plum", "plain", (12, 10, 12, 10))
        d = ImageDraw.Draw(im)
        y = 58 if state == "top" else 5
        d.line((12, y, 115, y), fill=C[edge], width=1)
        if state == "top":
            d.line((12, y - 2, 115, y - 2), fill=C["light"], width=1)
        save(f"ui/frames/bar-{state}-9slice.png", im,
             slices=(12, 10, 12, 10), inset=8, repeat="9slice", states=state)

    PACK.mkdir(parents=True, exist_ok=True)
    manifest = {
        "status": "generated-not-integrated",
        "source_spec": "D:/FX/docs/UI场景与图表补充美术需求.md",
        "groups": GROUPS,
    }
    (PACK / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    spec_dir = PACK / "spec"
    spec_dir.mkdir(exist_ok=True)
    for item in GROUPS:
        (spec_dir / f"{item['number']:02d}.json").write_text(
            json.dumps(item, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    with ZipFile(PACK.with_suffix(".zip"), "w", ZIP_DEFLATED) as archive:
        archive.write(PACK / "manifest.json", "manifest.json")
        for path in sorted(spec_dir.glob("*.json")):
            archive.write(path, f"spec/{path.name}")
        for item in GROUPS:
            for file in item["files"]:
                path = ASSETS / file["path"]
                archive.write(path, f"public/assets/{file['path']}")
    print(f"Generated {len(GROUPS)} groups, {sum(len(g['files']) for g in GROUPS)} files")
    print(PACK.with_suffix(".zip"))


if __name__ == "__main__":
    generate()
