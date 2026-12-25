"""Экспорт поля из сцены Blender в mockups/game/assets/board*.
Запуск: bash tools/game/gpu.sh "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P tools/game/export-board.py
Код .work/game/*.py выполняется как есть (файлы не меняются), мех, фигурка, кубики, кот и рендер кадра пропущены."""
import bpy, sys, os, ast, json, math, struct, subprocess, types
import numpy as np
from mathutils import Vector, Matrix

ROOT = os.path.normpath(os.path.dirname(os.path.abspath(__file__)) + '/../..')
G = ROOT + '/.work/game'; OUT = ROOT + '/mockups/game/assets'; TMP = ROOT + '/.work/parts/board/tmp'
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
FIELD = (-15.2, 15.2, -13.2, 9.0)  # x0, x1, z0, z1 в осях three

# ---- общая часть scene.py
src = open(G + '/scene.py', encoding='utf-8').read()
head = src[:src.index("if SHOT in ('hero', 'catcut'):")]
box_part = src[src.index('BW, BH, BD ='):src.index('def tray():')]
sys.argv += ['3', '1', '1']
g = {'__file__': G + '/scene.py', '__name__': 'scene'}
exec(compile(head, G + '/scene.py', 'exec'), g); exec(compile(box_part, 'scene_box', 'exec'), g)
sc = bpy.context.scene; P = g['P']
for o in list(sc.collection.objects):  # заготовки из s8.glb, кроме кастрюли, не нужны
    if o not in g['pot']: bpy.data.objects.remove(o)

# ---- подмены
g['fuzz'] = lambda *a, **k: None
g['hero_at'] = lambda *a, **k: []
g['die'] = lambda *a, **k: []
g['cat_build'] = lambda *a, **k: types.SimpleNamespace()
g['red'] = g['thread']  # красной строчки на клетках нет
bpy.ops.mesh.primitive_uv_sphere_add(segments=6, ring_count=4); q = bpy.context.object; g['sm'] = q.data
q.data.polygons.foreach_set('use_smooth', [True] * len(q.data.polygons)); bpy.data.objects.remove(q)

things = {}   # имя -> {objs, yaw, M, moving}
last_xf = []
def names(): return set(sc.collection.objects)
def fresh(before): return [o for o in sc.collection.objects if o not in before]

xf0 = g['xf']
def xf(objs, M): last_xf[:] = objs; return xf0(objs, M)
g['xf'] = xf

made_by = {}  # первый объект вещи -> (вид, подвижная часть)
def wrap(fn_name, kind):
    f = g[fn_name]
    def w(*a, **k):
        last_xf.clear(); objs = f(*a, **k); made_by[objs[0].name] = (kind, list(last_xf)); return objs
    g[fn_name] = w
for n, k in (('Washer', 'washer'), ('Yurt', 'yurt'), ('Phones', 'phones'), ('Laptop', 'laptop'), ('Clock', 'clock'), ('Door', 'door')): wrap(n, k)

group0 = g['group']
doors = [0]
def group(objs, at, scale, rot=0, pivot=None):
    bpy.context.view_layer.update(); w0 = objs[0].matrix_world.copy()
    group0(objs, at, scale, rot, pivot)
    M = objs[0].matrix_world @ w0.inverted()
    kind, moving = made_by.get(objs[0].name, ('pot', []))
    name = kind
    if kind == 'door': name = f'door{doors[0]}'; doors[0] += 1
    things[name] = dict(objs=list(objs), yaw=rot, M=M, moving=moving, kind=kind)
    return objs
g['group'] = group

trees = []; tree0 = g['tree']
def tree(x, z, s, y=0):
    objs = tree0(x, z, s, y); v = int(x * 7) % 3
    name = f'tree{len(trees)}'
    if any(t['v'] == v for t in trees):
        for o in objs: bpy.data.objects.remove(o)
        objs = []
    else: things[name] = dict(objs=objs, yaw=0, kind='tree', pivot=P(x, y, z), norm=s)
    trees.append(dict(name=name, v=v, pos=(x, y, z), s=s))
    return objs
