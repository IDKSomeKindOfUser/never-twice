// Фигурка: белое букле, глаза-пуговицы, рот гантелькой, деревянная подставка. Основание в y = 0, перед +z.
// Весь рельеф строится при загрузке: бугорки пряжи в самой сетке, ворс отдельными волосками, мелкая фактура картой нормалей.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Spring, clamp } from './motion.js';
import { sfx } from './sound.js';
import boucleCol from './assets/hero-boucle.jpg';
import boucleNor from './assets/hero-boucle-n.jpg';
import woodCol from './assets/hero-wood.jpg';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, BASE = 0.19;

/** Свой генератор случайных чисел: одинаковый результат при каждом запуске. */
export const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Число, которое едет к цели за заданное время. Скорость и ускорение берутся текущие, поэтому новая цель на полпути не даёт рывка. */
export class Glide {
  constructor(x = 0) { this.x = this.goal = x; this.v = this.a = 0; this.t = this.T = 0; this.done = null; }
  to(goal, T) {
    this.done?.(false); this.goal = goal; this.t = 0; this.T = Math.max(1e-3, T); const h = this.T, d = goal - this.x, v = this.v * h, a = this.a * h * h;
    this.k = [this.x, v, a / 2, 10 * d - 6 * v - 1.5 * a, -15 * d + 8 * v + 1.5 * a, 6 * d - 3 * v - 0.5 * a];
    return new Promise((r) => { this.done = r; });
  }
  set(x) { this.done?.(false); this.done = null; this.x = this.goal = x; this.v = this.a = this.t = this.T = 0; return this; }
  finish() { if (this.t < this.T) this.update(this.T); }
  update(dt) {
    if (this.t >= this.T) return this.x;
    this.t = Math.min(this.T, this.t + dt); const u = this.t / this.T, [a, b, c, d, e, f] = this.k, h = this.T;
    this.x = a + u * (b + u * (c + u * (d + u * (e + u * f)))); this.v = (b + u * (2 * c + u * (3 * d + u * (4 * e + u * 5 * f)))) / h; this.a = (2 * c + u * (6 * d + u * (12 * e + u * 20 * f))) / (h * h);
    if (this.t >= this.T) { this.x = this.goal; this.v = this.a = 0; const r = this.done; this.done = null; r?.(true); }
    return this.x;
  }
}

/** Пружина, которую толкают не мгновенно, а за несколько сотых секунды: ответ живой, но скорость не прыгает. */
export class Soft extends Spring {
  kick(v) { this.pend = (this.pend ?? 0) + v; return this; }
  set(x) { this.pend = 0; return super.set(x); }
  update(dt) { if (this.pend) { const d = this.pend * (1 - Math.exp(-dt * 26)); this.pend -= d; this.v += d; if (Math.abs(this.pend) < 1e-5) this.pend = 0; } return super.update(dt); }
}

/* ---------- букле ---------- */
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Высота бугорка пряжи в точке, 0…1. */
function tuft(x, y, z, cell) {
  x /= cell; y /= cell; z /= cell; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const a = X + i, b = Y + j, c = Z + k, h = hash(a, b, c), dx = a + h - x, dy = b + ((h * 57.3) % 1) - y, dz = c + ((h * 311.7) % 1) - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
  return Math.max(0, 1 - m * 0.95);
}
const crumb = (p) => 0.7 * tuft(p.x, p.y, p.z, 0.105) + 0.3 * tuft(p.x + 5, p.y, p.z, 0.052);

