"""Create transparent pixel effects and horizontal WebP strips from the asset manifest."""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public" / "assets"
PREVIEW = ROOT / "work" / "effects-preview"

PINK = (229, 67, 148)
LIGHT_PINK = (255, 161, 205)
PLUM = (67, 27, 66)
CORAL = (230, 78, 116)
MINT = (118, 217, 197)
GOLD = (255, 200, 100)
CREAM = (255, 244, 249)


def rgba(color: tuple[int, int, int], alpha: int) -> tuple[int, int, int, int]:
    return (*color, max(0, min(255, alpha)))


def canvas(width: int, height: int, scale: int) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    image = Image.new("RGBA", (width // scale, height // scale), (0, 0, 0, 0))
    return image, ImageDraw.Draw(image)


def upscale(image: Image.Image, scale: int) -> Image.Image:
    return image.resize((image.width * scale, image.height * scale), Image.Resampling.NEAREST)


def diamond(draw: ImageDraw.ImageDraw, x: int, y: int, radius: int, color: tuple[int, int, int, int]) -> None:
    draw.polygon([(x, y - radius), (x + radius, y), (x, y + radius), (x - radius, y)], fill=color)


def sparkle(draw: ImageDraw.ImageDraw, x: int, y: int, radius: int, color: tuple[int, int, int, int]) -> None:
    draw.rectangle((x, y - radius, x, y + radius), fill=color)
    draw.rectangle((x - radius, y, x + radius, y), fill=color)


def price_pulse(frame: int) -> Image.Image:
    image, d = canvas(128, 128, 4)
    center = 16
    radius = 3 + frame * 2
    alpha = max(35, 190 - frame * 20)
    d.ellipse((center - radius, center - radius, center + radius, center + radius), outline=rgba(PINK, alpha), width=2)
    if frame > 1:
        inner = max(2, radius - 4)
        d.ellipse((center - inner, center - inner, center + inner, center + inner), outline=rgba(MINT, alpha // 2), width=1)
    d.rectangle((15, 15, 17, 17), fill=rgba(PINK, max(40, 220 - frame * 19)))
    d.point((16, 16), fill=rgba(CREAM, 230))
    return upscale(image, 4)


def volume_burst(frame: int) -> Image.Image:
    image, d = canvas(256, 256, 4)
    cx = cy = 32
    fade = max(20, 235 - frame * 17)
    for index in range(28):
        angle = index * 2.39996 + (index % 3) * 0.2
        speed = 1.0 + (index % 5) * 0.23
        radius = (2 + frame * 1.95) * speed
        x = round(cx + math.cos(angle) * radius)
        y = round(cy + math.sin(angle) * radius)
        if not (3 <= x < 61 and 3 <= y < 61):
            continue
        color = (PINK, MINT, LIGHT_PINK, PLUM)[index % 4]
        size = 1 + (index % 4 == 0)
        if index % 5 == 0:
            diamond(d, x, y, size + 1, rgba(color, fade))
        else:
            d.rectangle((x, y, x + size, y + size), fill=rgba(color, fade))
    if frame < 5:
        sparkle(d, cx, cy, max(1, 3 - frame // 2), rgba(CREAM, 225 - frame * 35))
    return upscale(image, 4)


def liquidation_flash(frame: int) -> Image.Image:
    image, d = canvas(768, 432, 8)
    w, h = image.size
    strength = (45, 90, 145, 175, 110, 40)[frame]
    for offset in (0, 2, 5):
        alpha = max(12, strength - offset * 19)
        d.rectangle((offset, offset, w - 1 - offset, h - 1 - offset), outline=rgba(CORAL, alpha), width=1)
    for side in (-1, 1):
        x = 0 if side < 0 else w - 1
        d.rectangle((x - 1 if side > 0 else x, 9, x if side > 0 else x + 1, h - 10), fill=rgba(PINK, strength // 2))
    shift = frame % 3
    for x, y, direction in ((8, 7, 1), (84, 7, -1), (8, 46, 1), (84, 46, -1)):
        points = [(x, y), (x + direction * (7 + shift), y + (4 if y < h // 2 else -4)),
                  (x + direction * (4 + shift), y + (10 if y < h // 2 else -10))]
        d.line(points, fill=rgba(LIGHT_PINK, strength), width=2)
    for index in range(12):
        x = 5 + (index * 17 + frame * 3) % 87
        y = 3 if index % 2 == 0 else h - 4
        d.rectangle((x, y, x + 2, y + 1), fill=rgba(CORAL, strength))
    return upscale(image, 8)


def chart_glow() -> Image.Image:
    image = Image.new("RGBA", (580, 220), (0, 0, 0, 0))
    pixels = image.load()
    for y in range(220):
        for x in range(580):
            dx = abs(x - 290) / 290
            dy = abs(y - 188) / 188
            strength = max(0.0, 1 - dx * dx) ** 1.5 * max(0.0, 1 - dy * dy) ** 1.5
            alpha = int(strength * 76)
            if alpha:
                mix = max(0.0, min(1.0, (y - 32) / 160))
                color = tuple(round(PLUM[i] * (1 - mix) + PINK[i] * mix) for i in range(3))
                pixels[x, y] = rgba(color, alpha)
    return image


def success(frame: int) -> Image.Image:
    image, d = canvas(768, 512, 8)
    w, h = image.size
    fade = max(45, 210 - max(0, frame - 5) * 19)
    border = min(7, 1 + frame)
    d.rectangle((border, border, w - 1 - border, h - 1 - border), outline=rgba(PINK, fade // 2), width=1)
    for index in range(30):
        angle = index * 2.39996
        radius = 9 + frame * (1.1 + (index % 4) * 0.2)
        x = round(w / 2 + math.cos(angle) * radius * 2.2)
        y = round(h / 2 + math.sin(angle) * radius * 1.45)
        if not (4 <= x < w - 4 and 4 <= y < h - 4):
            continue
        if 22 < x < 74 and 14 < y < 50:
            continue
        color = (PINK, GOLD, MINT, LIGHT_PINK)[index % 4]
        if index % 6 == 0:
            sparkle(d, x, y, 2, rgba(color, fade))
        elif index % 5 == 0:
            d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=rgba(GOLD, fade), outline=rgba(PLUM, fade))
        else:
            diamond(d, x, y, 1 + index % 2, rgba(color, fade))
    return upscale(image, 8)


def failure(frame: int) -> Image.Image:
    image, d = canvas(768, 512, 8)
    w, h = image.size
    fade = (45, 105, 170, 210, 180, 145, 115, 95, 70, 35)[frame]
    d.rectangle((1, 1, w - 2, h - 2), outline=rgba(CORAL, fade), width=2)
    if frame % 2 == 1:
        d.rectangle((5, 5, w - 6, h - 6), outline=rgba(PINK, fade // 2), width=1)
    cracks = [
        [(3, 3), (14, 8), (19, 15), (27, 17)],
        [(w - 4, 3), (w - 15, 9), (w - 20, 16), (w - 28, 18)],
        [(3, h - 4), (13, h - 9), (19, h - 15), (27, h - 18)],
        [(w - 4, h - 4), (w - 14, h - 10), (w - 21, h - 15), (w - 28, h - 18)],
    ]
    for index, points in enumerate(cracks):
        count = min(len(points), 2 + frame // 2)
        d.line(points[:count], fill=rgba(PLUM if index % 2 else CORAL, fade), width=2)
        if count > 2:
            x, y = points[count - 2]
            d.line([(x, y), (x + (-3 if index % 2 else 3), y + (4 if index < 2 else -4))], fill=rgba(LIGHT_PINK, fade // 2), width=1)
    for index in range(11):
        x = 7 + (index * 19 + frame * 3) % 82
        y = 4 if index % 2 == 0 else h - 6
        diamond(d, x, y, 1, rgba(PINK, fade))
    return upscale(image, 8)


def debt_warning(frame: int) -> Image.Image:
    image, d = canvas(512, 256, 8)
    w, h = image.size
    fade = (55, 90, 135, 170, 125, 75)[frame]
    d.rectangle((2, 2, w - 3, h - 3), outline=rgba(CORAL, fade), width=2)
    d.rectangle((5, 5, w - 6, h - 6), outline=rgba(GOLD, fade // 2), width=1)
    for x in (7, w - 10):
        for y in (7, h - 10):
            d.rectangle((x, y, x + 2, y + 2), fill=rgba(GOLD, fade))
    return upscale(image, 8)


def reward_particles(frame: int) -> Image.Image:
    image, d = canvas(256, 256, 4)
    cx = cy = 32
    fade = max(35, 225 - frame * 19)
    for index in range(24):
        angle = index * 2.39996
        radius = 2 + frame * (1.6 + (index % 3) * 0.24)
        x = round(cx + math.cos(angle) * radius)
        y = round(cy + math.sin(angle) * radius)
        if not (3 < x < 60 and 3 < y < 60):
            continue
        color = (GOLD, PINK, MINT)[index % 3]
        if index % 4 == 0:
            sparkle(d, x, y, 2, rgba(color, fade))
        else:
            diamond(d, x, y, 1 + (index % 5 == 0), rgba(color, fade))
    return upscale(image, 4)


ORDER_MARKER = """<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none" shape-rendering="crispEdges">
  <title>Order marker</title>
  <path d="M28 4H36V12H28ZM28 52H36V60H28ZM4 28H12V36H4ZM52 28H60V36H52Z" fill="#431b42"/>
  <path d="M24 13H40V17H48V23H52V41H48V47H40V51H24V47H16V41H12V23H16V17H24V13ZM25 18V21H19V25H17V39H19V43H25V46H39V43H45V39H47V25H45V21H39V18H25Z" fill="#e54394"/>
  <path d="M32 20L44 34H36V44H28V34H20L32 20Z" fill="#431b42"/>
  <path d="M32 24L40 33H34V42H30V33H24L32 24Z" fill="#76d9c5"/>
</svg>
"""


DAY_STAMP = """<svg xmlns="http://www.w3.org/2000/svg" width="640" height="256" viewBox="0 0 640 256" fill="none" shape-rendering="crispEdges">
  <title>Blank day stamp frame</title>
  <path d="M48 32H592V40H608V56H616V200H608V216H592V224H48V216H32V200H24V56H32V40H48Z" stroke="#431b42" stroke-width="8"/>
  <path d="M52 44H588V52H596V60H604V196H596V204H588V212H52V204H44V196H36V60H44V52H52Z" stroke="#e54394" stroke-width="8"/>
  <path d="M72 68H568M72 188H568" stroke="#e54394" stroke-width="4" stroke-dasharray="16 12"/>
  <path d="M76 76H80V96H76ZM560 76H564V96H560ZM76 160H80V180H76ZM560 160H564V180H560Z" fill="#431b42"/>
  <path d="M94 100H98V156H94ZM542 100H546V156H542Z" fill="#ffc6df"/>
  <path d="M56 56H104V60H56ZM536 196H584V200H536Z" fill="#76d9c5"/>
</svg>
"""


SPECS = {
    "market/effects/price-pulse.webp": (128, 128, 8, price_pulse),
    "market/effects/volume-burst.webp": (256, 256, 12, volume_burst),
    "market/effects/liquidation-flash.webp": (768, 432, 6, liquidation_flash),
    "settlement/effects/success.webp": (768, 512, 12, success),
    "settlement/effects/failure.webp": (768, 512, 10, failure),
    "settlement/effects/debt-warning.webp": (512, 256, 6, debt_warning),
    "settlement/effects/reward-particles.webp": (256, 256, 10, reward_particles),
}


def save_strip(path: str, width: int, height: int, count: int, render) -> None:
    strip = Image.new("RGBA", (width * count, height), (0, 0, 0, 0))
    frames = []
    for index in range(count):
        frame = render(index)
        if frame.size != (width, height):
            raise ValueError(f"Unexpected frame size: {path} frame {index}: {frame.size}")
        strip.paste(frame, (index * width, 0))
        frames.append(frame)
    target = ASSETS / path
    target.parent.mkdir(parents=True, exist_ok=True)
    strip.save(target, "WEBP", lossless=True, method=6)
    make_preview(path, frames)


def make_preview(path: str, frames: list[Image.Image]) -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    samples = [frames[0], frames[len(frames) // 2], frames[-1]]
    thumb_w, thumb_h = 384, 256
    image = Image.new("RGB", (thumb_w * 3, thumb_h + 38), (255, 240, 246))
    d = ImageDraw.Draw(image)
    for index, frame in enumerate(samples):
        frame.thumbnail((thumb_w - 20, thumb_h - 20), Image.Resampling.NEAREST)
        x = index * thumb_w + (thumb_w - frame.width) // 2
        y = (thumb_h - frame.height) // 2
        d.rectangle((index * thumb_w, 0, (index + 1) * thumb_w - 1, thumb_h - 1), outline=(225, 188, 207), width=2)
        image.paste(frame, (x, y), frame)
        d.text((index * thumb_w + 12, thumb_h + 10), ("first", "middle", "last")[index], fill=PLUM)
    image.save(PREVIEW / (Path(path).stem + "-preview.png"))


def main() -> None:
    for path, (width, height, count, render) in SPECS.items():
        save_strip(path, width, height, count, render)
    for path, content in (
        ("market/effects/order-marker.svg", ORDER_MARKER),
        ("settlement/effects/day-stamp.svg", DAY_STAMP),
    ):
        target = ASSETS / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
    target = ASSETS / "market" / "effects" / "chart-glow.png"
    chart_glow().save(target, optimize=True)


if __name__ == "__main__":
    main()
