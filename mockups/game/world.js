// Общий мир острова: войлочный пол со стеной без углов, слово из букв, стенд с экраном и влёт с поля.
// Всё, что есть только у одного мира, добавляют hooks; здесь механика стыка, камеры и отклика на нажатие.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Soft, seeded } from './hero.js';
import { clamp, lerp, ss } from './motion.js';
import { sfx } from './sound.js';
import { breath } from './breath.js';
import feltCol from './assets/prepka-felt.jpg';
import feltNor from './assets/prepka-felt-n.jpg';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, FELT_Y = 0.2;

/* ---------- путь камеры ---------- */
/** Кривая через ключи { t, p: [семь чисел] }: откуда, куда, угол. Начинается с текущей скорости и ускорения, скорость и ускорение непрерывны. */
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

// Ключи пролёта, общие для миров. h: место фигурки на поле, J: ключ стыка над своим островом (семь чисел), f: вид мира, b: вид поля.
// side = -1 зеркалит дугу: облёт слева, когда остров лежит левее фигурки и правая дуга прошла бы сквозь неё.
/** Стык по времени входа и выхода, секунды при обычном темпе. */
export const DIVE = 1.73, RISE = 0.86;
/** Вход: дуга сбоку, над плечом фигурки, над макушкой, в остров. s: размер фигурки, k: темп. */
export const diveKeys = (h, s, k, J, f, side = 1) => [
  { t: 1.05 * k, p: [h.x + 3.6 * side, 9.2, h.z + 9.6, h.x + 0.1 * side, 0.2 + 1.15 * s, h.z, 36] },
  { t: 1.34 * k, p: [h.x + 2.35 * side, 4.8, h.z + 3.1, h.x + 0.6 * side, 0.9, h.z - 1.6, 36] },
  { t: DIVE * k, p: [...J] },
  { t: 2.68 * k, p: f }];
/** Вернули с полпути, камера ещё низко: отдельный подход, без отлёта назад. Стык на 1.25 с. */
export const diveLowKeys = (h, J, f, side = 1) => [{ t: 0.85, p: [h.x + 2.35 * side, 4.8, h.z + 3.1, h.x + 0.6 * side, 0.9, h.z - 1.6, 36] }, { t: 1.25, p: [...J] }, { t: 2.2, p: f }];
/** Выход: камера ныряет к точке стыка и поднимается уже над полем. c: где камера сейчас, q: темп. */
export const riseKeys = (c, h, q, J, b, side = 1) => [
  { t: (q > 1 ? 0.57 : 0.5) * q, p: [lerp(c[0], J[0], 0.42) - 0.9, lerp(c[1], J[1], 0.4), lerp(c[2], J[2], 0.34), lerp(c[3], J[0], 0.4) - 0.5, J[4] + 0.4, lerp(c[5], J[2], 0.52), 35] },
  { t: RISE * q, p: [J[0] - 0.1, J[1] + 0.05, J[2] + 0.1, J[3] + 0.1, J[4], J[5] + 0.15, J[6]] },
  { t: 1.2 * q, p: [h.x + 3.9 * side, 5.6, h.z + 5.4, h.x + 0.5 * side, 1.2, h.z - 0.6, 37] },
  { t: 1.95 * q, p: b }];

/** Вид мира по умолчанию: как у Prepka. */
function defaultView(a) {
  if (a > 0.9) { const k = Math.max(1, 1.5 / a); return { at: [3.75, 5.2, 14.8 * k], to: [3.75, 2.95, 0], fov: 34 }; }
  return { at: [0.1, 7.4, 22.2 * Math.max(1, 0.46 / a)], to: [0.1, -0.75, 0], fov: 38 };
}

/**
 * Собирает мир. opts: stage, hero (фигурка), phone, island, felt (цвет пола), wallFelt (цвет стены),
 * veil ([r, g, b] пелены), joint ({ at, to } точка и взгляд стыка; вместо него можно J), offsetX (сдвиг O),
 * heroPlace ({ pos, s } где герой стоит в мире), view(aspect) -> { at, to, fov } относительно O,
 * word, wordColor, stitchColor, wordPlace(wide) -> { pos, scale }, shot, screenPlace(wide) -> { pos, scale, yaw }, hooks.
 * hooks.ambient() -> [длящиеся звуки мира]: начинаются со сменой сцены на мир, стихают со сменой обратно.
 */
