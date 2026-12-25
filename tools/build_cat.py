"""Лепит кота как дизайнерскую игрушку: гладкие объёмы, крупные пряди, короткие лапы.

Запуск: blender -b -P tools/build_cat.py -- <cat.glb> <папка для снимков>
Форма задана полем расстояний, сетка строится по нему. Оси Blender: Z вверх, лицом к -Y.
"""
import os
import sys
from math import cos, pi, radians, sin

import bmesh
import bpy
import numpy as np
from mathutils import Vector

OUT, SHOTS = (os.path.abspath(p) for p in sys.argv[sys.argv.index("--") + 1 :][:2])
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = bpy.context.scene.collection


def mat(name, rgb, rough=0.8, vcol=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    if vcol:
        n = m.node_tree.nodes.new("ShaderNodeVertexColor")
        n.layer_name = "Col"
        m.node_tree.links.new(n.outputs["Color"], b.inputs["Base Color"])
    return m


FUR = mat("CatFur", (1, 1, 1), 0.8, True)
INK = mat("CatInk", (0.006, 0.006, 0.01), 0.12)
IRIS = mat("CatIris", (0.13, 0.42, 0.85), 0.12)
RING = mat("CatRing", (0.03, 0.12, 0.33), 0.12)
SHINE = mat("CatShine", (1, 1, 1), 0.1)
LID = mat("CatLid", (0.055, 0.026, 0.018), 0.75)
NOSE = mat("CatNose", (0.02, 0.01, 0.01), 0.25)


# ---------- Поле расстояний ----------
def ell(P, c, r):
    q = P - np.array(c)
    r = np.array(r, float)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / r**2, axis=-1) + 1e-9
    return k0 * (k0 - 1) / k1


def lock(P, a, b, ra, rb, flat=1.0):
    """Прядь: толстая у корня, острая на конце. Чуть надута посередине."""
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((P - a) @ d) / (d @ d), 0, 1)
    r = ra + (rb - ra) * t**1.35
    return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - r * flat


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h**3 * k / 6


def join(ds, k):
    out = ds[0]
    for d in ds[1:]:
        out = smin(out, d, k)
    return out


def net(fn, lo, hi, step):
    """Сетка по полю (surface nets): одна вершина на ячейку, четырёхугольник на ребро."""
    ax = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]
    P = np.stack(np.meshgrid(*ax, indexing="ij"), -1)
    F = fn(P)
    n = np.array(F.shape) - 1
    corner = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    val = {c: F[c[0] : n[0] + c[0], c[1] : n[1] + c[1], c[2] : n[2] + c[2]] for c in corner}
    total = np.zeros((*n, 3))
    count = np.zeros(n)
    for c in corner:
        for d in range(3):
            if c[d]:
                continue
            e = tuple(1 if i == d else x for i, x in enumerate(c))
            a, b = val[c], val[e]
            hit = (a < 0) != (b < 0)
            t = np.where(hit, a / np.where(hit, a - b, 1), 0)
            for i in range(3):
                total[..., i] += hit * (c[i] + (t if i == d else 0))
            count += hit
    used = count > 0
    ids = -np.ones(n, int)
    ids[used] = np.arange(used.sum())
    cell = np.stack(np.nonzero(used), -1)
    verts = np.array(lo) + step * (cell + total[used] / count[used][:, None])
    faces = []
    for d in range(3):
        u, v = (d + 1) % 3, (d + 2) % 3
        a = np.moveaxis(F, d, 0)
        hit = np.moveaxis((a[:-1] < 0) != (a[1:] < 0), 0, d)
        inside = np.moveaxis(a[:-1] < 0, 0, d)
        idx = np.stack(np.nonzero(hit), -1)
        idx = idx[(idx[:, u] > 0) & (idx[:, v] > 0) & (idx[:, u] < n[u]) & (idx[:, v] < n[v])]
        eu, ev = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[v]
        q = np.stack([ids[tuple((idx - o).T)] for o in (eu + ev, ev, 0 * eu, eu)], -1)
        flip = ~inside[tuple(idx.T)]
        q[flip] = q[flip][:, ::-1]
        faces += q.tolist()
    return verts, faces


def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    COL.objects.link(o)
    o.location, o.parent = loc, parent
    return o