/** Вытягивает бугорки из гладкой сетки: сдвиг по нормали, тень в ложбинах цветом вершин. bump: высота бугорка. */
export function boucle(geo, bump = 0.05) {
  const P = geo.attributes.position, N = geo.attributes.normal, n = P.count, col = new Float32Array(n * 3), p = V(), q = V(), same = new Map();
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(P, i); q.fromBufferAttribute(N, i); const key = `${Math.round(p.x * 4000)},${Math.round(p.y * 4000)},${Math.round(p.z * 4000)}`, h = crumb(p);
    same.has(key) ? same.get(key).push(i) : same.set(key, [i]); p.addScaledVector(q, (h - 0.5) * bump); P.setXYZ(i, p.x, p.y, p.z); const c = 0.42 + 0.6 * Math.min(1, h * 1.25); col[i * 3] = c; col[i * 3 + 1] = c * (0.965 + 0.035 * h); col[i * 3 + 2] = c * (0.92 + 0.08 * h);
  }
  geo.computeVertexNormals();
  for (const s of same.values()) if (s.length > 1) { q.set(0, 0, 0); for (const i of s) q.add(p.fromBufferAttribute(N, i)); q.normalize(); for (const i of s) N.setXYZ(i, q.x, q.y, q.z); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo;
}
/** Короткий ворс: по одному треугольнику на волосок. at(rnd, p, n) выбирает точку гладкой поверхности. */
export function hairs(count, at, { seed = 1, bump = 0.05, len = 0.03, w = 0.0055 } = {}) {
  const r = seeded(seed), P = new Float32Array(count * 9), N = new Float32Array(count * 9), C = new Float32Array(count * 9), U = new Float32Array(count * 6), p = V(), n = V(), d = V(), s = V();
  for (let i = 0; i < count; i++) {
    at(r, p, n); const h = crumb(p); p.addScaledVector(n, (h - 0.62) * bump); d.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.9).add(n).normalize(); s.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(d).normalize().multiplyScalar(w); d.multiplyScalar(len * (0.5 + r()));
    P.set([p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z, p.x + d.x, p.y + d.y, p.z + d.z], i * 9);
    const k = 0.55 + 0.45 * h; for (let j = 0; j < 3; j++) { N.set([n.x, n.y, n.z], i * 9 + j * 3); const c = j === 2 ? k * 1.12 : k * 0.95; C.set([c, c * 0.985, c * 0.95], i * 9 + j * 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); return g;
}
/** Эллипсоид из шести граней куба: треугольники одного размера, без полюсов. */
export function pebble(c, r, seg, tile) {
  const g = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, p = V(), e = (x) => Math.tan(x * PI / 4);
  for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); p.set(e(p.x), e(p.y), e(p.z)).normalize(); P.setXYZ(i, c.x + p.x * r.x, c.y + p.y * r.y, c.z + p.z * r.z); p.divide(r).normalize(); N.setXYZ(i, p.x, p.y, p.z); U.setXY(i, U.getX(i) * tile, U.getY(i) * tile); }
  return g;
}
const onPebble = (c, r) => (rnd, p, n) => { const z = rnd() * 2 - 1, a = rnd() * 2 * PI, k = Math.sqrt(1 - z * z); n.set(k * Math.cos(a), z, k * Math.sin(a)); p.copy(n).multiply(r).add(c); n.divide(r).normalize(); };