g['tree'] = tree

mounts = [0]; mountain0 = g['mountain']
def mountain(*a):
    b = names(); mountain0(*a); things[f'mount{mounts[0]}'] = dict(objs=fresh(b), yaw=0, kind='mount'); mounts[0] += 1
g['mountain'] = mountain

lid0 = g['lid']
def lid(M):
    objs = lid0(M); things['finishbox'] = dict(objs=objs, yaw=-.25, kind='finishbox'); return objs
g['lid'] = lid

# ---- board.py по одной инструкции: так видно, что к чему относится
board = open(G + '/board.py', encoding='utf-8').read()
deck, spool, rules = [], [], []
for node in ast.parse(board).body:
    seg = ast.get_source_segment(board, node)
    b = names()
    exec(compile(ast.Module([node], []), 'board', 'exec'), g)
    new = fresh(b)
    if 'card.png' in seg or (seg.startswith('for i in range(9)')): deck += new
    elif 'timber(\'#d9a066\'' in seg or 'primitive_torus_add' in seg: spool += new
    elif 'primitive_grid_add' in seg or seg.startswith('o.') or seg.startswith('for v in o.data') or seg.startswith('smooth(o)'): rules += new
bpy.context.view_layer.update()
rules_obj = g['o'] if not rules else rules[0]
# листок: последняя переменная o перед катушкой
rules_obj = next(o for o in sc.collection.objects if o.type == 'MESH' and any(m.type == 'SOLIDIFY' for m in o.modifiers) and abs(o.scale.x - 6.6) < .01)
things['deck'] = dict(objs=deck, yaw=-.12, kind='deck', moving=deck[-2:])
things['spool'] = dict(objs=spool, yaw=0, kind='spool')
taken = {o for t in things.values() for o in t['objs']} | {rules_obj}
flat = [o for o in sc.collection.objects if o not in taken and o not in g['pot'] and o.type in ('MESH', 'FONT', 'CURVE')]
print('вещи:', {n: len(t['objs']) for n, t in things.items()}, 'плоское:', len(flat))

