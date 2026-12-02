"""Copy supplied packs verbatim; derive a pink panel texture without touching originals."""
from pathlib import Path
from shutil import copy2
from PIL import Image
import json

root = Path(__file__).resolve().parent.parent
pack_ui = root/'work/UI像素资源包/ui'
pack_fx = root/'work/market-settlement-pixel-assets'
public = root/'public/assets'
copied = []
for source, target in [(pack_ui, public/'ui'), (pack_fx/'market', public/'market'), (pack_fx/'settlement', public/'settlement')]:
    for path in source.rglob('*'):
        if not path.is_file(): continue
        output = target/path.relative_to(source)
        output.parent.mkdir(parents=True, exist_ok=True)
        copy2(path, output)
        copied.append(output.relative_to(public).as_posix())

source = Image.open(pack_ui/'textures/panel.webp').convert('RGB')
pixels = list(source.getdata())
brightness = lambda rgb: sum(rgb)/3
low, high = min(map(brightness,pixels)), max(map(brightness,pixels))
def pink(rgb):
    strength = (brightness(rgb)-low)/max(1, high-low)
    base, accent = (255,248,252), (237,182,211)
    return tuple(round(b+(a-b)*strength) for b,a in zip(base,accent))
source.putdata([pink(rgb) for rgb in pixels])
source.save(public/'ui/textures/panel-pink.webp',lossless=True)
(public/'ui/preparation.json').write_text(json.dumps({
    'copied':copied,
    'derived':{'file':'ui/textures/panel-pink.webp','source':'work/UI像素资源包/ui/textures/panel.webp','method':'luminance to cream-pink palette; lossless; original preserved'},
}, ensure_ascii=False, indent=2),encoding='utf8')
print(f'Copied {len(copied)} supplied files; created pink texture.')