let shared = null;
/** Общие материалы: фигурка на поле и фигурка в мире проекта не грузят картинки дважды. */
export function heroMaterials() {
  if (shared) return shared;
  const waits = [], tex = (url, srgb) => { let ok; waits.push(new Promise((r) => { ok = r; })); const t = new THREE.TextureLoader().load(url, ok, undefined, ok); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const map = tex(boucleCol, true), normalMap = tex(boucleNor), wood = tex(woodCol, true);
  const wool = new THREE.MeshStandardMaterial({ color: '#fff6e6', map, normalMap, normalScale: new THREE.Vector2(0.8, 0.8), vertexColors: true, roughness: 1 });
  const hair = new THREE.MeshStandardMaterial({ color: '#f3e8d5', vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  // Волосок светится как поверхность под ним, с какой бы стороны на него ни смотрели.
  hair.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'); };
  shared = {
    wool, hair, wood: new THREE.MeshStandardMaterial({ map: wood, color: '#ffffff', roughness: 0.55 }), black: new THREE.MeshPhysicalMaterial({ color: '#17120f', roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.12 }), mouth: new THREE.MeshStandardMaterial({ color: '#15110f', roughness: 0.8 }),
    thread: new THREE.MeshStandardMaterial({ color: '#fff0d6', roughness: 0.85 }), red: new THREE.MeshStandardMaterial({ color: '#c5301a', roughness: 0.85 }), linen: new THREE.MeshStandardMaterial({ color: '#fffaf0', normalMap, normalScale: new THREE.Vector2(0.28, 0.28), roughness: 0.95 }),
    ready: Promise.all(waits),
  };
  return shared;
}
const put = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; };

/* ---------- рука: трубка из букле, изогнутая по кривой в шейдере ---------- */
const BEND = `attribute float aU; uniform vec3 uA, uB, uC; uniform float uR;
void bend(vec3 q, vec3 nn, out vec3 pos, out vec3 nor) { float u = clamp(aU, 0., 1.), k = 1. - u; vec3 T = normalize(2. * k * (uB - uA) + 2. * u * (uC - uB)); vec3 S = normalize(cross(uB - uA, uC - uA)), W = cross(T, S);
  pos = k * k * uA + 2. * k * u * uB + u * u * uC + (S * q.x + W * q.y) * uR + T * q.z * uR; nor = S * nn.x + W * nn.y + T * nn.z; }`;
function makeArm(side, mats, phone) {
  const uni = { uA: { value: V(side * 0.36, 0.5, 0.08) }, uB: { value: V() }, uC: { value: V() }, uR: { value: 0 } }, R = 0.125, seg = phone ? 18 : 30, long = phone ? 30 : 54;
  const bent = (src) => { const m = src.clone(), prev = src.onBeforeCompile; m.onBeforeCompile = (s) => { prev?.call(src, s); Object.assign(s.uniforms, uni); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND).replace('#include <beginnormal_vertex>', 'vec3 bp, objectNormal; bend(position, normal, bp, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = bp;'); }; m.customProgramCacheKey = () => 'arm' + src.type + src.side; return m; };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, uni); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND).replace('#include <begin_vertex>', 'vec3 transformed, bn; bend(position, vec3(0., 0., 1.), transformed, bn);'); };
  // Рельеф считается на прямой трубке длиной 0.9, потом длина превращается в долю кривой.
  const flat = (g) => { const P = g.attributes.position, u = new Float32Array(P.count); for (let i = 0; i < P.count; i++) { const z = P.getZ(i); u[i] = clamp(z / 0.9, 0, 1); P.setZ(i, z - u[i] * 0.9); } g.setAttribute('aU', new THREE.BufferAttribute(u, 1)); return g; };
  const wide = (z) => R * (1.16 - 0.24 * (z / 0.9)), tube = new THREE.CylinderGeometry(1, 1, 0.9, seg, long, true).rotateX(PI / 2).translate(0, 0, 0.45), P = tube.attributes.position, N = tube.attributes.normal, U = tube.attributes.uv;
  for (let i = 0; i < P.count; i++) { const k = wide(P.getZ(i)); P.setX(i, N.getX(i) * k); P.setY(i, N.getY(i) * k); U.setXY(i, U.getX(i), U.getY(i) * 1.2); }
  const arm = put(flat(boucle(tube, 0.055)), bent(mats.wool)); arm.customDepthMaterial = depth;
  const fur = put(flat(hairs(phone ? 600 : 2600, (r, p, n) => { const a = r() * 2 * PI, z = r() * 0.9; n.set(Math.cos(a), Math.sin(a), 0); p.set(n.x * wide(z), n.y * wide(z), z); }, { seed: 5 + side, bump: 0.055, len: 0.025 })), bent(mats.hair), false);
  arm.frustumCulled = fur.frustumCulled = false;
  const hand = new THREE.Group(), c = V(), r = V(0.185, 0.17, 0.185), tc = V(-side * 0.12, 0.06, 0.12), tr = V(0.075, 0.105, 0.075);
  hand.add(put(boucle(pebble(c, r, phone ? 14 : 26, 0.7), 0.06), mats.wool), put(boucle(pebble(tc, tr, phone ? 8 : 12, 0.4), 0.03), mats.wool), put(hairs(phone ? 450 : 1900, onPebble(c, r), { seed: 9 + side, bump: 0.06, len: 0.025 }), mats.hair, false));
  const group = new THREE.Group(), REACH = 1, OVER = 0.1; group.add(arm, fur, hand); group.visible = false;
  const a = uni.uA.value, b = uni.uB.value, e = uni.uC.value, rest = V(side * 0.86, 0.34, 0.3);
  return {
    group, hand, rest, target: rest.clone(), sag: 0.16, want: 0, reach: 1,
    /** Ставит кисть в точку мира. Вызывать каждый кадр после hero.update. */
    aim(world) { group.updateWorldMatrix(true, false); this.target.copy(world); group.worldToLocal(this.target); return this; },
    /** Пересчитывает кривую: k от 0 (руки нет) до 1. */
    place(k) {
      group.visible = k > 0.002; if (!group.visible) return;
      e.lerpVectors(a, this.target, k);
      // Рука не тянется, как резина: дальше REACH она мягко упирается в предел. want — длина, которую просил мир.
      const len = this.want = a.distanceTo(e), R = REACH * this.reach, O = OVER * this.reach;
      if (len > R) e.sub(a).multiplyScalar((R + O * (1 - Math.exp((R - len) / O))) / len).add(a);
      b.addVectors(a, e).multiplyScalar(0.5); b.x += side * this.sag * k; b.y -= this.sag * 1.1 * k + 0.004; b.z += 0.002;
      uni.uR.value = 0.25 + 0.75 * Math.min(1, k); hand.position.copy(e); hand.scale.setScalar(Math.max(0.02, k));
    },
  };
}

