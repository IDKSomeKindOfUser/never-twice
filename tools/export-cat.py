"""Кот для браузера: cat_bind.npz -> mockups/game/cat-data.js. Запуск: python tools/export-cat.py
Окрас и длина шерсти считаются теми же формулами, что в .work/game/cat.py. Оси three.js: морда +Z, верх +Y."""
import base64, json, math
import numpy as np
z = np.load('.work/game/cat_bind.npz'); BN = [str(b) for b in z['bones']]; HD, PAR = z['head'], z['parent']
ID = {n.split('_')[0]: i for i, n in enumerate(BN) if '_end' not in n and n.startswith('Bone')}
f_ = HD[ID['Bone.004']]-HD[ID['Bone.005']]; A = math.atan2(f_[2], f_[0]); C, S = math.cos(A), math.sin(A)
def T(p): p = np.asarray(p, float); x = p[:, 0]*C+p[:, 2]*S; q = -p[:, 0]*S+p[:, 2]*C; return np.c_[-q, -x, p[:, 1]]
V, H = T(z['v']*-.01), T(HD); fl = V[:, 2].min(); V[:, 2] -= fl; H[:, 2] -= fl
ss = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
def lin(h): return np.array([((c/12.92) if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2], 16)/255 for i in (1, 3, 5))])
# сшить вершины на швах развёртки
_, first, inv = np.unique(V.round(3), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
F = inv[z['f'][:, ::-1]]; V = V[first]; J, W = z['j'][first], z['w'][first]
F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
fn = np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]])
if (V[F[:, 0]]*fn).sum() < 0: F = F[:, ::-1]; fn = -fn
N = np.zeros_like(V)
for k in range(3): np.add.at(N, F[:, k], fn)
N /= np.linalg.norm(N, axis=1, keepdims=True)+1e-9
CX, ER = -.23, .235; EYES = [np.array((-.505, -3.66, 3.965)), np.array((.045, -3.66, 3.965))]; NOSE = np.array((-.22, -4.14, 3.76))
x, y, h = V[:, 0]-CX, V[:, 1], V[:, 2]
d = np.linalg.norm((V-[CX, -4.02, 3.76])*[.74, .8, .92], axis=1); de = np.min([np.linalg.norm(V-e, axis=1) for e in EYES], axis=0); dn = np.linalg.norm((V-NOSE)*[1, .7, 1.2], axis=1)
dark = np.maximum.reduce([1-ss(.36, .84, d), ss(4.12, 4.36, h)*ss(.3, .46, abs(x))*(y < -2.6), (1-ss(.55, 1.75, h))*.92, ss(2.3, 3.3, y)*.97, (1-ss(.27, .62, de))*.93])
back = ss(2.6, 3.9, h)*ss(-2.6, -.6, y)*.75; mix = lambda a, b, t: a*(1-t[:, None])+b*t[:, None]
col = mix(mix(lin('#f2e2c8')[None], lin('#b08d69')[None], back), lin('#24150f')[None], dark); nose = 1-ss(.06, .085, dn)
head = 1-ss(-3.1, -2.5, y)
L = .55+.25*ss(-1, 2, y); L = np.where(y < -1.6, .62+.55*(1-ss(3.0, 3.5, h))*ss(1.6, 2.5, h), L); L = L*(.22+.78*ss(.5, 2.3, h)); L = np.where(y > 2.6, .95, L)
L = np.where(y < -2.9, L*(1-head)+head*(.12+.42*ss(.35, 1.0, d)), L); L = np.where((h > 4.25) & (abs(x) > .3) & (y < -2.6), .13, L)
L = np.clip(L, 0, 1)*ss(ER, ER*1.45, de)*(1-nose)
# укладка: вдоль тела назад и вниз, на морде от носа вверх; только касательная часть
fdir = np.where(((head > .5) & (N[:, 1] < -.35) & (N[:, 2] > -.4))[:, None], [[0, .55, .6]], [[0, .8, -.5]]); K = fdir-N*(fdir*N).sum(1, keepdims=True); K /= np.maximum(np.linalg.norm(K, axis=1, keepdims=True), .35)
Y = lambda p: np.c_[p[:, 0], p[:, 2], -p[:, 1]]
b64 = lambda a, t: base64.b64encode(np.ascontiguousarray(a, t).tobytes()).decode()
bones = [(n, i) for n, i in ID.items()]; new = {i: k for k, (_, i) in enumerate(bones)}; HY = Y(H)
J2 = np.vectorize(lambda i: new.get(i, 0))(J)
out = dict(n=len(V), position=b64(Y(V), '<f4'), normal=b64(Y(N), '<f4'), comb=b64(Y(K), '<f4'), color=b64(col, '<f4'), len=b64(L, '<f4'), skinIndex=b64(J2, '<u2'), skinWeight=b64(W/W.sum(1, keepdims=True), '<f4'), index=b64(F, '<u2'),
           bones=[dict(name=n, parent=new.get(int(PAR[i]), -1), head=HY[i].round(4).tolist()) for n, i in bones])
open('mockups/game/cat-data.js', 'w', encoding='utf-8', newline='\n').write('export default '+json.dumps(out)+';\n')
print(len(V), 'вершин', len(F), 'граней', 'открытых рёбер', sum(1 for c in np.unique(np.sort(np.r_[F[:, :2], F[:, 1:], F[:, ::2]], axis=1), axis=0, return_counts=True)[1] if c == 1))
