"""Ресурсы мира Prepka и фигурки: python tools/game/export-prepka.py (Blender не нужен, запускать из корня проекта)."""
import json, os
import numpy as np
from PIL import Image
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

OUT, TEX = 'mockups/game/assets/', '.work/look/tex/'


def gray(src, dst, k, mid=.84, q=78):
    """Фактура без цвета: среднее приведено к mid, цвет даёт материал."""
    c = np.asarray(Image.open(TEX+src).convert('L').resize((512, 512), Image.LANCZOS)).astype(float)
    Image.fromarray((np.clip(mid*(1+(c/c.mean()-1)*k), 0, 1)*255).astype('uint8')).save(OUT+dst, quality=q)


def normal(src, dst):
    Image.open(TEX+src).convert('RGB').resize((512, 512), Image.LANCZOS).save(OUT+dst, quality=82)


gray('curly_teddy_natural_col.jpg', 'hero-boucle.jpg', 1.15); normal('curly_teddy_natural_nor.jpg', 'hero-boucle-n.jpg')
gray('polar_fleece_col.jpg', 'prepka-felt.jpg', .9, .88, 72); normal('polar_fleece_nor.jpg', 'prepka-felt-n.jpg')
c = np.asarray(Image.open(TEX+'wood_table_001_col.jpg').convert('RGB').resize((512, 512), Image.LANCZOS)).astype(float); g = c.mean(2)
k = np.clip(1+(g/g.mean()-1)*.8, 0, 1.35)[..., None]
Image.fromarray(np.clip(np.array([226, 172, 112.])*k*.95, 0, 255).astype('uint8')).save(OUT+'hero-wood.jpg', quality=78)


class Lines(BasePen):
    """Контуры буквы ломаными."""
    def __init__(self, gs): super().__init__(gs); self.out = []
    def _moveTo(self, p): self.out.append([p])
    def _lineTo(self, p): self.out[-1].append(p)
    def _qCurveToOne(self, c, p):
        a = self._getCurrentPoint(); n = 7
        self.out[-1] += [tuple((1-t)**2*a[i]+2*t*(1-t)*c[i]+t*t*p[i] for i in (0, 1)) for t in (j/n for j in range(1, n+1))]
    def _curveToOne(self, b, c, p):
        a = self._getCurrentPoint(); n = 9
        self.out[-1] += [tuple((1-t)**3*a[i]+3*t*(1-t)**2*b[i]+3*t*t*(1-t)*c[i]+t**3*p[i] for i in (0, 1)) for t in (j/n for j in range(1, n+1))]


f = TTFont('.work/game/fonts/Dela.ttf'); gs, cmap, em = f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm; x = 0; word = []
for ch in 'Prepka':
    pen = Lines(gs); gs[cmap[ord(ch)]].draw(pen); w = gs[cmap[ord(ch)]].width/em
    rings = []
    for r in pen.out:
        q = [(round(a/em-w/2, 4), round(b/em, 4)) for a, b in r]; q = [p for i, p in enumerate(q) if p != q[i-1]]; rings.append(q)
    area = lambda r: sum(r[i-1][0]*r[i][1]-r[i][0]*r[i-1][1] for i in range(len(r)))/2
    s = np.sign(area(max(rings, key=lambda r: abs(area(r)))))
    word.append({'x': round(x+w/2, 4), 'w': round(w, 4), 'solid': [r for r in rings if area(r)*s > 0], 'holes': [r for r in rings if area(r)*s < 0]}); x += w
json.dump({'width': round(x, 4), 'letters': word}, open(OUT+'prepka-word.json', 'w'), separators=(',', ':'))
for n in sorted(os.listdir(OUT)):
    if n.startswith(('prepka', 'hero')): print(n, os.path.getsize(OUT+n)//1024, 'КБ')
