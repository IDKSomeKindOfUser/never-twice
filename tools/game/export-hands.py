"""Рука для браузера: .work/game/hands.npz -> mockups/game/assets/hands.bin и hands.json, вязка -> hands-knit.png.
Запуск: python tools/game/export-hands.py
Правая рука в канонических осях: запястье в нуле, пальцы +Y, большой палец +X, ладонь смотрит в +Z, длина кисти около 1.9.
Левая получается зеркалом уже в браузере."""
import json
import numpy as np
from PIL import Image

z = np.load('.work/game/hands.npz')
BN = [str(b) for b in z['bones']]
ID = {n.rsplit('_', 1)[0]: i for i, n in enumerate(BN) if '_end' not in n}
END = {n.split('_end')[0]: i for i, n in enumerate(BN) if '_end' in n}
B2 = lambda p: np.c_[p[:, 0], -p[:, 2], p[:, 1]]
unit = lambda v: v / np.linalg.norm(v)

head = B2(z['head'])
w0 = head[ID['hand.R']]
ay = unit(head[ID['f_middle.01.R']] - w0)
ac = head[ID['f_index.01.R']] - head[ID['f_pinky.01.R']]
ax = unit(ac - ay * (ac @ ay))
R0 = np.array([ax, ay, np.cross(ax, ay)]) * .16
can = lambda p: (p - w0) @ R0.T
H = can(head)


def dense(j, w):
    d = np.zeros((len(j), len(BN)))
    for k in range(4):
        np.add.at(d, (np.arange(len(j)), j[:, k]), w[:, k])
    return d / np.maximum(d.sum(1, keepdims=True), 1e-9)


