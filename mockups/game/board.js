// Поле игры: плоская основа с запечёнными текстурами и вещи на островах с откликом на нажатие.
// Ресурсы собирает tools/game/export-board.py из сцены Blender.
import * as THREE from 'three';
import { track, clamp } from './motion.js';
import { islands } from './cells.js';
import { lang } from './lang.js';
import { sfx } from './sound.js';
import bin from './assets/board.bin';
import { bytes } from './bytes.js';
import { delta } from './delta.js';
import fieldCol from './assets/board-field.webp';
import fieldNor from './assets/board-field-n.webp';
import fieldColS from './assets/board-field-s.webp';
import fieldNorS from './assets/board-field-n-s.webp';
import atlasCol from './assets/board-atlas.webp';
import atlasColS from './assets/board-atlas-s.webp';
import atlasNor from './assets/board-atlas-n.webp';
import atlasOrm from './assets/board-atlas-orm.webp';
import rulesCol from './assets/board-rules.webp';

// ---- разбор файла геометрии
const lin = (v) => ((v / 255 + 0.055) / 1.055) ** 2.4;
function parse(bytes) {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
  const arr = (T, [off, count]) => new T(buf, base + off, count);
  const geos = {};
  for (const m of head.meshes) {
    const q = arr(Uint16Array, m.pos), pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) pos[i] = m.lo[i % 3] + (q[i] / 65535) * m.span[i % 3];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(arr(Int8Array, m.nor), (v) => v / 127), 3));
    if (m.uv) g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(arr(Uint16Array, m.uv), (v) => v / 65535), 2));
    if (m.col) g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(arr(Uint8Array, m.col), lin), 3));
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(arr(m.wide ? Uint32Array : Uint16Array, m.idx)), 1));
    geos[m.name] = g;
  }
  return { head, geos };
}
// Русские надписи на атласе: [x, y, w, h в атласе 2048, x, y в board-atlas-ru.webp]. Сделано .work/ru/patch-atlas.py.
const ATLAS_RU = [[124, 1730, 20, 87, 1, 1], [335, 1618, 13, 87, 22, 1], [1166, 1581, 31, 25, 36, 1], [1166, 1541, 31, 25, 68, 1], [950, 1211, 29, 98, 100, 1]];
// На сайте геометрия лежит разностями (delta.js), в сборке для диска как есть.
const plain = (b) => (typeof NT_SITE !== 'undefined' && NT_SITE ? delta(b, true) : b);
async function gunzip(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
function loadImage(src) { return new Promise((res, rej) => { const im = new Image(); if (!src.startsWith('data:')) im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(new Error('картинка не загрузилась')); im.src = src; }); }
/** Накладывает русские прямоугольники на оригинальный атлас в canvas; для en не вызывается. */
async function paintAtlas(tex, patchUrl) {
  const base = tex.image, c = document.createElement('canvas'); c.width = base.naturalWidth || base.width; c.height = base.naturalHeight || base.height;
  const x = c.getContext('2d'); x.drawImage(base, 0, 0, c.width, c.height);
  const patch = await loadImage(patchUrl), k = c.width / 2048;
  for (const [sx, sy, sw, sh, dx, dy] of ATLAS_RU) x.drawImage(patch, dx, dy, sw, sh, sx * k, sy * k, sw * k, sh * k);
  tex.image = c; tex.needsUpdate = true;
}
/** Убирает из thread английские буквы островов (они лежат отдельными треугольниками в рамках). */
function dropOldLabels(geos, boxes) {
  const g = geos.thread, p = g.attributes.position, src = g.index.array, keep = [];
  const inBox = (i) => { const y = p.getY(i); if (y < .18 || y > .22) return false; const x = p.getX(i), z = p.getZ(i); for (const [x0, x1, z0, z1] of boxes) if (x > x0 && x < x1 && z > z0 && z < z1) return true; return false; };
  for (let i = 0; i < src.length; i += 3) { const a = src[i], b = src[i + 1], c = src[i + 2]; if (!(inBox(a) && inBox(b) && inBox(c))) keep.push(a, b, c); }
  g.setIndex(keep);
}

/** Колебание с толчками. Толчок это плавный горб силы, поэтому скорость не прыгает, а повторный толчок добавляет импульс к уже идущему движению. */
class Osc {
  constructor(freq, zeta, limit) { this.w = 2 * Math.PI * freq; this.z = zeta; this.limit = limit; this.x = 0; this.v = 0; this.pulses = []; this.drive = 0; }
  push(peak, len = 0.16, wait = 0) {
    // горб короче трети секунды виден как щелчок, поэтому растянут
    const dur = Math.max(0.3, len * 2), delay = wait * 1.8; this.pulses.push({ t: -delay, dur, a: (2 * peak * this.w * (1 + this.z)) / dur }); }
  update(dt) {
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) {
      let f = this.drive;
      for (const p of this.pulses) { p.t += h; if (p.t > 0 && p.t < p.dur) f += p.a * 0.5 * (1 - Math.cos((2 * Math.PI * p.t) / p.dur)); }
      this.v += (f - this.w * this.w * this.x - 2 * this.z * this.w * this.v) * h; this.x += this.v * h;
    }
    for (let i = this.pulses.length - 1; i >= 0; i--) if (this.pulses[i].t >= this.pulses[i].dur) this.pulses.splice(i, 1);
    this.drive = 0;
    // мягкий упор: сколько ни нажимай, вещь не опрокинется
    return this.limit * Math.tanh(this.x / this.limit);
  }
  stop() { this.x = this.v = this.drive = 0; this.pulses.length = 0; }
}
/** Плавное следование за целью без рывка на старте: два критически затухающих звена подряд. */
class Ease {
  constructor(w) { this.w = w; this.a = this.av = this.x = this.v = this.goal = 0; }
  update(dt) {
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n, w = this.w;
    for (let i = 0; i < n; i++) {
      this.av += (w * w * (this.goal - this.a) - 2 * w * this.av) * h; this.a += this.av * h;
      this.v += (w * w * (this.a - this.x) - 2 * w * this.v) * h; this.x += this.v * h;
    }
    return this.x;
  }
  set(x) { this.a = this.x = this.goal = x; this.av = this.v = 0; }
}

