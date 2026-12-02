from pathlib import Path
from PIL import Image, ImageDraw
import json

root = Path('D:/FX')
sources = [root/'work/UI像素资源包/ui', root/'work/market-settlement-pixel-assets']
records, previews = [], []
for source in sources:
    for path in sorted(source.rglob('*')):
        if not path.is_file(): continue
        record = {'path': str(path.relative_to(root)), 'bytes': path.stat().st_size}
        if path.suffix.lower() in ['.png', '.webp']:
            im = Image.open(path)
            record.update(size=list(im.size), frames=im.n_frames, mode=im.mode)
            record['alpha_bbox'] = im.convert('RGBA').getchannel('A').getbbox()
            record['durations'] = []
            for n in range(min(im.n_frames, 30)):
                im.seek(n)
                record['durations'].append(im.info.get('duration'))
            im.seek(0)
            if im.n_frames > 1:
                for n in [0, im.n_frames//2, im.n_frames-1]:
                    im.seek(n)
                    previews.append((path.name+f' frame {n}', im.convert('RGBA').copy()))
            else:
                previews.append((path.name+f' {im.width}x{im.height}', im.convert('RGBA').copy()))
        records.append(record)
out=root/'work/ui-assets-evidence'
out.mkdir(exist_ok=True)
(out/'source-inventory.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
cell_w,cell_h=340,220
canvas=Image.new('RGB',(cell_w*3,cell_h*((len(previews)+2)//3)), '#f3d8e5')
draw=ImageDraw.Draw(canvas)
for i,(label,im) in enumerate(previews):
    x,y=(i%3)*cell_w,(i//3)*cell_h
    for tx in range(0,cell_w,12):
        for ty in range(26,cell_h,12):
            draw.rectangle((x+tx,y+ty,x+tx+11,y+ty+11),fill='#fff5f9' if (tx//12+ty//12)%2 else '#e8c7d9')
    draw.text((x+8,y+6),label,fill='#5c2e4a')
    im.thumbnail((cell_w-20,cell_h-40),Image.Resampling.NEAREST)
    canvas.paste(im,(x+(cell_w-im.width)//2,y+30+(cell_h-40-im.height)//2),im)
canvas.save(out/'contact-sheet.png')
print(json.dumps(records,ensure_ascii=False,indent=2))