def add(name, verts, faces, material, parent, loc=(0, 0, 0), color=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    COL.objects.link(o)
    o.location, o.parent = loc, parent
    if color is not None:
        a = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        rgba = np.concatenate([color(np.array(verts)), np.ones((len(verts), 1))], 1)
        a.data.foreach_set("color", rgba.astype(np.float32).ravel())
        me.color_attributes.active_color = a
    return o


def ease(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return (t * t * (3 - 2 * t))[..., None]


CREAM, TAN, DARK, SNOW, PINK = (np.array(c) for c in ((0.87, 0.73, 0.54), (0.66, 0.42, 0.23), (0.075, 0.034, 0.021), (0.96, 0.92, 0.86), (0.55, 0.27, 0.22)))
blend = lambda a, b, t: a + (b - a) * t

cat = empty("Cat")


# ---------- Тело ----------
def body(P):
    M = P * np.array([1, 1, 1])
    X = np.abs(P[..., 0])
    S = np.stack([X, P[..., 1], P[..., 2]], -1)  # половина зеркалится
    core = join([ell(M, (0, -0.34, 0.47), (0.31, 0.34, 0.30)), ell(M, (0, 0.05, 0.47), (0.31, 0.5, 0.275)), ell(M, (0, 0.44, 0.49), (0.35, 0.36, 0.33))], 0.16)
    # Манишка: пряди веером от шеи вниз.
    bib = []
    for i, a in enumerate((0, 24, 48, 72)):
        r = radians(a)
        bib.append(lock(S, (0.14 * sin(r), -0.44 - 0.12 * cos(r), 0.68), (0.31 * sin(r), -0.50 - 0.27 * cos(r), 0.235 + 0.05 * i), 0.165, 0.014))
    for i, a in enumerate((12, 38, 62)):
        r = radians(a)
        bib.append(lock(S, (0.12 * sin(r), -0.42 - 0.13 * cos(r), 0.74), (0.27 * sin(r), -0.46 - 0.30 * cos(r), 0.42 + 0.03 * i), 0.13, 0.014))
    # Юбка вдоль живота и штаны сзади.
    skirt = [lock(S, (0.20, -0.16 + i * 0.17, 0.44), (0.305, -0.02 + i * 0.18, 0.17 + 0.012 * i), 0.15, 0.014) for i in range(4)]
    skirt += [lock(S, (0.18, 0.52, 0.62 - i * 0.14), (0.25 - i * 0.02, 0.89 - i * 0.05, 0.42 - i * 0.12), 0.17, 0.014) for i in range(3)]
    skirt += [lock(S, (0.03, 0.6, 0.56), (0.05, 0.92, 0.30), 0.17, 0.014)]
    return smin(core, smin(join(bib, 0.035), join(skirt, 0.04), 0.05), 0.09)


def body_color(p):
    x, y, z = p.T
    c = blend(CREAM, TAN, 0.62 * ease(-(((y - 0.42) / 0.36) ** 2 + ((z - 0.72) / 0.30) ** 2), -1, -0.1))
    c = blend(c, TAN, 0.42 * ease(-(((y + 0.02) / 0.22) ** 2 + ((z - 0.62) / 0.24) ** 2), -1, -0.1))
    c = blend(c, SNOW, ease(-y, 0.30, 0.52))
    return blend(SNOW, c, ease(z, 0.2, 0.48))


add("CatBody", *net(body, (-0.62, -1.0, 0.02), (0.62, 1.1, 1.05), 0.021), FUR, cat, color=body_color)


# ---------- Лапы ----------
def leg(P):
    toes = [ell(P, (0.052 * i, -0.135 + 0.012 * abs(i), 0.055), (0.043, 0.06, 0.052)) for i in (-1, 0, 1)]
    return smin(smin(lock(P, (0, 0, 0.32), (0, 0, 0.1), 0.135, 0.095), ell(P, (0, -0.055, 0.07), (0.112, 0.125, 0.072)), 0.06), join(toes, 0.015), 0.03)


for n, x, y in (("FR", -0.17, -0.42), ("FL", 0.17, -0.42), ("BR", -0.19, 0.42), ("BL", 0.19, 0.42)):
    add(f"CatLeg{n}", *net(leg, (-0.18, -0.24, -0.03), (0.18, 0.18, 0.5), 0.018), FUR, cat, (x, y, 0), lambda p: blend(SNOW, CREAM, 0.5 * ease(p[:, 2], 0.15, 0.4)))

# ---------- Голова ----------
head = empty("CatHead", (0, -0.50, 0.80), cat)
EYE = (0.158, -0.262, 0.245)


def skull(P):
    S = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
    d = smin(ell(P, (0, -0.03, 0.25), (0.40, 0.335, 0.31)), ell(S, (0.17, -0.11, 0.13), (0.19, 0.2, 0.155)), 0.12)
    d = smin(d, join([lock(S, (0.27, -0.06, 0.20 - i * 0.075), (0.475 - i * 0.05, -0.045, 0.10 - i * 0.105), 0.105, 0.012) for i in range(3)], 0.03), 0.07)
    # Глазницы, потом подушечки мордочки и подбородок.
    d = -smin(-d, ell(S, (EYE[0], EYE[1] - 0.075, EYE[2]), (0.092, 0.1, 0.092)), 0.05)
    d = smin(d, ell(P, (0, -0.31, 0.215), (0.055, 0.075, 0.10)), 0.06)
    pads = smin(ell(S, (0.058, -0.355, 0.115), (0.078, 0.066, 0.056)), ell(P, (0, -0.325, 0.062), (0.062, 0.055, 0.042)), 0.012)
    return smin(d, pads, 0.028)


def skull_color(p):
    x, y, z = p.T
    e = np.sqrt((x / 1.22) ** 2 + ((z - 0.185) / 1.02) ** 2 + (np.maximum(0, y + 0.26) * 1.6) ** 2)
    c = blend(DARK, CREAM, ease(e, 0.17, 0.30))
    c = blend(c, SNOW, 0.75 * ease(-z, -0.03, 0.12) * ease(np.abs(x), 0.1, 0.25))
    return blend(c, SNOW, 0.35 * ease(z, 0.42, 0.58))


add("CatSkull", *net(skull, (-0.6, -0.5, -0.24), (0.6, 0.4, 0.62), 0.0155), FUR, head, color=skull_color)


def ear(s):
    def f(P):
        q = P.copy()
        q[..., 1] *= 1.9
        out = lock(q, (0, 0, 0), (0.05 * s, 0, 0.285), 0.158, 0.026)
        dish = lock(q - np.array([0, -0.125, 0]), (0, 0, 0.02), (0.04 * s, 0, 0.215), 0.108, 0.012)
        return -smin(-out, dish, 0.03) / 1.4
    return f


def ear_color(p):
    return blend(DARK, PINK, 0.65 * ease(-p[:, 1], 0.012, 0.035) * ease(-np.abs(p[:, 0]), -0.09, -0.05) * ease(-p[:, 2], -0.22, -0.12))


for side, s in (("R", -1), ("L", 1)):
    o = add(f"CatEar{side}", *net(ear(s), (-0.24, -0.14, -0.1), (0.24, 0.14, 0.36), 0.015), FUR, head, (0.225 * s, -0.02, 0.46), ear_color)
    o.rotation_euler = (radians(6), radians(12 * s), radians(8 * s))


def cap(r, a0, a1, seg=40, rings=7):
    """Пояс сферы вокруг направления взгляда -Y, углы в градусах."""
    vs, fs = [], []
    for i in range(rings + 1):
        a = radians(a0 + (a1 - a0) * i / rings)
        vs += [(r * sin(a) * cos(2 * pi * k / seg), -r * cos(a), r * sin(a) * sin(2 * pi * k / seg)) for k in range(seg)]
    for i in range(rings):
        for k in range(seg):
            j = (k + 1) % seg
            fs.append((i * seg + k, (i + 1) * seg + k, (i + 1) * seg + j, i * seg + j))
    return vs, fs


for side, s in (("R", -1), ("L", 1)):
    eye = empty(f"CatEye{side}", (EYE[0] * s, EYE[1] + 0.012, EYE[2]), head)
    eye.rotation_euler = (0, 0, radians(13 * s))
    ball = empty(f"CatBall{side}", parent=eye)
    R = 0.1
    add(f"CatPupil{side}", *cap(R, 0.01, 27), INK, ball)
    add(f"CatIris{side}", *cap(R, 27, 50), IRIS, ball)
    add(f"CatIrisEdge{side}", *cap(R, 50, 57), RING, ball)
    add(f"CatWhite{side}", *cap(R, 57, 120), INK, ball)
    for i, (x, z, r) in enumerate(((0.034, 0.04, 0.017), (-0.028, -0.03, 0.009))):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=r)
        me = bpy.data.meshes.new("g")
        bm.to_mesh(me)
        bm.free()
        y = -((R**2 - x * x - z * z) ** 0.5)
        o = bpy.data.objects.new(f"CatGlint{side}{i}", me)
        me.materials.append(SHINE)
        for p in me.polygons:
            p.use_smooth = True
        COL.objects.link(o)
        o.scale, o.location, o.parent = (1, 0.35, 1), (x, y, z), eye
    # Веко: полусфера, поворот вокруг X опускает его на глаз.
    lid = empty(f"CatLid{side}", parent=eye)
    vs, fs = cap(0.107, 0.01, 90)
    vs = [(x, -z, -y) for x, y, z in vs]  # купол смотрит вверх
    add(f"CatLidShell{side}", vs, [f[::-1] for f in fs], LID, lid)  # отражение выше вывернуло грани

add("CatNoseTip", *net(lambda P: smin(ell(P, (0, 0, 0.012), (0.043, 0.026, 0.021)), ell(P, (0, -0.002, -0.012), (0.018, 0.02, 0.02)), 0.02), (-0.07, -0.05, -0.05), (0.07, 0.05, 0.06), 0.006), NOSE, head, (0, -0.403, 0.182))

vs, fs = [], []
for s in (-1, 1):
    for i in range(3):
        a, b = Vector((0.085 * s, -0.40, 0.125 - i * 0.022)), Vector((0.50 * s, -0.43 + 0.05 * i, 0.20 - i * 0.095))
        base = len(vs)
        for k in range(15):
            t = k / 14
            c = a.lerp(b, t) + Vector((0, 0, 0.045 * sin(pi * t * 0.9)))
            r = 0.0052 * (1 - t) + 0.0008
            vs += [c + Vector((0, r * cos(2 * pi * j / 6), r * sin(2 * pi * j / 6))) for j in range(6)]
        fs += [(base + k * 6 + j, base + k * 6 + (j + 1) % 6, base + k * 6 + 6 + (j + 1) % 6, base + k * 6 + 6 + j) for k in range(14) for j in range(6)]
add("CatWhiskers", vs, fs, SHINE, head)

# ---------- Хвост: перо с закрученными прядями ----------
tail = empty("CatTail", (0, 0.66, 0.64), cat)
T = np.linspace(0, 1, 60)
CURVE = np.stack([0 * T, 0.30 * np.sin(T * 2.1) - 0.17 * T**3, 0.98 * T - 0.10 * T**4], -1)
RAD = 0.065 + 0.205 * np.sin(np.pi * np.clip(T, 0, 1) ** 1.15) ** 0.85 * (1 - 0.15 * T)


def plume(P):
    flat = P.reshape(-1, 3)
    out = np.empty(len(flat))
    for i in range(0, len(flat), 40000):
        q = flat[i : i + 40000]
        d = np.linalg.norm(q[:, None] - CURVE[None], axis=-1) - RAD[None]
        j = d.argmin(1)
        v = q - CURVE[j]
        a = np.arctan2(v[:, 0], v[:, 1])
        ridge = np.abs(np.sin(a * 3.5 + T[j] * 5.2)) ** 0.7
        out[i : i + 40000] = d[np.arange(len(q)), j] + 0.034 * (1 - ridge) * np.sin(np.pi * T[j]) ** 0.5
    return out.reshape(P.shape[:-1])


add("CatTailFur", *net(plume, (-0.36, -0.38, -0.14), (0.36, 0.68, 1.2), 0.021), FUR, tail, color=lambda p: blend(blend(CREAM, TAN, 0.6 * ease(p[:, 2], 0.0, 0.2)), DARK, ease(p[:, 2], 0.12, 0.42)))

print("CAT tris", sum(len(p.vertices) - 2 for o in COL.objects if o.type == "MESH" for p in o.data.polygons))
for side in "LR":  # в файле веки открыты, на снимках чуть прикрыты
    bpy.data.objects[f"CatLid{side}"].rotation_euler = (0, 0, 0)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False)

# ---------- Снимки ----------
for side in "LR":
    bpy.data.objects[f"CatLid{side}"].rotation_euler = (radians(-28), 0, 0)
sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE"
sc.eevee.taa_render_samples = 16
sc.render.resolution_x, sc.render.resolution_y = 620, 540
sc.view_settings.view_transform = "Standard"
w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.8, 0.95, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.45
for e, rot in ((2.6, (45, 0, -35)), (1.2, (60, 0, 150))):
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle = e, 0.3
    sun.rotation_euler = [radians(r) for r in rot]
    COL.objects.link(sun)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.lens = 70
COL.objects.link(cam)
sc.camera = cam
for a in (0, 40, 85, 180):
    t = Vector((0, 0.05, 0.78))
    cam.location = t + Vector((5.4 * sin(radians(a)), -5.4 * cos(radians(a)), 0.6))
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = f"{SHOTS}/cat-{a:03d}.png"
    bpy.ops.render.render(write_still=True)