# ---- перевод в сетки (модификаторы применены)
def bsdf(m): return next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
def tris(me): return sum(len(p.vertices) - 2 for p in me.polygons)
def to_mesh(o, limit=None):
    for m in o.modifiers:
        if m.type == 'BEVEL': m.segments = 1 if o.name.startswith('s') else 2
    if o.type == 'CURVE': o.data.bevel_resolution = 1
    if o.type == 'FONT': o.data.resolution_u = 4
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    n = bpy.data.objects.new(o.name + '_m', me); sc.collection.objects.link(n); n.matrix_world = o.matrix_world.copy()
    if limit and tris(me) > limit:
        d = n.modifiers.new('d', 'DECIMATE'); d.ratio = limit / tris(me)
        dg = bpy.context.evaluated_depsgraph_get()
        me2 = bpy.data.meshes.new_from_object(n.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        n.modifiers.clear(); n.data = me2
    return n

LIMIT = dict(pot=2600, washer=520, yurt=900, phones=600, laptop=200, clock=500, door=300, deck=100, finishbox=200, spool=700, tree=520, mount=2200)
for name, t in things.items():
    old = t['objs']; conv = []
    for o in old:
        lim = LIMIT[t['kind']]
        if t['kind'] == 'yurt' and len(o.data.materials) and o.type == 'MESH' and len(o.data.polygons) > 300: lim = 1400
        conv.append(to_mesh(o, lim))
    m = {o: c for o, c in zip(old, conv)}
    t['objs'] = conv; t['moving'] = [m[o] for o in t.get('moving', []) if o in m]
    for o in old: o.hide_render = True
    if t['kind'] == 'pot': t['moving'] = [conv[-1]]
# соединение по частям: в общей сетке координаты вещи и случайное число каждой детали сохраняются атрибутами
def keep_coords(o, rnd):
    me = o.data
    co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co)
    me.attributes.new('objco', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', co)
    me.attributes.new('orand', 'FLOAT', 'POINT').data.foreach_set('value', np.full(len(me.vertices), rnd, 'f'))
    if me.uv_layers: me.uv_layers[0].name = 'UVMap'
    me.transform(o.matrix_world); o.matrix_world = Matrix()
def join(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    return objs[0]
import random as _r
rr = _r.Random(3)
for name, t in things.items():
    moving = t['moving']; static = [o for o in t['objs'] if o not in moving]; glass = []; drum = []
    if t['kind'] == 'washer':
        for o in list(static):
            m = o.data.materials[0]
            if bsdf(m).inputs['Transmission Weight'].default_value > .5: glass.append(o); static.remove(o)
            elif any(n.type == 'TEX_IMAGE' and n.image and n.image.name.startswith('knitted') for n in m.node_tree.nodes): drum.append(o); static.remove(o)
        moving = drum
    for o in static + moving + glass: keep_coords(o, rr.random())
    t['static'] = join(static); t['part'] = join(moving) if moving else None; t['glass'] = join(glass) if glass else None
    t['objs'] = [o for o in (t['static'], t['part']) if o]
rm = rules_obj.modifiers.new('d', 'DECIMATE'); rm.ratio = .09
rules_m = to_mesh(rules_obj); rules_obj.hide_render = True
flat_m = []
for o in flat:
    flat_m.append((o, to_mesh(o))); o.hide_render = True
for o in sc.collection.objects:
    if o.type == 'MESH' and o.data.users and o not in [c for _, c in flat_m] and not o.name.endswith('_m'): o.hide_render = True
for o in g['pot']: o.hide_render = True

# ---- подмена материалов на излучение (для печати цвета, шероховатости, нормалей)
def all_mats(objs): return list({m.name: m for o in objs for m in o.data.materials if m}.values())
def out_node(t): return next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
def swap(mats, mode):
    done = []
    for m in mats:
        b = bsdf(m)
        if not b: continue
        t = m.node_tree; L = t.links.new; out = out_node(t); old = out.inputs['Surface'].links[0].from_socket
        e = t.nodes.new('ShaderNodeEmission'); extra = [e]
        def feed(sock, to):
            if sock.is_linked: L(sock.links[0].from_socket, to)
            else: to.default_value = sock.default_value
        if mode == 'color': feed(b.inputs['Base Color'], e.inputs['Color'])
        elif mode == 'orm':
            c = t.nodes.new('ShaderNodeCombineColor'); extra.append(c); c.inputs[0].default_value = 1
            feed(b.inputs['Roughness'], c.inputs[1]); feed(b.inputs['Metallic'], c.inputs[2]); L(c.outputs[0], e.inputs['Color'])
        elif mode == 'normal':
            v = t.nodes.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY_ADD'; extra.append(v)
            v.inputs[1].default_value = (.5,) * 3; v.inputs[2].default_value = (.5,) * 3
            if b.inputs['Normal'].is_linked: L(b.inputs['Normal'].links[0].from_socket, v.inputs[0])
            else: geo = t.nodes.new('ShaderNodeNewGeometry'); extra.append(geo); L(geo.outputs['Normal'], v.inputs[0])
            L(v.outputs[0], e.inputs['Color'])
        L(e.outputs[0], out.inputs['Surface']); done.append((t, out, old, extra))
    return done
def unswap(done):
    for t, out, old, extra in done:
        t.links.new(old, out.inputs['Surface'])
        for n in extra: t.nodes.remove(n)

# ---- настройки расчёта
sc.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'OPTIX'
sc.cycles.device = 'GPU'; sc.cycles.use_denoising = False
w = bpy.data.worlds.new('bake'); sc.world = w; w.light_settings.distance = .32

def read(path):
    i = bpy.data.images.load(path, check_existing=False); i.colorspace_settings.name = 'Non-Color'
    a = np.empty(len(i.pixels), 'f'); i.pixels.foreach_get(a); a = a.reshape(i.size[1], i.size[0], 4)[..., :3].copy(); bpy.data.images.remove(i); return a
def save(a, name, width=None, q=82):
    h, wd = a.shape[:2]
    i = bpy.data.images.new('s', wd, h, alpha=False); i.colorspace_settings.name = 'Non-Color'
    px = np.ones((h, wd, 4), 'f'); px[..., :3] = np.clip(a, 0, 1); i.pixels.foreach_set(px.ravel())
    png = f'{TMP}/{name}.png'; i.filepath_raw = png; i.file_format = 'PNG'; i.save(); bpy.data.images.remove(i)
    vf = ['-vf', f'scale={width}:-2:flags=lanczos'] if width else []
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', png, *vf, '-c:v', 'libwebp', '-quality', str(q), '-compression_level', '6', f'{OUT}/{name}.webp'], check=True)
def srgb(a): return np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 0) ** (1 / 2.4) - .055)

