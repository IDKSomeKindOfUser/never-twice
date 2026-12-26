// Мир Remotable: войлочное море, три двери с диорамами, лодка с героем и стенд на причале.
// Всё движение идёт по часам update(dt), свет и камера общие с игрой.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Glide, Soft, seeded } from './hero.js';
import { Spring, clamp, lerp, ss, uprightTablet, tabletFrame } from './motion.js';
import { islands } from './cells.js';
import { DIVE, RISE, diveKeys, diveLowKeys, riseKeys } from './world.js';
import { sfx } from './sound.js';
import { breath } from './breath.js';
import feltCol from './assets/prepka-felt.jpg';
import feltNor from './assets/prepka-felt-n.jpg';
import woodCol from './tex/wood_col.jpg';
import woodRough from './tex/wood_rough.jpg';
import woodNor from './tex/wood_nor.jpg';
import WORD from './assets/remotable-word.json';
import shot from './assets/remotable-screen.webp';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, FELT_Y = 0.2;
const BLUE = '#3159B7', OAK = '#C68A4E', CHERRY = '#B36548', PINE = '#DFB27A', WALNUT = '#623923', BRASS = '#BE883D';
const DOOR_BASE = 1.08, RAFT_TOP = 0.34, FRAME_W = 1.95, FW = 0.17, TH = 0.14, DOOR_H = 2.80;
const BOAT_HOME = V(-0.33, 1.0, 2.7), BOAT_Z = 2.7, PIER_Z = 6.28;
const F_WAVE = 1.8, Z_WAVE = 0.6, F_DOOR = 1.45, Z_DOOR = 0.72, F_BOAT = 1.25, Z_BOAT = 0.52, F_LID = 2.8, Z_LID = 0.68;
/** Время пружины в motion.js: w = 2π / time * 0.75, поэтому time = 0.75 / f. */
const springTime = (f) => 0.75 / f;

/* ---------- путь камеры ---------- */
/** Кривая через ключи { t, p: [семь чисел] }: откуда, куда, угол. Скорость и ускорение непрерывны. */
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

