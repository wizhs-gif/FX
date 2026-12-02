"""Prepare supplied portraits with one shared crop; never alter source artwork."""
import argparse
import json
from pathlib import Path

from PIL import Image


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    args = parser.parse_args()
    destination = Path(__file__).resolve().parents[1] / 'public/assets/characters/jiurumi'
    files = sorted(args.source.glob('kurumi-*.png'))
    if len(files) != 7:
        raise ValueError('Expected the seven supplied kurumi PNG portraits')
    crop = (0, 160, 512, 608)
    prepared = []
    for path in files:
        with Image.open(path) as image:
            image = image.convert('RGBA')
            bounds = image.getchannel('A').getbbox()
            if image.size != (512, 640) or bounds is None or not (
                crop[0] <= bounds[0] and crop[1] <= bounds[1]
                and crop[2] >= bounds[2] and crop[3] >= bounds[3]
            ):
                raise ValueError(f'Portrait does not fit the shared crop: {path.name}')
            destination.mkdir(parents=True, exist_ok=True)
            image.crop(crop).save(destination / path.name, optimize=True)
            prepared.append({'file': path.name, 'originalSize': [512, 640], 'alphaBounds': bounds})
    (destination / 'preparation.json').write_text(json.dumps({
        'source': str(args.source), 'crop': crop, 'size': [512, 448],
        'resampled': False, 'files': prepared,
    }, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Prepared {len(prepared)} portraits in {destination}')


if __name__ == '__main__':
    main()
