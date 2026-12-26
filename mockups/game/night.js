// Мир «Night»: герой щурится в кровати под лоскутным одеялом и светит фонариком на деревянный ноутбук,
// по экрану ползают три войлочных жука, рядом стеклянная банка и лампа. Свет и движение идут только через dt, без таймеров.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Spring, SpringV3, clamp, lerp, ss, minJerk, uprightTablet, tabletFrame } from './motion.js';
import { Soft, seeded } from './hero.js';
import { DIVE, RISE, diveKeys, diveLowKeys, riseKeys } from './world.js';
import { sfx } from './sound.js';
import { breath } from './breath.js';
import { felt, wood, mat, ivory, oak, walnut, group, put, mesh, shade, word, box, ball, cyl, ring, cord, cut, sew } from '../islands/common.js';
import { lang } from './lang.js';
import { ruFelt } from './ru-title.js';
import woodCol from './tex/wood_col.jpg';
import woodRough from './tex/wood_rough.jpg';
import woodNor from './tex/wood_nor.jpg';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
const Y_AXIS = V(0, 1, 0), X_AXIS = V(1, 0, 0), Z_AXIS = V(0, 0, 1);
const BED = { x: -2.45, y: -1.5, z: 0, k: 0.72 };
const HERO = { x: -2.45, y: -0.654, z: 0.59, s: 1.17 };
const LAP = { x: 1.32, z: 0.05, k: 0.7, rx: -0.12 };
const JAR_S = 1.3;
const JAR = { x: 3.95, y: 0, z: 0.92, s: JAR_S };
const LAMP = { x: 4.2, y: 0, z: -0.5 };
const SQUINT = 0.3; // Насколько открыты глаза, пока героя клонит в сон.
const GRIP = V(-1.00, 0.57, 1.40); // Мировая точка хвата фонарика в левой руке героя (чуть вынесена от головы и одеяла).
// Лапа лежит на рукояти сбоку: смещение в единицах фонарика (до его масштаба 0.75) и большой палец в единицах лапы.
const HOLD = V(0.0, 0.02, -0.07), THUMB = V(-0.12, 0.06, 0.12);
// Большой палец заходит на рукоять сбоку и обхватывает её, а не прячется за корпусом.
const HOLD_Q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -0.75)
  .multiply(new THREE.Quaternion().setFromUnitVectors(THUMB.clone().normalize(), V(-HOLD.x, 0, -HOLD.z).normalize()));
const JAR_BUG = 0.36, BUG_SCALE = 0.94, JAR_BUG_L = JAR_BUG / JAR_S;
const SCREEN_Z = 0.27;
const BUG_X = 1.76, BUG_Y = 1.0, EDGE_X = 2.18, EDGE_Y = 1.38;
// Три жука в банке лицом к камере (+z), двое внизу по бокам, третий выше и ближе к камере.
// Координаты слотов — локальные для банки (мировые смещения / JAR_S).
const SLOT_X = [-0.245 / JAR_S, 0.245 / JAR_S, 0], SLOT_Y = [0.35 / JAR_S, 0.36 / JAR_S, 0.78 / JAR_S], SLOT_Z = [0.06 / JAR_S, 0.07 / JAR_S, -0.26 / JAR_S], SLOT_A = [0, 0, 0];
const SLOT_YAW = [-0.17, -0.16, -0.18], SLOT_ROLL = [0.025, -0.02, 0.015], JAR_HOVER_Y = 1.5;
const MOUTH_X = [-0.17 / JAR_S, 0.17 / JAR_S, 0], MOUTH_Z = 0.02 / JAR_S, STAGE_Y = [0.75 / JAR_S, 0.75 / JAR_S, 0.95 / JAR_S];
const LID_AT = { x: 4.44, z: 1.9 };

/* ---------- мелкая математика и геометрия (только на сборке) ---------- */
const mat4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
const qFrom = (rx = 0, ry = 0, rz = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
const SLOT_Q = SLOT_YAW.map((a, i) => qFrom(0, a, 0).multiply(qFrom(0, 0, SLOT_ROLL[i])));

class Batch {
  constructor() { this.plain = new Map(); this.tint = new Map(); }
  add(m, geo, mx, color) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (mx) g.applyMatrix4(mx);
    if (color) {
      const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      if (!this.tint.has(m)) this.tint.set(m, []); this.tint.get(m).push(g);
    } else { if (!this.plain.has(m)) this.plain.set(m, []); this.plain.get(m).push(g); }
    return this;
  }
  build(parent, cast = true, receive = true) {
    for (const [m, list] of [...this.plain, ...this.tint]) {
      const geo = list.length === 1 ? list[0] : mergeGeometries(list, false); if (!geo) continue;
      if (list.length > 1) list.forEach((g) => g.dispose());
      const o = new THREE.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = receive; parent.add(o);
    }
    this.plain.clear(); this.tint.clear(); return parent;
  }
}

/** Путь камеры: ключи { t, p:[откуда, куда, угол] }, скорость и ускорение непрерывны. */
class Path {
  constructor(start, keys) {
    const K = [{ t: 0, p: start.p, v: start.v, a: start.a }, ...keys], n = K.length; this.K = K; this.end = K[n - 1].t;
    for (let i = 1; i < n; i++) { K[i].a = K[i].a ?? new Array(7).fill(0); K[i].v = K[i].v ?? K[i].p.map((_, c) => { if (i === n - 1) return 0; const a = (K[i].p[c] - K[i - 1].p[c]) / (K[i].t - K[i - 1].t), b = (K[i + 1].p[c] - K[i].p[c]) / (K[i + 1].t - K[i].t); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); }); }
  }
  at(t, out) {
    const K = this.K; t = clamp(t, 0, this.end); let i = 0; while (i < K.length - 2 && t > K[i + 1].t) i++;
    const A = K[i], B = K[i + 1], h = B.t - A.t, u = (t - A.t) / h;
    for (let c = 0; c < 7; c++) {
      const v0 = A.v[c] * h, a0 = A.a[c] * h * h, v1 = B.v[c] * h, a1 = B.a[c] * h * h, d = B.p[c] - A.p[c];
      const k3 = 10 * d - 6 * v0 - 4 * v1 - 1.5 * a0 + 0.5 * a1, k4 = -15 * d + 8 * v0 + 7 * v1 + 1.5 * a0 - a1, k5 = 6 * d - 3 * v0 - 3 * v1 - 0.5 * a0 + 0.5 * a1;
      out.p[c] = A.p[c] + u * (v0 + u * (a0 / 2 + u * (k3 + u * (k4 + u * k5)))); out.v[c] = (v0 + u * (a0 + u * (3 * k3 + u * (4 * k4 + u * 5 * k5)))) / h; out.a[c] = (a0 + u * (6 * k3 + u * (12 * k4 + u * 20 * k5))) / (h * h);
    }
    return out;
  }
}
const flat = (v) => [...v.at, ...v.to, v.fov], still = (p) => ({ p: [...p], v: new Array(7).fill(0), a: new Array(7).fill(0) });

/** Кадр мира с учётом карточки: справа 32% на столе, снизу 38% на телефоне. */
function frameView(aspect, phone) {
  const narrow = aspect < 0.95, fov = 30, dist = narrow ? 38.5 : 16.5;
  const focus = narrow ? V(0.3, 2.5, 0.1) : V(-0.3, 2.3, 0.1), sx = narrow ? 0 : -0.32, sy = narrow ? 0.30 : 0;
  const halfH = dist * Math.tan(fov * PI / 360), halfW = halfH * aspect;
  if (uprightTablet()) return tabletFrame({ at: [0.3, 2.5, 38.6], to: [0.3, -0.595, 0.1], fov: 30 }, [8, 146, 367, 449], innerHeight - 305);
  return { at: [focus.x, focus.y, focus.z + dist], to: [focus.x - sx * halfW, focus.y - sy * halfH, focus.z], fov };
}