/* ---------- колпак ---------- */
function makeHat(mats, phone) {
  const g = new THREE.Group(), puff = new THREE.Group(), seg = phone ? 72 : 144, prof = [];
  const curve = new THREE.CatmullRomCurve3([[0.335, 0.2], [0.4, 0.27], [0.5, 0.4], [0.51, 0.54], [0.4, 0.68], [0.2, 0.735], [0.0, 0.71]].map(([x, y]) => V(x, y))); for (let i = 0; i <= 36; i++) { const p = curve.getPoint(i / 36); prof.push(new THREE.Vector2(Math.max(0, p.x), p.y)); }
  const top = new THREE.LatheGeometry(prof, seg), P = top.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z), up = clamp((y - 0.2) / 0.5, 0, 1), fold = Math.abs(Math.sin(a * 5.5 + 0.35 * Math.sin(a * 2))) ** 0.7, lump = 0.05 * Math.sin(a * 2 + 1) + 0.035 * Math.sin(a * 3 + 2.4), k = 1 + (0.17 * (fold - 0.72) + lump) * Math.min(1, up * 3) * Math.min(1, r * 5); P.setXYZ(i, x * k, y + (0.07 * (fold - 0.6) + lump * 0.6) * up * Math.min(1, r * 4), z * k); }
  top.computeVertexNormals(); const nr = top.attributes.normal, row = prof.length, last = seg * row, t = V(), t2 = V(); for (let j = 0; j < row; j++) { t.fromBufferAttribute(nr, j).add(t2.fromBufferAttribute(nr, last + j)).normalize(); nr.setXYZ(j, t.x, t.y, t.z); nr.setXYZ(last + j, t.x, t.y, t.z); }
  const uv = top.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 2);
  puff.add(put(top, mats.linen));
  const band = put(new THREE.LatheGeometry([[0.325, 0.02], [0.35, -0.02], [0.375, 0.0], [0.378, 0.1], [0.37, 0.21], [0.35, 0.235], [0.32, 0.22]].map(([x, y]) => new THREE.Vector2(x, y)), 64), mats.linen);
  const n = 22, st = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0085, 0.05, 4, 8).rotateZ(PI / 2), mats.red, n), m = new THREE.Matrix4(); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI; m.makeRotationY(a).setPosition(Math.sin(a) * 0.38, 0.055, Math.cos(a) * 0.38); st.setMatrixAt(i, m); }
  g.add(puff, band, st); g.visible = false; return { g, puff };
}