def weld(v, f, d):
    """Сшить вершины на швах развёртки и выбросить вырожденные грани."""
    _, first, inv = np.unique(v.round(3), axis=0, return_index=True, return_inverse=True)
    f = inv.reshape(-1)[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return v[first], f, d[first]


def loop(v, f, d):
    """Один шаг сглаживающего деления Лупа, веса костей делятся вместе с точками."""
    a = np.c_[v, d]
    e = np.sort(np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]], 1)
    opp = np.r_[f[:, 2], f[:, 0], f[:, 1]]
    E, inv, cnt = np.unique(e, axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    so = np.zeros((len(E), a.shape[1])); np.add.at(so, inv, a[opp])
    mid = (a[E[:, 0]] + a[E[:, 1]]) / 2
    inner = cnt == 2
    mid[inner] = mid[inner] * .75 + so[inner] / 8
    n = np.zeros(len(a)); s = np.zeros_like(a)
    for p, q in ((0, 1), (1, 0)):
        np.add.at(n, E[:, p], 1); np.add.at(s, E[:, p], a[E[:, q]])
    beta = (.625 - (.375 + .25 * np.cos(2 * np.pi / np.maximum(n, 3))) ** 2) / np.maximum(n, 1)
    out = a * (1 - n * beta)[:, None] + s * beta[:, None]
    B = E[~inner]; bs = np.zeros_like(a); bn = np.zeros(len(a))
    for p, q in ((0, 1), (1, 0)):
        np.add.at(bs, B[:, p], a[B[:, q]]); np.add.at(bn, B[:, p], 1)
    edge = bn > 0
    out[edge] = a[edge] * .75 + bs[edge] / bn[edge][:, None] * .25
    m = len(a) + inv.reshape(3, -1).T  # середины рёбер 01, 12, 20
    F = np.r_[np.c_[f[:, 0], m[:, 0], m[:, 2]], np.c_[f[:, 1], m[:, 1], m[:, 0]], np.c_[f[:, 2], m[:, 2], m[:, 1]], m]
    a = np.r_[out, mid]
    return a[:, :3], F, a[:, 3:]


def part(k):
    src, f = B2(z[f'v{k}']), z[f'f{k}']
    v, d = can(src), dense(z[f'j{k}'], z[f'w{k}'])
    keep = (src[:, 0] < 0) & (np.abs(v[:, 0]) < 3) & (np.abs(v[:, 1]) < 3.2) & (v[:, 1] > -.95)
    f = f[keep[f].all(1)]
    u, inv = np.unique(f, return_inverse=True)
    v, f, d = weld(v[u], inv.reshape(-1, 3), d[u])
    u, inv = np.unique(f, return_inverse=True)
    return loop(v[u], inv.reshape(-1, 3), d[u])


skin, nail = part(0), part(1)
V = np.r_[skin[0], nail[0]]; F = np.r_[skin[1], nail[1] + len(skin[0])]; D = np.r_[skin[2], nail[2]]
isnail = np.r_[np.zeros(len(skin[0])), np.ones(len(nail[0]))]

# покраснение: суставы, костяшки и подушечки
red = np.zeros(len(V)); FING = ['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb']
for f in FING:
    for n in (1, 2, 3):
        red = np.maximum(red, .55 * np.exp(-(np.linalg.norm(V - H[ID[f'{f}.0{n}.R']], axis=1) / .13) ** 2))
    red = np.maximum(red, .9 * np.exp(-(np.linalg.norm(V - H[END[f'{f}.03.R']], axis=1) / .2) ** 2))

J = np.argsort(-D, 1)[:, :4]; W = np.take_along_axis(D, J, 1); W /= W.sum(1, keepdims=True)
Wb = np.round(W * 255).astype(int); Wb[:, 0] += 255 - Wb.sum(1)
S = 32767 / 3.2; n, m = len(V), len(F)
assert n < 65536 and Wb.min() >= 0
blob = b''.join([np.round(V * S).astype('<i2').tobytes(), F.astype('<u2').tobytes(), J.astype('u1').tobytes(), Wb.astype('u1').tobytes(),
                 np.round(red * 255).astype('u1').tobytes(), (isnail * 255).astype('u1').tobytes()])
open('mockups/game/assets/hands.bin', 'wb').write(blob)
# подушечки: точка кожи напротив середины ногтя, направление от ногтя наружу
pads = []; sv, sd = skin[0], skin[2]; nv, nd = nail[0], nail[2]
for f in FING:
    i = ID[f'{f}.03.R']; c = nv[nd[:, i] + nd[:, END[f'{f}.03.R']] > .5].mean(0); a, b = H[i], H[END[f'{f}.03.R']]; t = unit(b - a); q = a + t * ((c - a) @ t); o = unit(q - c)
    near = sv[(np.linalg.norm(np.cross(sv - q, o), axis=1) < .05) & ((sv - q) @ o > 0) & (sd[:, i] > .5)]; h = ((near - q) @ o).max(); pads.append(dict(p=(q + o * h).round(4).tolist(), n=o.round(4).tolist()))
print('подушечки', pads)
par = [int(p) for p in z['parent']]
json.dump(dict(pads=pads, n=n, m=m, scale=1 / S, bones=[dict(name=b.rsplit('_', 1)[0] if '_end' not in b else b.split('_end')[0] + '.end', parent=par[i], head=H[i].round(4).tolist()) for i, b in enumerate(BN)]),
          open('mockups/game/assets/hands-rig.json', 'w'))

# вязка: столбики-«косички», карта нормалей, повторяется без шва. RG нормаль, B глубина для затемнения между петлями
N = 256; C, Rw = 4, 6
y, x = np.mgrid[0:N, 0:N] / N
u = (x * C) % 1; hgt = np.zeros((N, N))
for side in (0, 1):
    c = .27 + .46 * side; s = 1 - 2 * side
    t = (y * Rw + s * (u - c) * 1.15 + .25) % 1 - .5           # наклонная петля
    du = (u - c) / .27
    hgt = np.maximum(hgt, np.sqrt(np.clip(1 - du ** 2, 0, 1)) * np.sqrt(np.clip(1 - (t / .52) ** 2, 0, 1)))
rng = np.random.default_rng(4); nz = rng.normal(size=(N, N)); k = np.fft.fftfreq(N) * N; r2 = k[:, None] ** 2 + k[None] ** 2
fz = np.fft.ifft2(np.fft.fft2(nz) * np.exp(-r2 / (2 * 38 ** 2))).real; hgt = hgt + fz / fz.std() * .07
hgt = np.fft.ifft2(np.fft.fft2(hgt) * np.exp(-r2 / (2 * 46 ** 2))).real
gx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * 5; gy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * 5
l = np.sqrt(gx ** 2 + gy ** 2 + 1); hh = (hgt - hgt.min()) / np.ptp(hgt)
Image.fromarray(np.uint8(np.clip(np.dstack([.5 - gx / l / 2, .5 + gy / l / 2, hh]), 0, 1) * 255)).save('mockups/game/assets/hands-knit.png')
print(n, 'вершин', m, 'граней', len(blob), 'байт')
for b in ('hand.R', 'forearm.R.001', 'thumb.01.R', 'thumb.02.R', 'thumb.03.R', 'f_index.01.R', 'f_index.02.R', 'f_index.03.R', 'f_pinky.01.R'):
    print(b, H[ID[b]].round(2), 'родитель', BN[par[ID[b]]])
print('кончики', {f: H[END[f + '.03.R']].round(2).tolist() for f in FING}); print(V.min(0), V.max(0))
fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); print('объём со знаком', (V[F[:, 0]] * fn)[: len(skin[1])].sum())