export async function makeRemotable({ stage, phone = stage.phone, hero }) {
  await breath();
  const rnd = seeded(191), scene = new THREE.Scene(), root = new THREE.Group(), waits = [hero.ready]; scene.add(root);
  const tex = (url, srgb, rx = 1, ry = rx) => { let ok; waits.push(new Promise((r) => { ok = r; })); const t = new THREE.TextureLoader().load(url, ok, undefined, ok); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  await breath();
  const felt = { map: tex(feltCol, true), normalMap: tex(feltNor) }, std = (o) => new THREE.MeshStandardMaterial(o), feltMat = (color, k = 0.7, more) => std({ color, ...felt, normalScale: new THREE.Vector2(k, k), roughness: 1, ...more });
  /** Дерево из текстур кита: цвет слегка высветлен и обесцвечен, оттенок задаёт материал. */
  const toneWood = (url) => { const t = new THREE.Texture(), img = new Image(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; let ok; waits.push(new Promise((r) => { ok = r; })); img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 512, 512); const d = x.getImageData(0, 0, 512, 512), a = d.data; for (let i = 0; i < a.length; i += 4) { const L = 0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2], v = Math.max(120, Math.min(252, 218 + (L - 56) * 1.6)); a[i] = a[i + 1] = a[i + 2] = v; } x.putImageData(d, 0, 0); t.image = c; t.needsUpdate = true; ok(); }; img.onerror = ok; img.src = url; return t; };
  const mesh = (geo, mat, parent = root, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  await breath();
  const woodT = { map: toneWood(woodCol), roughnessMap: tex(woodRough), normalMap: tex(woodNor) };
  const woodMat = (color, more = {}) => std({ color, ...woodT, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.82, metalness: 0, ...more });
  const woodColor = woodMat('#ffffff', { vertexColors: true }), woodFelt = feltMat('#ffffff', 0.58, { vertexColors: true });
  const brass = std({ color: BRASS, metalness: 1, roughness: 0.35, envMap: stage.scene.environment, envMapIntensity: 1.35 });
  const gloss = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12, envMap: stage.scene.environment, envMapIntensity: 0.85, ...o });

  /* ---------- геометрия и слияние частей ---------- */
  const rbCache = new Map(), rb = (w, h, d, r = 0.04, seg) => { const s = seg ?? (phone ? 1 : 2), rr = Math.max(0.001, Math.min(r, Math.min(w, h, d) * 0.45)), key = w + ',' + h + ',' + d + ',' + rr + ',' + s; let g = rbCache.get(key); if (!g) { g = new RoundedBoxGeometry(w, h, d, s, rr); rbCache.set(key, g); } return g.clone(); };
  const segs = (d, p) => (phone ? p : d);
  /** Геометрия без индекса с единым набором атрибутов: её можно сливать в одну сетку. */
  const norm = (g, color = false) => { const keys = Object.keys(g.attributes); if (!g.index && keys.every((n) => n === 'position' || n === 'normal' || n === 'uv' || (color && n === 'color')) && g.attributes.position && g.attributes.normal && g.attributes.uv && (!color || g.attributes.color)) return g; const q = g.index ? g.toNonIndexed() : g.clone(); for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n) && !(color && n === 'color')) q.deleteAttribute(n); if (!q.attributes.uv) q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); if (color && !q.attributes.color) { const a = new Float32Array(q.attributes.position.count * 3).fill(1); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); } return q; };
  const merge = (list, color = false) => mergeGeometries(list.map((g) => norm(g, color)), false);
  const painted = (g, color, su = 1, sv = su, boost = 1) => { const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), n = q.attributes.position.count, a = new Float32Array(n * 3), cr = c.r * boost, cg = c.g * boost, cb = c.b * boost; for (let i = 0, j = 0; i < n; i++, j += 3) { a[j] = cr; a[j + 1] = cg; a[j + 2] = cb; } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); const u = q.attributes.uv; if (u) { const ua = u.array; for (let i = 0, j = 0; i < n; i++, j += 2) { ua[j] *= su; ua[j + 1] *= sv; } } else q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) q.deleteAttribute(k); return q; };
  const addMesh = (parent, geo, mat, cast = true) => mesh(geo, mat, parent, cast);
  /** Вырезанная из войлока фигура: толщина с мягкой фаской, середина на z = 0. */
  const cut = (shape, thick = 0.08, bevel = 0.018, curve = 10) => { const bt = Math.min(bevel, thick * 0.34), depth = Math.max(0.008, thick - 2 * bt); const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bt, bevelSize: bt * 0.8, bevelSegments: phone ? 1 : 2, curveSegments: curve, steps: 1 }); g.translate(0, 0, -depth / 2); return g; };
  const poly = (pts) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); return s; };
  const disc = (r, x = 0, y = 0) => { const s = new THREE.Shape(); s.absarc(x, y, r, 0, PI * 2, false); return s; };
  const rectShape = (w, h, r = 0.05) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };

  await breath();
  /* ---------- место мира относительно поля ---------- */
  const J = [islands.remotable.x + 0.5, FELT_Y + 1.0, islands.remotable.z + 1.5], JOINT = [...J, J[0] - 0.15, FELT_Y, J[2] - 1.15, 36], SIDE = -1; // J: перед дверями, у слова; остров левее клетки, поэтому дуга зеркальная
  const wide = () => stage.camera.aspect > 0.9;
  const finalRel = () => { const a = stage.camera.aspect; if (a > 0.9) { const k = Math.max(1, 1.6 / a); return { at: [3.1, 6.0, -0.5 + 16.5 * k], to: [3.1, 2.6, -0.5], fov: 34 }; } if (uprightTablet()) return tabletFrame({ at: [0, 7.4, 22.2], to: [0, -0.75, 0], fov: 38 }, [15, 68, 365, 505], innerHeight - 333); return { at: [0, 7.4, 22.2 * Math.max(1, 0.4618 / a)], to: [0, -0.75, 0], fov: 38 }; };
  const O = V(J[0] - (wide() ? 1.4 : -0.6), FELT_Y, J[2] - 5.5 - finalRel().at[2]); root.position.copy(O);
  const finalView = () => { const f = finalRel(); return { at: f.at.map((x, i) => x + O.getComponent(i)), to: f.to.map((x, i) => x + O.getComponent(i)), fov: f.fov }; };

  await breath();
  /* ---------- свет и фон ---------- */
  scene.background = new THREE.Color(BLUE); scene.environment = stage.scene.environment; scene.environmentIntensity = 0.3;
  const lamp = new THREE.SpotLight('#ffe9d2', 4300, 0, phone ? 0.98 : 0.88, 0.75); lamp.position.set(-11, 21, phone ? 20 : 15).add(O); lamp.target.position.set(0.6, 1, phone ? 8 : 2.5).add(O); lamp.castShadow = true; lamp.shadow.mapSize.setScalar(phone ? 1024 : 2048); lamp.shadow.radius = phone ? 2.5 : 4.5; lamp.shadow.bias = -0.0002; lamp.shadow.normalBias = 0.03; lamp.shadow.camera.near = 8; lamp.shadow.camera.far = 60;
  const back = new THREE.DirectionalLight('#ffcf9a', 0.62); back.position.set(14, 9, -8).add(O); back.target.position.copy(O); const fill = new THREE.DirectionalLight('#c4d8ff', 0.5); fill.position.set(9, 10, 22).add(O); fill.target.position.copy(O);
  scene.add(lamp, lamp.target, back, back.target, fill, fill.target);

  await breath();
  // Задник из синего войлока и дно моря: края далеко за кадром.
  addMesh(root, rb(70, 34, 0.5, 0.16, 2).translate(0, 13, -9.25), feltMat(BLUE, 0.45), false);
  { const g = new THREE.PlaneGeometry(64, 54, 1, 1).rotateX(-PI / 2), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 3 * u.getY(i) - 2); const m = addMesh(root, g, feltMat('#173A72', 0.6), false); m.position.set(0, 0.12, 17.4); } // к зрителю дно тянется за точку стыка: камера влетает над ним

  await breath();
  /* ---------- слово из войлочных букв ---------- */
  const word = new THREE.Group(), letters = [], letterMat = feltMat('#ffffff', 0.5, { vertexColors: true }); root.add(word);
  { const size = 3.1, dash = new THREE.CapsuleGeometry(0.026, 0.13, 2, 5).rotateZ(PI / 2);
    for (const L of WORD.letters) { if (!L.solid?.length) continue;
      await breath();
      const g = new THREE.Group(), ring = (r) => r.map(([x, y]) => new THREE.Vector2(x * size, y * size)), shapes = L.solid.map((r) => { const s = new THREE.Shape(ring(r)); s.holes = L.holes.map((h) => new THREE.Path(ring(h))); return s; });
      const geo = new THREE.ExtrudeGeometry(shapes, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.045, bevelOffset: -0.03, bevelSegments: segs(2, 1) }), u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.5, u.getY(i) * 0.5);
      await breath();
      const parts = [painted(geo, '#FFEBC6')], spots = [], area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p.x * q.y - q.x * p.y; }, 0);
      for (const [r, hole] of [...L.solid.map((r) => [ring(r), false]), ...L.holes.map((r) => [ring(r), true])]) { const sign = (area(r) > 0) !== hole ? 1 : -1, len = r.map((p, i) => p.distanceTo(r[(i + 1) % r.length])), all = len.reduce((a, b) => a + b, 0), n = Math.max(5, Math.round(all / 0.4)); let i = 0, acc = 0;
        for (let k = 0; k < n; k++) { const s = (k + 0.5) / n * all; while (acc + len[i] < s) acc += len[i++]; const p = r[i], q = r[(i + 1) % r.length], d = q.clone().sub(p).normalize(), m = p.clone().addScaledVector(d, s - acc), x = m.x - d.y * 0.15 * sign, y = m.y + d.x * 0.15 * sign, near = r.some((c, j) => { const e = r[(j + 1) % r.length], w = e.clone().sub(c), f = clamp(((x - c.x) * w.x + (y - c.y) * w.y) / w.lengthSq(), 0, 1); return Math.hypot(c.x + w.x * f - x, c.y + w.y * f - y) < 0.12; }) || spots.some((q) => Math.hypot(q[0] - x, q[1] - y) < 0.19); if (!near) spots.push([x, y, Math.atan2(d.y, d.x)]); }
      }
      await breath();
      const m = new THREE.Matrix4(); let si = 0;
      for (const [x, y, a] of spots) { if (!(si++ % 40)) await breath(); const dg = dash.clone().applyMatrix4(m.makeRotationZ(a).setPosition(x, y, 0.272)); parts.push(painted(dg, '#2B55AD')); }
      await breath();
      addMesh(g, merge(parts, true), letterMat);
      g.position.set((L.x - WORD.width / 2) * size, 0, 0); g.userData = { x: g.position.x, hop: new Soft(0, 0.42, 0.28), tilt: new Soft(0, 0.5, 0.25) }; word.add(g); letters.push(g);
    } }
  const wordAnchor = new THREE.Object3D(); wordAnchor.position.set(0, 1.22, 0.1); word.add(wordAnchor);

  await breath();
  /* ---------- экран приложения на причале ---------- */
  const screen = { root: new THREE.Group(), tilt: new THREE.Group(), home: V(), yaw: 0, spin: new Soft(0, 0.75, 0.28), rock: new Soft(0, 0.5, 0.25), hop: new Soft(0, 0.4, 0.3) }; root.add(screen.root); screen.root.add(screen.tilt);
  { const w = 3.7, h = 2.42; addMesh(screen.tilt, rb(w + 0.2, h + 0.2, 0.17, 0.08, 5).translate(0, h / 2 + 0.24, 0), gloss({ color: '#fbf5e8', roughness: 0.5, clearcoat: 0.25 }));
    const t = tex(shot, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 16; const r = 0.07, s = new THREE.Shape(); s.moveTo(-w / 2 + r, 0); s.lineTo(w / 2 - r, 0); s.quadraticCurveTo(w / 2, 0, w / 2, r); s.lineTo(w / 2, h - r); s.quadraticCurveTo(w / 2, h, w / 2 - r, h); s.lineTo(-w / 2 + r, h); s.quadraticCurveTo(-w / 2, h, -w / 2, h - r); s.lineTo(-w / 2, r); s.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0);
    const g = new THREE.ShapeGeometry(s, 6), u = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, P.getX(i) / w + 0.5, P.getY(i) / h); addMesh(screen.tilt, g.translate(0, 0.24, 0.088), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), false);
    for (const x of [-1.2, 1.2]) addMesh(screen.tilt, rb(0.3, 0.2, 0.62, 0.06, 4).translate(x, 0.1, 0), woodMat(OAK)); }
  const screenAnchor = new THREE.Object3D(); screenAnchor.position.set(0, 1.45, 0); screen.root.add(screenAnchor);

  await breath();
  // Причал: настил из досок на сваях, стенд стоит на нём и не качается.
  const pier = new THREE.Group(); root.add(pier); { const wood = [], PW = 3.96, PD = 1.5;
    const n = 5, pw = PW / n; for (let i = 0; i < n; i++) { const x = -PW / 2 + pw * (i + 0.5), g = rb(pw - 0.03, 0.13, PD + (rnd() - 0.5) * 0.06, 0.035); g.translate(x, -0.065 + (rnd() - 0.5) * 0.012, (rnd() - 0.5) * 0.035); wood.push(painted(g, i % 2 ? '#E7C08B' : '#D9AD79', 1.4, 0.9, 1.15)); }
    for (const z of [-0.42, 0.42]) { const g = rb(PW + 0.16, 0.16, 0.2, 0.04); g.translate(0, -0.21, z); wood.push(painted(g, '#A9764C', 2, 0.5, 1.2)); }
    for (const x of [-1.82, 1.82]) for (const z of [-0.52, 0.52]) { const g = rb(0.19, 1.5, 0.19, 0.045); g.translate(x, -0.95, z); wood.push(painted(g, '#7E5437', 0.8, 1.4, 1.2)); }
    addMesh(pier, merge(wood, true), woodColor); }

  await breath();
  /* ---------- море: жёсткие полосы из войлока ---------- */
  const ROW_DEFS = [
    { z: -5.9, H: 4.15, c: '#608BCC', len: [48, 26], seg: [154, 64], wl: 5.9, curl: 0.15 },
    { z: -5.0, H: 3.58, c: '#5A86C7', len: [48, 27], seg: [154, 66], wl: 5.4, curl: 0.15 },
    { z: -0.65, H: 2.72, c: '#3E6AB4', len: [44, 22], seg: [146, 56], wl: 5.0, curl: 0.14 },
    { z: 0.35, H: 2.32, c: '#2B549D', len: [44, 22], seg: [146, 56], wl: 4.7, curl: 0.14 },
    { z: 4.0, H: 1.55, c: '#204684', len: [36, 18], seg: [126, 46], wl: 4.2, curl: 0.12 },
    { z: 5.2, H: 1.34, c: '#193D78', len: [36, 18], seg: [126, 46], wl: 3.9, curl: 0.12 },
  ];
  const rows = [], rowIdx = phone ? [0, 1, 3, 4, 5] : [0, 1, 2, 3, 4, 5], stitchCream = std({ color: '#FFEBC6', roughness: 0.92 });
  const waveLen = phone ? 7.2 : 16.0, rowHeave = (H, ph, t) => 0.06 * H * Math.sin(2 * PI / 3.8 * t + ph + 0.35) + 0.015 * H * Math.sin(2 * PI / 7.1 * t + ph * 0.51 + 1.2);
  for (const bi of rowIdx) {
    await breath();
    const D = ROW_DEFS[bi], L = D.len[phone ? 1 : 0], N = D.seg[phone ? 1 : 0], H = D.H, k = 2 * PI / D.wl, p1 = rnd() * 6.28, p2 = rnd() * 6.28, p3 = rnd() * 6.28, curl = D.curl;
    const crest = (x) => H * (0.86 + 0.09 * Math.sin(k * x + p1) + 0.05 * Math.sin(2.07 * k * x + p2) + 0.022 * Math.sin(3.1 * k * x + p3));
    // Полоса из войлока: толщина 0.15, верх скруглён и чуть загнут к зрителю.
    const r = 0.075, Mf = phone ? 4 : 7, K = phone ? 2 : 4, Pn = Mf + K + Mf - 1, WV = [], WU = [], WI = [], curlF = (y, C) => { const t = clamp((y / C - 0.68) / 0.30, 0, 1); return t * t; };
    for (let i = 0; i <= N; i++) { const x = -L / 2 + i * L / N, C = crest(x), pts = [];
      for (let j = 0; j < Mf; j++) { const t = j / (Mf - 1); pts.push([t * (C - r), r]); }
      for (let q = 1; q <= K; q++) { const a = q / K * PI; pts.push([(C - r) + r * Math.sin(a), r * Math.cos(a)]); }
      for (let j = Mf - 2; j >= 0; j--) { const t = j / (Mf - 1); pts.push([t * (C - r), -r]); }
      for (let p = 0; p < Pn; p++) { const y = pts[p][0], z = pts[p][1], f = curlF(y, C); WV.push(x, y - 0.035 * f, z + curl * f); WU.push(x * 0.22, y * 0.22); }
    }
    for (let i = 0; i < N; i++) for (let p = 0; p < Pn - 1; p++) { const a = i * Pn + p, b = (i + 1) * Pn + p, c = b + 1, d = a + 1; WI.push(a, b, c, a, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(WV, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(WU, 2)); g.setIndex(WI); g.computeVertexNormals();
    await breath();
    const grp = new THREE.Group(); root.add(grp); const wm = addMesh(grp, g, feltMat(D.c, 0.72, { side: THREE.DoubleSide })); wm.name = 'волна' + rows.length;
    // Строчка вдоль гребня: пунктир из мелких капсул, повторяет изгиб волны.
    const nD = Math.max(18, Math.round(L / 0.5)), dash = new THREE.CapsuleGeometry(0.027, 0.13, 1, 4).rotateZ(PI / 2), st = new THREE.InstancedMesh(dash, stitchCream, nD), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(1, 1, 1), pv = V(), inset = 0.19;
    for (let i = 0; i < nD; i++) { const x = -L / 2 + 0.28 + (i + 0.5) / nD * (L - 0.56), y0 = crest(x - 0.05) - inset, y1 = crest(x + 0.05) - inset, ang = Math.atan2(y1 - y0, 0.1), yy = (y0 + y1) / 2, f = curlF(yy, crest(x)); pv.set(x, yy, r + 0.018 + curl * f); q.setFromEuler(e.set(0, 0, ang)); st.setMatrixAt(i, m4.compose(pv, q, sc)); }
    st.castShadow = false; st.receiveShadow = false; st.frustumCulled = false; grp.add(st);
    const ph = bi * 145 * PI / 180;
    rows.push({ bi, H, z: D.z, wl: D.wl, phase: ph, group: grp, mesh: wm, crest, halfZ: r + curl, baseX: (rnd() - 0.5) * 0.5, lift: new Soft(0, springTime(F_WAVE), Z_WAVE) });
  }

  await breath();
  /* ---------- три двери с диорамами ---------- */
  const brassM = brass;
  const woodBoost = 1.25, ptWood = (g, c, su = 1, sv = 1, boost = woodBoost) => painted(g, c, su, sv, boost);
  const ptFelt = (g, c, su = 0.8, sv = 0.8) => painted(g, c, su, sv, 1.0);
  const G = { mountain: (w, h) => poly([[-w / 2, 0], [-w * 0.32, h * 0.44], [-w * 0.12, h * 0.82], [0, h], [w * 0.14, h * 0.8], [w * 0.34, h * 0.42], [w / 2, 0]]),
    cap: (w, h) => poly([[-w * 0.25, h * 0.54], [-w * 0.13, h * 0.8], [0, h], [w * 0.15, h * 0.78], [w * 0.26, h * 0.52], [w * 0.13, h * 0.6], [w * 0.04, h * 0.5], [-w * 0.06, h * 0.61], [-w * 0.15, h * 0.53]]),
    fir: (w, h) => poly([[-w / 2, 0], [w / 2, 0], [w * 0.22, h * 0.42], [w * 0.34, h * 0.42], [w * 0.14, h * 0.72], [w * 0.24, h * 0.72], [0, h], [-w * 0.24, h * 0.72], [-w * 0.14, h * 0.72], [-w * 0.34, h * 0.42], [-w * 0.22, h * 0.42]]),
    roof: (w, h) => poly([[-w / 2, 0], [w / 2, 0], [0, h]]),
    hill: (w, h) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h * 0.35); s.bezierCurveTo(w * 0.28, h * 1.1, -w * 0.06, h * 0.55, -w * 0.26, h * 0.82); s.bezierCurveTo(-w * 0.38, h * 0.95, -w * 0.45, h * 0.45, -w / 2, h * 0.3); return s; },
    frond: (len, w) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(len * 0.28, w * 0.62, len * 0.74, w * 0.55, len, w * 0.12); s.bezierCurveTo(len * 0.68, -w * 0.2, len * 0.3, -w * 0.18, 0, 0); return s; },
    sun: (r) => { const pts = []; for (let i = 0; i < 48; i++) { const a = i / 48 * PI * 2, rr = r * (1 + 0.045 * Math.sin(a * 16)); pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); } return poly(pts); },
  };
  /** Диорама за дверью: 2–3 плана из войлока и дерева, тёплый светлый задник. */
  async function buildDiorama(n, W, Wf, yb, oh, xShift = 0) {
    const by = yb + 0.42, F = [], Wd = [], zB = -1.30, zM = -1.11, zF = -0.90, zT = -0.72;
    const f = (shape, thick, bevel, color, x, y, z, curve = 8) => F.push(ptFelt(cut(shape, thick, bevel, curve).translate(x, y, z), color));
    const fg = (geo, color, x, y, z, su = 0.8, sv = 0.8) => F.push(ptFelt(geo.translate(x, y, z), color, su, sv));
    const wg = (geo, color, x, y, z, su = 1, sv = 1) => Wd.push(ptWood(geo.translate(x, y, z), color, su, sv));
    if (n === 0) { // Горная хижина: снежные пики, ели и домик.
      await breath();
      f(G.mountain(1.1, 1.72), 0.07, 0.02, '#B4C9DE', -0.15 + xShift, by, zB, 4); f(G.cap(1.1, 1.72), 0.075, 0.018, '#FBF7EE', -0.15 + xShift, by, zB + 0.035, 4);
      await breath();
      f(G.mountain(0.9, 1.34), 0.065, 0.018, '#A6BFD9', 0.34 + xShift, by, zB + 0.01, 4); f(G.cap(0.9, 1.34), 0.07, 0.016, '#F8F2E6', 0.34 + xShift, by, zB + 0.045, 4);
      await breath();
      f(G.mountain(0.62, 1.02), 0.06, 0.016, '#C6D8E7', -0.42 + xShift, by, zB - 0.01, 4); f(G.cap(0.62, 1.02), 0.065, 0.015, '#FCF9F2', -0.42 + xShift, by, zB + 0.025, 4);
      f(G.hill(1.5, 0.34), 0.085, 0.024, '#F6F0E4', 0.02 + xShift, by - 0.09, zM + 0.08, 10);
      // Ели: три яруса, ствол деревом.
      for (const [tx, th, tw, col, zz] of [[0.48, 1.12, 0.46, '#2F6B4F', zM], [0.26, 0.86, 0.36, '#3C7C59', zM - 0.015], [-0.52, 0.82, 0.34, '#356F54', zM + 0.01]]) {
        await breath();
        f(G.fir(tw, th), 0.07, 0.018, col, tx + xShift, by + 0.18, zz, 2);
        wg(rb(0.07, 0.25, 0.065, 0.016), '#7C4E33', tx + xShift, by + 0.2, zz - 0.02);
      }
      // Хижина: брёвна, снежная крыша, труба и тёплое окно.
      await breath();
      const cx = -0.12 + xShift, base = by + 0.12;
      wg(rb(0.62, 0.46, 0.11, 0.025), '#C48855', cx, base + 0.23, zF);
      wg(rb(0.70, 0.05, 0.13, 0.018), '#8B5A3C', cx, base + 0.02, zF + 0.035);
      wg(rb(0.10, 0.25, 0.10, 0.02), '#8E5E40', cx + 0.19, base + 0.64, zF - 0.02);
      await breath();
      f(G.roof(0.90, 0.36), 0.10, 0.025, '#8A573A', cx, base + 0.45, zF + 0.01, 2);
      f(G.roof(0.86, 0.33), 0.11, 0.026, '#FBF7EE', cx, base + 0.47, zF + 0.055, 2);
      await breath();
      fg(rb(0.15, 0.26, 0.045, 0.022), '#5C3B28', cx - 0.02, base + 0.13, zF + 0.062);
      fg(rb(0.13, 0.13, 0.035, 0.02), '#F3BF4A', cx + 0.19, base + 0.27, zF + 0.062);
      fg(rb(0.018, 0.14, 0.02, 0.008), '#6B4129', cx + 0.19, base + 0.27, zF + 0.085);
      fg(rb(0.14, 0.018, 0.02, 0.008), '#6B4129', cx + 0.19, base + 0.27, zF + 0.085);
      fg(rb(0.11, 0.055, 0.11, 0.018), '#FBF7EE', cx + 0.19, base + 0.79, zF - 0.02);
      fg(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 18), '#FBF7EE', 0.0, by + 0.02, zT);
    } else if (n === 1) { // Терраса: солнце, пальма, столик и перила.
      await breath();
      f(G.sun(0.36), 0.075, 0.022, '#F2A24A', 0.36 + xShift, by + 1.52, zB, 10);
      await breath();
      f(disc(0.245), 0.07, 0.02, '#F18A3B', 0.36 + xShift, by + 1.52, zB + 0.04, 10);
      await breath();
      f(G.hill(1.62, 0.52), 0.08, 0.024, '#D99E68', 0.0 + xShift, by + 0.26, zM - 0.02, 10);
      f(G.hill(1.42, 0.36), 0.075, 0.022, '#E8B57C', 0.08 + xShift, by + 0.3, zM + 0.025, 10);
      // Пальма: ствол трубой и шесть листьев-вырезок.
      await breath();
      { const pts = [V(0.40, 0.58, zM + 0.02), V(0.43, 0.92, zM + 0.06), V(0.39, 1.24, zM + 0.03), V(0.44, 1.46, zM + 0.01)].map((p) => p.add(V(xShift, by, 0))); const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs(14, 8), 0.052, segs(8, 5)); Wd.push(painted(tube, '#A47248', 1, 1, woodBoost)); }
      const px = 0.44 + xShift, py = by + 1.46, pzz = zM + 0.03;
      for (const [ang, len, ww, col, zz] of [[2.62, 0.60, 0.28, '#3D8757', 0], [2.98, 0.56, 0.26, '#2F744B', 0.02], [3.48, 0.52, 0.24, '#3A8054', 0.01], [-0.38, 0.60, 0.27, '#2F744B', 0.03], [0.12, 0.58, 0.26, '#3D8757', 0.02], [0.56, 0.5, 0.23, '#438F5D', 0.01]]) {
        await breath();
        const gg = cut(G.frond(len, ww), 0.065, 0.018, 10); gg.rotateZ(ang); gg.translate(px, py, pzz + zz); F.push(ptFelt(gg, col));
      }
      await breath();
      for (const [dx, dy, r] of [[-0.05, -0.04, 0.065], [0.06, -0.02, 0.06], [0.0, -0.12, 0.058]]) fg(new THREE.CylinderGeometry(r, r, 0.06, 12).rotateX(PI / 2), '#7B4A30', px + dx, py + dy, pzz + 0.09);
      // Пол террасы и перила.
      await breath();
      wg(rb(1.52, 0.10, 0.30, 0.025), '#D7A66E', 0.0 + xShift, by + 0.45, zT - 0.06, 2, 0.6);
      for (const x of [-0.54, -0.32, -0.10, 0.12, 0.34, 0.56]) wg(rb(0.045, 0.32, 0.06, 0.015), '#E9CFA6', x + xShift, by + 0.65, zF - 0.08);
      wg(rb(1.38, 0.065, 0.09, 0.022), '#E9CFA6', 0.02 + xShift, by + 0.82, zF - 0.08, 2, 0.5);
      wg(rb(1.38, 0.045, 0.07, 0.018), '#D8B589', 0.02 + xShift, by + 0.5, zF - 0.08, 2, 0.5);
      // Маленький столик с чашками.
      await breath();
      const tx = -0.24 + xShift, tb = by + 0.50;
      wg(rb(0.56, 0.065, 0.16, 0.025), '#D09A62', tx, tb + 0.48, zT + 0.10, 1, 0.6);
      wg(rb(0.065, 0.36, 0.09, 0.022), '#9B6B45', tx, tb + 0.26, zT + 0.10);
      wg(rb(0.34, 0.055, 0.16, 0.022), '#9B6B45', tx, tb + 0.06, zT + 0.10);
      fg(new THREE.CylinderGeometry(0.052, 0.04, 0.085, 12), '#FFF0D6', tx - 0.13, tb + 0.555, zT + 0.10);
      fg(new THREE.CylinderGeometry(0.052, 0.04, 0.085, 12), '#FFF0D6', tx + 0.13, tb + 0.555, zT + 0.10);
      fg(new THREE.CylinderGeometry(0.065, 0.085, 0.11, 14), '#F3A64A', tx + 0.0, tb + 0.57, zT + 0.1);
    } else { // Городская мансарда: крыши, трубы, месяц и дым.
      await breath();
      f(disc(0.25), 0.07, 0.02, '#FFF3D0', 0.38 + xShift, by + 1.56, zB, 10);
      f(disc(0.215), 0.065, 0.02, '#E9BD92', 0.47 + xShift, by + 1.61, zB + 0.035, 12);
      await breath();
      for (const [sx, sy, sr] of [[-0.48, 1.66, 0.045], [-0.2, 1.76, 0.035], [0.1, 1.52, 0.03], [0.56, 1.3, 0.032], [-0.58, 1.28, 0.03]]) fg(new THREE.CylinderGeometry(sr, sr, 0.055, 8).rotateX(PI / 2), '#FFF3D0', sx + xShift, by + sy, zB + 0.03);
      // Дальние крыши.
      for (const [bx, bw, bh, col, rcol, zz] of [[-0.42, 0.34, 0.62, '#B77758', '#75483C', zM - 0.04], [0.02, 0.32, 0.86, '#C88E63', '#5F4945', zM - 0.02], [0.38, 0.34, 0.58, '#9E6B58', '#7C4A3B', zM]]) {
        await breath();
        fg(rb(bw, bh, 0.075, 0.018), col, bx + xShift, by + 0.42 + bh / 2, zz);
        f(G.roof(bw + 0.12, 0.25), 0.075, 0.02, rcol, bx + xShift, by + 0.42 + bh, zz + 0.035, 2);
        fg(rb(0.075, 0.09, 0.04, 0.014), '#F2C14E', bx - bw * 0.18 + xShift, by + 0.42 + bh * 0.62, zz + 0.05);
        fg(rb(0.075, 0.09, 0.04, 0.014), '#F2C14E', bx + bw * 0.2 + xShift, by + 0.42 + bh * 0.35, zz + 0.05);
        wg(rb(0.11, 0.26, 0.09, 0.02), '#7A4F3B', bx + bw * 0.24 + xShift, by + 0.42 + bh + 0.2, zz - 0.01);
      }
      // Мансарда на переднем плане.
      await breath();
      const ax = -0.06 + xShift, ab = by + 0.42;
      wg(rb(0.74, 0.38, 0.12, 0.028), '#C99162', ax, ab + 0.19, zF, 1.2, 0.7);
      f(G.roof(0.96, 0.40), 0.11, 0.026, '#B5533B', ax, ab + 0.36, zF + 0.015, 2);
      f(G.roof(0.80, 0.31), 0.08, 0.022, '#8F4030', ax, ab + 0.385, zF + 0.075, 2);
      f(disc(0.115), 0.055, 0.02, '#F4C14E', ax, ab + 0.57, zF + 0.12, 10);
      await breath();
      fg(rb(0.022, 0.22, 0.025, 0.008), '#6B4129', ax, ab + 0.57, zF + 0.15);
      fg(rb(0.22, 0.022, 0.025, 0.008), '#6B4129', ax, ab + 0.57, zF + 0.15);
      fg(rb(0.13, 0.24, 0.04, 0.02), '#5C3B28', ax - 0.23, ab + 0.09, zF + 0.07);
      fg(rb(0.26, 0.07, 0.24, 0.022), '#6F4A38', ax, ab - 0.015, zF + 0.06);
      // Передняя труба и дым из войлочных колечек.
      await breath();
      wg(rb(0.15, 0.62, 0.13, 0.025), '#8A5A3A', -0.45 + xShift, ab + 1.04, zT - 0.03);
      wg(rb(0.22, 0.075, 0.19, 0.025), '#6A4433', -0.45 + xShift, ab + 1.37, zT - 0.03);
      await breath();
      for (const [sx, sy, sr, col] of [[-0.43, 1.5, 0.075, '#F5E6CF'], [-0.35, 1.61, 0.062, '#F0DFC5'], [-0.30, 1.71, 0.048, '#EAD6B9']]) { await breath(); f(disc(sr), 0.06, 0.018, col, sx + xShift, by + sy, zT - 0.02, 10); }
    }
    await breath();
    const felt = merge(F, true);
    await breath();
    return { felt, wood: Wd.length ? merge(Wd, true) : null };
  }

  /** Собирает одну дверь: плот, раму ореха, створку с филёнками, латунь и диораму. */
  async function makeDoor(n, title, leafColor, H, x, z) {
    const unit = new THREE.Group(); unit.position.set(x, DOOR_BASE, z); doorsRoot.add(unit);
    const ow = FRAME_W - 2 * FW, oh = H - FW - TH, yb = RAFT_TOP + TH, lw = ow - 0.03, lh = oh - 0.03, hingeRight = false;
    const S = [], FS = [], B = [], leafW = [], leafB = [];
    const sw = (geo, col, su = 1, sv = 1) => S.push(ptWood(geo, col, su, sv));
    // Плот: доски вдоль оси взгляда и поперечины.
    for (let i = 0; i < 6; i++) { const px = -1.06 + i * 0.425 + (rnd() - 0.5) * 0.025, gg = rb(0.40, 0.16, 1.34 + (rnd() - 0.5) * 0.08, 0.035); gg.rotateY((rnd() - 0.5) * 0.04); gg.translate(px, 0.26 + (rnd() - 0.5) * 0.012, (rnd() - 0.5) * 0.04); S.push(ptWood(gg, i % 2 ? '#E3B887' : '#CFA06D', 1.6, 0.7)); }
    await breath();
    for (const zz of [-0.42, 0.42]) { const gg = rb(2.62, 0.14, 0.2, 0.04); gg.translate(0, 0.10, zz); S.push(ptWood(gg, '#9A6A44', 2, 0.5)); }
    // Рама и наличники.
    for (const sx of [-1, 1]) { const gg = rb(FW, H, 0.34, 0.035); gg.translate(sx * (ow / 2 + FW / 2), RAFT_TOP + H / 2, 0.02); S.push(ptWood(gg, WALNUT, 0.8, 1.9)); }
    { const lint = rb(FRAME_W + 0.04, FW, 0.37, 0.035); lint.translate(0, RAFT_TOP + H - FW / 2, 0.03); S.push(ptWood(lint, WALNUT, 1.4, 0.6)); const cap = rb(FRAME_W + 0.12, 0.075, 0.42, 0.032); cap.translate(0, RAFT_TOP + H + 0.022, 0.04); S.push(ptWood(cap, '#74452A', 1.6, 0.35)); const sill = rb(FRAME_W + 0.04, TH, 0.38, 0.03); sill.translate(0, RAFT_TOP + TH / 2, 0.03); S.push(ptWood(sill, '#57321E', 1.4, 0.4)); }
    // Короб диорамы: закрытая спинка, боковины, пол и потолок.
    await breath();
    for (const [gw, gh, gd, gx, gy, gz] of [[FRAME_W + 0.02, H + 0.04, 0.13, 0, RAFT_TOP + H / 2, -1.55], [0.13, H - 0.04, 1.48, -(FRAME_W / 2 - 0.055), RAFT_TOP + H / 2, -0.82], [0.13, H - 0.04, 1.48, FRAME_W / 2 - 0.055, RAFT_TOP + H / 2, -0.82], [FRAME_W, 0.13, 1.48, 0, RAFT_TOP + H - 0.06, -0.82], [FRAME_W, 0.13, 1.48, 0, RAFT_TOP + 0.06, -0.82]]) { const gg = rb(gw, gh, gd, 0.03); gg.translate(gx, gy, gz); S.push(ptWood(gg, '#4D3225', gd > 1 ? 1.7 : 0.8, 1.2)); }
    // Тёплый войлочный задник внутри короба.
    { const g = rb(ow + 0.17, oh + 0.12, 0.055, 0.022); g.translate(0, yb + oh / 2, -1.475); FS.push(ptFelt(g, n === 0 ? '#F2D3A2' : n === 1 ? '#F6C98F' : '#E9BD92', 1.2, 1.2)); }
    // Диорама: войлочные планы отдельно от деревянных деталей.
    await breath();
    const dio = await buildDiorama(n, ow, FRAME_W, yb, oh, 0); FS.push(dio.felt); if (dio.wood) S.push(dio.wood);
    await breath();
    // Петли: бочонки на раме, полосы на створке.
    for (const yy of [yb + 0.26, yb + lh * 0.5, yb + lh - 0.26]) { const bar = new THREE.CylinderGeometry(0.045, 0.045, 0.22, segs(10, 7)); bar.translate((hingeRight ? 1 : -1) * (lw / 2 + 0.01), yy, -0.02); B.push(bar); }
    // Створка: толстые стойки и обвязка, тонкие филёнки с накладками.
    const leaf = new THREE.Group(); leaf.position.set(hingeRight ? lw / 2 : -lw / 2, yb + 0.015, -0.02); unit.add(leaf);
    const inner = new THREE.Group(); inner.position.x = hingeRight ? -lw : 0; leaf.add(inner);
    const addLeaf = (g, col) => leafW.push(ptWood(g, col, 0.9, 1.5));
    for (const sx of [0.075, lw - 0.075]) { const gg = rb(0.15, lh, 0.14, 0.03); gg.translate(sx, lh / 2, 0); addLeaf(gg, leafColor); }
    const yMid = lh * 0.47, inW = lw - 0.3;
    for (const [ry, rh] of [[0.10, 0.20], [yMid, 0.13], [lh - 0.09, 0.18]]) { const gg = rb(inW, rh, 0.14, 0.028); gg.translate(lw / 2, ry, 0); addLeaf(gg, leafColor); }
    await breath();
    const panels = [[0.20, yMid - 0.065], [yMid + 0.065, lh - 0.18]];
    for (const [p0, p1] of panels) { const ph = p1 - p0, py = (p0 + p1) / 2, pw = inW - 0.03;
      const pg = rb(pw, ph, 0.072, 0.02, 2); pg.translate(lw / 2, py, -0.014); addLeaf(pg, leafColor);
      // Накладная рамка вокруг филёнки.
      for (const [mw, mh, mx, my] of [[pw, 0.042, lw / 2, p0 + 0.022], [pw, 0.042, lw / 2, p1 - 0.022], [0.042, ph, lw / 2 - pw / 2 + 0.022, py], [0.042, ph, lw / 2 + pw / 2 - 0.022, py]]) { const mg = rb(mw, mh, 0.032, 0.011, 2); mg.translate(mx, my, 0.036); addLeaf(mg, leafColor); }
      await breath();
    }
    for (const yy of [yb + 0.26, yb + lh * 0.5, yb + lh - 0.26]) { const gg = rb(0.25, 0.082, 0.04, 0.015); gg.translate(0.125, yy - (yb + 0.015), 0.082); leafB.push(norm(gg, false)); }
    // Ручка: круглая латунная с накладкой, поворачивается вокруг оси Z на 18°.
    await breath();
    const handle = new THREE.Group(); handle.position.set(lw - 0.16, lh * 0.48, 0.07); inner.add(handle);
    { const hb = []; const plate = rb(0.115, 0.32, 0.036, 0.04); plate.translate(0, 0, 0.02); hb.push(plate); const stem = new THREE.CylinderGeometry(0.036, 0.04, 0.11, segs(12, 8)).rotateX(PI / 2); stem.translate(0, -0.015, 0.085); hb.push(stem); const knob = new THREE.LatheGeometry([[0, 0], [0.032, 0], [0.036, 0.025], [0.06, 0.035], [0.074, 0.07], [0.066, 0.092], [0.035, 0.102], [0, 0.102]].map(([xx, yy]) => new THREE.Vector2(xx, yy)), segs(16, 10)).rotateX(PI / 2); knob.translate(0, -0.015, 0.13); hb.push(knob); addMesh(handle, merge(hb), brassM, false); }
    // Сетки: дерево, войлок и латунь — по одной на материал.
    await breath();
    addMesh(unit, merge(S, true), woodColor); addMesh(unit, merge(FS, true), woodFelt); addMesh(unit, merge(B), brassM, false);
    await breath();
    addMesh(inner, merge(leafW, true), woodColor); addMesh(inner, merge(leafB), brassM, false);
    return { n, title, unit, leaf, handle, hingeRight, H, lw, lh, openAngle: 78 * PI / 180, spring: new Spring(0, springTime(F_DOOR), Z_DOOR), goalG: new Glide(0), handleS: new Spring(0, 0.2, 0.9), latch: new Soft(0, 0.25, 0.35), targetOpen: false, hold: null, kickX: new Soft(0, 0.55, 0.3), kickZ: new Soft(0, 0.55, 0.3), phase: 0 };
  }
  await breath();
  const doorsRoot = new THREE.Group(); root.add(doorsRoot);
  const doors = [];
  for (const [n, title, leafColor, H, x] of [[0, 'Горы', OAK, DOOR_H, -2.86], [1, 'Терраса', CHERRY, DOOR_H * 1.12, 0], [2, 'Город', PINE, DOOR_H, 2.86]]) { await breath(); doors.push(await makeDoor(n, title, leafColor, H, x, 0)); }
  const doorAnchor = new THREE.Object3D(); doorAnchor.position.set(0, 2.95, 0.02); doorsRoot.add(doorAnchor);
  // У каждого плота своя волна.
  { const between = (BOAT_Z - ROW_DEFS[3].z) / (ROW_DEFS[4].z - ROW_DEFS[3].z);
    for (const d of doors) { d.raftT = clamp((d.unit.position.z - ROW_DEFS[1].z) / (ROW_DEFS[2].z - ROW_DEFS[1].z), 0, 1); d.phase = d.unit.position.x * 0.17; d.wavePhase = lerp(1, 2, d.raftT) * 145 * PI / 180; d.raftHeave = 0.06 * lerp(ROW_DEFS[1].H, ROW_DEFS[2].H, d.raftT); }
    var boatWaveBetween = between;
  }

  await breath();
  /* ---------- лодка, ноутбук и герой ---------- */
  const boat = { root: new THREE.Group(), home: BOAT_HOME.clone(), scale: 1, rise: new Spring(-1.95, 0.42, 0.63), sink: new Soft(0, springTime(F_BOAT), Z_BOAT), rollK: new Soft(0, springTime(F_BOAT), Z_BOAT), pitchK: new Soft(0, 0.5, 0.35), yawS: new Spring(0, 0.55, 0.9), anchor: new THREE.Object3D() }; root.add(boat.root); boat.anchor.position.set(0, 1.02, 0); boat.root.add(boat.anchor);
  const HERO_SEAT = V(-0.22, 0.50, -0.10), HERO_SCALE = 0.90, LAPTOP_POS = V(0.54, 1.272, 0.56), LAPTOP_YAW = 1.35, LID_OPEN = 1.72;
  const lapPt = (out, lx, ly, lz) => { const c = Math.cos(LAPTOP_YAW), s = Math.sin(LAPTOP_YAW); return out.set(LAPTOP_POS.x + lx * c + lz * s, LAPTOP_POS.y + ly, LAPTOP_POS.z - lx * s + lz * c); };
  const lapXf = (g, lx, ly, lz) => { g.translate(lx, ly, lz); g.rotateY(LAPTOP_YAW); return g.translate(LAPTOP_POS.x, LAPTOP_POS.y, LAPTOP_POS.z); };
  const boatStaticW = [], boatStaticF = [], boatStaticB = [], lidW = [], lidF = [];
  await breath();
  { // Обшивка клинкер: четыре пояса досок с уступом, согнутые по обводу.
    const A = 1.62, B = 0.9, HH = 1.05, N = segs(26, 16), K = 4, pos = [], col = [], uv = [], idx = []; let base = 0;
    const plan = (x) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / A, 2.4)), 0.47), surf = (x, u, k) => B * plan(x) * (0.40 + 0.60 * Math.pow(clamp(u, 0, 1), 0.62)) + k * 0.026, tr = 0.058, tint = new THREE.Color('#D9B58A');
    for (const side of [1, -1]) for (let k = 0; k < K; k++) {
      const yL = k * HH / K - (k ? 0.026 : 0), yH = (k + 1) * HH / K + (k < K - 1 ? 0.05 : 0.025), uL = clamp(yL / HH, 0, 1), uH = clamp(yH / HH, 0, 1), br = 0.86 + 0.2 * rnd(), s0 = base;
      for (let i = 0; i <= N; i++) { const x = -A + 2 * A * i / N, zoL = surf(x, uL, k), zoH = surf(x, uH, k), ziL = Math.max(0, zoL - tr), ziH = Math.max(0, zoH - tr);
        for (const [z, yy, vv] of [[ziL, yL, uL], [zoL, yL, uL], [zoH, yH, uH], [ziH, yH, uH]]) { pos.push(x, yy, side * z); col.push(tint.r * br * (side > 0 ? 1 : 0.92), tint.g * br * (side > 0 ? 1 : 0.92), tint.b * br * (side > 0 ? 1 : 0.92)); uv.push(i / N * 2.3 + k * 0.11, vv * 1.5); }
        base += 4;
      }
      for (let i = 0; i < N; i++) { const a = s0 + i * 4, b = a + 4; for (const [p, q] of [[[1, 2], [0, 2]], [[3, 0], [0, 2]], [[2, 3], [0, 2]], [[0, 1], [0, 2]]]) { idx.push(a + p[0], b + p[0], b + p[1], a + p[0], b + p[1], a + p[1]); } }
    }
    const hull = new THREE.BufferGeometry(); hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); hull.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); hull.setIndex(idx); hull.computeVertexNormals(); const hm = woodColor.clone(); hm.side = THREE.DoubleSide; boat.hull = addMesh(boat.root, hull, hm); boat.hull.name = 'корпус';
    await breath();
    // Киль и дно под поясами.
    { const g = rb(2.72, 0.12, 0.62, 0.05); g.translate(0, 0.06, 0); boatStaticW.push(ptWood(g, '#A77B54', 2, 0.8)); }
    // Борт: дубовый поручень-планширь замкнутым контуром.
    const pts = [], M = segs(12, 8); for (let i = 0; i <= M; i++) { const x = -A + 2 * A * i / M; pts.push(V(x, HH + 0.02, B * plan(x) * 1.035 + 0.008)); } for (let i = M - 1; i >= 1; i--) { const x = -A + 2 * A * i / M; pts.push(V(x, HH + 0.02, -B * plan(x) * 1.035 - 0.008)); }
    const rimG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), segs(84, 44), 0.078, segs(10, 6), true); addMesh(boat.root, rimG, woodMat('#B98257'));
    await breath();
    // Сиденье-палуба из тёмно-синего войлока и маленькая строчка по краю.
    { const g = new THREE.CylinderGeometry(0.74, 0.80, 0.16, segs(30, 18)); g.scale(1.16, 1, 0.84); g.translate(0.05, 0.58, -0.02); boatStaticF.push(ptFelt(g, '#173B73', 1.3, 1.3)); }
    // Доска-столик перед героем, на ней ноутбук.
    { const g = rb(1.95, 0.09, 0.86, 0.035); g.translate(0.40, 1.226, 0.54); boatStaticW.push(ptWood(g, '#D2A36E', 1.6, 2.2)); for (const px of [-0.44, 0.78]) { const leg = rb(0.09, 0.46, 0.16, 0.025); leg.translate(px, 1.0, 0.50); boatStaticW.push(ptWood(leg, '#A87A52', 0.8, 0.9)); } const bar = rb(1.1, 0.07, 0.12, 0.025); bar.translate(0.25, 0.82, 0.50); boatStaticW.push(ptWood(bar, '#A87A52', 1.2, 0.7)); }
    await breath();
    // Ноутбук повёрнут к герою и зрителю: клавиатура и лапы видны, крышка с войлочной спинкой сбоку.
    { const baseG = rb(0.86, 0.075, 0.46, 0.028); lapXf(baseG, 0, 0.0375, 0); boatStaticW.push(ptWood(baseG, '#DFB27A', 1, 1.4));
      const kb = rb(0.74, 0.024, 0.36, 0.012, 2); lapXf(kb, 0, 0.086, -0.06); boatStaticF.push(ptFelt(kb, '#193D78', 0.9, 0.9));
      for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) { const k = rb(0.056, 0.022, 0.052, 0.012, 2); lapXf(k, -0.24 + c * 0.12, 0.108, r === 0 ? 0.04 : -0.185); boatStaticF.push(ptFelt(k, '#FFEBC6', 0.4, 0.4)); }
    }
    await breath();
    const lidPivot = new THREE.Group(); lapPt(lidPivot.position, 0, 0.078, 0.205); lidPivot.rotation.set(LID_OPEN, LAPTOP_YAW, 0, 'YXZ'); boat.root.add(lidPivot); boat.lid = lidPivot;
    { const shell = rb(0.86, 0.062, 0.44, 0.026); shell.translate(0, 0.031, -0.22); lidW.push(ptWood(shell, '#DFB27A', 1, 1.4));
      const backP = rb(0.74, 0.018, 0.33, 0.014, 2); backP.translate(0, 0.07, -0.22); lidF.push(ptFelt(backP, '#FFEBC6', 0.8, 0.8));
      const dot = new THREE.CylinderGeometry(0.08, 0.08, 0.016, segs(18, 10)); dot.translate(0, 0.082, -0.22); lidF.push(ptFelt(dot, '#3159B7', 0.5, 0.5));
      const inner = rb(0.72, 0.014, 0.31, 0.012, 2); inner.translate(0, -0.008, -0.22); lidF.push(ptFelt(inner, '#2C55A8', 0.8, 0.8)); }
    await breath();
    // Латунь лодки: рым-кольцо на борту и петля крышки.
    { const eyeG = new THREE.CylinderGeometry(0.062, 0.062, 0.05, segs(10, 7)).rotateX(PI / 2); eyeG.translate(1.0, 1.03, 0.69); boatStaticB.push(norm(eyeG, false)); const ringG = new THREE.TorusGeometry(0.13, 0.028, segs(10, 6), segs(24, 14)); ringG.rotateY(-0.55); ringG.rotateZ(0.22); ringG.translate(1.0, 0.905, 0.715); boatStaticB.push(norm(ringG, false)); const hg = new THREE.CylinderGeometry(0.03, 0.03, 0.28, segs(10, 6)).rotateZ(PI / 2); lapXf(hg, 0, 0.082, 0.205); boatStaticB.push(norm(hg, false)); }
    await breath();
    addMesh(boat.root, merge(boatStaticW, true), woodColor); addMesh(boat.root, merge(boatStaticF, true), woodFelt); addMesh(boat.root, merge(boatStaticB), brassM, false);
    await breath();
    addMesh(lidPivot, merge(lidW, true), woodColor); addMesh(lidPivot, merge(lidF, true), woodFelt);
  }
  const lidKick = new Soft(0, springTime(F_LID), Z_LID), lidClose = new Glide(1), holdGlide = new Glide(0);
  const keysL = lapPt(V(), 0.24, 0.102, 0.04), lidHoldLocal = V(0.40, 0.025, -0.12), tableR = V(-0.36, 1.38, 0.6); // левая лапа на клавишах, правая опирается на столик: до клавиш ей не дотянуться
  const gripL = V().copy(keysL), gripR = V(), gripLW = V(), gripRW = V();

  await breath();
  /* ---------- пелена на стыке ---------- */
  const veilMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uC: { value: new THREE.Vector3(0.19, 0.35, 0.72) }, uK: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy * 2., 0., 1.); }', fragmentShader: 'uniform vec3 uC; uniform float uK; void main() { gl_FragColor = vec4(uC, uK); }' });
  const veils = [scene, stage.scene].map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), veilMat); m.frustumCulled = false; m.renderOrder = 999; m.visible = false; s.add(m); return m; });

  await breath();
  /* ---------- состояние и пружины ---------- */
  const cam = still(flat(stage.view('board'))), saved = { parent: null, p: V(), q: new THREE.Quaternion(), s: V(1, 1, 1) };
  let mode = 'board', path = null, pt = 0, joint = -1, done = null, T = 0, visits = 0, events = [], veil = 0, enterFresh = false, introClosed = false, gazeGoal = 'laptop', gazeSeq = 0, gazeNext = 0, autoArmed = false;
  let sea = null, warming = false;
  const auto = { nextDoor: 0, nextAt: 0, door: -1, closeAt: 0 };
  const balance = { z: new Soft(0, 0.36, 0.35), x: new Soft(0, 0.36, 0.35) };
  const bodyYaw = new Spring(0, 0.5, 0.85), bodyPitch = new Spring(0, 0.5, 0.8), armLag = new Spring(0, 0.45, 0.9);
  const bodyYawGoal = new Glide(0), bodyPitchGoal = new Glide(0.06), armGoal = new Glide(0);
  const lookAt = { laptop: [0.50, -0.24], you: [0.22, 0.09], door0: [-0.98, 0.04], door1: [0.9, 0.07], door2: [1.02, 0.06] };
  const bodyGoal = { laptop: 0.16, you: 0.0, door0: -0.42, door1: 0.34, door2: 0.5 }, bodyLean = { laptop: 0.06, you: 0.01, door0: 0.0, door1: 0.02, door2: 0.03 };
  const t1 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eu = new THREE.Euler();
  let rndState = seeded(913);

  /** Калибровка импульса пружины: какой velocity даёт нужный первый перелёт. */
  function impulseGain(f, zeta) { const s = new Soft(0, springTime(f), zeta); s.kick(1); let peak = 0; for (let i = 0; i < 2400; i++) { s.update(1 / 120); if (Math.abs(s.x) > peak) peak = Math.abs(s.x); } return peak; }
  const gainWave = impulseGain(F_WAVE, Z_WAVE), gainBoat = impulseGain(F_BOAT, Z_BOAT), gainLid = impulseGain(F_LID, Z_LID), gainRaft = impulseGain(0.75 / 0.55, 0.3);
  await breath();
  const boatHome = () => { boat.home.set(...(wide() ? [-0.33, 1.0, BOAT_Z] : [-1.03, 1.18, BOAT_Z])); boat.scale = wide() ? 1 : 0.8; };
  const queue = (at, fn) => { events.push({ t: at, fn }); events.sort((a, b) => a.t - b.t); };
  const gazeLook = (kind) => { const l = lookAt[kind] ?? lookAt.laptop; return kind === 'you' && !wide() ? [0.05, 0.1] : l; };

  function setGaze(kind, at) {
    gazeGoal = kind; const seq = ++gazeSeq, lk = gazeLook(kind);
    if (kind === 'laptop') { gazeNext = at + 4.2 + 2.4 * rndState(); } else if (kind === 'you') { gazeNext = at + 1.25 + 0.7 * rndState(); } else { gazeNext = at + 1e9; }
    queue(at + 0.07, () => { if (seq === gazeSeq) hero.look(lk[0], lk[1], 0.62); }); // взгляд ведёт голову на 70 мс
    queue(at + 0.18, () => { if (seq !== gazeSeq) return; bodyYawGoal.to(bodyGoal[kind] ?? 0, 0.52); bodyPitchGoal.to(bodyLean[kind] ?? 0.04, 0.48); }); // голова ведёт корпус на 110 мс
    queue(at + 0.27, () => { if (seq === gazeSeq) armGoal.to(bodyGoal[kind] ?? 0, 0.46); }); // руки догоняют корпус на 90 мс
  }
  function armAuto(at) { autoArmed = true; auto.nextAt = at + 7 + 3 * rndState(); }
  const pending = (fn, dt) => { events.push({ t: T + dt, fn, lazy: true }); events.sort((a, b) => a.t - b.t); };

  const doorPan = (d) => (d.n === 0 ? -0.28 : d.n === 2 ? 0.28 : 0);
  const doorRate = (d) => clamp(1.12 - (d.H - 2.8) * 0.15, 0.9, 1.15);
  function pulseHandle(d, at) { queue(at, () => { d.handleS.to(-18 * PI / 180, 0.2); sfx.play('R11', { gain: 0.62, rate: doorRate(d), pan: doorPan(d) }); }); queue(at + 0.22, () => { d.handleS.to(0, 0.28); }); }
  function kickRaft(d, k = 1, at = T) { pending(() => { d.kickX.kick(k * (3.2 * PI / 180) / gainRaft); d.kickZ.kick(-k * (2.0 * PI / 180) / gainRaft); d.latch.kick(k * 0.8 / gainRaft); }, at - T + 0.15); }
  function openDoor(n, at, hold = 'manual') {
    const d = doors[n]; if (d.targetOpen) return; d.targetOpen = true; d.hold = hold;
    pulseHandle(d, at); queue(at + 0.09, () => { if (d.targetOpen) { d.goalG.to(d.openAngle, 0.30); sfx.play('R10', { gain: 0.5, rate: doorRate(d), pan: doorPan(d) }); } }); // створка идёт на 78° через 90 мс, разгон мягкий
    kickRaft(d, 1, at); queue(at + 0.03, () => setGaze('door' + n, at + 0.03));
  }
  function closeDoor(n, at) {
    const d = doors[n]; if (!d.targetOpen) return; d.targetOpen = false; d.hold = null;
    pulseHandle(d, at); queue(at + 0.09, () => { if (!d.targetOpen) { d.goalG.to(0, 0.30); sfx.play('R10', { gain: 0.56, rate: doorRate(d) * 0.94, pan: doorPan(d) }); } });
    const dir = Math.sign(d.spring.x) || 1; kickRaft(d, -dir, at); queue(at + 0.52, () => { d.latch.kick(0.55); d.handleS.kick(-0.8); sfx.play('R11', { gain: 0.48, rate: doorRate(d) * 0.92, pan: doorPan(d) }); }); // мягкая защёлка при закрытии
    queue(at + 0.55, () => { if (gazeGoal === 'door' + n) setGaze('laptop', at + 0.55); });
  }

  function resetFresh() {
    T = 0; events = []; enterFresh = true; introClosed = false; autoArmed = false; auto.door = -1; auto.nextDoor = 0; gazeGoal = 'laptop'; gazeSeq++;
    for (const d of doors) { d.targetOpen = false; d.hold = null; d.spring.set(0); d.goalG.set(0); d.handleS.set(0); d.latch.set(0); d.kickX.set(0); d.kickZ.set(0); }
    boat.rise.set(-1.95); boat.sink.set(0); boat.rollK.set(0); boat.pitchK.set(0); boat.yawS.set(0);
    lidKick.set(0); lidClose.set(1); holdGlide.set(0); bodyYaw.set(0); bodyPitch.set(0.06); armLag.set(0); bodyYawGoal.set(0); bodyPitchGoal.set(0.06); armGoal.set(0); balance.z.set(0); balance.x.set(0); gazeNext = 1e9;
    queue(0.62, () => hero.arms.show(0.55)); // руки появляются под пеленой, пока лодка ещё за гребнем
    queue(1.35, () => boat.rise.to(0, 0.42)); // лодка выходит из-за волны и оседает на 8%
    queue(1.95, () => { openDoor(1, 1.95, 'intro'); }); // герой поднимает голову, центральная дверь открывается
  }

  function swap(inside) {
    if (inside === api.active) return; api.active = inside;
    if (inside) {
      saved.parent = hero.root.parent; saved.p.copy(hero.root.position); saved.q.copy(hero.root.quaternion); saved.s.copy(hero.root.scale);
      boat.root.add(hero.root); hero.root.scale.setScalar(HERO_SCALE); hero.root.quaternion.identity();
      hero.hat.off(0.01); hero.hat.finish(); hero.squash(0);
      if (!warming && !sea) sea = sfx.loop('R25', { gain: 0.22 });
    } else {
      if (sea) { sea.stop(0.4); sea = null; }
      events = []; hero.arms.grow.set(0); hero.hat.off(0.01); hero.hat.finish(); hero.squash(0);
      (saved.parent ?? stage.scene).add(hero.root); hero.root.position.copy(saved.p); hero.root.quaternion.copy(saved.q); hero.root.scale.copy(saved.s);
    }
    hero.root.updateMatrixWorld(true); hero.still();
  }

  const introEnd = 3.0, introAt = 1.0; // introAt: с какой секунды вступления начинается мир на стыке: лодка всплывает, когда камера поднимает взгляд

  function finishIntro() {
    T = Math.max(T, introEnd); let guard = 0; while (events.length && events[0].t <= T + 1e-6 && guard++ < 200) events.shift().fn();
    boat.rise.set(0); lidClose.set(1); lidKick.set(0); holdGlide.set(0); balance.z.set(0); balance.x.set(0);
    for (const d of doors) { const a = d.targetOpen ? d.openAngle : 0; d.goalG.set(a); d.spring.set(a); d.handleS.set(0); d.latch.set(0); d.kickX.set(0); d.kickZ.set(0); }
    bodyYawGoal.finish(); bodyPitchGoal.finish(); armGoal.finish(); bodyYaw.set(bodyYawGoal.x); bodyPitch.set(bodyPitchGoal.x); armLag.set(armGoal.x); hero.arms.grow.set(1); hero.finish();
  }

  /* ---------- вход и выход ---------- */
  const settle = (ok) => { const d = done; done = null; d?.(ok); };
  const go = (keys, jt, fresh = false) => { path = new Path({ p: [...cam.p], v: [...cam.v], a: [...cam.a] }, keys); pt = 0; joint = jt; enterFresh = fresh; return new Promise((r) => { done = r; }); };
  function enter({ from } = {}) {
    if (mode === 'in' || mode === 'enter') return Promise.resolve(mode === 'in'); settle(false); if (mode === 'board') Object.assign(cam, still(flat(from ?? stage.view('board'))));
    const fresh = mode === 'board', quick = visits > 0; mode = 'enter'; const f = finalView();
    if (api.active) { intro(0.05, 0.85); return go([{ t: 1.25, p: flat(f) }], -1); }
    const h = boardHero().p, k = quick || !fresh ? 0.74 : phone ? 1.04 : 1, s = hero.root.scale.x; visits++;
    hero.look(0.34 * SIDE, 0.5, 0.8);
    resetFresh();
    if (!fresh && cam.p[2] < h.z + 11) return go(diveLowKeys(h, JOINT, flat(f), SIDE), 1.25, true);
    return go(diveKeys(h, s, k, JOINT, flat(f), SIDE), DIVE * k, true);
  }
  const intro = (from, k = 1) => { // быстрый возврат внутрь: мир уже живёт, камера просто доезжает
    events = [[0.1, () => hero.look(0.12, -0.25, 0.5)], [0.3, () => hero.arms.show(0.55 * k)], [0.5, () => setGaze('laptop', 0.5)]].map(([t, f]) => [t * (k < 1 ? 0.85 : 1) + from, f]); T = Math.max(T, 0); for (const [t, fn] of events) queue(t, fn);
  };
  function exit({ to } = {}) {
    if (mode === 'board' || mode === 'exit') return Promise.resolve(mode === 'board'); settle(false); const q = mode === 'enter' ? 1.28 : 1; mode = 'exit'; events = []; const b = flat(to ?? stage.view('board'));
    if (!api.active) { hero.look(0, 0, 0.6); return go([{ t: 1.25, p: b }], -1); }
    // Внутри мира: герой прижимает крышку 0–0.20 с, дверь закрывается 0.15–0.45, камера тем временем ныряет к стыку.
    events = [];
    queue(0, () => { lidClose.to(0, 0.20); holdGlide.to(0, 0.15); sfx.play('R09', { m: 'M2', gain: 0.55, rate: 1.1, delay: 0.2 }); }); // крышка касается основания через 0.2 с
    queue(0.15, () => { for (const d of doors) { if (d.targetOpen) { closeDoor(d.n, T); auto.door = -1; } } autoArmed = true; auto.nextAt = 1e12; });
    hero.look(0.18, -0.06, 0.55);
    return go(riseKeys(cam.p, boardHero().p, q, JOINT, b, SIDE), RISE * q);
  }
  const arrive = () => { path = null; const ok = mode === 'enter' ? 'in' : 'board'; mode = ok; if (ok === 'board') hero.look(0, 0, 0.6); settle(true); };
  const boardHero = () => hero.root.parent === boat.root ? saved : { p: hero.root.position };
  const WHOOSH = 0.52; // громкая середина «вжуха» приходится на стык
  function move(dt) {
    if (path) {
      const before = pt; pt = Math.min(path.end, pt + dt); path.at(pt, cam);
      if (joint >= 0 && before < joint - WHOOSH && pt >= joint - WHOOSH) sfx.play('R03');
      if (joint >= 0 && before < joint && pt >= joint) {
        const inside = mode === 'enter'; swap(inside);
        if (inside) { T = Math.max(T, introAt); if (enterFresh) { gazeSeq++; hero.look(lookAt.laptop[0], lookAt.laptop[1], 0); } bodyYaw.set(0); bodyPitch.set(0.06); bodyYawGoal.set(0); bodyPitchGoal.set(0.06); armLag.set(0); armGoal.set(0); }
        else { events = []; hero.look(0.8 * SIDE, 0.35, 0); hero.look(0.3 * SIDE, 0.3, 0.8); hero.kick(1.3); }
      }
      veil = joint < 0 ? 0 : pt < joint ? ss(pt, joint - 0.15, joint - 0.01) : 1 - ss(pt, joint + 0.01, joint + 0.19);
      if (pt >= path.end) { const e = path.K.at(-1).p; Object.assign(cam, still(e)); arrive(); }
    } else if (veil) veil = 0;
    veilMat.uniforms.uK.value = veil; for (const v of veils) v.visible = veil > 0.001;
  }

  /* ---------- жизнь мира ---------- */
  function updateGrips() {
    // Точка хвата слева: клавиша или край крышки, если лапа её придерживает.
    boat.root.updateWorldMatrix(true, true);
    t1.copy(lidHoldLocal).applyMatrix4(boat.lid.matrixWorld); boat.root.worldToLocal(t1);
    gripL.lerpVectors(keysL, t1, holdGlide.x); gripR.copy(tableR);
    gripLW.copy(gripL).applyMatrix4(boat.root.matrixWorld); gripRW.copy(gripR).applyMatrix4(boat.root.matrixWorld);
  }
  function live(dt) {
    T += dt; while (events.length && events[0].t <= T + 1e-9) events.shift().fn();
    const tW = T, w = 2 * PI / 3.8, w2 = 2 * PI / 7.1;
    boatHome();
    // Волны: соседи в фазе 145°, медленная добавка 1.5% за 7.1 с, пружина на всплеск.
    for (const r of rows) {
      const sx = 0.04 * waveLen * Math.sin(w * tW + r.phase) + 0.015 * waveLen * Math.sin(w2 * tW + r.phase * 0.63 + 0.4);
      const sy = 0.06 * r.H * Math.sin(w * tW + r.phase + 0.35) + 0.015 * r.H * Math.sin(w2 * tW + r.phase * 0.51 + 1.2) + r.lift.update(dt);
      r.group.position.set(r.baseX + sx, sy, r.z);
    }
    // Двери, плоты и ручки.
    for (const d of doors) {
      const ph = d.wavePhase, ti = (T - 0.1);
      const heave = 0.06 * (d.raftHeave / 0.06) * 0.42 * Math.sin(w * ti + ph + 0.35) + 0.015 * d.raftHeave * Math.sin(w2 * ti + ph * 0.5 + 1.2);
      const rx = 0.0227 * Math.sin(w * ti + ph + 0.9) + 0.007 * Math.sin(2 * w * ti + ph + 0.3) + d.kickX.update(dt);
      const rz = 0.0227 * Math.sin(w * ti + ph + 2.4) + 0.006 * Math.sin(2 * w * ti + ph + 1.7) + d.kickZ.update(dt);
      d.unit.position.y = DOOR_BASE + heave + 0.018 * Math.sin(w2 * ti + ph);
      d.unit.rotation.set(rx, 0, rz, 'XYZ');
      d.spring.goal = d.goalG.update(dt); d.spring.zeta = d.targetOpen ? Z_DOOR : lerp(Z_DOOR, 1.5, clamp(1 - d.spring.x / d.openAngle, 0, 1)); // закрытая створка гасит остаток колебаний
      const ang = d.spring.update(dt);
      const openF = clamp(ang / d.openAngle, 0, 1.2);
      const sway = openF * (0.018 * Math.sin(0.9 * T + d.n * 1.9) + 0.006 * Math.sin(1.8 * T + d.n));
      d.leaf.rotation.y = (d.hingeRight ? 1 : -1) * (ang + sway); // наружу, к зрителю
      d.handleS.update(dt); d.latch.update(dt);
      d.handle.rotation.z = d.handleS.x + d.latch.x;
    }
    // Лодка: местная волна с задержкой 140 мс, крен ±3°, нос ±4% высоты борта.
    const tl = T - 0.14, ib = boatWaveBetween, phaseB = lerp(3, 4, ib) * 145 * PI / 180, Hb = lerp(ROW_DEFS[3].H, ROW_DEFS[4].H, ib);
    const waveY = 0.06 * Hb * Math.sin(w * tl + phaseB + 0.35) + 0.015 * Hb * Math.sin(w2 * tl + phaseB * 0.51 + 1.2);
    const rollIdle = 0.043 * Math.sin(w * tl + phaseB + 0.65) + 0.008 * Math.sin(2 * w * tl + phaseB + 1.25) + 0.004 * Math.sin(w2 * tl + 0.7);
    const pitchIdle = 0.026 * Math.sin(w * tl + phaseB + 2.05) + 0.008 * Math.sin(2 * w * tl + phaseB + 0.4);
    const rise = boat.rise.update(dt), sink = boat.sink.update(dt), rk = boat.rollK.update(dt), pk = boat.pitchK.update(dt), yawB = boat.yawS.update(dt);
    const press = 0.012 * Math.sin(w * tl + phaseB + 2.6) + 0.005 * Math.sin(2 * w * tl + phaseB + 0.5);
    const roll = rollIdle + rk, pitch = pitchIdle + pk + press * 0.25, yaw = yawB + 0.018 * Math.sin(0.37 * T) + 0.008 * Math.sin(0.74 * T + 1.1);
    boat.root.position.set(boat.home.x, boat.home.y + rise + waveY - sink, boat.home.z);
    boat.root.rotation.set(roll, yaw, pitch, 'YXZ'); boat.root.scale.setScalar(boat.scale);
    // Ноутбук: крышка и лапа, придерживающая край.
    const lk = lidKick.update(dt), lc = lidClose.update(dt); holdGlide.update(dt);
    boat.lid.rotation.set(LID_OPEN * lc + lk * lc, LAPTOP_YAW, 0, 'YXZ');
    // Герой: корпус догоняет взгляд, голова компенсирует 60% крена лодки.
    bodyYaw.goal = bodyYawGoal.update(dt); bodyPitch.goal = bodyPitchGoal.update(dt); armLag.goal = armGoal.update(dt);
    const by = bodyYaw.update(dt), bp = bodyPitch.update(dt), al = armLag.update(dt), bz = balance.z.update(dt), bx = balance.x.update(dt);
    const breathe = 0.010 * Math.sin(T * 1.7) + 0.005 * Math.sin(T * 3.4 + 0.8);
    hero.root.position.set(HERO_SEAT.x, HERO_SEAT.y, HERO_SEAT.z);
    hero.root.rotation.set(bp + 0.018 * Math.sin(w * tl + phaseB + 2.1) + bx, by + 0.025 * Math.sin(0.41 * T) + 0.012 * Math.sin(0.82 * T + 0.6), bz + 0.012 * Math.sin(0.53 * T + 0.9), 'YXZ');
    hero.squash(breathe + 0.01 * Math.sin(w * tl + phaseB));
    hero.update(dt);
    hero.head.rotation.x -= 0.6 * roll; // голова держит горизонт на 60%
    // Руки: ладони точно на клавишах или на краю крышки, дуга рук догоняет корпус.
    updateGrips();
    const g = hero.arms.grow.x, sagBase = 0.085 + 0.03 * Math.abs(al) + 0.012 * Math.sin(T * 1.8 + 0.4);
    hero.arms.right.sag = sagBase; hero.arms.left.sag = sagBase + 0.012 * Math.sin(T * 1.5 + 1.1);
    hero.root.updateMatrixWorld(true);
    const aimArm = (arm, world) => { arm.aim(world); arm.target.lerpVectors(arm.rest, arm.target, g); arm.place(g); };
    // Небольшое покачивание ладоней остаётся в пределах 0.02 от точки хвата.
    aimArm(hero.arms.left, gripLW);
    aimArm(hero.arms.right, gripRW);
    for (const [arm, s] of [[hero.arms.left, 1], [hero.arms.right, -1]]) { q1.setFromEuler(eu.set(-0.32 + 0.05 * Math.sin(T * 1.9 + s), 0, -s * 0.12)); arm.hand.quaternion.slerpQuaternions(q2.identity(), q1, g); }
    // Взгляд: обычно в ноутбук, иногда на зрителя; на открытую дверь — отдельно.
    if (gazeGoal === 'laptop' && T >= gazeNext && mode !== 'exit') { setGaze('you', T); }
    else if (gazeGoal === 'you' && T >= gazeNext && mode !== 'exit') { setGaze('laptop', T); }
    // Автоматические двери: раз в 7–10 с следующая, открыта 3–4 с, одновременно не больше одной.
    if (!introClosed && T >= 5.0) {
      introClosed = true; const d = doors[1]; if (d.hold === 'intro') { closeDoor(1, T); if (!autoArmed) armAuto(T); }
    }
    if (introClosed && !autoArmed && doors[1].hold !== 'intro') armAuto(T);
    if (autoArmed && T >= auto.nextAt) {
      if (auto.door < 0) {
        const free = doors.every((d) => !d.targetOpen && Math.abs(d.spring.x) < 0.03);
        if (free) { const n = auto.nextDoor; auto.nextDoor = (n + 1) % 3; openDoor(n, T, 'auto'); auto.door = n; auto.closeAt = T + 3 + rndState(); }
        else auto.nextAt = T + 0.35;
      }
    }
    if (auto.door >= 0) {
      const d = doors[auto.door];
      if (d.hold !== 'auto') auto.door = -1;
      else if (T >= auto.closeAt) { auto.door = -1; closeDoor(d.n, T); armAuto(T); }
    }
    // Клавиши, экран и буквы: те же пружины, что у общего набора.
    for (const l of letters) { const u = l.userData; l.position.set(u.x, u.hop.update(dt), 0); l.rotation.z = u.tilt.update(dt); }
    screen.root.rotation.y = screen.yaw + screen.spin.update(dt); screen.tilt.rotation.x = -0.09 + screen.rock.update(dt); screen.root.position.y = screen.home.y + Math.max(0, screen.hop.update(dt));
    root.updateMatrixWorld(true);
  }

  const screenHomeSet = (d) => { // положение причала и стенда
    const y = d ? 1.02 : 0.64, x = d ? 3.34 : 1.16, z = PIER_Z;
    pier.position.set(x, y, z); pier.scale.set(d ? 1 : 0.76, 1, d ? 1 : 0.84);
    screen.home.set(x, y, z); screen.root.position.copy(screen.home); screen.root.scale.setScalar(d ? 0.78 : 0.59); screen.yaw = d ? -0.24 : -0.13;
    boatHome(); boat.root.scale.setScalar(boat.scale);
  };
  function layout() {
    const d = wide();
    word.position.set(d ? -0.55 : -0.02, d ? 6.10 - 1.22 * 0.56 : 4.835 - 1.22 * 0.39, -7.05); word.scale.setScalar(d ? 0.56 : 0.39);
    doorsRoot.position.set(d ? 0 : -0.04, d ? 0 : 1.46, -2.6); doorsRoot.scale.setScalar(d ? 1 : 0.55);
    screenHomeSet(d);
    if (mode === 'in') Object.assign(cam, still(flat(finalView())));
  }

  /* ---------- отклик на нажатие ---------- */
  const waveKick = (n, peak, at = T, vol = 1) => { const r = rows[n]; if (!r) return; queue(at, () => { r.lift.kick(peak / gainWave); sfx.play('R12', { gain: clamp(0.3 + peak * 0.8, 0.25, 0.95) * vol, rate: clamp(1.18 - (r.H - 1.3) * 0.105, 0.88, 1.2) }); }); };
  const poke = (name, x = rndState() - 0.5) => {
    if (!api.active || !name) return false; const n = +(/\d+$/.exec(name)?.[0] ?? -1), kind = name.replace(/\d+$/, ''), k = Math.sign(x || 1);
    if (kind === 'door') { const d = doors[n < 0 ? 0 : n % 3], at = T; if (d.targetOpen) { if (auto.door === d.n) { auto.door = -1; armAuto(at); } closeDoor(d.n, at); } else { if (!autoArmed && introClosed) { /* ждём своей очереди */ } openDoor(d.n, at, 'manual'); } return true; }
    if (kind === 'boat') { const at = T; boat.sink.kick((0.126 / gainBoat)); boat.rollK.kick(k * (6 * PI / 180) / gainBoat); boat.pitchK.kick(-k * 0.018); sfx.play('R09', { m: 'M2', gain: 0.72, rate: 0.92 }); sfx.play('R22', { gain: 0.55, rate: 0.95 }); queue(at + 0.10, () => { balance.z.kick(-k * (6 * PI / 180) / gainBoat * 0.72); balance.x.kick(0.02); hero.kick(0.8); sfx.play('R07', { gain: 0.45, rate: 1.0 }); }); return true; } // просадка 12%, крен 6°, герой балансирует через 100 мс
    if (kind === 'laptop') { const kick = (14 * PI / 180) / gainLid * 1.13; lidKick.kick(kick); sfx.play('R09', { m: 'M2', gain: 0.58, rate: 1.12 }); queue(T + 0.065, () => { holdGlide.to(1, 0.16); lidKick.kick(-kick * 0.3); sfx.play('R07', { gain: 0.42, rate: 1.08 }); }); queue(T + 0.66, () => { holdGlide.to(0, 0.3); }); return true; } // крышка на 14°, лапа придерживает через 65 мс
    if (kind === 'wave') { const i = n < 0 ? rows.length - 1 : n % rows.length, peak = 0.18 * rows[i].H; waveKick(i, peak, T); for (const j of [i - 1, i + 1]) if (j >= 0 && j < rows.length) waveKick(j, peak * 0.65, T + 0.115, 0.65); return true; } // подъём 18%, соседи через 115 мс с потерей 35%
    if (kind === 'hero') { hero.kick(2.6); setGaze('you', T); sfx.play('R07', { gain: 0.9, rate: 0.85 }); return true; }
    if (kind === 'screen') { screen.spin.kick(k * 2.2); screen.rock.kick(-1.1); screen.hop.kick(2.4); sfx.play('R09', { m: 'M5', gain: 0.9 }); return true; }
    if (kind === 'letter' || kind === 'word') { sfx.play('R07', { gain: 0.8, rate: n < 0 ? 0.9 : 1.1 }); letters.forEach((l, i) => { const near = n < 0 ? 1 : Math.exp(-Math.abs(i - n) * 1.1); l.userData.hop.kick(3.2 * near); l.userData.tilt.kick((i % 2 ? 1 : -1) * 1.3 * near); }); return true; }
    return false;
  };
  const ray = new THREE.Raycaster(), hitP = V(), pickMeshes = [], pickNames = new Map();
  // Точный выбор по видимым сеткам: ближайшее пересечение луча с геометрией, а не с её габаритом.
  const pickAdd = (o, name) => o.traverse((m) => { if (m.isMesh && m.geometry && !pickNames.has(m)) { pickNames.set(m, name); pickMeshes.push(m); } });
  pickAdd(hero.root, 'hero'); pickAdd(boat.lid, 'laptop'); pickAdd(boat.root, 'boat'); pickAdd(screen.tilt, 'screen');
  rows.forEach((r, i) => pickAdd(r.group, 'wave' + i)); letters.forEach((l, i) => pickAdd(l, 'letter' + i));
  doors.forEach((d) => pickAdd(d.unit, 'door' + d.n));
  const isLaptopBase = (p) => { const q = boat.root.worldToLocal(hitP.copy(p)); const dx = q.x - LAPTOP_POS.x, dz = q.z - LAPTOP_POS.z, c = Math.cos(LAPTOP_YAW), s = Math.sin(LAPTOP_YAW); return Math.abs(dx * c - dz * s) <= 0.5 && Math.abs(dx * s + dz * c) <= 0.34 && q.y >= 1.24 && q.y <= 1.43; };
  const pick = (x, y) => {
    if (!api.active) return null; stage.camera.updateMatrixWorld(); root.updateMatrixWorld(true); ray.setFromCamera({ x, y }, stage.camera);
    for (const h of ray.intersectObjects(pickMeshes, false)) {
      const o = h.object; let vis = true; for (let q = o; q; q = q.parent) if (!q.visible) { vis = false; break; }
      if (!vis) continue;
      const name = pickNames.get(o); return name === 'boat' && isLaptopBase(h.point) ? 'laptop' : name;
    }
    return null;
  };

  const view = { at: [0, 0, 0], to: [0, 0, 0], fov: 38 }, tmp = still(cam.p), pack = (p) => { for (let i = 0; i < 3; i++) { view.at[i] = p[i]; view.to[i] = p[i + 3]; } view.fov = p[6]; return view; };
  const api = {
    scene, root, active: false, ready: null, enter, exit, poke, pick, layout,
    get mode() { return mode; },
    camera(t) { return pack(t === undefined || !path ? cam.p : path.at(t, tmp).p); },
    finish() {
      if (!path) return;
      if (joint >= 0 && pt < joint) swap(mode === 'enter');
      const inside = mode === 'enter', endP = path.K.at(-1).p;
      pt = path.end; Object.assign(cam, still(endP)); veil = 0; arrive();
      if (inside) { if (enterFresh) finishIntro(); else { for (const e of events.splice(0)) e[1](); hero.finish(); boat.rise.set(0); lidClose.set(1); holdGlide.set(0); } }
      move(0); if (api.active) live(0); hero.finish();
    },
    resize() { layout(); if (mode === 'in') Object.assign(cam, still(flat(finalView()))); },
    update(dt) { move(dt); if (api.active) live(dt); else hero.update(dt); },
    render() { const c = api.camera(); stage.look(c.at, c.to, c.fov); stage.renderer.render(api.active ? scene : stage.scene, stage.camera); },
    async warm() { await api.ready; warming = true; swap(true); resetFresh(); T = 0; const c = finalView(); stage.look(c.at, c.to, c.fov); live(0); stage.renderer.render(scene, stage.camera); swap(false); warming = false; hero.update(0); },
    probes() {
      const c = cam.p, o = { 'камера': c.slice(0, 3), 'точка взгляда': c.slice(3, 6), ...(hero.root.parent === boat.root ? hero.probes() : {}) }; if (!api.active) return o;
      o['лодка'] = boat.root.getWorldPosition(t1).toArray(); o['лодка поворот'] = boat.root.getWorldQuaternion(q1).toArray();
      doors.forEach((d) => { o['дверь' + d.n + ' плот'] = d.unit.getWorldPosition(t1).toArray(); o['дверь' + d.n + ' створка'] = d.leaf.getWorldQuaternion(q1).toArray(); });
      rows.forEach((r, i) => { o['волна' + i] = r.group.getWorldPosition(t1).toArray(); });
      o['хват левой'] = gripLW.toArray(); o['хват правой'] = gripRW.toArray();
      o['экран'] = screen.tilt.getWorldQuaternion(q1).toArray();
      return o;
    },
    debug: { O, J, rows, doors, doorsRoot, boat, screen, pier, word, letters, lidKick, lidClose, holdGlide, boatWaveBetween, anchors: { word: wordAnchor, doors: doorAnchor, boat: boat.anchor, stand: screenAnchor }, screenHomeSet, final: finalView, get veil() { return veil; }, get T() { return T; }, get gaze() { return gazeGoal; }, get auto() { return auto; }, finalRel },
  };
  await breath();
  api.ready = Promise.all(waits); layout(); resetFresh(); return api;
}