export async function makeNight({ stage, phone = stage.phone, hero, oncatch = null }) {
  const rnd = seeded(73), scene = new THREE.Scene(), root = new THREE.Group(), waits = [hero.ready]; scene.add(root);
  const tex = (url, srgb, rx = 1, ry = 1) => { let ok; waits.push(new Promise((r) => { ok = r; })); const t = new THREE.TextureLoader().load(url, ok, undefined, ok); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const RGB = (w, h, d, r = 0.05, seg = phone ? 2 : 3) => new RoundedBoxGeometry(w, h, d, seg, r);
  await breath();
  const SPH = new THREE.SphereGeometry(1, phone ? 16 : 24, phone ? 10 : 14);
  await breath();
  const CYL = (rt, rb, h, seg = phone ? 16 : 24, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
  const TOR = (r, t, rs = phone ? 8 : 12, ts = phone ? 24 : 40) => new THREE.TorusGeometry(r, t, rs, ts);
  const TUBE = (pts, r, rad = phone ? 6 : 8, tub = phone ? 16 : 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), tub, r, rad, false);
  const EXTR = (shape, depth, bevel = 0.03, seg = phone ? 2 : 3) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg, curveSegments: phone ? 16 : 28 });

  /* ---------- материалы: цвета и фактуры как в утверждённом Night ---------- */
  const maple = wood('#fff0cf'), keycap = wood('#6b4632'); await breath();
  const tableWood = wood('#8f5a3c'), dark = wood('#633837'), slate = mat('#1f2a38', 0.96), ink = mat('#201722'); await breath();
  const rust = felt('#c9614a'), moss = felt('#5f9a86'), butter = felt('#ffcb54'), cream = felt('#fff5d5'), plum = felt('#753e66'); await breath();
  const coral = felt('#e95442'), sea = felt('#36aeaa'), berry = felt('#ac3356'), navy = felt('#1a2149'), sky = felt('#7baee7');
  await breath();
  const brass = new THREE.MeshStandardMaterial({ color: '#e6b15a', roughness: 0.35, metalness: 1 });
  const bgMat = felt('#ffffff', 0.45); bgMat.vertexColors = true; bgMat.side = THREE.DoubleSide;
  const codeMat = felt('#ffffff', 0.55); codeMat.vertexColors = true;
  const quiltMat = felt('#ffffff'); quiltMat.vertexColors = true; quiltMat.side = THREE.DoubleSide;
  await breath();
  const deskCol = tex(woodCol, true, 2.0, 0.9), deskRough = tex(woodRough, false, 2.0, 0.9), deskNor = tex(woodNor, false, 2.0, 0.9);
  const deskMat = new THREE.MeshStandardMaterial({ map: deskCol, roughnessMap: deskRough, normalMap: deskNor, normalScale: new THREE.Vector2(0.25, 0.25), color: '#a1724d', roughness: 0.84 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff0cf', emissive: '#ffc878', emissiveIntensity: 0, roughness: 0.4 });
  const lensMat = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd27d', emissiveIntensity: 1.1, roughness: 0.3 });
  await breath();
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#bcd6ff', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, envMap: stage.scene.environment, envMapIntensity: 1.3, clearcoat: 0.5 });
  const glassRim = new THREE.MeshPhysicalMaterial({ color: '#dfeaff', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, envMap: stage.scene.environment, envMapIntensity: 1.5 });
  await breath();

  const waitMap = (t) => new Promise((res) => { let n = 0; const chk = () => { if (!t || (t.image && t.image.complete)) return res(); if (++n > 1200) return res(); setTimeout(chk, 4); }; chk(); });
  for (const m of [maple, keycap, tableWood, dark, slate, ink, rust, moss, butter, cream, plum, coral, sea, berry, navy, sky, bgMat, codeMat, quiltMat, oak, walnut, ivory]) { if (m.map) waits.push(waitMap(m.map)); if (m.normalMap) waits.push(waitMap(m.normalMap)); }
  await breath();
  scene.background = new THREE.Color('#171a3a'); scene.environment = stage.scene.environment; scene.environmentIntensity = 0.22;

  /* ---------- свет: тусклая синяя луна и один теневой источник ---------- */
  const hemi = new THREE.HemisphereLight('#cbc4dc', '#2a2438', 0.52);
  const moonFill = new THREE.DirectionalLight('#d2c9de', 0.44); moonFill.position.set(-7, 8, 10); moonFill.target.position.set(0, 1.5, 0);
  const key = new THREE.SpotLight('#cdcbe6', 250, 0, 0.95, 0.9, 1.45); key.position.set(-4.5, 10.5, 7.5); key.target.position.set(0.4, 1.0, 0);
  key.castShadow = true; key.shadow.mapSize.setScalar(phone ? 1024 : 2048); key.shadow.radius = phone ? 2.5 : 4.5; key.shadow.bias = -0.0003; key.shadow.normalBias = 0.03; key.shadow.camera.near = 3; key.shadow.camera.far = 28;
  scene.add(hemi, moonFill, moonFill.target, key, key.target);
  await breath();

  /* ---------- комната: войлочная стена с плавным переходом в пол ---------- */
  {
    const prof = [[-1.52, 30], [-1.48, 1.8], [-1.2, 0.2], [-0.62, -1.1], [0.32, -2.7], [1.55, -4.0], [2.78, -4.55], [5.4, -4.75], [10.5, -4.8]];
    const NX = phone ? 4 : 6, rows = prof.length, cols = NX + 1, pos = [], uv = [], col = [], idx = [], c0 = new THREE.Color('#1f203e'), c1 = new THREE.Color('#323355'), c = new THREE.Color();
    let s = 0;
    for (let i = 0; i < rows; i++) { if (i) s += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); c.copy(c0).lerp(c1, ss(prof[i][0], -1.2, 1.6)); c.lerp(new THREE.Color('#3b3b5e'), ss(prof[i][0], 2.2, 6.0) * 0.3);
      for (let j = 0; j < cols; j++) { const x = lerp(-30, 30, j / NX); pos.push(x, prof[i][0], prof[i][1]); uv.push(x * 0.2, s * 0.2); col.push(c.r, c.g, c.b); } }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < NX; j++) { const a = i * cols + j, b = a + 1, d = a + cols, e = d + 1; idx.push(a, b, d, b, e, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, bgMat); m.receiveShadow = true; root.add(m);
  }

  await breath();

  /* ---------- стол и коврик ---------- */
  {
    const b = new Batch(), cx = 2.05, w = 5.5;
    const top = RGB(w, 0.36, 3.8, 0.12, phone ? 3 : 5); await breath();
    b.add(deskMat, top, mat4(cx, -0.18, 0.35)); await breath();
    b.add(walnut, RGB(w - 0.5, 0.26, 3.3, 0.08), mat4(cx, -0.5, 0.35)); await breath();
    for (const x of [cx - w / 2 + 0.36, cx + w / 2 - 0.36]) for (const z of [-1.18, 1.88]) { b.add(walnut, RGB(0.34, 1.17, 0.34, 0.08), mat4(x, -0.91, z)); await breath(); }
    for (const x of [cx - 0.66, cx + 0.66]) { b.add(walnut, RGB(1.12, 0.28, 0.1, 0.04), mat4(x, -0.52, 2.03)); await breath(); b.add(brass, SPH, mat4(x, -0.52, 2.11, 0, 0, 0, 0.09, 0.09, 0.09)); await breath(); }
    // Тёплый тканый коврик под ноутбуком.
    b.add(plum, RGB(3.96, 0.035, 2.5, 0.015, 2), mat4(LAP.x, 0.02, 0.6)); await breath();
    for (const z of [1.87, -0.67]) { b.add(cream, RGB(3.98, 0.025, 0.045, 0.01, 1), mat4(LAP.x, 0.045, z)); await breath(); }
    b.build(root); await breath();
  }

  await breath();

  /* ---------- кровать с лоскутным одеялом, как на концепте ---------- */
  let bed;
  {
    bed = group(root, BED.x, BED.y, BED.z); const parts = new THREE.Group(); bed.scale.setScalar(BED.k);
    for (const s of [-1, 1]) for (const k of [-1, 1]) {
      const h = k > 0 ? 1.574 : 3.37, x = 2.081 * s, z = k > 0 ? 2.26 : -1.187;
      cyl(parts, walnut, x, h / 2, z, 0.135, h); await breath(); ball(parts, oak, x, h, z, 0.209); await breath();
      for (const y of [0.297, h - 0.241]) { ring(parts, brass, x, y, z, 0.147, 0.027, true); await breath(); }
    }
    box(parts, oak, 0, 0.651, 0.53, 4.285, 0.494, 3.682, 0.16); await breath(); box(parts, cream, 0, 1.041, 0.555, 4.038, 0.291, 3.73, 0.144); await breath();
    box(parts, walnut, 0, 1.943, -1.181, 4.165, 1.997, 0.181); await breath(); box(parts, oak, 0, 2.965, -1.181, 4.282, 0.205, 0.292, 0.097); await breath();
    box(parts, sky, 0, 2.214, -0.905, 3.864, 1.885, 0.365, 0.181); await breath();
    // Сетка лоскутов огибает край матраса.
    const path = new THREE.CatmullRomCurve3([V(0, 1.921, 1.427), V(0, 1.844, 1.765), V(0, 1.681, 2.306), V(0, 1.488, 2.557), V(0, 1.094, 2.645), V(0, 0.515, 2.632)]);
    const point = (a, b, lift = 0) => { const x = (a - 3) * 0.666, t = b / 4, p = path.getPointAt(t), d = path.getTangentAt(t), l = lift + 0.065 * Math.cos(x * 5 + t * 2) + 0.089 * Math.sin(PI * (a % 1)) * Math.sin(PI * (b % 1)); return V(x, p.y + d.z * l - 0.08 * x * x * (1 - t), p.z - d.y * l + 0.065 * Math.cos(x * 6)); };
    const chain = (a, b, u, w, n = 20) => Array.from({ length: n + 1 }, (_, i) => point(a + u * i / n, b + w * i / n, 0.012).toArray());
    const b = new Batch(), colors = ['#ac3356', '#ffcb54', '#31528f', '#e95442', '#36aeaa', '#7baee7', '#fff5d5', '#753e66'], rows = [[2, 6, 3, 1, 7, 5], [1, 4, 7, 5, 3, 2], [3, 5, 1, 4, 6, 7], [7, 6, 2, 3, 5, 1]];
    const N = phone ? 9 : 14, seams = new THREE.Group(); let long = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
      const g = new THREE.PlaneGeometry(1, 1, N, N); for (let k = 0; k < (N + 1) ** 2; k++) g.attributes.position.setXYZ(k, ...point(i + k % (N + 1) / N, j + Math.floor(k / (N + 1)) / N).toArray());
      g.computeVertexNormals(); b.add(quiltMat, g, null, colors[rows[j][i]]);
      long += sew(seams, ivory, [...chain(i + 0.067, j + 0.064, 0.864, 0), ...chain(i + 0.931, j + 0.064, 0, 0.869), ...chain(i + 0.931, j + 0.933, -0.864, 0), ...chain(i + 0.067, j + 0.933, 0, -0.869)], 0.008, 0.078, true).count;
      await breath();
    }
    // Все стежки одеяла рисуются одной сеткой.
    const thread = new THREE.InstancedMesh(seams.children[0].geometry, ivory, long), m = new THREE.Matrix4(); let at = 0;
    for (const o of seams.children) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); thread.setMatrixAt(at++, m); } bed.add(thread);
    await breath();
    cord(parts, cream, chain(0, 0, 6, 0, 42), 0.103); await breath(); cord(parts, berry, chain(0, 4, 6, 0, 42), 0.055); await breath(); for (const i of [0, 6]) { cord(parts, berry, chain(i, 0, 0, 4, 24), 0.057); await breath(); }
    parts.updateMatrixWorld(true); const partsMesh = []; parts.traverse((o) => { if (o.isMesh) partsMesh.push(o); }); for (const o of partsMesh) { b.add(o.material, o.geometry, o.matrixWorld); await breath(); }
    b.build(bed); await breath();
    sew(bed, cream, [[-1.73, 1.469, -0.719], [-1.73, 2.961, -0.719], [1.73, 2.961, -0.719], [1.73, 1.469, -0.719]], 0.018, 0.126, true); await breath();
  }

  await breath();

  /* ---------- луна, звёзды и слово Night на стене ---------- */
  {
    // Полумесяц: внешняя дуга и вогнутый край одной линией.
    const arc = [], R = 0.84; for (let i = 0; i <= 46; i++) { const a = PI * (0.364 + 1.272 * i / 46); arc.push([R * Math.cos(a), R * Math.sin(a)]); }
    for (let i = 1; i < 40; i++) { const a = PI * i / 40; arc.push([R * (0.414 - 0.779 * Math.sin(a)), -R * 0.91 * Math.cos(a)]); }
    const moon = group(root, 1.95, 5.2, -4.56); moon.rotation.z = -0.242; await breath(); cut(moon, butter, arc, 0.12, 0.038); await breath();
    sew(moon, ivory, arc.map(([x, y]) => [x, y, 0.162]), 0.013, 0.105, true, 0.054).castShadow = false; await breath();
    const thread = mat('#353377', 0.85);
    const letters = (lang === 'ru'
      ? ruFelt(root, 'Night', cream, -1.72, 5.1, -4.44, 4.7, 1.62, thread)
      : word(root, 'Night', cream, -1.72, 5.1, -4.44, 4.7, 1.62, thread));
    letters.traverse((o) => { if (o.isInstancedMesh) o.castShadow = false; else if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const starBatch = new Batch();
    const star = (x, y, z, rad, rot) => {
      const pts = Array.from({ length: 10 }, (_, i) => { const a = i * PI / 5, q = rad * (i % 2 ? 0.469 : 1); return [q * Math.sin(a), q * Math.cos(a)]; });
      const shape = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
      starBatch.add(butter, EXTR(shape, 0.05, 0.022, phone ? 1 : 2), mat4(x, y, z, 0, 0, rot, 1, 1, 1));
      if (rad > 0.21) { const gg = new THREE.Group(); gg.position.set(x, y, z); gg.rotation.z = rot; root.add(gg); sew(gg, ivory, pts.map(([a, b]) => [a * 0.72, b * 0.72, 0.082]), 0.012, 0.085, true); }
    };
    star(-4.55, 5.2, -4.42, 0.27, -0.2); await breath(); star(-3.35, 4.3, -4.42, 0.16, 0.4); await breath(); star(-0.2, 6.18, -4.42, 0.2, 0.1); await breath();
    star(0.72, 4.3, -4.42, 0.17, -0.5); await breath(); star(3.2, 6.0, -4.42, 0.25, 0.3); await breath(); star(3.45, 4.95, -4.42, 0.15, 0.7); await breath();
    star(2.45, 4.0, -4.42, 0.18, -0.25); await breath(); star(-2.0, 6.2, -4.42, 0.14, 0.5); await breath();
    starBatch.build(root, false, false); await breath();
  }

  await breath();

  /* ---------- деревянный игрушечный ноутбук ---------- */
  const laptop = new THREE.Group(); laptop.position.set(LAP.x, 0, LAP.z); laptop.scale.setScalar(LAP.k); root.add(laptop);
  const base = group(laptop, 0, 0, 0);
  const deck = group(base, 0, 0.27, 0.62); deck.rotation.x = 0.26;
  const lid = group(base, 0, 0.74, -0.8); lid.rotation.x = LAP.rx;
  const screen = group(lid, 0, 2.1, 0);
  {
    const bb = new Batch();
    bb.add(maple, RGB(5.7, 0.2, 2.7, 0.1, phone ? 3 : 5), mat4(0, 0, 0)); await breath();
    const cols = [keycap, rust, moss, walnut], keyCols = [0, 0, 2, 0];
    for (let i = 0; i < 4; i++) {
      const row = i < 3 ? Array(11 - i % 2).fill(0.4) : [0.4, 0.4, 0.4, 1.95, 0.4, 0.4, 0.4];
      let at = -(row.reduce((q, l) => q + l + 0.065, 0) - 0.065) / 2;
      for (let j = 0; j < row.length; j++) {
        const l = row[j]; let mat = keycap, ci = 0;
        if (i === 0 && j === 0) { mat = rust; ci = 1; } else if (i === 2 && j === 10) { mat = moss; ci = 2; }
        bb.add(mat, RGB(l, 0.15, 0.27, 0.055, 1), mat4(at + l / 2, 0.2, -0.72 + i * 0.36)); at += l + 0.065; await breath();
      }
    }
    bb.add(walnut, RGB(1.35, 0.045, 0.42, 0.02, 2), mat4(0, 0.15, 0.98)); await breath();
    bb.build(deck, true, true); await breath();

    const lb = new Batch();
    lb.add(maple, RGB(5.7, 4.1, 0.22, 0.08, phone ? 3 : 5), mat4(0, 0, 0.02)); await breath();
    lb.add(walnut, RGB(5.16, 3.52, 0.12, 0.05, 3), mat4(0, 0.05, 0.125)); await breath();
    lb.add(slate, RGB(5.04, 3.4, 0.1, 0.04, 3), mat4(0, 0.05, 0.165)); await breath();
    lb.add(walnut, CYL(0.05, 0.05, 0.03, 16), mat4(0, 1.93, 0.16, PI / 2, 0, 0)); await breath();
    const hb = new Batch();
    for (const s of [-1, 1]) {
      hb.add(brass, RGB(0.72, 0.2, 0.05, 0.02, 2), mat4(s * 1.75, 0.15, 0.15)); await breath();
      hb.add(brass, CYL(0.062, 0.062, 0.76, 16), mat4(s * 1.75, 0.02, 0.18, 0, 0, PI / 2)); await breath();
      for (const q of [-1, 1]) { hb.add(walnut, CYL(0.03, 0.03, 0.025, 12), mat4(s * 1.75 + q * 0.22, 0.16, 0.18, PI / 2, 0, 0)); await breath(); }
    }
    hb.build(lid, true, true); await breath();
    const rows = [
      [0, [0.65, 0.88, 0.44, 0.57]], [0.32, [0.47, 1.076, 0.44]], [0.64, [0.687, 0.416, 1.09, 0.303]], [0.32, [0.432, 0.754]],
      [0, [0.702, 0.916, 0.572, 0.77, 0.721]], [0.32, [0.843, 0.753, 0.513, 0.66]], [0.64, [0.795, 0.461, 1.463]], [0.32, [0.45, 0.717, 0.682]], [0, [0.51, 0.766, 1.005, 0.47]],
    ], chalk = ['#6fa79b', '#8ba6c4', '#b0707c', '#5a7196', '#c3b48f'];
    for (let i = 0; i < rows.length; i++) {
      const [ind, lens] = rows[i]; let a = -2.12 + ind * 0.8;
      for (let j = 0; j < lens.length; j++) { const l = lens[j] * 0.83; lb.add(codeMat, RGB(l, 0.13, 0.07, 0.03, 1), mat4(a + l / 2, 1.4 - i * 0.345, 0.225), chalk[(i + j) % 5]); a += l + 0.13; await breath(); }
    }
    lb.build(screen, true, true); await breath();
  }

  await breath();

  /* ---------- три жука: тело из утверждённого Night, ножки анимированы ---------- */
  const bugDefs = [
    { color: '#36aeaa', x: 1.42, y: 0.68, a: -0.48 }, { color: '#ffcb54', x: 0.92, y: -0.7, a: 0.86 }, { color: '#e95442', x: -0.95, y: 0.16, a: 0.35 },
  ];
  await breath();
  const legMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide });
  const legGeo = (() => {
    const wire = TUBE([[0, 0, 0], [0.178, 0.094, 0.058], [0.295, 0.19, -0.065]], 0.032, phone ? 5 : 6, phone ? 8 : 10);
    const foot = SPH.clone(); foot.applyMatrix4(mat4(0.295, 0.19, -0.065, 0, 0, 0, 0.059, 0.059, 0.059));
    const cw = new THREE.Color('#dcae62'), cf = new THREE.Color('#3a2118'), arr = [];
    for (const [g, c] of [[wire, cw], [foot, cf]]) { const q = g.index ? g.toNonIndexed() : g; const n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); arr.push(q); }
    return mergeGeometries(arr, false);
  })();
  await breath();
  // Тело жука — одна сетка с цветами вершин и войлочной фактурой, латунь отдельной сеткой, ножки инстансами.
  const bugBodyMat = felt('#ffffff', 0.72); bugBodyMat.vertexColors = true; bugBodyMat.color.set('#ffffff');
  const bugs = [];
  for (const [i, d] of bugDefs.entries()) {
    const g = group(screen, d.x, d.y, SCREEN_Z);
    const b = new Batch(), P = (m, geo, mx, color) => b.add(m, geo, mx, color);
    const sc = (x, y, z, a, bb, c) => mat4(x, y, z, 0, 0, 0, a, bb, c);
    // Брюшко, головка и крылья.
    P(bugBodyMat, SPH, sc(0, -0.079, 0.081, 0.404, 0.489, 0.151), '#a26846');
    P(bugBodyMat, SPH, sc(0, 0.36, 0.124, 0.314, 0.271, 0.19), '#5a3328');
    for (const s of [-1, 1]) {
      const wm = mat4(s * 0.205, -0.118, 0.156, 0, 0, s * 0.107, 0.184, 0.407, 0.139);
      P(bugBodyMat, SPH, wm, d.color);
      // Латунные заклёпки и тёмные насечки на крыле.
      for (const y of [-0.143, 0.135]) {
        const riv = mat4(0, y, 0.131, PI / 2, 0, 0); P(brass, CYL(0.077, 0.077, 0.041, phone ? 12 : 18), new THREE.Matrix4().multiplyMatrices(wm, riv));
        for (const q of [-1, 1]) P(bugBodyMat, CYL(0.011, 0.011, 0.008, 6), new THREE.Matrix4().multiplyMatrices(wm, mat4(q * 0.026, y, 0.155, PI / 2, 0, 0)), '#201722');
      }
      P(brass, TUBE([[s * 0.097, 0.464, 0.146], [s * 0.199, 0.67, 0.168], [s * 0.309, 0.724, 0.153]], 0.022, phone ? 5 : 6, phone ? 8 : 10));
      P(bugBodyMat, SPH, sc(s * 0.309, 0.724, 0.153, 0.059, 0.059, 0.059), '#efcaa0');
      P(bugBodyMat, CYL(0.097, 0.097, 0.055, phone ? 14 : 20), mat4(s * 0.122, 0.418, 0.308, PI / 2, 0, 0), '#ffebc4');
      P(bugBodyMat, CYL(0.057, 0.057, 0.034, phone ? 12 : 16), mat4(s * 0.113, 0.43, 0.344, PI / 2, 0, 0), '#201722');
      P(bugBodyMat, CYL(0.016, 0.016, 0.008, 8), mat4(s * 0.113 - 0.014, 0.451, 0.364, PI / 2, 0, 0), '#ffebc4');
    }
    b.build(g, false, false); await breath();
    const legs = new THREE.InstancedMesh(legGeo, legMat, 6); legs.castShadow = false; legs.receiveShadow = false; legs.frustumCulled = false; g.add(legs);
    g.scale.setScalar(BUG_SCALE); g.rotation.z = d.a;
    bugs.push({
      i, group: g, legs, mode: 'walk', timer: 0.5 + i * 0.7, walkLimit: 2.2 + i * 0.5, phase: i * 2.1, amp: new Spring(1, 0.25, 1), flash: 0,
      pos: new SpringV3(V(d.x, d.y, SCREEN_Z), 1.0, 0.94), rot: new Spring(d.a, 0.65, 1), sc: new Spring(BUG_SCALE, 0.45, 1), target: V(d.x, d.y, SCREEN_Z),
      edgeX: 1, home: V(d.x, d.y), frozen: 0, init: { x: d.x, y: d.y, a: d.a },
      // Для полёта в банку.
      cT: 0, cDur: 1.1, cStart: V(), cVel: V(), cEnd: V(), cScale0: V(), cs: V(), cq0: new THREE.Quaternion(), cqEnd: new THREE.Quaternion(), cDelta: new THREE.Quaternion(),
      // Жизнь в банке: плавные покачивания/наклоны/повороты на пружинах, без пересечений со стеклом и соседями.
      jpos: new SpringV3(V(SLOT_X[i], SLOT_Y[i], SLOT_Z[i]), 0.9, 1), jrot: new Spring(SLOT_A[i], 0.85, 1), jyaw: new Spring(0, 0.9, 1), jarT: 0, jarA: i * 0.9, jarSlot: V(SLOT_X[i], SLOT_Y[i], SLOT_Z[i]),
    });
    await breath();
  }
  const lmat4 = new THREE.Matrix4(), lquat = new THREE.Quaternion(), lpos = new THREE.Vector3(), lscale = new THREE.Vector3();

  await breath();

  /* ---------- стеклянная банка на столе ---------- */
  const jar = new THREE.Group(); jar.position.set(JAR.x, JAR.y, JAR.z); jar.scale.setScalar(JAR.s); root.add(jar);
  {
    const pts = [[0, 0.03], [0.34, 0.03], [0.43, 0.07], [0.46, 0.17], [0.46, 0.68], [0.42, 0.84], [0.35, 0.94], [0.34, 1.03], [0.375, 1.08], [0.375, 1.11], [0.33, 1.11], [0.31, 1.04], [0.31, 0.95], [0.375, 0.84], [0.415, 0.68], [0.415, 0.18], [0.39, 0.1], [0.33, 0.075], [0, 0.075]].map(([a, b]) => new THREE.Vector2(a, b));
    const wall = new THREE.Mesh(new THREE.LatheGeometry(pts, phone ? 26 : 44), glassMat); wall.renderOrder = 3; wall.castShadow = false; wall.receiveShadow = false; jar.add(wall);
    const lip = new THREE.Mesh(TOR(0.365, 0.034, phone ? 8 : 10, phone ? 24 : 40), glassRim); lip.rotation.x = PI / 2; lip.position.y = 1.1; lip.renderOrder = 4; jar.add(lip);
    const jb = new Batch();
    jb.add(cream, TOR(0.345, 0.028, phone ? 6 : 8, phone ? 20 : 32), mat4(0, 0.895, 0, PI / 2, 0, 0));
    jb.add(cream, TOR(0.335, 0.026, phone ? 6 : 8, phone ? 20 : 32), mat4(0, 0.845, 0, PI / 2, 0, 0));
    jb.build(jar, true, true);
    shade(root, JAR.x, JAR.z, 1.6, 1.46, 0.45);
  }
  await breath();
  // Крышка лежит плашмя перед банкой справа: сбоку на столе ей и увеличенной банке вместе не хватает места.
  const jarLid = new THREE.Group(); jarLid.position.set(LID_AT.x, 0, LID_AT.z); root.add(jarLid);
  {
    const lb = new Batch();
    lb.add(walnut, CYL(0.26 * JAR_S, 0.26 * JAR_S, 0.13 * JAR_S, phone ? 32 : 48), mat4(0, 0.066 * JAR_S, 0));
    lb.build(jarLid, true, true);
  }

  await breath();

  /* ---------- настольная лампа за банкой: до ноутбука не достаёт ---------- */
  const lamp = new THREE.Group(); lamp.position.set(LAMP.x, LAMP.y, LAMP.z); root.add(lamp);
  const lampSwingX = new Soft(0, 0.55, 0.3), lampSwingZ = new Soft(0, 0.55, 0.3), lampLevel = new Spring(0, 3.0, 1), shadeMat = butter.clone();
  const lampLight = new THREE.SpotLight('#ffd08a', 0, 0, 1.1, 0.95, 1.35); lampLight.position.set(0, 1.95, 0); lampLight.target.position.set(-1.1, 0, 1.1); lamp.add(lampLight, lampLight.target);
  const lampGlow = new THREE.PointLight('#ffc17a', 0, 8.5, 1.4); lampGlow.position.set(0, 2.0, 0.75); lamp.add(lampGlow);
  {
    const b = new Batch();
    b.add(walnut, CYL(0.36, 0.41, 0.12, phone ? 20 : 32), mat4(0, 0.06, 0)); b.add(brass, CYL(0.13, 0.17, 0.06, phone ? 16 : 24), mat4(0, 0.14, 0));
    b.add(walnut, SPH, mat4(0, 0.45, 0, 0, 0, 0, 0.2, 0.3, 0.2)); b.add(brass, CYL(0.05, 0.05, 1.7), mat4(0, 0.95, 0));
    b.build(lamp, false, true);
    shadeMat.side = THREE.DoubleSide; shadeMat.emissive.set('#ff9d33');
    const sh = new THREE.Mesh(new THREE.LatheGeometry([[0.5, 0], [0.52, 0.02], [0.31, 0.72], [0.29, 0.72], [0.49, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)), phone ? 28 : 48), shadeMat); sh.position.y = 1.62; sh.receiveShadow = true; lamp.add(sh);
    for (const [y, q] of [[1.63, 0.515], [2.34, 0.305]]) { const rim = new THREE.Mesh(TOR(q, 0.032, phone ? 8 : 10, phone ? 24 : 40), coral); rim.rotation.x = PI / 2; rim.position.y = y; lamp.add(rim); }
    const bulb = new THREE.Mesh(SPH, bulbMat); bulb.position.y = 1.86; bulb.scale.setScalar(0.16); lamp.add(bulb);
  }
  shade(root, LAMP.x, LAMP.z, 1.25, 1.15, 0.4);

  await breath();

  /* ---------- фонарик в левой руке героя ---------- */
  const torch = new THREE.Group(); torch.position.copy(GRIP); torch.scale.setScalar(0.75); root.add(torch);
  const torchLight = new THREE.SpotLight('#ffc27a', 80, 0, 0.52, 0.9, 1.35); torch.add(torchLight); root.add(torchLight.target); torchLight.position.set(0, 0.86, 0); torchLight.castShadow = false;
  {
    const b = new Batch();
    b.add(coral, CYL(0.145, 0.149, 0.955, phone ? 20 : 28), mat4(0, 0.084, 0));
    b.add(brass, CYL(0.164, 0.164, 0.115, phone ? 20 : 28), mat4(0, -0.373, 0));
    b.add(walnut, CYL(0.159, 0.159, 0.254, phone ? 20 : 28), mat4(0, 0.515, 0));
    b.add(brass, CYL(0.284, 0.225, 0.178, phone ? 20 : 28), mat4(0, 0.728, 0));
    b.add(brass, TOR(0.196, 0.022, phone ? 6 : 8, phone ? 20 : 28), mat4(0, 0.13, 0, PI / 2, 0, 0));
    b.build(torch, false, true);
    const lens = new THREE.Mesh(CYL(0.227, 0.227, 0.043, phone ? 18 : 26), lensMat); lens.position.y = 0.839; torch.add(lens);
  }
  // Дымка луча: конус с мягкими краями, длиной до точки, куда светит фонарик.
  const beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide, uniforms: { uK: { value: 0.5 } }, vertexShader: 'varying vec3 vN, vP; varying float vY; void main() { vY = position.y; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float uK; varying vec3 vN, vP; varying float vY; void main() { float f = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(1., .82, .48, uK * f * f * (1. - vY * vY) * smoothstep(0., .04, vY)); }' });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.2, 1, phone ? 28 : 48, 1, true).translate(0, 0.5, 0), beamMat); beam.position.y = 0.86; beam.renderOrder = 2; torch.add(beam);

  await breath();

  /* ---------- состояние ---------- */
  let cam = null; // кадр поля снимается в swap(true), когда мир забирает героя
  let mode = 'board', path = null, pt = 0, joint = -1, done = null, T = 0, visits = 0, clock = 0, veil = 0;
  let warming = false, hum = [], bugT = 0;
  const veilMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uC: { value: new THREE.Vector3(0.065, 0.085, 0.2) }, uK: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy * 2., 0., 1.); }', fragmentShader: 'uniform vec3 uC; uniform float uK; void main() { gl_FragColor = vec4(uC, uK); }' });
  const veils = [scene, stage.scene].map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), veilMat); m.frustumCulled = false; m.renderOrder = 999; m.visible = false; s.add(m); return m; });
  let savedParent, savedP, savedQ, savedS, savedBodyY = 0, savedStand = true, heroCast = [];
  let caught = 0, lampUnlocked = false, events = [], resetFlag = false;
  // Сон и пробуждение.
  let sleepT = 0, blinkT = 2.6, wakeT = 0, autoT = 0, idlePtr = 0, autoOn = false, hasPtr = false, ptrX = 0, ptrY = 0;
  const autoBlend = new Spring(0, 2.2, 1);
  // Фонарик.
  const aim = new SpringV3(V(0, 0, 0), 0.34, 1.02), ndcObj = { x: 0, y: 0 }, ptrTarget = V(0, 0, 0);
  const grip = new SpringV3(GRIP.clone(), 0.8, 0.95), gripGoal = GRIP.clone(), handR = new SpringV3(GRIP.clone(), 0.24, 0.98);
  const paw = V(), TAP = 1.2; let tapT = 0;
  const ray = new THREE.Raycaster(), screenPlane = new THREE.Plane(), planeP = V(), planeN = V(), scrQ = new THREE.Quaternion(), jarQ = new THREE.Quaternion(), cJarQ = new THREE.Quaternion(), cTilt = new THREE.Quaternion(), cHover = V();
  const dir = V(), gripW = V(GRIP.x, GRIP.y, GRIP.z), screenCenter = V(), deckTarget = V();
  // Фонарик и лапа не входят в героя, одеяло и кровать: запас по расстоянию до препятствий.
  const SAFE = 0.045, TORCH_S = 0.75, PAW_R = 0.265;
  const TORCH_BODY = [[-0.30, 0.125], [-0.13, 0.12], [0.03, 0.115], [0.19, 0.115], [0.35, 0.12], [0.47, 0.17], [0.55, 0.205], [0.62, 0.215]];
  const HEAD_C = V(0, 0.7, 0), HEAD_R = V(0.965, 0.85, 0.915);
  const headInv = new THREE.Matrix4(), headP = V(), clP = V(), clD = V(), clQ = new THREE.Quaternion();
  const ct = V(), safeTarget = V(), anchorT = V(), pawWorld = V(), handQ = new THREE.Quaternion(), handQ2 = new THREE.Quaternion();
  const bedTop = (z) => -0.62 + 0.56 * ss(z, 0.82, 0.98);
  function sdHead(p) {
    headP.copy(p).applyMatrix4(headInv);
    const dx = (headP.x - HEAD_C.x) / HEAD_R.x, dy = (headP.y - HEAD_C.y) / HEAD_R.y, dz = (headP.z - HEAD_C.z) / HEAD_R.z;
    return (Math.sqrt(dx * dx + dy * dy + dz * dz) - 1) * Math.min(HEAD_R.x, HEAD_R.y, HEAD_R.z);
  }
  function sdCyl(p) {
    const rx = hero.root.position.x, ry = hero.root.position.y, rz = hero.root.position.z;
    const rad = Math.hypot(p.x - rx, p.z - rz) - 0.685, dy = Math.max(ry - 0.055 - p.y, p.y - (ry + 0.87), 0);
    return dy > 0 ? Math.hypot(Math.max(rad, 0), dy) : rad;
  }
  function sdBed(p) {
    const x0 = -4.10, x1 = -0.79, z0 = -1.01, z1 = 2.07, top = bedTop(p.z);
    const dx = Math.abs(p.x - (x0 + x1) * 0.5) - (x1 - x0) * 0.5, dz = Math.abs(p.z - (z0 + z1) * 0.5) - (z1 - z0) * 0.5;
    const hd = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0), v = p.y - top;
    return hd <= 0 ? v : v <= 0 ? hd : Math.hypot(hd, v);
  }
  // Минимальный зазор между корпусом фонарика/лапой и препятствиями для данной точки прицела.
  function clearance(g, target) {
    clD.copy(target).sub(g); const len = clD.length(); if (len < 1e-5) return -9; clD.divideScalar(len);
    clQ.setFromUnitVectors(Y_AXIS, clD);
    let mn = 1e9;
    for (const [s, r] of TORCH_BODY) {
      clP.copy(g).addScaledVector(clD, s);
      mn = Math.min(mn, sdHead(clP) - r, sdCyl(clP) - r, sdBed(clP) - r);
    }
    clP.copy(HOLD).multiplyScalar(TORCH_S).applyQuaternion(clQ).add(g);
    return Math.min(mn, sdHead(clP) - PAW_R, sdCyl(clP) - PAW_R, sdBed(clP) - PAW_R);
  }
  // Сдвигает саму точку прицела к ближайшему безопасному месту по пути от экрана, чтобы луч, дымка и корпус шли вместе.
  function clampTarget(want, out) {
    const g = grip.value;
    headInv.copy(hero.head.matrixWorld).invert();
    if (clearance(g, want) >= SAFE) return out.copy(want);
    // Центр экрана всегда свободен; если герой качнулся вперёд, берём прежнюю безопасную цель или правый верх.
    screen.localToWorld(anchorT.set(0, 0, SCREEN_Z));
    if (clearance(g, anchorT) < SAFE) {
      ct.copy(aim.value);
      if (clearance(g, ct) >= SAFE) anchorT.copy(ct);
      else {
        anchorT.set(4.9, 4.9, want.z);
        if (clearance(g, anchorT) < SAFE) anchorT.copy(ct);
      }
    }
    // Ищем границу безопасной области вдоль луча от центра к курсору: цель плавно упирается в препятствие.
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) * 0.5; ct.lerpVectors(anchorT, want, m); if (clearance(g, ct) >= SAFE) lo = m; else hi = m; }
    return out.lerpVectors(anchorT, want, lo);
  }
  // Реакции.
  const lapRock = new Soft(0, 0.7, 0.26), lapJig = new Soft(0, 0.5, 0.3), jarRockX = new Soft(0, 0.6, 0.28), jarRockZ = new Soft(0, 0.6, 0.28);
  const tmpP = V(), tmpV = V(), tmpS = V(), tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion(), tmpE = new THREE.Euler(), spinQ = new THREE.Quaternion(), deltaQ = new THREE.Quaternion();
  const legM = new THREE.Matrix4(), legQ = new THREE.Quaternion(), legP = new THREE.Vector3(), legS = new THREE.Vector3();
  const camOut = { p: new Array(7).fill(0), v: new Array(7).fill(0), a: new Array(7).fill(0) };
  const view = { at: [0, 0, 0], to: [0, 0, 0], fov: 38 };
  const CATCH_OFF = [];

  /* ---------- камера и стык ---------- */
  // Путь камеры целиком лежит в координатах поля. Мир построен вокруг своего нуля, поэтому внутри из пути вычитается SHIFT:
  // камера влетает в экран ноутбука на острове Night и вылетает из экрана большого ноутбука.
  const JOINT = [-8.9, 1.5, -2.5, -9.43, 0.71, -4.64, 36], INSIDE = [1.85, 2.77, 1.45], SHIFT = JOINT.map((x, i) => i < 6 ? JOINT[i % 3] - INSIDE[i % 3] : 0);
  const onBoard = (v) => flat(v).map((x, i) => x + SHIFT[i]);
  const wide = () => stage.camera.aspect > 0.95 && !phone;
  const finalView = () => frameView(stage.camera.aspect, phone);
  const settle = (ok) => { const d = done; done = null; d?.(ok); };
  function resetInside() {
    caught = 0; lampUnlocked = false; events = []; clock = 0; T = 0; sleepT = 0; blinkT = 2.4; wakeT = 0;
    idlePtr = 0; autoOn = false; autoBlend.set(0); autoT = 0; hasPtr = false; lapRock.set(0); lapJig.set(0); jarRockX.set(0); jarRockZ.set(0); tapT = 0; bugT = 0;
    lampLevel.set(0); lampSwingX.set(0); lampSwingZ.set(0); jar.rotation.set(0, 0, 0); base.rotation.set(0, 0, 0); lid.rotation.x = LAP.rx;
    for (const b of bugs) {
      screen.add(b.group); b.group.scale.setScalar(BUG_SCALE); b.group.rotation.set(0, 0, b.init.a); b.group.position.set(b.init.x, b.init.y, SCREEN_Z);
      b.mode = 'walk'; b.timer = 0.45 + b.i * 0.55; b.walkLimit = 2.2 + b.i * 0.6; b.phase = b.i * 2.1; b.amp.set(1); b.flash = 0;
      b.pos.set(V(b.init.x, b.init.y, SCREEN_Z)); b.rot.set(b.init.a); b.sc.set(BUG_SCALE); b.target.set(b.init.x, b.init.y, SCREEN_Z);
      b.jarSlot.set(SLOT_X[b.i], SLOT_Y[b.i], SLOT_Z[b.i]); b.jpos.set(b.jarSlot.clone()); b.jrot.set(SLOT_A[b.i]); b.jyaw.set(0); b.jarT = 0; b.jarA = b.i * 0.9;
      for (let k = 0; k < 6; k++) { b.legs.setMatrixAt(k, lmat4.identity()); } b.legs.instanceMatrix.needsUpdate = true;
    }
    root.updateMatrixWorld(true);
    // Стартовые цели жуков внутри экрана.
    for (const b of bugs) chooseWander(b, true);
    // Фонарик сначала светит в центр экрана, потом сам начинает бродить.
    aim.set(screen.localToWorld(tmpV.set(0.15, -0.05, SCREEN_Z)));
    grip.set(GRIP.clone()); handR.set(pawAt(0));
    torch.rotation.set(0, 0, 0); torch.position.copy(GRIP); torch.updateMatrixWorld(true); hero.arms.left.hand.quaternion.copy(HOLD_Q);
  }
  function swap(inside) {
    if (inside === api.active) return; api.active = inside;
    if (inside) {
      savedParent = hero.root.parent; savedP = hero.root.position.clone(); savedQ = hero.root.quaternion.clone(); savedS = hero.root.scale.clone(); savedBodyY = hero.body.position.y; savedStand = hero.stand.visible;
      heroCast = []; hero.root.traverse((o) => { if (o.isMesh) heroCast.push([o, o.castShadow]); });
      if (!cam) cam = still(flat(stage.view('board')));
      root.add(hero.root); hero.root.position.set(HERO.x, HERO.y, HERO.z); hero.root.quaternion.identity(); hero.root.scale.setScalar(HERO.s);
      hero.stand.visible = false; hero.body.position.y = 0; hero.arms.left.reach = 1.12; for (const [o] of heroCast) o.castShadow = false; hero.still(); hero.arms.grow.set(0); hero.look(0.28, 0.1, 0); hero.lids.set(SQUINT); hero.finish(); hero.update(0);
      resetInside(); eventsFor(false); resetFlag = true;
    } else {
      resetFlag = false; events = []; hero.arms.grow.set(0); hero.arms.left.reach = 1; hero.arms.left.hand.quaternion.identity(); hero.squash(0); hero.lids.set(1); hero.still();
      (savedParent ?? stage.scene).add(hero.root); hero.root.position.copy(savedP); hero.root.quaternion.copy(savedQ); hero.root.scale.copy(savedS);
      hero.body.position.y = savedBodyY; hero.stand.visible = savedStand; for (const [o, c] of heroCast) o.castShadow = c; hero.look(0, 0, 0); hero.finish(); hero.update(0);
    }
    for (const l of hum.splice(0)) l.stop(0.4); if (inside && !warming) hum = [sfx.loop('R26', { gain: 0.15 })];
  }
  function eventsFor(quick) {
    events = [[0.28 * (quick ? 0.8 : 1), () => hero.arms.show(0.7)]]; clock = 0;
  }
  const go = (keys, jt) => { path = new Path({ p: [...cam.p], v: [...cam.v], a: [...cam.a] }, keys); pt = 0; joint = jt; return new Promise((r) => { done = r; }); };
  const boardHero = () => hero.root.parent === root ? { p: savedP } : { p: hero.root.position };
  function enter({ from } = {}) {
    if (!cam) cam = still(flat(stage.view('board')));
    if (mode === 'in' || mode === 'enter') return Promise.resolve(mode === 'in'); settle(false);
    if (mode === 'board') Object.assign(cam, still(flat(from ?? stage.view('board'))));
    const fresh = mode === 'board', quick = visits > 0, f = onBoard(finalView()); mode = 'enter';
    if (api.active) { events = [[0.2, () => hero.arms.show(0.6)]]; return go([{ t: 1.15, p: f }], -1); }
    const h = boardHero().p, k = quick || !fresh ? 0.74 : phone ? 1.04 : 1, s = hero.root.scale.x; visits++;
    hero.look(0.34, 0.5, 0.8);
    if (!fresh && cam.p[2] < h.z + 11) return go(diveLowKeys(h, JOINT, f), 1.25);
    return go(diveKeys(h, s, k, JOINT, f), DIVE * k);
  }
  function exit({ to } = {}) {
    if (mode === 'board' || mode === 'exit') return Promise.resolve(mode === 'board'); settle(false);
    const q = mode === 'enter' ? 1.28 : 1; mode = 'exit'; events = []; const b = flat(to ?? stage.view('board'));
    if (!api.active) { return go([{ t: 1.15, p: b }], -1); }
    events = []; // При выходе руки прячутся.
    return go(riseKeys(cam.p, boardHero().p, q, JOINT, b), RISE * q);
  }
  const arrive = () => { path = null; const ok = mode === 'enter' ? 'in' : 'board'; mode = ok; if (ok === 'board') { hero.look(0, 0, 0.5); } settle(true); };
  function move(dt) {
    if (path) {
      const before = pt; pt = Math.min(path.end, pt + dt); path.at(pt, camOut); for (let i = 0; i < 7; i++) { cam.p[i] = camOut.p[i]; cam.v[i] = camOut.v[i]; cam.a[i] = camOut.a[i]; }
      if (joint >= 0 && before < joint - 0.52 && pt >= joint - 0.52) sfx.play('R03');
      if (joint >= 0 && before < joint && pt >= joint) swap(mode === 'enter');
      veil = joint < 0 ? 0 : pt < joint ? ss(pt, joint - 0.16, joint - 0.012) : 1 - ss(pt, joint + 0.012, joint + 0.2);
      if (pt >= path.end) { const e = path.K.at(-1).p; Object.assign(cam, still(e)); arrive(); }
    } else if (veil) veil = 0;
    veilMat.uniforms.uK.value = veil; for (const v of veils) v.visible = veil > 0.001;
  }

  /* ---------- поведение жуков ---------- */
  const bugPan = (b) => clamp(b.pos.value.x * 0.18, -0.35, 0.35);
  function pathRoom(b, x, y) {
    let room = 9;
    for (const o of bugs) if (o !== b && o.mode !== 'catch' && o.mode !== 'jar') for (let i = 1; i <= 4; i++) {
      const px = lerp(b.pos.value.x, x, i / 4), py = lerp(b.pos.value.y, y, i / 4);
      room = Math.min(room, Math.hypot(px - o.pos.value.x, py - o.pos.value.y), Math.hypot(px - o.target.x, py - o.target.y));
    }
    return room;
  }
  // Идёт прямо на соседа и уже близко.
  function bumps(b) {
    for (const o of bugs) if (o !== b && o.mode !== 'catch' && o.mode !== 'jar') {
      const dx = o.pos.value.x - b.pos.value.x, dy = o.pos.value.y - b.pos.value.y;
      if (dx * dx + dy * dy < 1.1 && dx * (b.target.x - b.pos.value.x) + dy * (b.target.y - b.pos.value.y) > 0) return true;
    }
    return false;
  }
  function chooseWander(b, initial) {
    // Из 16 случайных точек берётся та, путь к которой дальше всего от остальных жуков: иначе они сбиваются в ком.
    let tx = b.pos.value.x, ty = b.pos.value.y, best = -1;
    for (let k = 0; k < 16 && best < 1.3; k++) {
      const x = (rnd() * 2 - 1) * BUG_X, y = (rnd() * 2 - 1) * BUG_Y; if (!initial && Math.hypot(x - b.pos.value.x, y - b.pos.value.y) < 0.75) continue;
      const room = pathRoom(b, x, y); if (room > best) { best = room; tx = x; ty = y; }
    }
    b.target.set(tx, ty, SCREEN_Z); b.pos.to(b.target, (initial ? 1.5 : 1.15) + rnd() * 0.75); b.walkLimit = 1.9 + rnd() * 1.5; b.timer = 0; b.mode = 'walk'; b.rot.time = 0.55;
  }
  function startHide(b) {
    const x = b.pos.value.x, y = b.pos.value.y, dx = EDGE_X - Math.abs(x), dy = EDGE_Y - Math.abs(y), gx = V();
    if (dx < dy) { gx.set(Math.sign(x || 1) * EDGE_X, clamp(y, -1.15, 1.15), 0.02); b.edgeX = Math.sign(x || 1); }
    else { gx.set(clamp(x, -1.9, 1.9), Math.sign(y || 1) * EDGE_Y, 0.02); b.edgeX = 0; }
    b.target.copy(gx); b.pos.to(gx, 0.5); b.sc.to(0.15, 0.38); b.mode = 'hide'; b.timer = 0; b.amp.to(0.15, 0.25); b.flash = 0;
    sfx.play('R12', { gain: 0.28, rate: 1.15, pan: bugPan(b) });
  }
  function startEmerge(b) {
    const x = b.pos.value.x, y = b.pos.value.y; let gx, gy;
    if (b.edgeX !== 0) { gx = b.edgeX * (EDGE_X - 0.62); gy = clamp(y, -BUG_Y + 0.1, BUG_Y - 0.1); }
    else { gx = clamp(x, -BUG_X + 0.1, BUG_X - 0.1); gy = Math.sign(y || 1) * (EDGE_Y - 0.5); }
    b.target.set(gx, gy, SCREEN_Z); b.pos.to(b.target, 0.7); b.sc.to(BUG_SCALE, 0.55); b.mode = 'emerge'; b.timer = 0; b.amp.to(0.55, 0.35);
    sfx.play('R12', { gain: 0.26, rate: 1.1, pan: bugPan(b) });
  }
  function startCatch(b) {
    if (b.mode === 'catch' || b.mode === 'jar') return false;
    root.updateMatrixWorld(true); screen.updateMatrixWorld(true); b.group.updateMatrixWorld(true);
    b.group.matrixWorld.decompose(b.cStart, b.cq0, b.cScale0);
    screen.getWorldQuaternion(scrQ); const sws = screen.getWorldScale(tmpS).x;
    b.cVel.set(b.pos.s[0].v, b.pos.s[1].v, b.pos.s[2].v).applyQuaternion(scrQ).multiplyScalar(sws);
    jar.getWorldQuaternion(jarQ); b.cEnd.set(SLOT_X[b.i], SLOT_Y[b.i], SLOT_Z[b.i]);
    b.cqEnd.copy(jarQ).multiply(SLOT_Q[b.i]); b.cDelta.copy(b.cq0).invert().multiply(b.cqEnd);
    b.cs.setScalar(JAR_BUG); b.cT = 0; b.cFly = 0.62; b.cDrop = b.i === 2 ? 0.30 : 0.28; b.cGlide = b.i === 2 ? 0.24 : 0.18; b.cDesc = b.i === 2 ? 0.10 : 0.26; b.cDur = b.cFly + b.cDrop + b.cGlide + b.cDesc; b.mode = 'catch';
    b.group.removeFromParent(); root.add(b.group); b.group.position.copy(b.cStart); b.group.quaternion.copy(b.cq0); b.group.scale.copy(b.cScale0);
    sfx.play('R33', { gain: clamp(0.45 + b.cVel.length() * 0.09, 0.45, 0.8), rate: 1.12 + b.i * 0.04, pan: bugPan(b) });
    caught++; if (caught >= 3) { lampUnlocked = true; lampLevel.to(1, 2.3); hero.look(0, 0.06, 1.0); wakeT = 0; }
    if (api.oncatch) api.oncatch(caught);
    return true;
  }
  function pokeJar(k) { jarRockZ.kick(k * 0.2); jarRockX.kick(0.12); sfx.play('R32', { gain: clamp(0.35 + Math.abs(k) * 0.2 * 1.4, 0.4, 0.85), rate: 1.0, pan: 0.22 }); for (const b of bugs) if (b.mode === 'jar') { b.jpos.s[0].kick(k * 0.07); b.jpos.s[1].kick(0.16); b.jpos.s[2].kick(k * 0.19); b.jrot.kick(k * 0.7); b.jyaw.kick(k * 0.4); } if (bugs.some((b) => b.mode === 'jar') && bugT <= 0) { bugT = 0.18; sfx.play('R33', { gain: 0.2, rate: 1.16, pan: 0.22 }); } }
  function updateLegs(b, dtt, amp, phase) {
    for (let k = 0; k < 6; k++) {
      const idx = k >> 1, s = k & 1 ? -1 : 1, i = idx - 1, sw = Math.sin(phase + (idx % 2 ? PI : 0)) * 0.24 * amp;
      legP.set(s * 0.235, i * 0.208, 0.059); legQ.setFromEuler(tmpE.set(sw * 0.35 * s, 0, sw)); legS.set(s, 1, 1); legM.compose(legP, legQ, legS); b.legs.setMatrixAt(k, legM);
    }
    b.legs.instanceMatrix.needsUpdate = true;
  }
  function stepBug(b, dt, lit, lightDist) {
    if (b.mode === 'catch') {
      b.cT += dt; const t = b.cT, fly = b.cFly, drop = b.cDrop;
      if (t < fly) {
        const u = clamp(t / fly, 0, 1), u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, s = u * u * (3 - 2 * u);
        const arc = 0.45 * Math.sin(PI * u) ** 2;
        jar.getWorldQuaternion(cJarQ); jar.localToWorld(cHover.set(MOUTH_X[b.i], JAR_HOVER_Y, MOUTH_Z));
        b.group.position.set(b.cStart.x * h00 + b.cVel.x * fly * h10 + cHover.x * h01, b.cStart.y * h00 + b.cVel.y * fly * h10 + cHover.y * h01 + arc, b.cStart.z * h00 + b.cVel.z * fly * h10 + cHover.z * h01 + 1.1 * arc);
        b.group.scale.set(lerp(b.cScale0.x, JAR_BUG, s), lerp(b.cScale0.y, JAR_BUG, s), lerp(b.cScale0.z, JAR_BUG, s));
        cJarQ.multiply(SLOT_Q[b.i]); // цель поворота: вертикально в системе банки
        b.cDelta.copy(b.cq0).invert().multiply(cJarQ);
        spinQ.setFromAxisAngle(X_AXIS, 2 * PI * minJerk(u)); deltaQ.identity().slerp(b.cDelta, s); b.group.quaternion.copy(b.cq0).multiply(spinQ).multiply(deltaQ);
        b.phase += dt * 16; updateLegs(b, dt, 0.5 + 0.5 * Math.sin(PI * u), b.phase);
        return;
      }
      // Через отверстие банки жук падает вертикально, затем внутри переходит в свой слот (над уже сидящими).
      if (b.group.parent !== jar) { b.group.removeFromParent(); jar.add(b.group); }
      const tt = t - fly, d1 = b.cDrop, d2 = b.cGlide, d3 = b.cDesc, hi = b.i === 2;
      let px, py, pz;
      if (tt < d1) {
        const u = minJerk(clamp(tt / d1, 0, 1));
        px = MOUTH_X[b.i]; py = lerp(JAR_HOVER_Y, STAGE_Y[b.i], u); pz = MOUTH_Z;
      } else if (tt < d1 + d2) {
        const u = minJerk(clamp((tt - d1) / d2, 0, 1));
        px = hi ? MOUTH_X[b.i] : lerp(MOUTH_X[b.i], SLOT_X[b.i], u); py = STAGE_Y[b.i]; pz = lerp(MOUTH_Z, SLOT_Z[b.i], u);
      } else {
        const u = minJerk(clamp((tt - d1 - d2) / d3, 0, 1));
        px = SLOT_X[b.i]; py = lerp(STAGE_Y[b.i], SLOT_Y[b.i], u); pz = SLOT_Z[b.i];
      }
      b.group.position.set(px, py, pz);
      b.group.quaternion.copy(SLOT_Q[b.i]); b.group.scale.setScalar(JAR_BUG_L);
      b.phase += dt * 16; updateLegs(b, dt, 0.5 + 0.5 * Math.sin(PI * clamp(tt / (d1 + d2 + d3), 0, 1)), b.phase);
      if (tt >= d1 + d2 + d3) {
        sfx.play('R32', { gain: 0.45, rate: 0.96 + b.i * 0.04, pan: 0.22 });
        b.group.position.set(SLOT_X[b.i], SLOT_Y[b.i], SLOT_Z[b.i]);
        b.jarSlot.set(SLOT_X[b.i], SLOT_Y[b.i], SLOT_Z[b.i]);
        b.jpos.set(b.jarSlot.clone()); b.jpos.to(b.jarSlot, 0.9); b.jrot.set(SLOT_A[b.i]); b.jyaw.set(0); b.mode = 'jar'; b.jarT = 0; b.jarA = b.i * 0.9; b.phase += 0.4;
        b.amp.set(0.55); b.jpos.s[0].kick(0); b.jpos.s[1].kick(0); b.jpos.s[2].kick(0);
      }
      return;
    }
    if (b.mode === 'jar') {
      b.jarA += dt * (0.95 + b.i * 0.06);
      const ph = b.jarA;
      b.jarSlot.set(SLOT_X[b.i] + 0.004 * Math.sin(ph * 1.1), SLOT_Y[b.i] + 0.010 * Math.sin(ph * 1.7), SLOT_Z[b.i] + 0.007 * Math.cos(ph * 0.9));
      b.jpos.to(b.jarSlot, 0.9); b.jrot.to(SLOT_A[b.i] + 0.17 * Math.sin(ph * 1.3), 0.85); b.jyaw.to(0.11 * Math.sin(ph * 1.0 + 0.22 * b.i), 0.9);
      b.jpos.update(dt); b.jrot.update(dt); b.jyaw.update(dt);
      b.group.position.copy(b.jpos.value);
      cJarQ.setFromAxisAngle(Y_AXIS, SLOT_YAW[b.i] + b.jyaw.x);
      cTilt.setFromAxisAngle(X_AXIS, b.jrot.x);
      deltaQ.setFromAxisAngle(Z_AXIS, SLOT_ROLL[b.i]);
      b.group.quaternion.copy(cJarQ).multiply(deltaQ).multiply(cTilt);
      b.amp.update(dt); b.phase += dt * (1.8 + b.amp.x * 2.2); updateLegs(b, dt, 0.3 + 0.28 * b.amp.x, b.phase);
      return;
    }
    // Экран: прогулка, остановка, замирание от света, побег к рамке.
    if (b.mode === 'walk') {
      if (lit) { b.mode = 'freeze'; b.timer = 0.5 + rnd() * 0.15; b.target.copy(b.pos.value); b.pos.to(b.target, 0.16); b.amp.to(0.18, 0.15); b.flash = 1; sfx.play('R29', { gain: 0.18, rate: 1.2, pan: bugPan(b) }); }
      else {
        b.timer += dt; const dx = b.target.x - b.pos.value.x, dy = b.target.y - b.pos.value.y;
        if (b.timer > 0.4 && bumps(b)) chooseWander(b);
        else if (b.timer > b.walkLimit || Math.hypot(dx, dy) < 0.09) { b.mode = 'stop'; b.timer = 0.45 + rnd() * 0.85; b.target.copy(b.pos.value); b.pos.to(b.target, 0.42); b.amp.to(0, 0.3); b.flash = 0; }
      }
    } else if (b.mode === 'stop') {
      if (lit) { b.mode = 'freeze'; b.timer = 0.5 + rnd() * 0.15; b.pos.to(b.target, 0.16); b.amp.to(0.18, 0.15); b.flash = 1; sfx.play('R29', { gain: 0.18, rate: 1.2, pan: bugPan(b) }); }
      else if ((b.timer -= dt) <= 0) chooseWander(b);
    } else if (b.mode === 'freeze') {
      b.timer -= dt; if (b.timer <= 0) { if (lit || lightDist < 1.25) startHide(b); else { b.mode = 'stop'; b.timer = 0.25 + rnd() * 0.3; b.amp.to(0, 0.3); chooseWander(b); } }
    } else if (b.mode === 'hide') {
      b.timer += dt;
      if (b.timer > 0.5 && lightDist > 1.45 && !lit) startEmerge(b);
    } else if (b.mode === 'emerge') {
      b.timer += dt;
      if (lit) { b.mode = 'freeze'; b.timer = 0.45 + rnd() * 0.15; b.pos.to(b.pos.value, 0.16); b.amp.to(0.18, 0.15); b.flash = 1; sfx.play('R29', { gain: 0.18, rate: 1.2, pan: bugPan(b) }); }
      else if (b.timer > 0.55 && Math.hypot(b.target.x - b.pos.value.x, b.target.y - b.pos.value.y) < 0.2) chooseWander(b);
    }
    b.pos.update(dt); b.rot.update(dt); b.sc.update(dt); b.amp.update(dt);
    const vx = b.pos.s[0].v, vy = b.pos.s[1].v, sp = Math.hypot(vx, vy);
    if ((b.mode === 'walk' || b.mode === 'emerge') && sp > 0.05) { const want = Math.atan2(-vx, vy); let d = want - b.rot.x; d = Math.atan2(Math.sin(d), Math.cos(d)); b.rot.to(b.rot.x + d, 0.42); }
    const dph = dt * (b.mode === 'walk' || b.mode === 'emerge' ? 2.2 + sp * 4.6 : 0.0) * clamp(0.35 + b.amp.x, 0, 1.2), ph0 = b.phase; b.phase += dph;
    if ((b.mode === 'walk' || b.mode === 'emerge') && sp > 0.25 && Math.floor(b.phase / PI) !== Math.floor(ph0 / PI) && bugT <= 0) { bugT = 0.16; sfx.play('R33', { gain: clamp(0.1 + sp * 0.04, 0.1, 0.18), rate: 1.25, pan: bugPan(b) }); }
    const tremble = b.mode === 'freeze' ? 0.035 * Math.sin(clock * 46 + b.i * 2.1) : 0;
    b.group.position.set(b.pos.value.x, b.pos.value.y, b.pos.value.z + 0.016 * Math.sin(b.phase * 2) * b.amp.x);
    b.group.rotation.set(0, 0, b.rot.x + tremble); b.group.scale.setScalar(b.sc.x);
    updateLegs(b, dt, b.amp.x, b.phase + tremble * 9);
  }

  /* ---------- фонарик и ввод ---------- */
  function targetFromNdc(nx, ny, out) {
    ndcObj.x = nx; ndcObj.y = ny; ray.setFromCamera(ndcObj, stage.camera);
    if (!ray.ray.intersectPlane(screenPlane, out)) out.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 14);
    out.x = clamp(out.x, -4.7, 4.9); out.y = clamp(out.y, -0.25, 4.9); return out;
  }
  function point(nx, ny) {
    if (!api.active) return; ptrX = clamp(nx, -1, 1); ptrY = clamp(ny, -1, 1); hasPtr = true; idlePtr = 0; autoOn = false; autoBlend.to(0, 0.7);
  }

  /* ---------- жизнь мира ---------- */
  // Правая лапа лежит на одеяле. Ноутбук качнули — она вскидывается ко рту.
  const pawAt = (up) => { hero.root.updateWorldMatrix(true, false); return hero.root.localToWorld(paw.set(lerp(-0.83, -0.06, up), lerp(0.48, 0.84, up) + 0.012 * Math.sin(T * 1.3), lerp(0.52, 0.98, up))); };
  function sleepy(dt) {
    sleepT += dt;
    if (caught >= 3) { hero.lids.to(1, 0.5); if ((blinkT -= dt) <= 0) { hero.blink(); blinkT = 2.7 + rnd() * 2.2; } if (wakeT > 0) { wakeT -= dt; hero.look(0.05, 0.12, 0.5); } else hero.look(0.1, 0.1, 0.9); return; }
    if (wakeT > 0) { wakeT -= dt; hero.lids.to(1, 0.22); hero.look(0.04, 0.1, 0.45); if (wakeT <= 0) sleepT = 0; return; }
    // Щурится на экран, клюёт носом, веки почти смыкаются; вздрагивает и щурится снова.
    const c = sleepT % 8.4, k = ss(c, 1.6, 4.6) * (1 - ss(c, 5.7, 6.2)), jolt = ss(c, 5.7, 6.1) * (1 - ss(c, 6.6, 7.6));
    hero.lids.to(SQUINT - 0.17 * k + 0.25 * jolt, 0.35); hero.look(0.28 - 0.05 * k, 0.1 - 0.24 * k + 0.05 * jolt, 0.32);
  }
  function live(dt) {
    T += dt; clock += dt; if (bugT > 0) bugT = Math.max(0, bugT - dt); while (events.length && clock >= events[0][0]) events.shift()[1]();
    // Реакции на нажатия.
    lid.rotation.x = LAP.rx + lapRock.update(dt); base.rotation.z = lapJig.update(dt);
    jar.rotation.x = jarRockX.update(dt); jar.rotation.z = jarRockZ.update(dt);
    const lv = clamp(lampLevel.update(dt), 0, 1.35); lampLight.intensity = lv * 170; lampGlow.intensity = lv * 11; bulbMat.emissiveIntensity = lv * 5.5; shadeMat.emissiveIntensity = lv * 0.75;
    lamp.rotation.z = lampSwingZ.update(dt); lamp.rotation.x = lampSwingX.update(dt);
    root.updateMatrixWorld(true);

    // Плоскость экрана и положение фонарика.
    screen.localToWorld(planeP.set(0, 0, SCREEN_Z)); screen.getWorldQuaternion(scrQ); planeN.set(0, 0, 1).applyQuaternion(scrQ); screenPlane.setFromNormalAndCoplanarPoint(planeN, planeP);
    idlePtr += dt;
    if (idlePtr > 4 && !autoOn) { autoOn = true; autoBlend.to(1, 2.0); }
    if (autoOn) autoT += dt;
    const nb = stage.camera.aspect < 0.95, ab = autoBlend.update(dt), baseX = nb ? 0.24 : -0.08, baseY = nb ? 0.25 : -0.08, ampX = nb ? 0.34 : 0.23, ampY = nb ? 0.1 : 0.2;
    const ax = baseX + ampX * (Math.sin(autoT * 0.43) * 0.82 + Math.sin(autoT * 0.91 + 0.7) * 0.18), ay = baseY + ampY * (Math.sin(autoT * 0.31 + 1.1) * 0.82 + Math.sin(autoT * 0.73) * 0.18);
    const px = hasPtr ? lerp(ptrX, ax, ab) : lerp(baseX, ax, ab), py = hasPtr ? lerp(ptrY, ay, ab) : lerp(baseY, ay, ab);
    targetFromNdc(px, py, ptrTarget); clampTarget(ptrTarget, safeTarget); aim.to(safeTarget, 0.34); const av = aim.update(dt);
    // Кисть с фонариком чуть подаётся за лучом, поэтому рука живая, но не отпускает рукоять.
    gripGoal.set(GRIP.x + (av.x - 0.3) * 0.035, GRIP.y + (av.y - 2.1) * 0.03, GRIP.z); grip.to(gripGoal, 0.8); grip.update(dt);
    // Фонарик всегда смотрит точно в цель: ось +Y, луч, дымка и пятно идут вместе.
    dir.copy(av).sub(grip.value).normalize(); torch.quaternion.setFromUnitVectors(Y_AXIS, dir); torch.position.copy(grip.value);
    const reach = Math.max(0.6, av.distanceTo(grip.value) / 0.75 - 0.9); beam.scale.set(reach * 0.27, reach, reach * 0.27);
    torchLight.target.position.copy(av); torchLight.target.updateMatrixWorld();
    // Луч фонарика: тёплый свет и мягкое пятно на экране и столе.
    torchLight.intensity = 88 + 5 * Math.sin(T * 2.1);

    // Жуки.
    screen.worldToLocal(tmpV.copy(av));
    for (const b of bugs) {
      const dist = Math.hypot(tmpV.x - b.pos.value.x, tmpV.y - b.pos.value.y);
      const lit = b.mode !== 'catch' && b.mode !== 'jar' && dist < 0.9 + (b.mode === 'freeze' ? 0.25 : 0);
      stepBug(b, dt, lit, dist);
    }

    // Сон, руки и взгляд героя.
    sleepy(dt);
    jar.updateMatrixWorld(true); deck.updateMatrixWorld(true);
    let tap = 0; if (tapT > 0) { const u = 1 - tapT / TAP; tap = ss(u, 0, 0.3) * (1 - ss(u, 0.62, 1)); tapT = Math.max(0, tapT - dt); }
    handR.to(pawAt(tap), 0.2); handR.update(dt);
    // Лапа держит рукоять сбоку и поворачивается вместе с фонариком, как кисть с предплечьем.
    pawWorld.copy(HOLD).multiplyScalar(TORCH_S).applyQuaternion(torch.quaternion).add(torch.position);
    hero.arms.left.aim(pawWorld); hero.arms.right.aim(handR.value); hero.update(dt);
    // Приседание и покачивание не сдвигают ладони с места: переставляем кисти точно в цель после hero.update.
    hero.root.updateMatrixWorld(true);
    if (hero.arms.grow.x >= 0.999) { hero.arms.left.aim(pawWorld).place(1); hero.arms.right.aim(handR.value).place(1); }
    hero.arms.left.group.getWorldQuaternion(handQ).invert();
    hero.arms.left.hand.quaternion.copy(handQ).multiply(handQ2.copy(torch.quaternion).multiply(HOLD_Q));
  }

  const viewPack = (p, inside = api.active) => { for (let i = 0; i < 3; i++) { const d = inside ? SHIFT[i] : 0; view.at[i] = p[i] - d; view.to[i] = p[i + 3] - d; } view.fov = p[6]; return view; };
  function poke(name, x = rnd() - 0.5) {
    if (!api.active || !name) return false; const n = +(/\d+$/.exec(name)?.[0] ?? -1), kind = name.replace(/\d+$/, ''), k = Math.sign(x || 1);
    if (kind === 'bug') {
      if (n >= 0 && n < 3) { if (bugs[n].mode === 'catch' || bugs[n].mode === 'jar') { pokeJar(k); return true; } return startCatch(bugs[n]); }
      for (const b of bugs) if (b.mode !== 'catch' && b.mode !== 'jar') return startCatch(b);
      pokeJar(k); return true;
    }
    if (kind === 'jar') { pokeJar(k); return true; }
    if (kind === 'laptop') { lapRock.kick(-k * 0.95); lapJig.kick(k * 0.06); sfx.play('R09', { m: 'M2', gain: clamp(0.35 + 0.95 * Math.abs(k) * 0.35, 0.4, 0.8), rate: 0.95, pan: 0.05 }); if (tapT <= 0) { tapT = TAP; sfx.play('R12', { gain: 0.35, rate: 1.15, pan: -0.2 }); } return true; }
    if (kind === 'lamp') { lampSwingZ.kick(k * 0.45); lampSwingX.kick(-0.2); lampLevel.kick(lampUnlocked ? 0.25 : 0.65); sfx.play('R09', { m: 'M2', gain: clamp(0.35 + 0.45 * Math.abs(k) * 0.45, 0.4, 0.8), rate: 1.05, pan: 0.3 }); return true; }
    if (kind === 'hero') { hero.kick(0.12); wakeT = 1.6; sleepT = 0; sfx.play('R07', { gain: 0.9, rate: 0.85, pan: -0.3 }); return true; }
    return false;
  }
  const pickRay = new THREE.Raycaster(), pickBall = new THREE.Sphere(), pickBox = new THREE.Box3(), pickP = V();
  function pick(x, y) {
    if (!api.active) return null; stage.camera.updateMatrixWorld(); pickRay.setFromCamera({ x, y }, stage.camera); let best = null, near = 1e9;
    const test = (name, c, r) => { pickBall.set(c, r); if (pickRay.ray.intersectSphere(pickBall, pickP)) { const d = pickP.distanceTo(pickRay.ray.origin); if (d < near) { near = d; best = name; } } };
    const boxed = (name, o) => { pickBox.setFromObject(o); if (pickRay.ray.intersectBox(pickBox, pickP)) { const d = pickP.distanceTo(pickRay.ray.origin); if (d < near) { near = d; best = name; } } };
    root.updateMatrixWorld(true);
    for (const b of bugs) if (b.mode !== 'catch' && b.mode !== 'jar') { b.group.getWorldPosition(pickP); test('bug' + b.i, pickP.clone(), 0.62 * LAP.k * b.sc.x); }
    boxed('jar', jar); boxed('jar', jarLid);
    boxed('laptop', lid); boxed('laptop', deck);
    test('lamp', lamp.localToWorld(V(0, 1.98, 0)), 0.56); test('lamp', lamp.localToWorld(V(0, 1.1, 0)), 0.4);
    test('hero', hero.head.localToWorld(V(0, 0.72, 0)), 0.86 * HERO.s);
    return best;
  }

  const api = {
    scene, root, active: false, ready: null, enter, exit, poke, pick, layout: () => { root.updateMatrixWorld(true); }, point, caught: 0, oncatch: typeof oncatch === 'function' ? oncatch : null,
    get mode() { return mode; },
    /** Без времени: где камера сейчас. Со временем: точка текущего пути, секунды от его начала. */
    camera(t) { if (!cam) cam = still(flat(stage.view('board'))); return t === undefined || !path ? viewPack(cam.p) : viewPack(path.at(t, camOut).p, joint < 0 ? api.active : (mode === 'enter') === (t >= joint)); },
    finish() {
      if (path) { if (joint >= 0 && pt < joint) swap(mode === 'enter'); pt = path.end; Object.assign(cam, still(path.K.at(-1).p)); veil = 0; const inside = mode === 'enter'; arrive(); if (inside) { for (const e of events.splice(0)) e[1](); hero.finish(); } move(0); }
    },
    resize() { root.updateMatrixWorld(true); if (mode === 'in') Object.assign(cam, still(onBoard(finalView()))); },
    update(dt) {
      move(dt); const c = api.camera(); stage.look(c.at, c.to, c.fov);
      if (api.active) live(dt); else hero.update(dt);
    },
    render() { const c = api.camera(); stage.look(c.at, c.to, c.fov); stage.renderer.render(api.active ? scene : stage.scene, stage.camera); },
    async warm() { await api.ready; warming = true; swap(true); const c = finalView(); stage.look(c.at, c.to, c.fov); live(0); stage.renderer.render(scene, stage.camera); swap(false); warming = false; hero.update(0); },
    probes() {
      const c = api.camera(), o = { камера: [...c.at], 'точка взгляда': [...c.to], ...(hero.root.parent === root ? hero.probes() : {}) };
      if (!api.active) return o;
      o.экран = screen.getWorldQuaternion(new THREE.Quaternion()).toArray(); o.фонарь = [aim.value.x, aim.value.y, aim.value.z];
      bugs.forEach((b, i) => { o['жук' + i] = b.group.getWorldPosition(V()).toArray(); });
      return o;
    },
    debug: {
      O: V(), shift: SHIFT, bugs, jar, jarLid, lamp, torch, screen, lid, base, deck, bed, aim, targetFromNdc, final: finalView,
      get veil() { return veil; }, veilMat, get caught() { return caught; }, stats: () => ({ calls: stage.renderer.info.render.calls, triangles: stage.renderer.info.render.triangles }),
      bugWorld(i) { bugs[i].group.getWorldPosition(tmpV); return tmpV.toArray(); },
      centers() { root.updateMatrixWorld(true); const o = { hero: hero.head.localToWorld(V(0, 0.72, 0)).toArray(), laptop: screen.localToWorld(V(0, 0, SCREEN_Z)).toArray(), jar: jar.getWorldPosition(V()).toArray(), lamp: lamp.localToWorld(V(0, 1.98, 0)).toArray(), bugs: bugs.map((b) => b.group.getWorldPosition(V()).toArray()) }; return o; },
    },
  };
  Object.defineProperty(api, 'caught', { get: () => caught, enumerable: true });
  root.updateMatrixWorld(true); api.ready = Promise.all(waits); return api;
}
