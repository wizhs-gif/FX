"""Draw distinct market-event pixel scenes with the existing Jiurumi sprites."""

from __future__ import annotations

import argparse
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public" / "assets"
OUT = ROOT / "work" / "market-event-art-drafts"
CHARACTERS = ASSETS / "characters" / "jiurumi"
PREVIEW = ROOT / "work" / "event-previews"
W, H, SCALE = 256, 144, 4

P = {
    "cream": (255, 245, 239),
    "ivory": (255, 253, 248),
    "pink": (239, 137, 183),
    "light": (255, 191, 218),
    "rose": (219, 83, 142),
    "plum": (70, 34, 70),
    "shadow": (117, 57, 103),
    "gold": (248, 193, 100),
    "gold_light": (255, 227, 151),
    "mint": (115, 216, 189),
    "ice": (148, 207, 229),
    "violet": (161, 128, 209),
    "coral": (232, 105, 125),
    "green": (113, 196, 127),
    "orange": (231, 152, 91),
    "black": (47, 28, 57),
}
NODE_COLORS = ("gold", "violet", "mint", "orange", "coral", "green")


def c(name: str, alpha: int = 255) -> tuple[int, int, int, int]:
    return (*P[name], alpha)


def blend(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(round(a[i] * (1 - t) + b[i] * t) for i in range(3))


def background(kind: str, seed: int) -> Image.Image:
    image = Image.new("RGBA", (W, H), c("cream"))
    px = image.load()
    top = P["cream"] if kind not in ("storm", "risk") else (248, 207, 224)
    bottom = (241, 169, 200) if kind not in ("storm", "risk") else (213, 134, 174)
    for y in range(H):
        t = min(1.0, y / H)
        row = blend(top, bottom, t)
        for x in range(W):
            jitter = ((x // 2 * 7 + y // 2 * 11 + seed * 13) % 23 == 0)
            px[x, y] = (*tuple(max(0, min(255, v - 4 if jitter else v)) for v in row), 255)
    d = ImageDraw.Draw(image)
    rng = random.Random(seed)
    for index in range(15):
        x = rng.randrange(14, 246)
        y = rng.randrange(12, 100)
        d.rectangle((x, y, x + (index % 2), y + (index % 2)), fill=c("ivory", 160))
    if kind in ("street", "plaza", "hall", "arena"):
        d.rectangle((0, 112, 255, 143), fill=c("light"))
        d.line((0, 112, 255, 112), fill=c("rose"), width=2)
        for x in range(0, 256, 32):
            d.line((x, 114, x - 14, 143), fill=c("pink"), width=1)
        if kind in ("street", "plaza"):
            for x, h in ((4, 56), (34, 70), (72, 62), (181, 66), (221, 59)):
                d.rectangle((x, h, x + 27, 111), fill=c("light"))
                d.rectangle((x, h, x + 27, h + 3), fill=c("pink"))
                for wy in range(h + 9, 105, 12):
                    for wx in range(x + 6, x + 23, 9):
                        d.rectangle((wx, wy, wx + 3, wy + 5), fill=c("cream"))
        if kind == "hall":
            for x in (17, 68, 185, 235):
                d.rectangle((x, 38, x + 8, 112), fill=c("light"))
                d.rectangle((x - 3, 38, x + 11, 43), fill=c("pink"))
                d.rectangle((x - 3, 106, x + 11, 111), fill=c("pink"))
    elif kind == "sea":
        d.rectangle((0, 88, 255, 143), fill=c("pink"))
        for y in (91, 101, 115, 130):
            for x in range(6 + y % 13, 252, 32):
                d.line((x, y, x + 18, y), fill=c("light"), width=2)
    elif kind == "bridge":
        d.polygon([(0, 115), (74, 93), (105, 113), (105, 144), (0, 144)], fill=c("shadow"))
        d.polygon([(255, 105), (176, 88), (153, 111), (153, 144), (255, 144)], fill=c("shadow"))
    else:
        d.rectangle((0, 126, 255, 143), fill=c("light"))
        d.line((0, 125, 255, 125), fill=c("pink"), width=2)
    return image


def line(d: ImageDraw.ImageDraw, points: list[tuple[int, int]], color: str, width: int = 3) -> None:
    d.line(points, fill=c("plum"), width=width + 2, joint="curve")
    d.line(points, fill=c(color), width=width, joint="curve")


def glow(d: ImageDraw.ImageDraw, x: int, y: int, color: str, radius: int = 2) -> None:
    d.rectangle((x - radius, y - radius, x + radius, y + radius), fill=c(color))
    d.point((x, y), fill=c("ivory"))


def token(d: ImageDraw.ImageDraw, x: int, y: int, color: str, r: int = 10, diamond: bool = False) -> None:
    if diamond:
        d.polygon([(x, y - r), (x + r, y), (x, y + r), (x - r, y)], fill=c("plum"))
        d.polygon([(x, y - r + 3), (x + r - 3, y), (x, y + r - 3), (x - r + 3, y)], fill=c(color))
        d.line((x, y - r + 3, x - r + 3, y), fill=c("ivory"), width=2)
    else:
        d.ellipse((x - r, y - r, x + r, y + r), fill=c("plum"))
        d.ellipse((x - r + 2, y - r + 2, x + r - 2, y + r - 2), fill=c(color))
        d.line((x - r + 4, y - r + 5, x - 1, y - r + 3), fill=c("ivory"), width=2)


def nodes(d: ImageDraw.ImageDraw, positions: list[tuple[int, int]], r: int = 5) -> None:
    if len(positions) != 6:
        raise ValueError("Market-wide scenes need exactly six nodes")
    for index, (x, y) in enumerate(positions):
        token(d, x, y, NODE_COLORS[index], r, diamond=index in (1, 2))


def crystal(d: ImageDraw.ImageDraw, x: int, y: int, r: int) -> None:
    token(d, x, y, "violet", r, diamond=True)
    d.line((x, y - r + 4, x, y + r - 4), fill=c("light"), width=1)


def dog(d: ImageDraw.ImageDraw, x: int, y: int, r: int = 19) -> None:
    d.polygon([(x - r, y - 4), (x - r + 3, y - r), (x - 3, y - r + 5),
               (x + 3, y - r + 5), (x + r - 3, y - r), (x + r, y - 4)], fill=c("orange"))
    d.ellipse((x - r, y - r + 8, x + r, y + r), fill=c("gold"), outline=c("plum"), width=2)
    d.ellipse((x - r + 5, y, x + r - 5, y + r - 2), fill=c("cream"))
    d.rectangle((x - 10, y - 4, x - 7, y - 1), fill=c("plum"))
    d.rectangle((x + 7, y - 4, x + 10, y - 1), fill=c("plum"))
    d.rectangle((x - 2, y + 4, x + 2, y + 7), fill=c("plum"))


def frog(d: ImageDraw.ImageDraw, x: int, y: int, r: int = 10) -> None:
    d.ellipse((x - r, y - r // 2, x + r, y + r), fill=c("green"), outline=c("plum"), width=2)
    for dx in (-r // 2, r // 2):
        d.ellipse((x + dx - 4, y - r, x + dx + 4, y), fill=c("green"), outline=c("plum"))
        d.point((x + dx, y - r // 2), fill=c("plum"))
    d.line((x - 3, y + 5, x + 3, y + 5), fill=c("plum"), width=1)


def magnifier(d: ImageDraw.ImageDraw, x: int, y: int, r: int = 12) -> None:
    d.ellipse((x - r, y - r, x + r, y + r), fill=c("ice"), outline=c("plum"), width=3)
    d.line((x + r - 1, y + r - 1, x + r + 11, y + r + 11), fill=c("plum"), width=5)
    d.line((x + r, y + r, x + r + 9, y + r + 9), fill=c("rose"), width=2)
    d.line((x - r + 4, y - r + 4, x - 2, y - r + 2), fill=c("ivory"), width=2)


def character(image: Image.Image, pose: str, side: str = "right", width: int = 78, y: int = 57) -> None:
    source = Image.open(CHARACTERS / f"kurumi-{pose}.png").convert("RGBA")
    bounds = source.getchannel("A").getbbox()
    if bounds is None:
        raise ValueError(f"Empty character sprite: {pose}")
    source = source.crop(bounds)
    height = round(source.height * width / source.width)
    source = source.resize((width, height), Image.Resampling.NEAREST)
    x = 151 if side == "right" else 24
    image.alpha_composite(source, (x, y))


def scene(event: int) -> Image.Image:
    kinds = {
        1: "street", 2: "hall", 3: "plaza", 4: "abstract", 5: "storm", 6: "bridge",
        7: "risk", 8: "plaza", 9: "sea", 10: "abstract", 11: "risk", 12: "sea",
        13: "hall", 14: "abstract", 15: "storm", 16: "street", 17: "hall", 18: "arena",
    }
    image = background(kinds[event], event)
    d = ImageDraw.Draw(image)
    rng = random.Random(event * 101)

    if event == 1:
        for start in ((34, 100), (30, 70), (82, 52), (55, 122)):
            line(d, [start, (94, start[1] - 5), (130, 83), (145, 79)], "gold", 3)
        token(d, 146, 76, "gold", 18)
        for x, y in ((92, 70), (111, 62), (118, 96), (139, 48)):
            glow(d, x, y, "gold_light")
        character(image, "determined")

    elif event == 2:
        d.polygon([(147, 50), (218, 50), (229, 66), (229, 117), (147, 117)], fill=c("shadow"))
        d.rectangle((155, 57, 220, 111), fill=c("light"), outline=c("plum"), width=3)
        d.rectangle((180, 68, 211, 111), fill=c("violet"), outline=c("plum"), width=2)
        line(d, [(102, 83), (141, 83), (174, 99)], "rose", 5)
        for x, y in ((112, 78), (136, 79), (155, 87), (174, 96)):
            crystal(d, x, y, 8)
        for x, y in ((190, 118), (202, 121), (216, 125)):
            glow(d, x, y, "coral", 1)
        character(image, "exhausted", "left")

    elif event == 3:
        dog(d, 126, 88, 25)
        for x, y, rx in ((90, 54, 17), (154, 52, 19), (185, 91, 16), (76, 96, 15)):
            d.ellipse((x - rx, y - 10, x + rx, y + 10), fill=c("cream"), outline=c("rose"), width=2)
            d.polygon([(x - 2, y + 10), (x + 4, y + 10), (x + 2, y + 15)], fill=c("cream"))
        for x, y in ((110, 42), (140, 42), (127, 45), (118, 119)):
            glow(d, x, y, "gold_light", 1)
        character(image, "calm")

    elif event == 4:
        positions = [(77, 93), (102, 72), (129, 62), (156, 68), (183, 84), (205, 103)]
        nodes(d, positions, 9)
        for x, y in positions:
            line(d, [(x, 123), (x, y + 12)], "gold_light", 2)
        character(image, "calm", "left", width=71, y=69)

    elif event == 5:
        d.ellipse((57, 35, 191, 122), fill=c("light"), outline=c("rose"), width=3)
        d.ellipse((64, 41, 184, 116), outline=c("cream"), width=2)
        positions = [(67, 79), (95, 45), (118, 99), (143, 57), (171, 106), (186, 68)]
        nodes(d, positions, 7)
        line(d, [(47, 90), (73, 103), (86, 85), (113, 62)], "ice", 3)
        line(d, [(89, 36), (117, 51), (139, 85), (176, 96)], "coral", 3)
        for x, y in ((74, 111), (111, 43), (145, 100), (179, 48)):
            glow(d, x, y, "ivory", 1)
        character(image, "nervous")

    elif event == 6:
        for x in range(76, 199, 23):
            d.line((x, 72, x, 111), fill=c("plum"), width=2)
        d.line((65, 75, 215, 75), fill=c("rose"), width=3)
        for x in (71, 101, 131, 170, 201):
            d.polygon([(x, 92), (x + 15, 88), (x + 17, 98), (x + 1, 103)], fill=c("pink"), outline=c("plum"))
        nodes(d, [(78, 68), (105, 69), (132, 66), (159, 67), (186, 67), (210, 68)], 5)
        glow(d, 145, 96, "ice", 2)
        glow(d, 165, 106, "coral", 2)
        character(image, "nervous", "left")

    elif event == 7:
        crystal(d, 124, 72, 43)
        line(d, [(115, 43), (125, 66), (116, 82), (130, 102)], "plum", 2)
        line(d, [(132, 56), (118, 71), (136, 84)], "plum", 2)
        line(d, [(63, 57), (90, 89), (111, 108), (150, 112), (180, 68)], "coral", 5)
        line(d, [(148, 110), (174, 93), (193, 63)], "ice", 3)
        character(image, "nervous")

    elif event == 8:
        d.rectangle((47, 86, 208, 92), fill=c("light"), outline=c("plum"), width=2)
        d.line((48, 89, 207, 89), fill=c("ivory"), width=2)
        dog(d, 127, 67, 15)
        for x, y in ((101, 82), (111, 84), (151, 77), (163, 81), (132, 37)):
            glow(d, x, y, "pink", 2)
        line(d, [(126, 105), (126, 88), (128, 81)], "gold_light", 3)
        character(image, "determined")

    elif event == 9:
        d.polygon([(178, 100), (198, 83), (224, 81), (237, 104), (237, 122), (178, 122)], fill=c("cream"), outline=c("ice"))
        positions = [(75, 57), (91, 78), (109, 52), (124, 89), (143, 62), (158, 83)]
        nodes(d, positions, 6)
        for x, y in positions:
            line(d, [(x + 5, y + 3), (x + 19, y + 9), (190, 99)], "gold_light", 2)
        character(image, "exhausted", "left", 67, 67)

    elif event == 10:
        for row in range(3):
            for col in range(5):
                x, y = 75 + col * 22, 52 + row * 24
                token(d, x, y, "mint" if (row + col) % 2 else "violet", 4, True)
                if col < 4:
                    d.line((x + 5, y, x + 17, y), fill=c("rose"), width=2)
        d.rectangle((185, 60, 194, 109), fill=c("plum"))
        d.rectangle((189, 74, 200, 92), fill=c("light"))
        for x, y in ((170, 75), (174, 79), (179, 82), (184, 85)):
            glow(d, x, y, "coral", 1)
        character(image, "nervous", "left")

    elif event == 11:
        nodes(d, [(60, 47), (86, 94), (119, 50), (146, 105), (185, 60), (208, 95)], 7)
        line(d, [(102, 20), (127, 45), (111, 60), (155, 80), (134, 105)], "ivory", 5)
        line(d, [(99, 19), (126, 44), (108, 61), (154, 81), (131, 107)], "ice", 2)
        for x, y in ((52, 54), (84, 84), (123, 43), (150, 97), (196, 62)):
            d.rectangle((x + 7, y + 5, x + 12, y + 8), fill=c("light"))
        character(image, "panic")

    elif event == 12:
        d.polygon([(85, 95), (110, 77), (155, 78), (189, 91), (179, 113), (135, 119), (102, 111)], fill=c("plum"))
        d.polygon([(178, 91), (204, 72), (200, 102), (185, 112)], fill=c("shadow"))
        d.point((119, 90), fill=c("ice"))
        line(d, [(69, 71), (106, 81), (136, 103), (168, 76), (214, 64)], "cream", 3)
        frog(d, 146, 75, 7)
        character(image, "nervous", "left")

    elif event == 13:
        d.rectangle((87, 42, 213, 116), fill=c("ice"), outline=c("plum"), width=3)
        d.rectangle((92, 47, 208, 111), outline=c("ivory"), width=2)
        nodes(d, [(108, 66), (138, 66), (169, 66), (108, 93), (138, 93), (169, 93)], 7)
        for x, y in ((68, 62), (76, 69), (80, 80), (84, 90)):
            glow(d, x, y, "light", 1)
        character(image, "calm", "left", 70, 64)

    elif event == 14:
        token(d, 124, 75, "gold", 20)
        line(d, [(73, 114), (94, 94), (107, 82)], "gold_light", 4)
        d.line((126, 40, 146, 46, 155, 58, 149, 68), fill=c("coral"), width=3)
        magnifier(d, 174, 79, 13)
        character(image, "determined", "left", 73, 60)

    elif event == 15:
        d.polygon([(52, 45), (92, 23), (126, 40), (154, 21), (207, 41), (171, 61),
                   (136, 57), (113, 68), (76, 59)], fill=c("black"))
        d.polygon([(123, 43), (139, 44), (147, 77), (135, 69)], fill=c("plum"))
        for x, y in ((85, 75), (125, 79), (162, 73)):
            d.polygon([(x, y), (x + 6, y + 9), (x - 3, y + 17)], fill=c("shadow"))
        nodes(d, [(66, 100), (91, 107), (119, 109), (145, 104), (171, 110), (198, 103)], 6)
        line(d, [(48, 85), (80, 92), (129, 98), (182, 93), (211, 87)], "coral", 3)
        character(image, "panic")

    elif event == 16:
        token(d, 165, 76, "gold", 18)
        magnifier(d, 117, 91, 11)
        d.line((92, 116, 169, 116), fill=c("light"), width=2)
        for x, y in ((157, 51), (180, 55), (186, 87)):
            glow(d, x, y, "gold_light", 1)
        character(image, "calm", "left", 82, 50)

    elif event == 17:
        for x, count, color in ((101, 5, "violet"), (167, 3, "ice")):
            for index in range(count):
                xx = x + index * 7
                d.polygon([(xx, 54), (xx + 6, 57), (xx + 6, 110), (xx, 107)], fill=c(color), outline=c("shadow"))
                d.line((xx + 2, 62, xx + 2, 99), fill=c("ivory"), width=1)
        for index, (x, y) in enumerate(((108, 36), (132, 32), (158, 38), (183, 35), (202, 42), (220, 47))):
            token(d, x, y, NODE_COLORS[index], 3)
        magnifier(d, 92, 74, 11)
        character(image, "determined", "left", 77, 57)

    elif event == 18:
        d.polygon([(75, 45), (145, 45), (153, 55), (153, 113), (67, 113), (67, 55)], fill=c("plum"))
        d.polygon([(78, 54), (142, 54), (147, 60), (147, 108), (73, 108), (73, 60)], fill=c("rose"))
        d.rectangle((105, 59, 116, 108), fill=c("plum"))
        d.rectangle((83, 62, 98, 103), fill=c("pink"))
        d.rectangle((122, 62, 137, 103), fill=c("pink"))
        d.line((110, 62, 110, 104), fill=c("gold_light"), width=2)
        character(image, "calm")
        d.polygon([(175, 105), (206, 105), (206, 126), (175, 126)], fill=c("light"), outline=c("plum"))
        d.line((175, 106, 190, 117, 206, 106), fill=c("rose"), width=2)

    for _ in range(7):
        x, y = rng.randrange(35, 222), rng.randrange(22, 112)
        if (x + y + event) % 4 == 0:
            d.point((x, y), fill=c("ivory"))
    return image


def save_event(event: int) -> None:
    image = scene(event)
    full = image.resize((1024, 576), Image.Resampling.NEAREST)
    OUT.mkdir(parents=True, exist_ok=True)
    PREVIEW.mkdir(parents=True, exist_ok=True)
    stem = f"e{event:02d}"
    full.save(OUT / f"{stem}.png", optimize=True)
    full.save(OUT / f"{stem}.webp", "WEBP", lossless=True, method=6)
    image.save(PREVIEW / f"{stem}.png")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("events", nargs="*", type=int)
    args = parser.parse_args()
    events = args.events or list(range(1, 19))
    for event in events:
        if not 1 <= event <= 18:
            raise ValueError(f"Invalid event number: {event}")
        save_event(event)


if __name__ == "__main__":
    main()