# ---- плоское: вид сверху
cam = bpy.data.objects.new('top', bpy.data.cameras.new('top')); sc.collection.objects.link(cam); sc.camera = cam
x0, x1, z0, z1 = FIELD
cam.data.type = 'ORTHO'; cam.data.ortho_scale = x1 - x0; cam.location = ((x0 + x1) / 2, -(z0 + z1) / 2, 30); cam.rotation_euler = (0, 0, 0)
FW = 4096; FH = round(FW * (z1 - z0) / (x1 - x0) / 4) * 4
R = sc.render; R.resolution_x, R.resolution_y, R.resolution_percentage = FW, FH, 100; R.dither_intensity = 0
R.image_settings.file_format = 'PNG'; R.image_settings.color_mode = 'RGB'; R.filter_size = 1.2
def shot(name, transform, samples):
    sc.view_settings.view_transform = transform; sc.cycles.samples = samples
    R.filepath = f'{TMP}/{name}.png'; bpy.ops.render.render(write_still=True); return read(R.filepath)
fm = [c for _, c in flat_m]
hidden = [o for t in things.values() for o in (t['static'], t['part'], t['glass']) if o] + [rules_m]
hidden += [c for o, c in flat_m if o.type == 'FONT']
for o in hidden: o.hide_render = True
s = swap(all_mats(fm), 'color'); col = shot('r_col', 'Standard', 16); unswap(s)
s = swap(all_mats(fm), 'normal'); nor = shot('r_nor', 'Raw', 16); unswap(s)
aom = bpy.data.materials.new('ao'); aom.use_nodes = True; t = aom.node_tree
ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .32; ao.samples = 16
e = t.nodes.new('ShaderNodeEmission'); t.links.new(ao.outputs['AO'], e.inputs['Strength']); t.links.new(e.outputs[0], out_node(t).inputs['Surface'])
bpy.context.view_layer.material_override = aom; occ = shot('r_ao', 'Raw', 48); bpy.context.view_layer.material_override = None
col *= (1 - .55 * (1 - np.clip(occ, 0, 1)))
save(col, 'board-field', q=80); save(col, 'board-field-s', 2048, 80)
save(nor, 'board-field-n', 2048, 82); save(nor, 'board-field-n-s', 1024, 82)
for _, c in flat_m: c.hide_render = True
for o in hidden: o.hide_render = False

# ---- вещи: общая развёртка и печать в атлас
atlas_objs = [o for t in things.values() for o in t['objs']]
for m in list({m.name: m for o in atlas_objs for m in o.data.materials if m}.values()):
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type not in ('TEX_COORD', 'OBJECT_INFO'): continue
        sock, attr, out = (n.outputs['Object'], 'objco', 'Vector') if n.type == 'TEX_COORD' else (n.outputs['Random'], 'orand', 'Fac')
        for l in list(sock.links):
            at_ = nt.nodes.new('ShaderNodeAttribute'); at_.attribute_name = attr; nt.links.new(at_.outputs[out], l.to_socket)
bpy.ops.object.select_all(action='DESELECT')
for o in atlas_objs:
    if 'UVMap' in o.data.uv_layers: o.data.uv_layers['UVMap'].active_render = True
    a = o.data.uv_layers.new(name='atlas'); o.data.uv_layers.active = a
    o.select_set(True)
