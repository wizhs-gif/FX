"""Validate the generated UI/chart pixel-art supplement."""

from __future__ import annotations

import json
from pathlib import Path

from PIL import Image, ImageChops


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public" / "assets"
MANIFEST = ROOT / "work" / "ui-chart-supplement" / "manifest.json"


def main() -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    assert len(manifest["groups"]) == 35
    files = [file for group in manifest["groups"] for file in group["files"]]
    assert len(files) == 88, len(files)
    paths = [file["path"] for file in files]
    assert len(set(paths)) == len(paths)

    for file in files:
        path = ASSETS / file["path"]
        assert path.is_file(), path
        with Image.open(path) as image:
            assert list(image.size) == file["size"], path
            assert image.format.lower() == path.suffix[1:], path
            if file["alpha"]:
                assert image.mode in ("RGBA", "LA"), path
                assert image.getchannel("A").getextrema()[0] == 0, path
            else:
                if "A" in image.getbands():
                    assert image.getchannel("A").getextrema() == (255, 255), path
        if "slice" in file:
            left, top, right, bottom = file["slice"]
            width, height = file["size"]
            assert left + right < width and top + bottom < height, path
            assert file["content_inset"] >= 0, path

    paper = Image.open(ASSETS / "ui/textures/pink-paper-tile.png")
    assert ImageChops.difference(
        paper.crop((0, 0, 1, 128)), paper.crop((127, 0, 128, 128))
    ).getbbox() is None
    assert ImageChops.difference(
        paper.crop((0, 0, 128, 1)), paper.crop((0, 127, 128, 128))
    ).getbbox() is None

    for kind in ("primary", "secondary", "long", "short"):
        masks = [
            Image.open(ASSETS / f"ui/controls/button-{kind}-{state}.png").getchannel("A")
            for state in ("idle", "hover", "pressed", "disabled")
        ]
        assert all(ImageChops.difference(masks[0], mask).getbbox() is None for mask in masks[1:]), kind

    for kind in ("candle", "volume"):
        for direction in ("up", "down"):
            top_name = "top" if kind == "candle" else "cap"
            bottom_name = "bottom" if kind == "candle" else "base"
            top = Image.open(ASSETS / f"market/chart/{kind}-{direction}-{top_name}.png")
            middle = Image.open(ASSETS / f"market/chart/{kind}-{direction}-middle.png")
            bottom = Image.open(ASSETS / f"market/chart/{kind}-{direction}-{bottom_name}.png")
            assert ImageChops.difference(
                top.crop((0, top.height - 1, 8, top.height)), middle
            ).getbbox() is None
            assert ImageChops.difference(
                bottom.crop((0, 0, 8, 1)), middle
            ).getbbox() is None

    print(f"Validated {len(manifest['groups'])} groups / {len(files)} image files")


if __name__ == "__main__":
    main()
