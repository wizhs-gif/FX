"""Prepare runtime UI/chart assets, keeping the supplied originals unchanged."""
from pathlib import Path
from shutil import copy2
import json
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parent.parent
pack = root / 'work/ui-chart-supplement (2)'
manifest = json.loads((pack / 'manifest.json').read_text(encoding='utf-8-sig'))
files = [(group['number'], item) for group in manifest['groups'] for item in group['files']]
public = root / 'public/assets'
evidence = root / 'work/ui-chart-supplement-evidence'
evidence.mkdir(parents=True, exist_ok=True)
sheet = Image.new('RGB', (1000, ((len(files)+4)//5)*126), '#fff6fb')
draw = ImageDraw.Draw(sheet)
inventory = []
reserved_groups = {15: 'No slider control in the current game', 17: 'Native scrollbars retained', 20: 'Grid reference only; keep clean data-driven grid', 24: 'Volume data not implemented', 25: 'Volume data not implemented', 32: 'Retired from ending after visual review; exhausted Kurumi and clean final statement replace scene lines', 33: 'Retired from settlement after visual review; character and clean ledger replace oversized desk props'}

def remove_direction_button_marks(image):
    # The two small accents cross the 9-slice boundary and stretch into stray lines.
    # Replace only their exact colors; the bevel, alpha and state colors stay intact.
    cleaned = image.convert('RGBA')
    accents = {(74, 158, 133, 255), (179, 86, 107, 255)}
    for y in range(4, cleaned.height - 4):
        for x in range(7, 16):
            if cleaned.getpixel((x, y)) in accents:
                cleaned.putpixel((x, y), cleaned.getpixel((24, y)))
    return cleaned

for index, (group, item) in enumerate(files):
    relative = Path(item['path'])
    if relative.is_absolute() or '..' in relative.parts:
        raise ValueError(f'Invalid asset path: {relative}')
    source = pack / 'public/assets' / relative
    with Image.open(source) as original:
        original.load()
        if list(original.size) != item['size']:
            raise ValueError(f'Dimensions differ: {relative}: {original.size}')
        is_direction_button = relative.name.startswith(('button-long-', 'button-short-'))
        runtime = remove_direction_button_marks(original) if is_direction_button else original.copy()
        preview = runtime.convert('RGBA')
        preview.thumbnail((186, 86), Image.Resampling.NEAREST)
        if original.width <= 16 and original.height <= 4:
            preview = original.convert('RGBA').resize((120, 40), Image.Resampling.NEAREST)
        x, y = (index%5)*200+7, (index//5)*126+4
        sheet.paste(preview, (x, y), preview)
        draw.text((x, y+88), f'{group:02}: {relative.stem}'[:29], fill='#642547')
        draw.text((x, y+104), f'{original.width} x {original.height}', fill='#8c687d')
        reason = reserved_groups.get(group)
        if relative.name == 'select-menu-9slice.png': reason = 'Native select popup retained'
        if relative.name == 'progress-fill-warning.png': reason = 'Reserved for a future visual countdown bar'
        inventory.append({'group': group, **item, 'mode': original.mode, 'status': 'reserved' if reason else 'integrated', **({'reason': reason} if reason else {}), **({'adjustment': 'Removed small decorative strokes from direction button; border and state colors retained'} if is_direction_button else {})})
    output = public / relative
    output.parent.mkdir(parents=True, exist_ok=True)
    if is_direction_button:
        runtime.save(output)
    else:
        copy2(source, output)
sheet.save(evidence / 'contact-sheet.png')
(public / 'ui/chart-supplement.json').write_text(json.dumps({'source': 'work/ui-chart-supplement (2)', 'files': inventory}, ensure_ascii=False, indent=2), encoding='utf-8')
print(f'Validated and copied {len(files)} assets in {len(manifest["groups"])} groups.')
print(f'Integrated: {sum(item["status"] == "integrated" for item in inventory)}; reserved: {sum(item["status"] == "reserved" for item in inventory)}.')
