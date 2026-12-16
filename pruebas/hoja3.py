# Arma hojas de contacto: N capturas por hoja, reducidas a ancho W, recortadas a alto máximo.
import sys, glob, os
from PIL import Image, ImageDraw, ImageFont
src, out, per, W, HMAX = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
os.makedirs(out, exist_ok=True)
fs = sorted(glob.glob(src + '/*.png'))
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 15)
except Exception: font = ImageFont.load_default()
for i in range(0, len(fs), per):
    ims = []
    for f in fs[i:i+per]:
        im = Image.open(f).convert('RGB'); h = round(im.height * W / im.width); im = im.resize((W, h), Image.LANCZOS)
        if h > HMAX: im = im.crop((0, 0, W, HMAX))
        ims.append((os.path.basename(f)[:-4], im))
    H = max(im.height for _, im in ims) + 26
    sheet = Image.new('RGB', ((W + 12) * len(ims) + 12, H + 12), (60, 60, 60))
    d = ImageDraw.Draw(sheet)
    for k, (n, im) in enumerate(ims):
        x = 12 + k * (W + 12); d.text((x, 6), n, fill=(255, 255, 255), font=font); sheet.paste(im, (x, 28))
    sheet.save(f'{out}/hoja-{i//per+1:02d}.jpg', quality=82)
print(len(fs), 'capturas', (len(fs) + per - 1) // per, 'hojas')