// Появление: вещь поднимается из сжатого или лежачего состояния с одним мягким перелётом.
const RISE = 0.7, riseY = track([[0, 0], [0.5, 1.055], [RISE, 1]]), riseXZ = track([[0, 0], [0.44, 1]]), riseTilt = track([[0, 1], [0.48, -0.05], [RISE, 0]]);
const LIE = { tree: -0.95, door: -0.95, clock: -0.8, phones: -0.7, laptop: -0.5, yurt: 0, pot: 0, washer: -0.35, deck: 0, finishbox: 0, mount: 0, spool: -0.3, rules: 0 };

export async function makeBoard({ stage, phone = stage.phone }) {
  const { head, geos } = parse(plain(await bytes(bin)));
  // Русские ресурсы готовятся только для ru; английская ветка не читает и не собирает их.
  let labels = null, patchUrl = null, rulesUrl = rulesCol;
  if (lang === 'ru') {
    const lab = parse(plain(await gunzip(await bytes((await import('./assets/board-labels-ru.bin')).default))));
    dropOldLabels(geos, lab.head.remove); labels = lab.geos.labels;
    patchUrl = (await import('./assets/board-atlas-ru.webp')).default;
    rulesUrl = (await import('./assets/board-rules-ru.webp')).default;
  }
  const loader = new THREE.TextureLoader(), aniso = Math.min(phone ? 4 : 8, stage.renderer.capabilities.getMaxAnisotropy());
  const tex = async (url, srgb = false, flip = false) => { const t = await loader.loadAsync(url); t.flipY = flip; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const [fc, fn, ac, an, orm, rc] = await Promise.all([
    tex(phone ? fieldColS : fieldCol, true, true), tex(phone ? fieldNorS : fieldNor, false, true),
    tex(phone ? atlasColS : atlasCol, true), tex(atlasNor), tex(atlasOrm), tex(rulesUrl, true),
  ]);
  if (patchUrl) await paintAtlas(ac, patchUrl);

  const root = new THREE.Group(); root.name = 'board';

  // ---- подсветка острова на ткани при наведении
  const hi = { value: new THREE.Vector4(0, 0, 1, 1) }, hiK = { value: 0 };
  const lit = (mat, extra) => {
    mat.onBeforeCompile = (s) => {
      s.uniforms.uHi = hi; s.uniforms.uHiK = hiK;
      s.vertexShader = 'varying vec3 vBoard; varying float vUp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBoard = position; vUp = normal.y;');
      s.fragmentShader = 'uniform vec4 uHi; uniform float uHiK; varying vec3 vBoard; varying float vUp;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uHiK * 0.8 * (1.0 - smoothstep(0.85, 1.12, length((vBoard.xz - uHi.xy) / uHi.zw)));');
      extra?.(s);
    };
    return mat;
  };

  // ---- плоское
  const [x0, x1, z0, z1] = head.field;
  const fg = geos.field, p = fg.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - x0) / (x1 - x0); uv[i * 2 + 1] = (z1 - p.getZ(i)) / (z1 - z0); }
  fg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // Нормали сняты сверху в осях поля, поэтому берутся только там, где грань смотрит вверх.
  const fieldMat = lit(new THREE.MeshPhysicalMaterial({ map: fc, normalMap: fn, normalMapType: THREE.ObjectSpaceNormalMap, color: new THREE.Color(0.47, 0.47, 0.6), roughness: 1, specularIntensity: 0.3, sheen: 0.1, sheenRoughness: 0.6, sheenColor: '#d8c4a0' }), (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>',
      'vec3 baked = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;\n vec3 up = normalize((viewMatrix * vec4(baked.x, baked.z, -baked.y, 0.0)).xyz);\n normal = normalize(mix(normal, up, smoothstep(0.75, 0.97, vUp)));');
  });
  const field = new THREE.Mesh(fg, fieldMat); field.name = 'field'; field.receiveShadow = true;
  const threadMat = lit(new THREE.MeshStandardMaterial({ vertexColors: true, color: new THREE.Color(0.66, 0.64, 0.62), roughness: 0.9 }));
  const thread = new THREE.Mesh(geos.thread, threadMat); thread.name = 'thread'; thread.receiveShadow = true;
  root.add(field, thread);
  const labelMesh = labels ? new THREE.Mesh(labels, threadMat) : null;
  if (labelMesh) { labelMesh.name = 'labels'; labelMesh.receiveShadow = true; root.add(labelMesh); }

  // ---- вещи: один вызов отрисовки на все ткани и один на всё твёрдое
  const std = { map: ac, normalMap: an, normalScale: new THREE.Vector2(1, -1), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, color: new THREE.Color(0.68, 0.65, 0.66) };
  const softMat = new THREE.MeshPhysicalMaterial({ ...std, sheen: 0.12, sheenRoughness: 0.55, sheenColor: '#d8c4a0', specularIntensity: 0.3 }), hardMat = new THREE.MeshStandardMaterial({ ...std, envMapIntensity: 1.4 });
  const SOFT = new Set(['tree', 'mount', 'yurt']);
  const panOf = (it) => clamp(it.v.pos[0] / 30, -0.4, 0.4);
  const batches = {};
  for (const [key, mat, match] of [['soft', softMat, true], ['hard', hardMat, false]]) {
    const list = Object.values(head.props).filter((v) => SOFT.has(v.kind) === match && v.kind !== 'rules');
    const names = [...new Set(list.flatMap((v) => v.parts.map((q) => q.mesh)).filter((m) => !m.endsWith('.glass')))];
    const count = list.reduce((s, v) => s + v.parts.filter((q) => q.name !== 'glass').length, 0);
    const b = new THREE.BatchedMesh(count, names.reduce((s, m) => s + geos[m].attributes.position.count, 0), names.reduce((s, m) => s + geos[m].index.count, 0), mat);
    b.castShadow = b.receiveShadow = true; b.name = key; b.frustumCulled = false;
    b.userData = { ids: Object.fromEntries(names.map((m) => [m, b.addGeometry(geos[m])])), owner: [] };
    batches[key] = b; root.add(b);
  }
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#dfe8ea', roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false, clearcoat: 1, envMapIntensity: 3 });

  let seed = 11; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const props = {}, items = [];
  const zs = Object.values(head.props).map((v) => v.pos[2]), zNear = Math.max(...zs), zFar = Math.min(...zs);
  const islandAt = (x, z, k = 1.25) => {
    let best = null, bd = k;
    for (const [id, v] of Object.entries(islands)) { const d = Math.hypot((x - v.x) / v.rx, (z - v.z) / v.rz); if (d < bd) { bd = d; best = id; } }
    return best;
  };
  // Горы у левого края острова Chore сдвинуты при загрузке: их подошвы целиком вне овала Chore с зазором 0.4,
  // не задевают часы, ёлку, клетки дорожки и край поля и остаются на зелёном сукне. Будильник сдвинут левее, чтобы горы его не заслоняли.
  const MOUNT_SPOT = { mount0: [-11, -8.35], mount1: [-9.55, -10.4], clock: [-13.3, -10.55] };
  for (const [name, v] of Object.entries(head.props)) {
    const spot = MOUNT_SPOT[name]; if (spot) { v.pos[0] = spot[0]; v.pos[2] = spot[1]; }
    const holder = new THREE.Group(), lift = new THREE.Group(), body = new THREE.Group();
    holder.name = name; holder.position.fromArray(v.pos); holder.rotation.y = v.yaw; holder.scale.setScalar(v.scale);
    holder.add(lift); lift.add(body); root.add(holder);
    const it = { name, v, kind: v.kind, holder, lift, body, parts: {}, draws: [], meshes: [], pokes: 0, hover: new Ease(11), island: v.kind === 'spool' || v.kind === 'rules' ? null : islandAt(v.pos[0], v.pos[2]),
      fa: 0, fc: 0, tdx: 1, tdz: 0, delay: ((zNear - v.pos[2]) / (zNear - zFar)) * 0.74 + rnd() * 0.08 };
    for (const q of v.parts) {
      const node = new THREE.Group(); node.name = `${name}.${q.name}`; node.position.fromArray(q.at); body.add(node);
      it.parts[q.name] = node;
      if (q.name === 'glass') { const m = new THREE.Mesh(geos[q.mesh], glassMat); node.add(m); it.meshes.push(m); m.userData.prop = name; continue; }
      if (v.kind === 'rules') { const m = new THREE.Mesh(geos[q.mesh], new THREE.MeshStandardMaterial({ map: rc, color: new THREE.Color(0.66, 0.64, 0.62), roughness: 0.92, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; node.add(m); it.meshes.push(m); m.userData.prop = name; continue; }
      const batch = batches[SOFT.has(v.kind) ? 'soft' : 'hard'], id = batch.addInstance(batch.userData.ids[q.mesh]);
      batch.userData.owner[id] = name; it.draws.push({ node, batch, id });
    }
    it.o = OSC[v.kind]();
    items.push(it); props[name] = holder;
  }

  // ---- пружины каждой вещи
  function apply(it, dt) {
    const o = it.o, b = it.body, parts = it.parts;
    let rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, y = 0;
    const a = o.a ? o.a.update(dt) : 0, c = o.c ? o.c.update(dt) : 0, d = o.d ? o.d.update(dt) : 0;
    switch (it.kind) {
      case 'tree': rz = a; rx = c; break;
      case 'door': parts.leaf.rotation.y = -a; rz = c; break;
      case 'washer':
        it.spin += (it.torque.update(dt) - it.spin * 0.9) * dt; it.angle += it.spin * dt;
        parts.drum.rotation.z = -it.angle; rz = c; break;
      case 'pot': rz = a; rx = c; parts.soup.rotation.set(d * 0.8, 0, -d); break;
      case 'yurt': sy = 1 - a; sx = 1 + a * 0.55; rz = c; break;
      case 'phones': rz = a; break;
      case 'clock': it.phase += dt * 2 * Math.PI * 6.5; rz = a * Math.sin(it.phase); y = a * a * 4; break;
      case 'laptop': parts.lid.rotation.x = a; rx = c; break;
      case 'deck': parts.top.position.x = parts.top.userData.x + a; parts.top.position.y = parts.top.userData.y + a * a * 0.5; parts.top.rotation.y = a * 0.25; break;
      case 'mount': sy = 1 - a; sx = 1 + a * 0.6; break;
      case 'finishbox': rz = a; break;
      case 'spool': rz = a; break;
      case 'rules': ry = a; y = a * a * 6; break;
    }
    // при наклоне вещь опирается на край основания и не проваливается в поле
    y += (FOOT[it.kind] ?? 0) * it.v.radius * (Math.sqrt(rx * rx + rz * rz + 0.012) - 0.11);
    b.rotation.set(rx, ry, rz); b.scale.set(sx, sy, sx); b.position.y = y;
  }
  for (const it of items) if (it.parts.top) Object.assign(it.parts.top.userData, { x: it.parts.top.position.x, y: it.parts.top.position.y });

  // ---- появление
  let rising = null, riseSndAt = -1;
  const MATERIAL = { spool: 'M1', clock: 'M3', washer: 'M4' }; for (const k of ['door', 'finishbox', 'phones', 'laptop']) MATERIAL[k] = 'M2'; // материал стука при появлении
  function landSnd(it, t) {
    // волна появления: не больше ~14 одиночных в секунду, колода звучит всегда
    if (it.kind !== 'deck' && t - riseSndAt < 0.07) return;
    riseSndAt = t; const pan = panOf(it);
    if (SOFT.has(it.kind)) sfx.play('R07', { gain: it.kind === 'mount' ? 0.55 : 0.45, rate: it.kind === 'mount' ? 0.85 : it.kind === 'yurt' ? 0.95 : 1.12, pan });
    else if (it.kind === 'deck') sfx.play('R14', { gain: 0.5, rate: 1, pan });
    else if (it.kind === 'rules') sfx.play('R13', { gain: 0.45, rate: 1, pan });
    else sfx.play('R09', { m: MATERIAL[it.kind], gain: 0.55, rate: it.kind === 'clock' || it.kind === 'door' || it.kind === 'washer' ? 0.9 : it.kind === 'spool' || it.kind === 'phones' ? 1.15 : 1.02, pan });
  }
  function pose(it, t, mute = false) {
    const u = clamp(t - it.delay, 0, RISE), on = t > it.delay;
    const k = riseXZ(u), h = riseY(u);
    it.lift.visible = on;
    it.lift.scale.set(Math.max(1e-3, k), Math.max(1e-3, h), Math.max(1e-3, k));
    it.lift.rotation.x = (LIE[it.kind] ?? 0) * riseTilt(u);
    if (u >= RISE && !it.landed) { it.landed = true; if (!mute) landSnd(it, t); }
  }
  const END = Math.max(...items.map((i) => i.delay)) + RISE;
  function syncMatrix(d, matrix) {
    const e = matrix.elements, prev = d.prev ?? (d.prev = new Float64Array(16).fill(NaN));
    let changed = false;
    for (let k = 0; k < 16; k++) { const v = e[k]; if (prev[k] !== v) { prev[k] = v; changed = true; } }
    if (changed) d.batch.setMatrixAt(d.id, matrix);
  }
  function sync() {
    root.updateMatrixWorld();
    for (const it of items) for (const d of it.draws) { d.batch.setVisibleAt(d.id, it.lift.visible); syncMatrix(d, d.node.matrixWorld); }
  }
  function appear() {
    if (rising) return rising.promise;
    let done; const promise = new Promise((r) => { done = r; });
    rising = { t: 0, done, promise };
    for (const it of items) { it.landed = false; pose(it, 0); }
    riseSndAt = -1;
    sync();
    return promise;
  }
  function endRise() {
    if (!rising) return;
    for (const it of items) pose(it, END + 1, true);
    rising.done(true); rising = null;
  }

  // ---- наведение
  let hovered = null; const glow = new Ease(14);
  function hover(id) {
    if (id === hovered) return;
    hovered = id && islands[id] ? id : null;
    for (const it of items) it.hover.goal = it.kind !== 'tree' && it.island && it.island === hovered ? 0.16 : 0; // ёлки растут из поля и стоят на месте
    glow.goal = hovered ? 1 : 0;
    if (hovered) { const v = islands[hovered]; hi.value.set(v.x, v.z, v.rx, v.rz); }
  }

  function poke(name) {
    const it = items.find((i) => i.name === name);
    if (!it) return false;
    const n = it.pokes++, side = n % 2 ? -1 : 1, k = 1 + 0.16 * (rnd() - 0.5), o = it.o;
    switch (it.kind) {
      case 'tree': o.a.push(-0.045 * side * k, 0.16); o.a.push(0.2 * side * k, 0.2, 0.11); o.c.push(0.07 * k, 0.2, 0.15); sfx.play('R07', { gain: 0.55 * k, rate: 1.16, pan: panOf(it) }); sfx.play('R12', { m: 'M7', gain: 0.35, rate: 1.02, pan: panOf(it) }); break;
      case 'door': o.a.push(-0.08, 0.16); o.a.push(0.8 * k, 0.26, 0.1); o.c.push(0.012 * side, 0.18, 0.2); sfx.play('R09', { m: 'M2', gain: 0.5 * k, rate: 0.92, pan: panOf(it) }); sfx.play('R10', { gain: 0.55 * k, rate: 1, pan: panOf(it), delay: 0.09 }); break;
      case 'washer': it.torque.push(10 * k, 0.6); o.c.push(0.025 * side, 0.2, 0.06); sfx.play('R09', { m: 'M4', gain: 0.72 * k, rate: 0.88, pan: panOf(it) }); break;
      case 'pot': o.a.push(-0.03 * side, 0.18); o.a.push(0.13 * side * k, 0.22, 0.12); o.c.push(0.05 * k, 0.22, 0.2); o.d.push(0.09 * side, 0.22, 0.24); sfx.play('R08', { gain: 0.8 * k, rate: 1, pan: panOf(it) }); break;
      case 'yurt': o.a.push(0.11 * k, 0.18); o.a.push(-0.06, 0.18, 0.2); o.c.push(0.03 * side, 0.2, 0.1); sfx.play('R07', { gain: 0.68 * k, rate: 0.95, pan: panOf(it) }); break;
      case 'phones': o.a.push(-0.05 * side, 0.18); o.a.push(0.24 * side * k, 0.24, 0.12); sfx.play('R09', { m: 'M2', gain: 0.58 * k, rate: 1.12, pan: panOf(it) }); sfx.play('R34', { gain: 0.35, rate: 1.1, pan: panOf(it) }); break;
      case 'clock': o.a.push(0.12 * k, 0.22); sfx.play('R09', { m: 'M3', gain: 0.8 * k, rate: 0.9, pan: panOf(it) }); break;
      case 'laptop': o.a.push(-0.08, 0.16); o.a.push(0.36 * k, 0.22, 0.11); o.c.push(0.02, 0.2, 0.18); sfx.play('R09', { m: 'M2', gain: 0.72 * k, rate: 1.06, pan: panOf(it) }); break;
      case 'deck': o.a.push(-0.06, 0.16); o.a.push(0.7 * side * k, 0.3, 0.1); sfx.play('R14', { gain: 0.75 * k, rate: 1, pan: panOf(it) }); break;
      case 'mount': o.a.push(0.06 * k, 0.18); sfx.play('R07', { gain: 0.85 * k, rate: 0.85, pan: panOf(it) }); break;
      case 'finishbox': o.a.push(-0.03 * side, 0.18); o.a.push(0.14 * side * k, 0.2, 0.11); sfx.play('R09', { m: 'M2', gain: 0.75 * k, rate: 0.94, pan: panOf(it) }); sfx.play('R37', { gain: 0.35, rate: 1.04, pan: panOf(it) }); break;
      case 'spool': o.a.push(0.13 * side * k, 0.22); sfx.play('R09', { m: 'M1', gain: 0.62 * k, rate: 1.2, pan: panOf(it) }); break;
      case 'rules': o.a.push(0.07 * side * k, 0.3); sfx.play('R13', { gain: 0.6 * k, rate: 1, pan: panOf(it) }); break;
    }
    return true;
  }

  // Во что упирается хвост кота: поле и стоящие на нём вещи в покое. Ёлки гнутся сами, лист лежит плашмя.
  const box3 = (b) => ({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, top: b.max.y });
  function solid() {
    const boxes = [];
    for (const it of items) {
      if (it.kind === 'tree' || it.kind === 'rules') continue;
      const all = new THREE.Box3(); it.holder.updateMatrix();
      for (const q of it.v.parts) { const g = geos[q.mesh]; if (!g.boundingBox) g.computeBoundingBox(); all.union(g.boundingBox.clone().translate(new THREE.Vector3().fromArray(q.at))); }
      boxes.push((it.box = box3(all.applyMatrix4(it.holder.matrix))));
    }
    return { slab: box3(new THREE.Box3().setFromObject(root.getObjectByName('field'))), boxes };
  }

  // Хвост касается ёлок: ближайшая точка тянет пружину в сторону от себя, сила растёт с перекрытием.
  const TREE_MAX = THREE.MathUtils.degToRad(32), TREE_LIM = THREE.MathUtils.degToRad(35), TREE_TAU = 0.05;
  function nudge(points, dt) {
    const smooth = dt > 0 ? 1 - Math.exp(-dt / TREE_TAU) : 0;
    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      if (it.kind !== 'tree') { // остальные вещи вздрагивают, когда хвост их задел
        const b = it.box, on = !!b && points.some((p) => p.x > b.x0 - 1.8 && p.x < b.x1 + 1.8 && p.z > b.z0 - 1.8 && p.z < b.z1 + 1.8 && p.y < b.top + 1.8);
        if (on && !it.touched) (it.o.a ?? it.o.c).push(0.045, 0.22);
        it.touched = on; continue;
      }
      const tx = it.holder.position.x, tz = it.holder.position.z, reach = it.v.radius * it.holder.scale.x + 0.9;
      let bd = Infinity, bx = 0, bz = 0;
      for (let i = 0; i < points.length; i++) { const p = points[i], dx = p.x - tx, dz = p.z - tz, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; bx = dx; bz = dz; } }
      let ta = 0, tc = 0;
      if (bd < reach * reach) {
        const d = Math.sqrt(bd), overlap = (reach - d) / reach;
        let ux = it.tdx, uz = it.tdz;
        if (d > 1e-4) { ux = bx / d; uz = bz / d; it.tdx = ux; it.tdz = uz; }
        const ang = TREE_MAX * overlap;
        ta = ang * ux; tc = -ang * uz;
      }
      const o = it.o;
      const fa = o.a.w * o.a.w * TREE_LIM * Math.atanh(clamp(ta / TREE_LIM, -0.99, 0.99));
      const fc = o.c.w * o.c.w * TREE_LIM * Math.atanh(clamp(tc / TREE_LIM, -0.99, 0.99));
      it.fa += (fa - it.fa) * smooth; it.fc += (fc - it.fc) * smooth;
      o.a.drive = it.fa; o.c.drive = it.fc;
    }
  }

  function update(dt) {
    if (rising) { rising.t += dt; for (const it of items) pose(it, rising.t); if (rising.t >= END) { rising.done(true); rising = null; } }
    for (const it of items) { apply(it, dt); it.lift.position.y = it.hover.update(dt); }
    hiK.value = glow.update(dt);
    sync();
  }
  /** Мгновенно доводит всё начатое до покоя. */
  function finish() {
    endRise();
    for (const it of items) {
      for (const o of Object.values(it.o)) o.stop();
      it.fa = it.fc = 0;
      it.torque?.stop(); it.spin = 0;
      it.hover.set(it.hover.goal);
    }
    glow.set(glow.goal);
    update(0);
  }

  // ---- попадание указателем
  const targets = [batches.soft, batches.hard, field, thread, ...(labelMesh ? [labelMesh] : []), ...items.flatMap((i) => i.meshes)], found = [];
  function hit(raycaster) {
    found.length = 0; raycaster.intersectObjects(targets, false, found);
    const h = found[0]; if (!h) return null;
    const prop = h.object.userData.owner ? h.object.userData.owner[h.batchId] : h.object.userData.prop ?? null;
    const island = prop ? items.find((i) => i.name === prop).island : islandAt(h.point.x, h.point.z, 1.08);
    return prop || island ? { island, prop } : null;
  }

  // ---- точки для замера рывков
  const tip = new THREE.Vector3();
  function probes() {
    const out = {};
    for (const it of items) {
      if (it.kind === 'tree' && it.name !== 'tree0' && it.name !== 'tree1') continue;
      out[it.name] = it.body.localToWorld(tip.set(it.v.radius * 0.3, it.v.height, 0)).toArray();
      if (it.parts.leaf) out[`${it.name}.leaf`] = it.parts.leaf.localToWorld(tip.set(1.3, 1.3, 0)).toArray();
      if (it.parts.lid) out[`${it.name}.lid`] = it.parts.lid.localToWorld(tip.set(0, 1.4, 0)).toArray();
      if (it.parts.drum) out[`${it.name}.drum`] = it.parts.drum.quaternion.toArray();
      if (it.parts.soup) out[`${it.name}.soup`] = it.parts.soup.quaternion.toArray();
      if (it.parts.top) out[`${it.name}.top`] = it.parts.top.getWorldPosition(tip).toArray();
    }
    return out;
  }

  for (const it of items) if (it.kind === 'washer') Object.assign(it, { spin: 0, angle: 0, torque: new Impulse() });
  for (const it of items) if (it.kind === 'clock') it.phase = 0;
  update(0);
  return { root, props, hit, poke, nudge, solid, hover, appear, finish, update, probes, names: items.map((i) => i.name) };
}

