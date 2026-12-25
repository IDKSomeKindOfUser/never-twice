"""Собирает героя и реквизит (кот: build_cat.py) и сохраняет их в один GLB.

Запуск: blender -b -P tools/build_models.py -- <models.glb> <папка для снимков>
Оси Blender: Z вверх, лицом к -Y. В Three.js это Y вверх, лицом к +Z.
"""
import os
import sys
import time
from math import cos, pi, radians, sin, sqrt

import bmesh
import bpy
from mathutils import Vector

OUT, SHOTS = (os.path.abspath(p) for p in sys.argv[sys.argv.index("--") + 1 :][:2])
T0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = bpy.context.scene.collection


def mat(name, rgb, rough=0.55, vcol=False, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if vcol:
        n = m.node_tree.nodes.new("ShaderNodeVertexColor")
        n.layer_name = "Col"
        m.node_tree.links.new(n.outputs["Color"], b.inputs["Base Color"])
    return m


WHITE = mat("White", (0.93, 0.94, 0.97), 0.42)
INK = mat("Ink", (0.008, 0.008, 0.012), 0.3)
ORANGE = mat("PotOrange", (0.95, 0.17, 0.05), 0.3)
RED = mat("Tomato", (0.75, 0.05, 0.03), 0.3)
GREEN = mat("Leaf", (0.08, 0.28, 0.08), 0.6)
WOOD = mat("Wood", (0.42, 0.2, 0.08), 0.6)
SAGE = mat("LaptopSage", (0.42, 0.56, 0.36), 0.4)
SCREEN = mat("Screen", (0.02, 0.025, 0.04), 0.2)


def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    COL.objects.link(o)
    o.location = loc
    o.parent = parent
    return o


def from_bm(name, bm, material, parent=None, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(material)
    o = bpy.data.objects.new(name, me)
    COL.objects.link(o)
    o.location = loc
    o.parent = parent
    return o


def lathe(profile, seg=64):
    """Тело вращения вокруг Z по точкам (радиус, высота)."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r < 1e-5:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * cos(2 * pi * i / seg), r * sin(2 * pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            bm.faces.new(list(dict.fromkeys(q)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


SPHERES = {}


def unit_sphere(seg):
    """Готовая единичная сфера: bmesh.ops на растущей сетке работает слишком долго."""
    if seg not in SPHERES:
        t = bmesh.new()
        bmesh.ops.create_uvsphere(t, u_segments=seg, v_segments=seg // 2, radius=1)
        t.verts.index_update()
        SPHERES[seg] = ([v.co.copy() for v in t.verts], [[v.index for v in f.verts] for f in t.faces])
        t.free()
    return SPHERES[seg]


def ball(bm, c, r, seg=20):
    r = (r, r, r) if isinstance(r, (int, float)) else r
    verts, faces = unit_sphere(seg)
    new = [bm.verts.new((v.x * r[0] + c[0], v.y * r[1] + c[1], v.z * r[2] + c[2])) for v in verts]
    for f in faces:
        bm.faces.new([new[i] for i in f])


def tube(bm, a, b, ra, rb, n=8):
    a, b = Vector(a), Vector(b)
    for i in range(n + 1):
        t = i / n
        ball(bm, a.lerp(b, t), ra + (rb - ra) * t, 14)


def merged(name, bm, material, parent, loc, voxel, smooth=6):
    o = from_bm(name, bm, material, parent, loc)
    for kind, kw in (("REMESH", {"mode": "VOXEL", "voxel_size": voxel}), ("SMOOTH", {"factor": 0.5, "iterations": smooth})):
        m = o.modifiers.new(kind, kind)
        for k, v in kw.items():
            setattr(m, k, v)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data = me
    for p in me.polygons:
        p.use_smooth = True
    return o


def paint(o, fn):
    a = o.data.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for v in o.data.vertices:
        a.data[v.index].color = (*fn(v.co), 1)
    o.data.color_attributes.active_color = a


def mix(a, b, t):
    t = max(0, min(1, t))
    t = t * t * (3 - 2 * t)
    return tuple(x + (y - x) * t for x, y in zip(a, b))


# ---------- Герой ----------
HX, HY, HZ = 0.90, 0.85, 0.78
hero = empty("Hero")
from_bm("HeroBody", lathe([(0, 0), (0.50, 0), (0.525, 0.02), (0.52, 0.05), (0.475, 0.3), (0.435, 0.52), (0.40, 0.7), (0, 0.72)]), WHITE, hero)
head = empty("HeroHead", (0, 0, 0.5), hero)
HC = 0.70  # центр головы над шарниром шеи
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=72, v_segments=48, radius=1)
for v in bm.verts:
    k = 1 + 0.035 * max(0, -v.co.z)
    v.co = Vector((v.co.x * HX * k, v.co.y * HY * k, v.co.z * HZ + HC))
from_bm("HeroSkull", bm, WHITE, head)


def on_head(x, z, lift):
    s = 1 - (x / HX) ** 2 - ((z - HC) / HZ) ** 2
    return Vector((x, -HY * sqrt(max(s, 0)) - lift, z))


def patch(bm, cx, cz, rx, rz, power=2, seg=36, rings=7):
    """Чёрная накладка, изогнутая по голове. power > 2 даёт скруглённый прямоугольник."""
    last = None
    for k in range(rings + 1):
        t = k / rings
        lift = 0.022 * sqrt(max(0, 1 - t * t)) - 0.004
        ring = []
        for i in range(1 if k == 0 else seg):
            a = 2 * pi * i / seg
            c, s = cos(a), sin(a)
            u = abs(c) ** (2 / power) * (1 if c >= 0 else -1)
            w = abs(s) ** (2 / power) * (1 if s >= 0 else -1)
            ring.append(bm.verts.new(on_head(cx + rx * t * u, cz + rz * t * w, lift)))
        if last:
            for i in range(seg):
                j = (i + 1) % seg
                q = [last[i % len(last)], ring[i], ring[j], last[j % len(last)]]
                bm.faces.new(list(dict.fromkeys(q)))
        last = ring


def face_part(name, pivot, patches):
    bm = bmesh.new()
    for p in patches:
        patch(bm, *p)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(f.normal.y for f in bm.faces) > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    c = on_head(*pivot, 0)
    for v in bm.verts:
        v.co -= c
    from_bm(name, bm, INK, head, c)


FZ = HC + 0.10
face_part("HeroEyeR", (-0.46, FZ), [(-0.46, FZ, 0.095, 0.128)])
face_part("HeroEyeL", (0.46, FZ), [(0.46, FZ, 0.095, 0.128)])
face_part("HeroMouth", (0, FZ - 0.01), [(0, FZ - 0.01, 0.20, 0.032, 5), (-0.20, FZ - 0.01, 0.05, 0.108), (0.20, FZ - 0.01, 0.05, 0.108)])

for side, s in (("R", -1), ("L", 1)):
    up = empty(f"HeroArm{side}", (0.42 * s, -0.05, 0.36), hero)
    bm = lathe([(0, -0.52)] + [(0.125 * sin(a), -0.40 - 0.125 * cos(a)) for a in (0.5, 1, 1.5)] + [(0.13, -0.2), (0.12, 0)] + [(0.12 * cos(a), 0.12 * sin(a)) for a in (0.5, 1.0, 1.3)] + [(0, 0.12)], 32)
    from_bm(f"HeroUpper{side}", bm, WHITE, up)
    fore = empty(f"HeroFore{side}", (0, 0, -0.40), up)
    bm = bmesh.new()
    tube(bm, (0, 0, 0), (0, 0, -0.30), 0.125, 0.135)
    ball(bm, (0, 0, -0.40), (0.165, 0.135, 0.17))
    ball(bm, (-0.13 * s, -0.05, -0.33), (0.075, 0.07, 0.09))
    merged(f"HeroHand{side}", bm, WHITE, fore, (0, 0, 0), 0.02, 8)

# ---------- Реквизит ----------
pot = empty("Pot", (6, 0, 0))
from_bm("PotBody", lathe([(0, 0), (0.50, 0), (0.55, 0.03), (0.57, 0.08), (0.57, 0.60), (0.53, 0.60), (0.53, 0.12), (0, 0.10)]), ORANGE, pot)
from_bm("PotRim", lathe([(0.52, 0.58), (0.61, 0.58), (0.625, 0.61), (0.61, 0.645), (0.52, 0.645), (0.51, 0.61), (0.52, 0.58)]), INK, pot)
from_bm("PotSoup", lathe([(0, 0.50), (0.53, 0.50)]), RED, pot)
for s in (-1, 1):
    bm = bmesh.new()
    for i in range(17):
        a = pi * i / 16
        ball(bm, (s * (0.57 + 0.15 * sin(a)), 0.13 * cos(a), 0.47), 0.035, 10)
    merged(f"PotHandle{'R' if s < 0 else 'L'}", bm, INK, pot, (0, 0, 0), 0.012, 2)
spoon = empty("Spoon", (7.5, 0, 0))
bm = bmesh.new()
tube(bm, (0, 0, 0.1), (0, 0, 1.0), 0.028, 0.036, 22)
ball(bm, (0, 0, 0), (0.105, 0.04, 0.14))
merged("SpoonWood", bm, WOOD, spoon, (0, 0, 0), 0.013, 3)
tom = empty("Tomato", (8.5, 0, 0))
from_bm("TomatoBody", lathe([(0, 0.0), (0.10, 0.0), (0.19, 0.05), (0.225, 0.15), (0.20, 0.25), (0.12, 0.31), (0.05, 0.30), (0, 0.27)], 40), RED, tom)
bm = bmesh.new()
for k in range(5):
    a = 2 * pi * k / 5
    tube(bm, (0, 0, 0.30), (0.14 * cos(a), 0.14 * sin(a), 0.31), 0.028, 0.008, 9)
tube(bm, (0, 0, 0.29), (0.02, 0, 0.38), 0.02, 0.014, 6)
merged("TomatoLeaf", bm, GREEN, tom, (0, 0, 0), 0.010, 1)


def slab(name, size, r, material, parent, loc=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    bmesh.ops.bevel(bm, geom=bm.edges, offset=r, segments=4, profile=0.5, affect="EDGES")
    o = from_bm(name, bm, material, parent, loc)
    for p in o.data.polygons:
        p.use_smooth = p.area < 0.02
    return o


lap = empty("Laptop", (10, 0, 0))
slab("LaptopBase", (1.3, 0.86, 0.05), 0.022, SAGE, lap, (0, 0, 0.025))
slab("LaptopKeys", (1.10, 0.40, 0.012), 0.005, INK, lap, (0, 0.13, 0.052))
lid = empty("LaptopLid", (0, 0.42, 0.055), lap)  # закрыть крышку: повернуть вокруг X
slab("LaptopShell", (1.3, 0.045, 0.84), 0.02, SAGE, lid, (0, 0, 0.42))
slab("LaptopScreen", (1.20, 0.008, 0.73), 0.003, SCREEN, lid, (0, -0.024, 0.43))
bm = bmesh.new()
ball(bm, (0, 0.024, 0.44), (0.075, 0.008, 0.09))
from_bm("LaptopLogo", bm, WHITE, lid)

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False)
print("TRIS", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in COL.objects if o.type == "MESH" and len(o.data.polygons) > 3000})

print("TRIS build sec", round(time.time() - T0, 1))
# ---------- Снимки ----------
sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE"
sc.eevee.taa_render_samples = 16
sc.render.resolution_x, sc.render.resolution_y = 480, 420
sc.view_settings.view_transform = "Standard"
w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.95, 0.9, 0.8, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.55
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy, sun.data.angle = 2.4, 0.3
sun.rotation_euler = (radians(45), 0, radians(-35))
COL.objects.link(sun)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.lens = 70
COL.objects.link(cam)
sc.camera = cam
for name, tgt, dist, angles in (("hero", (0, 0, 0.95), 5.2, (0, 40, 85, 180)), ("props", (8, 0, 0.4), 13, (0,))):
    for o in COL.objects:
        root = o
        while root.parent:
            root = root.parent
        o.hide_render = o.type == "MESH" and ((name == "props") == (root.name == "Hero") or (name != "props" and root.name.lower() != name) or "Arm" in (o.parent.name if o.parent else "") or "HeroFore" in (o.parent.name if o.parent else ""))
    for a in angles:
        t = Vector(tgt)
        cam.location = t + Vector((dist * sin(radians(a)), -dist * cos(radians(a)), 0.5))
        cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{SHOTS}/{name}-{a:03d}.png"
        bpy.ops.render.render(write_still=True)
print("TRIS total sec", round(time.time() - T0, 1))