export function makeHero({ phone = false } = {}) {
  const mats = heroMaterials(), root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), face = new THREE.Group();
  root.name = 'hero'; body.position.y = BASE; head.position.y = 0.5; root.add(body); body.add(head); head.add(face);

  const C = V(0, 0.7, 0), R = V(0.9, 0.78, 0.85), bump = 0.088;
  const skull = put(boucle(pebble(C, R, phone ? 44 : 76, 2), bump), mats.wool); head.add(skull, put(hairs(phone ? 6000 : 26000, onPebble(C, R), { bump }), mats.hair, false));
  // Туловище: расширяется книзу, края скруглены.
  const prof = new THREE.CatmullRomCurve3([[0.36, 0.72], [0.41, 0.6], [0.45, 0.4], [0.49, 0.2], [0.52, 0.08], [0.505, 0.02], [0.44, 0.0]].map(([x, y]) => V(x, y))), rows = phone ? 16 : 28, pts = Array.from({ length: rows + 1 }, (_, i) => prof.getPoint(1 - i / rows)).map((p) => new THREE.Vector2(p.x, p.y));
  const trunk = new THREE.LatheGeometry(pts, phone ? 64 : 112), tu = trunk.attributes.uv; for (let i = 0; i < tu.count; i++) tu.setXY(i, tu.getX(i) * 4, tu.getY(i));
  body.add(put(boucle(trunk, bump), mats.wool), put(hairs(phone ? 1300 : 6000, (r, p, n) => { const a = r() * 2 * PI, q = prof.getPoint(r()); n.set(Math.cos(a), 0.12, Math.sin(a)).normalize(); p.set(Math.cos(a) * q.x, q.y, Math.sin(a) * q.x); }, { seed: 3, bump }), mats.hair, false));
  // Подставка: спил дерева со скруглённым краем.
  const wood = new THREE.LatheGeometry([[0, 0], [0.55, 0], [0.6, 0.02], [0.62, 0.06], [0.62, 0.14], [0.6, 0.18], [0.55, 0.2], [0, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 72), wp = wood.attributes.position, wu = wood.attributes.uv; for (let i = 0; i < wp.count; i++) wu.setXY(i, wu.getX(i) * 3, wp.getY(i) * 0.9 + Math.hypot(wp.getX(i), wp.getZ(i)) * 0.6);
  const stand = put(wood, mats.wood); root.add(stand);

  const eyes = [1, -1].map((s) => {
    const d = V(s * 0.46, 0.1, 0.735).normalize(), k = 1 / Math.sqrt((d.x / R.x) ** 2 + (d.y / R.y) ** 2 + (d.z / R.z) ** 2), g = new THREE.Group(), lid = new THREE.Group(); g.position.copy(C).addScaledVector(d, k + 0.03); g.quaternion.setFromUnitVectors(V(0, 0, 1), d);
    const disc = new THREE.LatheGeometry([[0, -0.04], [0.13, -0.045], [0.16, -0.03], [0.168, 0], [0.163, 0.03], [0.146, 0.044], [0.127, 0.036], [0.118, 0.02], [0, 0.016]].map(([x, y]) => new THREE.Vector2(x, y)), 48).rotateX(PI / 2);
    const x = mergeGeometries([1, -1].map((q) => new THREE.CapsuleGeometry(0.012, 0.105, 4, 10).rotateZ(q * PI / 4).translate(0, 0, 0.026 + (q > 0 ? 0.007 : 0)))); lid.add(put(disc, mats.black), put(x, mats.thread, false)); g.add(lid); face.add(g); return lid;
  });
  const zAt = (x, y) => R.z * Math.sqrt(Math.max(0, 1 - (x / R.x) ** 2 - ((y - C.y) / R.y) ** 2)), my = 0.77;
  const bar = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-0.19, -0.1, 0, 0.1, 0.19].map((x) => V(x, my, zAt(x, my) + 0.022))), 20, 0.027, 12), knob = (s) => new THREE.SphereGeometry(1, 24, 18).scale(0.046, 0.105, 0.04).rotateY(s * 0.22).translate(s * 0.2, my, zAt(0.2, my) + 0.018);
  face.add(put(mergeGeometries([bar, knob(1), knob(-1)]), mats.mouth, false));

  /* ---------- движение ---------- */
  // Цель взгляда сначала сглаживается, потом голова тянется к ней: поворот начинается мягко.
  const wantYaw = new Spring(0, 0.22, 1), wantPitch = new Spring(0, 0.22, 1), yaw = new Spring(0, 0.42, 0.85), pitch = new Spring(0, 0.42, 0.85), wob = new Soft(0, 0.34, 0.32), lagX = new Spring(0, 0.36, 0.42), lagZ = new Spring(0, 0.36, 0.42), lagY = new Spring(0, 0.3, 0.45);
  const rnd = seeded(11), last = V(), vel = V(), prev = V(), acc = V(), inv = new THREE.Quaternion(); let seen = false, sq = 0, blinkT = 9, nextBlink = 45 + rnd() * 45;
  // Моргает редко, раз в 1–2 минуты, зато чуть медленнее обычного: это сюрприз, его должны успеть заметить.
  const SHUT = 0.12, LID = 0.38, lidAt = (t) => (t >= LID ? 1 : t < SHUT ? 1 - 0.9 * (1 - Math.cos(t / SHUT * PI)) / 2 : 0.1 + 0.9 * (1 - Math.cos((t - SHUT) / (LID - SHUT) * PI)) / 2);

  const lids = new Spring(1, 0.35, 1), grow = new Glide(0), left = makeArm(1, mats, phone), right = makeArm(-1, mats, phone); body.add(left.group, right.group);
  const arms = { left, right, grow, show: (t = 0.6) => grow.to(1, t), hide: (t = 0.4) => grow.to(0, t), finish: () => grow.finish() };

  // Колпак: свободное падение, удар о макушку, отскок, потом сидит с запаздыванием.
  const H = makeHat(mats, phone), seat = V(0.13, 1.4, 0.0), hy = new Glide(), tiltX = new Soft(0, 0.4, 0.3), tiltZ = new Soft(0, 0.4, 0.3), soft = new Soft(0, 0.3, 0.25), REST = -0.17; head.add(H.g);
  let mode = 'none', y = 0, vy = 0, push = 0, hits = 0, hatDone = null, spin = 0;
  const hatEnd = (ok) => { const d = hatDone; hatDone = null; d?.(ok); };
  const hat = {
    group: H.g, get on() { return mode === 'on'; }, get mode() { return mode; },
    drop(from = 2.1) { hatEnd(false); if (mode === 'on') return Promise.resolve(true); if (mode === 'none') { y = from; vy = 0; tiltX.set(0.25); tiltZ.set(-0.3); spin = 1.1; } else if (mode === 'off') vy = hy.v; mode = 'fall'; hits = 0; H.g.visible = true; return new Promise((r) => { hatDone = r; }); },
    off(time = 0.55, up = 2.4) { hatEnd(false); if (mode === 'none') return Promise.resolve(true); hy.set(y); hy.v = vy; mode = 'off'; soft.kick(1.5); tiltZ.to(0.35); hy.to(up, time).then((ok) => { if (ok && mode === 'off') { mode = 'none'; H.g.visible = false; hatEnd(true); } }); return new Promise((r) => { hatDone = r; }); },
    toss(v = 3.6) { if (mode === 'on') { mode = 'fall'; hits = 0; push = v; } else if (mode === 'fall') push = Math.min(4, push + v * 0.7); tiltX.kick((rnd() - 0.5) * 5); tiltZ.kick((rnd() - 0.5) * 7); soft.kick(-1.6); return new Promise((r) => { hatEnd(false); hatDone = r; }); },
    finish() { if (mode === 'fall') { mode = 'on'; y = vy = spin = push = 0; tiltX.set(0); tiltZ.set(0); soft.set(0); hatEnd(true); } else if (mode === 'off') hy.finish(), mode = 'none', H.g.visible = false, hatEnd(true); H.g.position.y = seat.y + y; },
  };
  const stepHat = (dt, sway, nod) => {
    if (mode === 'none') return;
    if (mode === 'fall') {
      if (push > 0) { const d = Math.min(push, dt * 60); push -= d; vy = Math.min(6, vy + d + 15 * dt); } vy -= 15 * dt; y += vy * dt; spin *= Math.exp(-dt * 3.2);
      if (y <= 0 && vy < 0 && push <= 0) { const hit = -vy; y = 0; hits++; if (hit > 0.8) sfx.play('R07', { gain: Math.min(0.8, hit * 0.16), rate: 1.25 }); wob.kick(hit * 0.55); soft.kick(hit * 1.5); tiltX.kick((rnd() - 0.4) * hit * 0.8); tiltZ.kick((rnd() - 0.6) * hit * 0.9); vy = hit * 0.36; if (vy < 0.35 || hits > 3) { vy = 0; mode = 'on'; hatEnd(true); } }
    } else if (mode === 'off') { y = hy.update(dt); vy = hy.v; if (mode === 'none') return; } else spin *= Math.exp(-dt * 3.2);
    tiltX.to(mode === 'off' ? -0.15 : -nod * 0.05); if (mode !== 'off') tiltZ.to(-sway * 0.05);
    H.g.position.set(seat.x, seat.y + y, seat.z); H.g.rotation.set(tiltX.update(dt), spin, REST + tiltZ.update(dt), 'ZXY'); const s = clamp(soft.update(dt), -0.35, 0.35); H.puff.scale.set(1 + s * 0.45, 1 - s, 1 + s * 0.45);
  };

  const hero = {
    root, body, head, stand, arms, hat, eyes,
    /** Насколько открыты глаза без моргания: 1 открыты, 0.3 щурится. */
    lids, materials: mats, ready: mats.ready,
    /** Насколько голова запаздывает за движением фигурки: 0 выключено, 1 обычно. */
    lag: 1, autoBlink: true,
    /** v > 0 приседает, v < 0 вытягивается. Объём сохраняется. Подставка не мнётся. */
    squash(v) { sq = clamp(v, -0.6, 0.6); return hero; },
    /** Толчок сверху вниз: фигурка пружинит и успокаивается сама. */
    kick(v) { wob.kick(v); return hero; },
    blink() { if (blinkT >= LID) blinkT = 0; return hero; },
    look(a = 0, b = 0, time = 0.42) { wantYaw.to(clamp(a, -1.1, 1.1), Math.max(0.02, time * 0.85)); wantPitch.to(clamp(b, -0.7, 0.6), Math.max(0.02, time * 0.85)); yaw.time = pitch.time = time; if (time <= 0) { yaw.set(wantYaw.set(wantYaw.goal).x); pitch.set(wantPitch.set(wantPitch.goal).x); } return hero; },
    /** Забывает прошлое положение: вызвать, если фигурку переставили мгновенно. */
    still() { seen = false; for (const s of [lagX, lagY, lagZ, wob]) s.set(0); return hero; },
    finish() { arms.finish(); hat.finish(); for (const [w, s] of [[wantYaw, yaw], [wantPitch, pitch]]) s.set(w.set(w.goal).x); hero.still(); hero.update(0); },
    update(dt) {
      root.updateWorldMatrix(true, false); prev.setFromMatrixPosition(root.matrixWorld); const size = root.matrixWorld.getMaxScaleOnAxis() || 1;
      if (dt > 0) {
        if (seen) { acc.subVectors(prev, last).divideScalar(dt * size); const jump = acc.length() > 60; if (jump) acc.copy(vel); inv.setFromRotationMatrix(root.matrixWorld).invert(); const dv = acc.clone().sub(vel).applyQuaternion(inv); vel.copy(acc); lagX.kick(clamp(-dv.x * 0.09, -0.4, 0.4) * hero.lag); lagZ.kick(clamp(dv.z * 0.09, -0.4, 0.4) * hero.lag); lagY.kick(clamp(dv.y * 0.05, -0.3, 0.3) * hero.lag); } else vel.set(0, 0, 0);
        last.copy(prev); seen = true;
        if (hero.autoBlink && (nextBlink -= dt) <= 0) { hero.blink(); nextBlink = 60 + rnd() * 60; }
        blinkT += dt;
      }
      yaw.goal = wantYaw.update(dt); pitch.goal = wantPitch.update(dt);
      const w = clamp(sq + wob.update(dt), -0.55, 0.55), s = 1 - w, k = 1 / Math.sqrt(s); body.scale.set(k, s, k);
      // Голова мнётся чуть позже туловища и клонится против движения.
      const ly = clamp(lagY.update(dt), -0.2, 0.2), ks = 1 / Math.sqrt(1 + ly); head.scale.set(ks, 1 + ly, ks);
      head.rotation.set(-pitch.update(dt) + clamp(lagZ.update(dt), -0.35, 0.35) * -1, yaw.update(dt), clamp(lagX.update(dt), -0.35, 0.35) * -1, 'YXZ');
      const lid = Math.max(0.08, lidAt(blinkT) * lids.update(dt)); for (const e of eyes) e.scale.set(1 + (1 - lid) * 0.12, lid, 1);
      const g = grow.update(dt); left.place(g); right.place(g); stepHat(dt, yaw.v, pitch.v);
    },
    /** Запоминает фигурку целиком и отдаёт функцию, которая всё вернёт: миры готовятся посреди игры и берут фигурку на мгновение. */
    keep() {
      const springs = [wantYaw, wantPitch, yaw, pitch, wob, lagX, lagY, lagZ, lids, grow, hy, tiltX, tiltZ, soft].map((s) => [s, { ...s }]), vecs = [last, vel, prev, acc, left.target, right.target].map((v) => [v, v.clone()]);
      const nodes = [], parent = root.parent; root.traverse((o) => nodes.push([o, o.visible, o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
      const own = [seen, sq, blinkT, nextBlink, mode, y, vy, push, hits, spin], open = [hero.lag, hero.autoBlink, left.sag, right.sag, left.reach, right.reach];
      return () => {
        for (const [s, was] of springs) Object.assign(s, was); for (const [v, was] of vecs) v.copy(was);
        if (parent) parent.add(root); else root.removeFromParent(); for (const [o, v, p, q, k] of nodes) { o.visible = v; o.position.copy(p); o.quaternion.copy(q); o.scale.copy(k); }
        [seen, sq, blinkT, nextBlink, mode, y, vy, push, hits, spin] = own; [hero.lag, hero.autoBlink, left.sag, right.sag, left.reach, right.reach] = open; hero.update(0);
      };
    },
    // Поворот считается из углов: из сжатой матрицы кватернион выходит с погрешностью.
    probes(tag = 'герой') { root.updateWorldMatrix(true, true); const at = (o, p) => o.localToWorld(p).toArray(); return { [tag]: at(root, V()), [tag + ' макушка']: at(head, V(0, 1.48, 0)), [tag + ' поворот']: root.getWorldQuaternion(new THREE.Quaternion()).multiply(head.quaternion).toArray(), ...(left.group.visible ? { [tag + ' левая кисть']: at(left.hand, V()), [tag + ' правая кисть']: at(right.hand, V()) } : {}), ...(H.g.visible ? { [tag + ' колпак']: at(H.g, V()) } : {}) }; },
  };
  left.place(0); right.place(0); hero.update(0); return hero;
}
