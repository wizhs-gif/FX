"""Generate the UI artwork declared in src/assets/manifest.ts."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "assets" / "ui"
PLUM = "#431b42"
PINK = "#e54394"
PALE = "#ffc6df"
CORAL = "#cb4267"
MINT = "#76d9c5"
CREAM = "#fff4f9"


def svg(name: str, size: int, body: str) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" '
        f'viewBox="0 0 {size} {size}" fill="none" shape-rendering="crispEdges" '
        f'role="img" aria-label="{name}">\n'
        f'  <title>{name}</title>\n{body}\n</svg>\n'
    )


LOGO = f"""  <path d="M30 12H98V18H106V26H114V34H120V94H114V102H106V110H98V116H30V110H22V102H14V94H8V34H14V26H22V18H30Z" fill="{PLUM}"/>
  <path d="M32 20H96V26H104V34H110V94H104V102H96V108H32V102H24V94H18V34H24V26H32Z" fill="{PINK}"/>
  <path d="M32 28H96V34H102V40H104V88H98V96H92V100H36V96H30V88H24V40H30V34H32Z" fill="{PLUM}"/>
  <path d="M33 43H62V51H43V58H58V66H43V86H33V43Z" fill="{CREAM}"/>
  <path d="M68 43H79L84 55L89 43H100L91 64L101 86H90L84 74L78 86H67L77 64L68 43Z" fill="{CREAM}"/>
  <path d="M60 34H78L68 59H79L58 94L63 67H53L60 34Z" fill="{PINK}"/>
  <path d="M62 38H70L61 63H70L62 79L65 65H57L62 38Z" fill="{PALE}"/>
  <path d="M29 32H48V36H29ZM96 90H100V94H96ZM100 84H104V88H100Z" fill="{MINT}"/>
  <path d="M20 39H24V84H20ZM104 44H108V79H104Z" fill="{PALE}"/>"""


ICONS = {
    "caret-up": f"""  <path d="M12 3L22 18H17L12 10L7 18H2L12 3Z" fill="{PLUM}"/>
  <path d="M12 5L20 17H17L12 10L7 17H4L12 5Z" fill="{PINK}"/>""",
    "caret-down": f"""  <path d="M2 6H7L12 14L17 6H22L12 21L2 6Z" fill="{PLUM}"/>
  <path d="M4 7H7L12 14L17 7H20L12 19L4 7Z" fill="{CORAL}"/>""",
    "close": f"""  <path d="M5 3L12 10L19 3L21 5L14 12L21 19L19 21L12 14L5 21L3 19L10 12L3 5L5 3Z" fill="{PLUM}"/>
  <path d="M5 5L12 12L19 5M19 19L12 12L5 19" stroke="{PALE}" stroke-width="2" stroke-linecap="square"/>""",
    "plus": f"""  <path d="M9 2H15V9H22V15H15V22H9V15H2V9H9V2Z" fill="{PLUM}"/>
  <path d="M11 4H13V11H20V13H13V20H11V13H4V11H11V4Z" fill="{MINT}"/>""",
    "warning": f"""  <path d="M10 2H14L23 20V22H1V20L10 2Z" fill="{PLUM}"/>
  <path d="M11 5H13L20 19H4L11 5Z" fill="{CORAL}"/>
  <path d="M11 10H13V15H11ZM11 17H13V19H11Z" fill="{CREAM}"/>""",
    "lock": f"""  <path d="M7 3H17L20 6V12H17V7L16 6H8L7 7V12H4V6L7 3Z" fill="{PLUM}"/>
  <path d="M8 7H16V9H8Z" fill="{PALE}"/>
  <path d="M3 11H21V22H3V11Z" fill="{PLUM}"/>
  <path d="M5 13H19V20H5Z" fill="{PINK}"/>
  <path d="M11 15H13V18H11Z" fill="{CREAM}"/>""",
    "play": f"""  <path d="M5 2L22 12L5 22V2Z" fill="{PLUM}"/>
  <path d="M8 6L18 12L8 18V6Z" fill="{PINK}"/>""",
    "sound": f"""  <path d="M3 9H7L12 4H14V20H12L7 15H3V9Z" fill="{PLUM}"/>
  <path d="M5 11H8L12 7V17L8 13H5V11Z" fill="{PALE}"/>
  <path d="M16 8L18 6L21 9V15L18 18L16 16L19 13V11L16 8Z" fill="{MINT}"/>
  <path d="M15 10H17V14H15Z" fill="{MINT}"/>""",
    "mute": f"""  <path d="M3 9H7L12 4H14V20H12L7 15H3V9Z" fill="{PLUM}"/>
  <path d="M5 11H8L12 7V17L8 13H5V11Z" fill="{PALE}"/>
  <path d="M16 7L21 17L19 18L14 8L16 7Z" fill="{PLUM}"/>
  <path d="M17 7L22 17L20 18L15 8L17 7Z" fill="{CORAL}"/>""",
    "reset": f"""  <path d="M12 3A9 9 0 1 1 3 12H6A6 6 0 1 0 12 6V3Z" fill="{PLUM}"/>
  <path d="M12 5A7 7 0 1 1 5 12H7A5 5 0 1 0 12 7V5Z" fill="{PINK}"/>
  <path d="M2 3H12V13L9 10L6 7L2 3Z" fill="{PLUM}"/>
  <path d="M5 5H10V10L5 5Z" fill="{PINK}"/>""",
    "pause": f"""  <path d="M4 3H10V21H4V3ZM14 3H20V21H14V3Z" fill="{PLUM}"/>
  <path d="M6 5H8V19H6V5ZM16 5H18V19H16V5Z" fill="{PALE}"/>""",
}


def make_panel() -> None:
    tile = Image.new("RGB", (64, 64), (38, 24, 49))
    d = ImageDraw.Draw(tile)
    for pos in (0, 32):
        d.line((pos, 0, pos, 63), fill=(62, 37, 68), width=1)
        d.line((0, pos, 63, pos), fill=(58, 35, 65), width=1)
    for x, y in ((8, 7), (41, 14), (18, 43), (54, 49)):
        d.point((x, y), fill=(82, 49, 83))
    d.line((5, 5, 19, 5), fill=(72, 42, 74), width=1)
    d.line((37, 37, 51, 37), fill=(72, 42, 74), width=1)
    image = Image.new("RGB", (512, 512))
    for y in range(0, 512, 64):
        for x in range(0, 512, 64):
            image.paste(tile, (x, y))
    path = OUT / "textures" / "panel.webp"
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", lossless=True, method=6)


def make_scanlines() -> None:
    image = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    d = ImageDraw.Draw(image)
    for y in range(0, 1024, 4):
        d.line((0, y, 1023, y), fill=(127, 45, 111, 10))
    path = OUT / "overlays" / "scanlines.png"
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, optimize=True)


def main() -> None:
    (OUT / "icons").mkdir(parents=True, exist_ok=True)
    (OUT / "logo-mark.svg").write_text(svg("FX arcade mark", 128, LOGO), encoding="utf-8")
    for name, body in ICONS.items():
        (OUT / "icons" / f"{name}.svg").write_text(svg(name, 24, body), encoding="utf-8")
    make_panel()
    make_scanlines()


if __name__ == "__main__":
    main()