/** Сумма плавных горбов силы без пружины: вращение барабана. */
class Impulse {
  constructor() { this.list = []; }
  push(speed, dur) { this.list.push({ t: 0, dur, a: (2 * speed) / dur }); }
  update(dt) {
    let f = 0;
    for (let i = this.list.length - 1; i >= 0; i--) { const p = this.list[i]; p.t += dt; if (p.t >= p.dur) this.list.splice(i, 1); else f += p.a * 0.5 * (1 - Math.cos((2 * Math.PI * p.t) / p.dur)); }
    return f;
  }
  stop() { this.list.length = 0; }
}

// Доля радиуса вещи, на которой стоит её основание.
const FOOT = { pot: 0.8, phones: 0.55, tree: 0.3, yurt: 0.85, washer: 0.75, finishbox: 0.7, spool: 0.9, mount: 0.8, clock: 0.6, laptop: 0.6, door: 0.6 };

// Частота, затухание и предел отклонения по форме и весу вещи.
const OSC = {
  tree: () => ({ a: new Osc(1.1, 0.55, 0.6109), c: new Osc(1.0, 0.6, 0.6109) }),
  door: () => ({ a: new Osc(0.72, 0.3, 0.42), c: new Osc(0.85, 0.2, 0.05) }),
  washer: () => ({ c: new Osc(0.9, 0.14, 0.06) }),
  pot: () => ({ a: new Osc(1.0, 0.13, 0.17), c: new Osc(0.95, 0.15, 0.1), d: new Osc(1.1, 0.08, 0.12) }),
  yurt: () => ({ a: new Osc(1.1, 0.16, 0.16), c: new Osc(1.0, 0.15, 0.08) }),
  phones: () => ({ a: new Osc(0.85, 0.09, 0.4) }),
  clock: () => ({ a: new Osc(0.6, 0.55, 0.16) }),
  laptop: () => ({ a: new Osc(0.86, 0.2, 0.42), c: new Osc(0.73, 0.2, 0.06) }),
  deck: () => ({ a: new Osc(0.95, 0.5, 0.75) }),
  mount: () => ({ a: new Osc(0.77, 0.22, 0.09) }),
  finishbox: () => ({ a: new Osc(0.8, 0.14, 0.2) }),
  spool: () => ({ a: new Osc(1.0, 0.1, 0.2) }),
  rules: () => ({ a: new Osc(0.75, 0.3, 0.12) }),
};