export async function makeWorld(opts) {
  const { stage, hero, phone = stage.phone, hooks = {} } = opts;
  await breath();
  const rnd = seeded(opts.seed ?? 77), scene = new THREE.Scene(), root = new THREE.Group(), waits = [hero.ready]; scene.add(root);
  const tex = (url, srgb, rx = 1, ry = rx) => { let ok; waits.push(new Promise((r) => { ok = r; })); const t = new THREE.TextureLoader().load(url, ok, undefined, ok); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const felt = { map: tex(feltCol, true), normalMap: tex(feltNor) }, std = (o) => new THREE.MeshStandardMaterial(o), feltMat = (color, k = 0.7, more) => std({ color, ...felt, normalScale: new THREE.Vector2(k, k), roughness: 1, ...more });
  const mesh = (geo, mat, parent = root, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  const gloss = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12, envMap: stage.scene.environment, envMapIntensity: 0.85, ...o });
  const { wood, red } = hero.materials;

  /* ---------- место мира относительно поля ---------- */
  const wide = () => stage.camera.aspect > 0.9;
  const finalRel = () => (opts.view ? opts.view(stage.camera.aspect) : defaultView(stage.camera.aspect));
  const jointAt = (opts.joint?.at ?? opts.J ?? [0, FELT_Y + 1.0, 0]).slice(), jointTo = (opts.joint?.to ?? [jointAt[0] - 0.15, FELT_Y, jointAt[2] - 1.15]).slice(), jointFov = opts.joint?.fov ?? 36, jointKey = [...jointAt, ...jointTo, jointFov];
  const offsetX = () => typeof opts.offsetX === 'function' ? opts.offsetX(wide()) : Array.isArray(opts.offsetX) ? (wide() ? opts.offsetX[0] : opts.offsetX[1]) : (opts.offsetX ?? (wide() ? 1.4 : -0.6));
  const O = V(); const placeRoot = () => { O.set(jointAt[0] - offsetX(), FELT_Y, jointAt[2] - 5.5 - finalRel().at[2]); root.position.copy(O); }; placeRoot();
  const finalView = () => { const f = finalRel(); return { at: f.at.map((x, i) => x + O.getComponent(i)), to: f.to.map((x, i) => x + O.getComponent(i)), fov: f.fov }; };
  const hp = opts.heroPlace ?? opts.heroAt ?? (Array.isArray(hero.pos) ? { pos: hero.pos, s: hero.s } : { pos: [0, 0, 0], s: 1.2 }), heroPos = hp.pos ?? [0, 0, 0], heroS = hp.s ?? 1.2;

  /* ---------- свет и фон ---------- */
  const feltHex = opts.felt ?? '#d62d14', wallHex = opts.wallFelt ?? feltHex;
  scene.background = new THREE.Color(wallHex); scene.environment = stage.scene.environment; scene.environmentIntensity = 0.3;
  const lamp = new THREE.SpotLight('#ffe9d2', 4300, 0, phone ? 0.98 : 0.88, 0.75); lamp.position.set(-11, 21, phone ? 20 : 15).add(O); lamp.target.position.set(0.6, 1, phone ? 8 : 2.5).add(O); lamp.castShadow = true; lamp.shadow.mapSize.setScalar(phone ? 1024 : 2048); lamp.shadow.radius = phone ? 2.5 : 4.5; lamp.shadow.bias = -0.0002; lamp.shadow.normalBias = 0.03; lamp.shadow.camera.near = 8; lamp.shadow.camera.far = 60;
  const back = new THREE.DirectionalLight('#ffb9a0', 0.7); back.position.set(14, 9, -8).add(O); back.target.position.copy(O); const fill = new THREE.DirectionalLight('#fff0e4', 0.42); fill.position.set(9, 10, 22).add(O); fill.target.position.copy(O);
  scene.add(lamp, lamp.target, back, back.target, fill, fill.target);
  await breath();

  // Фон: пол плавно переходит в стену, углов нет.
  { const prof = [[60, 0], [30, 0], [12, 0], [2, 0]]; for (let i = 0; i <= 16; i++) { const a = i / 16 * PI / 2; prof.push([-2.2 - 5 * Math.sin(a), 5 - 5 * Math.cos(a)]); } prof.push([-7.2, 14], [-7.2, 40]);
    const g = new THREE.PlaneGeometry(1, 1, 1, prof.length - 1), P = g.attributes.position, U = g.attributes.uv, col = new Float32Array(prof.length * 6), cF = new THREE.Color(feltHex), cW = new THREE.Color(wallHex), c = new THREE.Color(); let s = 0;
    for (let i = 0; i < prof.length; i++) { if (i) s += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); c.copy(cF).lerp(cW, ss(prof[i][1], 0, 3)); for (let j = 0; j < 2; j++) { P.setXYZ(i * 2 + j, j ? 70 : -70, prof[i][1], prof[i][0]); U.setXY(i * 2 + j, (j ? 70 : -70) * 0.22, s * 0.22); col.set([c.r, c.g, c.b], (i * 2 + j) * 3); } }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); mesh(g, feltMat('#ffffff', 0.45, { vertexColors: true, side: THREE.DoubleSide }), root, false); }

  await breath();

  /* ---------- своё у мира ---------- */
  const built = (await hooks.build?.({ scene, root, O, V, mesh, std, feltMat, felt, gloss, tex, rnd, hero, stage, phone, wide })) ?? {};
  await breath();

  /* ---------- слово из войлочных букв ---------- */
  const word = new THREE.Group(), letters = [], creamFelt = feltMat(opts.wordColor ?? '#fff3df', 0.5), stitch = opts.stitchColor ? std({ color: opts.stitchColor, roughness: 0.85 }) : red; root.add(word);
  if (opts.word) { const size = 3.1, dash = new THREE.CapsuleGeometry(0.026, 0.13, 4, 8).rotateZ(PI / 2);
    for (const L of opts.word.letters) { if (!L.solid?.length) continue; // пробел даёт только отступ
      const g = new THREE.Group(), ring = (r) => r.map(([x, y]) => new THREE.Vector2(x * size, y * size)), shapes = L.solid.map((r) => { const s = new THREE.Shape(ring(r)); s.holes = L.holes.map((h) => new THREE.Path(ring(h))); return s; });
      const geo = new THREE.ExtrudeGeometry(shapes, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.045, bevelOffset: -0.03, bevelSegments: 4 }), u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.5, u.getY(i) * 0.5); mesh(geo, creamFelt, g);
      const spots = [], area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p.x * q.y - q.x * p.y; }, 0);
      for (const [r, hole] of [...L.solid.map((r) => [ring(r), false]), ...L.holes.map((r) => [ring(r), true])]) { // строчка на равном отступе внутрь войлока
        const sign = (area(r) > 0) !== hole ? 1 : -1, len = r.map((p, i) => p.distanceTo(r[(i + 1) % r.length])), all = len.reduce((a, b) => a + b, 0), n = Math.max(6, Math.round(all / 0.3)); let i = 0, acc = 0;
        for (let k = 0; k < n; k++) { const s = (k + 0.5) / n * all; while (acc + len[i] < s) acc += len[i++]; const p = r[i], q = r[(i + 1) % r.length], d = q.clone().sub(p).normalize(), m = p.clone().addScaledVector(d, s - acc), x = m.x - d.y * 0.15 * sign, y = m.y + d.x * 0.15 * sign, near = r.some((c, j) => { const e = r[(j + 1) % r.length], w = e.clone().sub(c), f = clamp(((x - c.x) * w.x + (y - c.y) * w.y) / w.lengthSq(), 0, 1); return Math.hypot(c.x + w.x * f - x, c.y + w.y * f - y) < 0.12; }) || spots.some((q) => Math.hypot(q[0] - x, q[1] - y) < 0.17); if (!near) spots.push([x, y, Math.atan2(d.y, d.x)]); }
      }
      if (spots.length) { const st = new THREE.InstancedMesh(dash, stitch, spots.length), m = new THREE.Matrix4(); spots.forEach(([x, y, a], i) => st.setMatrixAt(i, m.makeRotationZ(a).setPosition(x, y, 0.272))); g.add(st); }
      g.position.set((L.x - opts.word.width / 2) * size, 0, 0); g.userData = { x: g.position.x, hop: new Soft(0, 0.42, 0.28), tilt: new Soft(0, 0.5, 0.25) }; word.add(g); letters.push(g); await breath();
    } }
  await breath();

  /* ---------- экран приложения на деревянном стенде ---------- */
  const screen = { root: new THREE.Group(), tilt: new THREE.Group(), home: V(), yaw: 0, spin: new Soft(0, 0.75, 0.28), rock: new Soft(0, 0.5, 0.25), hop: new Soft(0, 0.4, 0.3) }; root.add(screen.root); screen.root.add(screen.tilt);
  { const w = 3.7, h = 2.42; mesh(new RoundedBoxGeometry(w + 0.2, h + 0.2, 0.17, 5, 0.08).translate(0, h / 2 + 0.24, 0), gloss({ color: '#fbf5e8', roughness: 0.5, clearcoat: 0.25 }), screen.tilt); await breath();
    const t = tex(opts.shot, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 16; const r = 0.07, s = new THREE.Shape(); s.moveTo(-w / 2 + r, 0); s.lineTo(w / 2 - r, 0); s.quadraticCurveTo(w / 2, 0, w / 2, r); s.lineTo(w / 2, h - r); s.quadraticCurveTo(w / 2, h, w / 2 - r, h); s.lineTo(-w / 2 + r, h); s.quadraticCurveTo(-w / 2, h, -w / 2, h - r); s.lineTo(-w / 2, r); s.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0);
    const g = new THREE.ShapeGeometry(s, 6), u = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, P.getX(i) / w + 0.5, P.getY(i) / h); mesh(g.translate(0, 0.24, 0.088), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), screen.tilt, false); await breath();
    for (const x of [-1.2, 1.2]) mesh(new RoundedBoxGeometry(0.3, 0.2, 0.62, 4, 0.06).translate(x, 0.1, 0), wood, screen.tilt); }
  await breath();

  /* ---------- раскладка ---------- */
  const layout = () => {
    if (!path) placeRoot(); // посреди пролёта путь камеры построен от старого места
    const d = wide(), wp = opts.wordPlace ? opts.wordPlace(d) : { pos: d ? [0.55, 5.15, -5.4] : [0, 5.2, -4.6], scale: d ? 0.86 : 0.52 }, sp = opts.screenPlace ? opts.screenPlace(d) : { pos: d ? [4.1, 0, 1.5] : [1.6, 0, 3.3], scale: d ? 1 : 0.69, yaw: d ? -0.36 : -0.3 };
    word.position.fromArray(wp.pos ?? wp); word.scale.setScalar(wp.scale ?? 1);
    screen.home.fromArray(sp.pos ?? sp); screen.root.scale.setScalar(sp.scale ?? 1); screen.root.position.copy(screen.home); screen.yaw = sp.yaw ?? 0;
    if (!d) standLow();
    hooks.layout?.(d);
  };
  /** Узкий кадр: стенд стоит внизу, на свободном месте под камерой. На телефоне по центру, на планшете слева. */
  function standLow() {
    const W = innerWidth, H = innerHeight, sheet = W <= 760, f = finalRel(), feet = sheet ? H - Math.min(302, 0.46 * H) - 12 : 0.9 * H, high = feet - (sheet ? 0.385 : 0.56) * H, w = Math.min(W * (sheet ? 0.74 : 0.56), high * 1.32), x = W * (sheet ? 0.5 : 0.35);
    const at = V(...f.at), fwd = V(...f.to).sub(at).normalize(), side = V(1, 0, 0), up = side.clone().cross(fwd), k = Math.tan(THREE.MathUtils.degToRad(f.fov / 2)) / (H / 2), ray = fwd.clone().addScaledVector(side, (x - W / 2) * k).addScaledVector(up, (H / 2 - feet) * k);
    const depth = -at.y / ray.y; screen.home.copy(at).addScaledVector(ray, depth).setY(0); screen.root.position.copy(screen.home); screen.root.scale.setScalar(w * k * depth / 3.9); screen.yaw = sheet ? -0.08 : 0.12;
  }

  const WHOOSH = 0.52; // громкая середина «вжуха» приходится на стык
  /* ---------- пелена на стыке ---------- */
  const vc = opts.veil ?? [0.95, 0.27, 0.19];
  const veilMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uC: { value: new THREE.Vector3(vc[0], vc[1], vc[2]) }, uK: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy * 2., 0., 1.); }', fragmentShader: 'uniform vec3 uC; uniform float uK; void main() { gl_FragColor = vec4(uC, uK); }' });
  const veils = [scene, stage.scene].map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), veilMat); m.frustumCulled = false; m.renderOrder = 999; m.visible = false; s.add(m); return m; });

  /* ---------- состояние ---------- */
  const cam = still(flat(stage.view('board'))), saved = { parent: null, p: V(), q: new THREE.Quaternion(), s: V(1, 1, 1) };
  let mode = 'board', path = null, pt = 0, joint = -1, done = null, T = 0, visits = 0, events = [], clock = 0, veil = 0, hum = [], warming = false;
  const t1 = V();

  /* ---------- вход, выход ---------- */
  const settle = (ok) => { const d = done; done = null; d?.(ok); };
  const swap = (inside) => { // меняет сцену: кадр в этот миг целиком закрыт пеленой
    if (inside === api.active) return; api.active = inside;
    if (inside) { saved.parent = hero.root.parent; saved.p.copy(hero.root.position); saved.q.copy(hero.root.quaternion); saved.s.copy(hero.root.scale); root.add(hero.root); hero.root.position.fromArray(heroPos); hero.root.quaternion.identity(); hero.root.scale.setScalar(heroS); hero.look(0, -0.1, 0); }
    else { events = []; hero.arms.grow.set(0); hero.hat.off(0.01); hero.hat.finish(); hero.squash(0); (saved.parent ?? stage.scene).add(hero.root); hero.root.position.copy(saved.p); hero.root.quaternion.copy(saved.q); hero.root.scale.copy(saved.s); }
    hero.root.updateMatrixWorld(true); hero.still(); hooks.swapped?.(inside);
    for (const l of hum.splice(0)) l.stop(0.4); if (inside && !warming) hum = hooks.ambient?.() ?? [];
  };
  const intro = (from, k = 1) => { const ev = hooks.intro ? hooks.intro(k < 1) : []; events = ev.map(([t, f]) => [t * (k < 1 ? 0.85 : 1) + from, f]); clock = 0; };
  const go = (keys, jt) => { path = new Path({ p: [...cam.p], v: [...cam.v], a: [...cam.a] }, keys); pt = 0; joint = jt; return new Promise((r) => { done = r; }); };
  const boardHero = () => hero.root.parent === root ? saved : { p: hero.root.position };
  function enter({ from } = {}) {
    if (mode === 'in' || mode === 'enter') return Promise.resolve(mode === 'in'); settle(false); if (mode === 'board') { Object.assign(cam, still(flat(from ?? stage.view('board')))); }
    const fresh = mode === 'board', quick = visits > 0; mode = 'enter'; const f = finalView();
    if (api.active) { if (opts.hat && hero.hat.mode === 'off') hero.hat.drop(); intro(0.05, 0.85); return go([{ t: 1.25, p: flat(f) }], -1); }
    const h = boardHero().p, k = quick || !fresh ? 0.74 : phone ? 1.04 : 1, s = hero.root.scale.x; visits++;
    hero.look(0.34, 0.5, 0.8);
    intro(0.12, quick ? 0.8 : 1);
    if (!fresh && cam.p[2] < h.z + 11) return go(diveLowKeys(h, jointKey, flat(f)), 1.25);
    return go(diveKeys(h, s, k, jointKey, flat(f)), DIVE * k);
  }
  function exit({ to } = {}) {
    if (mode === 'board' || mode === 'exit') return Promise.resolve(mode === 'board'); settle(false); const q = mode === 'enter' ? 1.28 : 1; mode = 'exit'; events = []; const b = flat(to ?? stage.view('board')), h = boardHero().p;
    if (!api.active) { hero.look(0, 0, 0.6); return go([{ t: 1.25, p: b }], -1); }
    const extra = hooks.outro?.(); hero.look(0.2, 0.25, 1); if (hero.hat.mode !== 'none') hero.hat.off(0.62, 3.4); events = [[0.1, () => hero.arms.hide(0.72)], ...(Array.isArray(extra) ? extra : [])].sort((a, b) => a[0] - b[0]); clock = 0;
    return go(riseKeys(cam.p, h, q, jointKey, b), RISE * q);
  }
  const arrive = () => { path = null; const ok = mode === 'enter' ? 'in' : 'board'; mode = ok; if (ok === 'board') { hero.look(0, 0, 0.6); } settle(true); };
  const move = (dt) => {
    if (path) { const before = pt; pt = Math.min(path.end, pt + dt); path.at(pt, cam); if (joint >= 0 && before < joint - WHOOSH && pt >= joint - WHOOSH) sfx.play('R03'); if (joint >= 0 && before < joint && pt >= joint) { swap(mode === 'enter'); if (mode === 'exit') { hero.look(0.8, 0.35, 0); hero.look(0.3, 0.3, 0.8); hero.kick(1.6); } } veil = joint < 0 ? 0 : pt < joint ? ss(pt, joint - 0.15, joint - 0.01) : 1 - ss(pt, joint + 0.01, joint + 0.19); if (pt >= path.end) { const e = path.K.at(-1).p; Object.assign(cam, still(e)); arrive(); } } else if (veil) veil = 0;
    veilMat.uniforms.uK.value = veil; for (const v of veils) v.visible = veil > 0.001;
  };

  const live = (dt) => { // жизнь мира
    T += dt; clock += dt; while (events.length && clock >= events[0][0]) events.shift()[1]();
    for (const l of letters) { const u = l.userData; l.position.set(u.x, u.hop.update(dt), 0); l.rotation.z = u.tilt.update(dt); }
    screen.root.rotation.y = screen.yaw + screen.spin.update(dt); screen.tilt.rotation.x = -0.09 + screen.rock.update(dt); screen.root.position.y = screen.home.y + Math.max(0, screen.hop.update(dt));
    hero.update(dt); hooks.live?.(dt, T, mode); hero.root.updateMatrixWorld(true);
  };

  /** Живой ответ на нажатие. Повторные нажатия складываются. Общие имена: hat, hero, screen, letter0…, word; остальные отдаются хуку. */
  const poke = (name, x = rnd() - 0.5) => {
    if (!api.active || !name) return false; const n = +(/\d+$/.exec(name)?.[0] ?? -1), kind = name.replace(/\d+$/, ''), k = Math.sign(x || 1);
    if (kind === 'hat') { hero.hat.toss(3.4); sfx.play('R07', { gain: 0.6, rate: 1.2 }); }
    else if (kind === 'screen') { screen.spin.kick(k * 2.2); screen.rock.kick(-1.1); screen.hop.kick(2.4); sfx.play('R09', { m: 'M5', gain: 0.9 }); }
    else if (kind === 'letter' || kind === 'word') { sfx.play('R07', { gain: 0.8, rate: n < 0 ? 0.9 : 1.1 }); letters.forEach((l, i) => { const near = n < 0 ? 1 : Math.exp(-Math.abs(i - n) * 1.1); l.userData.hop.kick(3.2 * near); l.userData.tilt.kick((i % 2 ? 1 : -1) * 1.3 * near); }); }
    else if (kind === 'hero') { hero.kick(2.6); hero.look(0.1, 0.1, 0.7); sfx.play('R07', { gain: 0.9, rate: 0.85 }); }
    else return hooks.poke ? !!hooks.poke(name, x) : false;
    return true;
  };
  const ray = new THREE.Raycaster(), ball = new THREE.Sphere(), box = new THREE.Box3(), hitP = V();
  /** Что под указателем: x, y от −1 до 1, y вверх. Возвращает имя для poke или null. */
  const pick = (x, y) => {
    if (!api.active) return null; stage.camera.updateMatrixWorld(); ray.setFromCamera({ x, y }, stage.camera); let best = null, near = 1e9; const test = (name, c, r) => { ball.set(c, r); if (ray.ray.intersectSphere(ball, hitP)) { const d = hitP.distanceTo(ray.ray.origin); if (d < near) { near = d; best = name; } } }, boxed = (name, o) => { box.setFromObject(o); if (ray.ray.intersectBox(box, hitP)) { const d = hitP.distanceTo(ray.ray.origin); if (d < near) { near = d; best = name; } } };
    hooks.pick?.(test, boxed);
    if (hero.hat.mode !== 'none') test('hat', hero.hat.group.localToWorld(t1.set(0, 0.42, 0)), 0.62); test('hero', hero.head.localToWorld(t1.set(0, 0.7, 0)), 0.98); boxed('screen', screen.tilt); letters.forEach((l, i) => boxed('letter' + i, l)); return best;
  };

  const view = { at: [0, 0, 0], to: [0, 0, 0], fov: 38 }, tmp = still(cam.p), pack = (p) => { for (let i = 0; i < 3; i++) { view.at[i] = p[i]; view.to[i] = p[i + 3]; } view.fov = p[6]; return view; };
  const api = {
    scene, root, active: false, ready: null, enter, exit, poke, pick, layout,
    get mode() { return mode; },
    /** Без времени: где камера сейчас. Со временем: точка текущего пути, секунды от его начала. */
    camera(t) { return pack(t === undefined || !path ? cam.p : path.at(t, tmp).p); },
    /** Мгновенно доводит вход или выход до конца. */
    finish() { if (path) { if (joint >= 0 && pt < joint) swap(mode === 'enter'); pt = path.end; Object.assign(cam, still(path.K.at(-1).p)); veil = 0; const inside = mode === 'enter'; arrive(); if (inside) { for (const e of events.splice(0)) e[1](); hooks.finish?.(); } hero.finish(); move(0); } },
    /** Пересчёт раскладки после смены размера окна. */
    resize() { layout(); if (mode === 'in') Object.assign(cam, still(flat(finalView()))); },
    update(dt) { move(dt); if (api.active) live(dt); else hero.update(dt); },
    render() { const c = api.camera(); stage.look(c.at, c.to, c.fov); stage.renderer.render(api.active ? scene : stage.scene, stage.camera); },
    /** Собирает шейдеры заранее, чтобы на стыке не было задержки. */
    async warm() { await api.ready; warming = true; swap(true); const c = finalView(); stage.look(c.at, c.to, c.fov); live(0); stage.renderer.render(scene, stage.camera); swap(false); warming = false; hero.update(0); },
    probes() {
      const c = cam.p, o = { камера: c.slice(0, 3), 'точка взгляда': c.slice(3, 6), ...(hero.root.parent === root ? hero.probes() : {}) }; if (!api.active) return o;
      o.экран = screen.tilt.getWorldQuaternion(new THREE.Quaternion()).toArray();
      const more = hooks.probes?.((p) => [p.x + O.x, p.y + O.y, p.z + O.z], api); return more ? Object.assign(o, more) : o;
    },
    debug: { ...(built.debug ?? {}), ...(hooks.debug ?? {}), island: opts.island, O, J: jointAt, joint: { at: jointAt, to: jointTo, fov: jointFov }, letters, screen, final: finalView, get veil() { return veil; }, veilMat },
  };
  await breath();
  api.ready = Promise.all(waits); layout(); return api;
}