bpy.context.view_layer.objects.active = atlas_objs[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0)
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=.0016, rotate=True)
bpy.ops.object.mode_set(mode='OBJECT')
AW = 2048
def bake(kind, name, samples, **kw):
    img = bpy.data.images.new(name, AW, AW, alpha=False, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
    nodes = []
    for m in all_mats(atlas_objs):
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; nodes.append((m, n))
    sc.cycles.samples = samples
    bpy.ops.object.bake(type=kind, margin=6, use_clear=True, **kw)
    a = np.empty(len(img.pixels), 'f'); img.pixels.foreach_get(a); a = a.reshape(AW, AW, 4)[..., :3].copy()
    for m, n in nodes: m.node_tree.nodes.remove(n)
    bpy.data.images.remove(img); return a
nrm = bake('NORMAL', 'bn', 8)
occ = bake('AO', 'ba', 48)
s = swap(all_mats(atlas_objs), 'color'); col = bake('EMIT', 'bc', 8); unswap(s)
s = swap(all_mats(atlas_objs), 'orm'); orm = bake('EMIT', 'br', 4); unswap(s)
col = srgb(col * (1 - .5 * (1 - np.clip(occ, 0, 1))))
save(col, 'board-atlas', q=86); save(col, 'board-atlas-s', 1024, 84)
save(nrm, 'board-atlas-n', 1024, 84)
save(orm, 'board-atlas-orm', 1024, 80)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', G + '/rules.png', '-vf', "scale='min(1350,iw)':-2", '-c:v', 'libwebp', '-quality', '84', OUT + '/board-rules.webp'], check=True)

# ---- геометрия в компактный файл
blob = bytearray(); meshes = []
def put(a):
    while len(blob) % 4: blob.append(0)
    off = len(blob); blob.extend(a.tobytes()); return [off, int(a.size)]
def c3(v): return (v[0], v[2], -v[1])  # оси Blender в оси three
def arrays(objs, to_local, uvname=None, color=None):
    P_, N_, U_, C_, I_ = [], [], [], [], []; seen = {}
    for k, o in enumerate(objs):
        me = o.data; M = to_local @ o.matrix_world; NM = M.to_3x3().inverted_safe().transposed()
        flip = M.determinant() < 0
        me.calc_loop_triangles(); cn = me.corner_normals
        uv = me.uv_layers[uvname].data if uvname else None
        vco = [c3(M @ v.co) for v in me.vertices]
        col = color(o) if color else None
        for t in me.loop_triangles:
            ids = []
            for li, vi in zip(t.loops, t.vertices):
                n = Vector(c3((NM @ Vector(cn[li].vector)).normalized()))
                u = (round(uv[li].uv[0], 5), round(1 - uv[li].uv[1], 5)) if uv else (0, 0)
                key = (k, vi, round(n.x, 2), round(n.y, 2), round(n.z, 2), u)
                i = seen.get(key)
                if i is None:
                    i = seen[key] = len(P_); P_.append(vco[vi]); N_.append(n); U_.append(u)
                    if col: C_.append(col)
                ids.append(i)
            if flip: ids.reverse()
            I_.extend(ids)
    return P_, N_, U_, C_, I_
def emit(name, objs, to_local=Matrix(), uvname=None, color=None, **extra):
    P_, N_, U_, C_, I_ = arrays(objs, to_local, uvname, color)
    p = np.array(P_, 'f'); lo = p.min(0); hi = p.max(0); span = np.maximum(hi - lo, 1e-6)
    q = np.round((p - lo) / span * 65535).astype('<u2')
    d = dict(name=name, lo=[float(v) for v in lo], span=[float(v) for v in span], pos=put(q),
             nor=put(np.round(np.array(N_, 'f') * 127).astype('i1')),
             idx=put(np.array(I_, '<u2' if len(P_) < 65536 else '<u4')), wide=len(P_) >= 65536, **extra)
    if uvname: d['uv'] = put(np.round(np.clip(np.array(U_, 'f'), 0, 1) * 65535).astype('<u2'))
    if color: d['col'] = put(np.round(np.array(C_, 'f') * 255).astype('u1'))
    meshes.append(d); return len(I_) // 3

def base_color(o):
    b = bsdf(o.data.materials[0]); return tuple(float(v) for v in srgb(np.array(b.inputs['Base Color'].default_value[:3])))
thread_objs = [c for o, c in flat_m if o.type == 'FONT' or o.name.startswith('st')]
total = emit('field', [c for o, c in flat_m if not (o.type == 'FONT' or o.name.startswith('st'))])
total += emit('thread', thread_objs, color=base_color)

def bounds(objs):
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    a = np.array(pts); return Vector(a.min(0)), Vector(a.max(0))
props = {}
for name, t in things.items():
    lo, hi = bounds(t['objs'])
    piv = t.get('pivot') or Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    s = t.get('norm', 1)
    frame = Matrix.Translation(piv) @ Matrix.Rotation(t['yaw'], 4, 'Z') @ Matrix.Scale(s, 4)
    inv = frame.inverted()
    static = [t['static']]; part = [t['part']] if t['part'] else []; glass = [t['glass']] if t['glass'] else []
    part_name, at = None, None
    kind = t['kind']
    if kind == 'washer': part_name = 'drum'; at = t['M'] @ P(0, 1.12, .92)
    elif kind == 'door': part_name = 'leaf'; at = t['M'] @ P(-.66, 0, .12)
    elif kind == 'laptop': part_name = 'lid'; at = t['M'] @ P(0, .15, -.66)
    elif kind in ('pot', 'deck'):
        part_name = 'soup' if kind == 'pot' else 'top'; a, b2 = bounds(part); at = (a + b2) / 2
    p3 = c3(piv)
    pr_ = dict(kind=kind, pos=[round(float(v), 4) for v in p3], yaw=t['yaw'], scale=s, parts=[],
               height=round(float(hi.z - piv.z) / s, 3), radius=round(float(max(hi.x - lo.x, hi.y - lo.y)) / 2 / s, 3))
    total += emit(name, static, inv, 'atlas'); pr_['parts'].append(dict(mesh=name, name='body', at=[0, 0, 0]))
    if part:
        a_l = inv @ at
        total += emit(f'{name}.{part_name}', part, Matrix.Translation(-a_l) @ inv, 'atlas')
        pr_['parts'].append(dict(mesh=f'{name}.{part_name}', name=part_name, at=[round(float(v), 4) for v in c3(a_l)]))
    if glass: total += emit(f'{name}.glass', glass, inv); pr_['parts'].append(dict(mesh=f'{name}.glass', name='glass', at=[0, 0, 0]))
    props[name] = pr_
# ёлки: три образца по цвету, остальные ссылаются на них
tmpl = {tr['v']: tr['name'] for tr in trees if tr['name'] in props}
for tr in trees:
    base = props[tmpl[tr['v']]]; x, y, z = tr['pos']
    props[tr['name']] = dict(kind='tree', pos=[x, y, z], yaw=0, scale=tr['s'], parts=base['parts'], height=base['height'], radius=base['radius'])
rb = Matrix.Translation(P(-19.7, -.4, 1.6))
rules_m.data.uv_layers[0].name = 'uv'
total += emit('rules', [rules_m], rb.inverted(), 'uv')
props['rules'] = dict(kind='rules', pos=[-19.7, -.4, 1.6], yaw=0, scale=1, parts=[dict(mesh='rules', name='body', at=[0, 0, 0])], height=.6, radius=3.3)

cells = [[round(float(p[0]), 4), round(float(p[1]), 4)] for p, d in g['cells']]
head_ = json.dumps(dict(field=FIELD, meshes=meshes, props=props, cells=cells, isl=[list(i) for i in g['isl']], triangles=total), separators=(',', ':')).encode()
head_ += b' ' * (-len(head_) % 4)
open(OUT + '/board.bin', 'wb').write(struct.pack('<I', len(head_)) + head_ + bytes(blob))
print('треугольников', total, {m['name']: m['idx'][1] // 3 for m in meshes})
for f in sorted(os.listdir(OUT)):
    if f.startswith('board'): print(f, os.path.getsize(f'{OUT}/{f}') // 1024, 'КБ')
