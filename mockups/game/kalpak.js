// Калпак: белый войлочный колпак из четырёх клиньев с отогнутыми полями. Фигурка носит его только в мире Bishkek.
// Начало координат в центре головы (y = 0.7 у hero.head): когда калпак кренится, край скользит по голове и не входит в неё.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Soft, hairs, heroMaterials, seeded } from './hero.js';
import { Spring, clamp, lerp } from './motion.js';
import { felt, mat } from '../islands/common.js';
import { breath } from './breath.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, TWO = PI * 2, UP = V(0, 1, 0);
const HEAD_Y = 0.7, DEEP = 0.95; // голова по оси z чуть уже, чем по x
const TILT_X = -0.07; // посадка: сдвинут на затылок, чтобы открыть глаза

/* ---------- форма: угол a = 0 смотрит вперёд, швы стоят через четверть круга ---------- */
const profile = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map(([r, y]) => V(r, y)), false, 'centripetal'); let lu = NaN, lp = null; return (u) => { const k = clamp(u, 0, 1); if (k !== lu) { lu = k; lp = c.getPoint(k); } return lp; }; };
// По шву купол выше и полнее, посередине клина плечо ниже: сверху читается крест.
const seamLine = profile([[0.805, 0.42], [0.775, 0.6], [0.735, 0.84], [0.69, 1.09], [0.625, 1.34], [0.505, 1.55], [0.3, 1.68], [0, 1.72]]);
const wedgeLine = profile([[0.805, 0.42], [0.762, 0.6], [0.708, 0.84], [0.645, 1.09], [0.55, 1.31], [0.41, 1.48], [0.23, 1.6], [0, 1.72]]);
// Поля уходят от края купола вниз, загибаются наружу и поднимаются.
const brimLine = profile([[0.8, 0.43], [0.835, 0.392], [0.885, 0.41], [0.925, 0.5], [0.957, 0.61], [0.985, 0.72]]);
const lump = (a, y) => 0.011 * Math.sin(3 * a + 1.3 + 2 * y) + 0.007 * Math.sin(5 * a - 3 * y + 0.4); // неровности ручной работы
const round = (a, r, y, out) => out.set(Math.sin(a) * r, y, Math.cos(a) * r * DEEP);

/** Точка купола: u от 0 у края до 1 на макушке. */
function crownAt(a, u, out = V()) {
  const s = seamLine(u), w = wedgeLine(u), k = Math.abs(Math.sin(2 * a)) ** 0.85, r = lerp(s.x, w.x, k);
  return round(a, r * (1 + lump(a, s.y) * Math.min(1, r * 3)), lerp(s.y, w.y, k), out);
}
/** Точка полей: v от 0 у сгиба до 1 у верхнего края. Спереди поля чуть ниже, сзади выше. */
function brimAt(a, v, out = V()) {
  const p = brimLine(v), rise = v * v * (0.02 - 0.045 * Math.cos(a) + 0.012 * Math.sin(3 * a + 0.6));
  return round(a, p.x * (1 + lump(a, 0.2) * v), p.y + rise, out);
}
/** Половина разреза спереди: у сгиба он сходится, кверху раскрывается. */
const slit = (v) => 0.035 + 0.13 * v ** 1.2;
/** Нормаль наружу по двум соседним точкам. */
const outward = (at, a, u) => { const e = 0.004, x = at(a + e, u).sub(at(a - e, u)), y = at(a, Math.min(1, u + e)).sub(at(a, Math.max(0, u - e))); return x.cross(y).normalize(); };

/** Сетка по функции точки. tone затемняет складки цветом вершин. */
async function sheet(at, cols, rows, tone) {
  await breath();
  const P = [], U = [], C = [], I = [], p = V();
  for (let j = 0; j <= rows; j++) {
    if (j % 4 === 0) await breath();
    for (let i = 0; i <= cols; i++) { at(i / cols, j / rows, p); P.push(p.x, p.y, p.z); U.push(i / cols * 4, j / rows * 1.1); const c = tone(j / rows); C.push(c, c * (0.94 + 0.06 * c), c * (0.86 + 0.14 * c)); }
  }
  await breath();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = j * (cols + 1) + i, n = k + cols + 1; I.push(k, k + 1, n + 1, k, n + 1, n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** Нашитая полоса с округлым верхом. spots: [{ p, n }] по линии, width(t): половина ширины, high: толщина войлока, deep: насколько край утоплен. */
async function strip(spots, width, high, deep = 0.012) {
  await breath();
  const K = 8, P = [], U = [], I = [], t = V(), b = V(), q = V(), last = spots.length - 1; let run = 0;
  for (let i = 0; i < spots.length; i++) {
    if (i % 24 === 0) await breath();
    const { p, n } = spots[i];
    t.subVectors(spots[Math.min(last, i + 1)].p, spots[Math.max(0, i - 1)].p).normalize(); b.crossVectors(n, t).normalize(); if (i) run += p.distanceTo(spots[i - 1].p); const w = width(i / last), h = high * Math.min(1, w / 0.02);
    for (let k = 0; k <= K; k++) { const c = PI * k / K, s = Math.sin(c) ** 0.6; q.copy(p).addScaledVector(b, w * Math.cos(c)).addScaledVector(n, h * s - deep * (1 - s)); P.push(q.x, q.y, q.z); U.push(run * 1.6, k / K * 0.16); }
  }
  await breath();
  for (let i = 0; i < last; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k, c = a + K + 1; I.push(a, a + 1, c, a + 1, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const tube = async (pts, r, seg, closed = false) => { await breath(); const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), seg, r, 8, closed), u = g.attributes.uv; await breath(); for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * seg * 0.03, u.getY(i) * 0.2); return g; };
const bead = (x, y, z, a, b = a, c = a) => new THREE.SphereGeometry(1, 16, 12).scale(a, b, c).translate(x, y, z);

/* ---------- орнамент «бараний рог» ---------- */
// Линии на плоскости: по клину x вправо, y вверх. [точки, половина ширины, острый ли конец]. Правая половина, левая зеркальная.
const HORN = [[0.0, 0.0], [0.035, 0.105], [0.115, 0.195], [0.215, 0.205], [0.275, 0.13], [0.245, 0.045], [0.165, 0.04], [0.14, 0.1], [0.185, 0.125]];
const WEDGE = [
  [HORN.map(([x, y]) => [x, y + 0.03]), 0.03], [HORN.map(([x, y]) => [x * 0.86, -y * 0.86 - 0.03]), 0.028],
  [[[0.02, 0], [0.12, 0.0], [0.23, -0.02], [0.32, -0.005]], 0.03],
];
const STEM = [[[0, -0.3], [0, -0.15], [0, 0], [0, 0.17], [0, 0.35]], 0.036];
const RIM = [
  [[[-0.3, -0.06], [-0.2, -0.075], [-0.09, -0.03], [-0.045, 0.045], [-0.105, 0.085], [-0.165, 0.045], [-0.13, 0.005]], 0.021],
  [[[-0.05, -0.02], [0.02, -0.075], [0.1, -0.03], [0.16, 0.05], [0.235, 0.075], [0.28, 0.02], [0.235, -0.035], [0.19, 0.0]], 0.021],
];
const mirror = ([pts, w]) => [pts.map(([x, y]) => [-x, y]), w];
/** Переносит плоскую линию на поверхность и нашивает её войлочной полосой: у начала и у кончика тоньше. */
async function applique([pts, w], onto, high, seg, deep) {
  await breath();
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y)), false, 'centripetal'), spots = Array.from({ length: seg + 1 }, (_, i) => { const q = c.getPointAt(i / seg); return onto(q.x, q.y); });
  return strip(spots, (t) => w * Math.min(1, 0.02 + Math.sqrt(Math.max(0, t * 7))) * Math.min(1, 0.02 + Math.sqrt(Math.max(0, (1 - t) * 12))), high, deep);
}

export async function makeKalpak({ phone = false } = {}) {
  await breath();
  const group = new THREE.Group(), tassel = new THREE.Group(), // На телефоне часы стоят вплотную: там калпак сильнее сдвинут от них набок.
    TILT_Z = phone ? 0.1 : 0.045; group.name = 'kalpak'; group.position.y = HEAD_Y; group.visible = false;
  const white = felt('#fffaf0', 0.8), black = felt('#231d1b', 0.9), thread = mat('#c79a5b', 0.85); white.vertexColors = true; white.side = THREE.DoubleSide;
  const add = async (parts, m, to = group, cast = true) => { await breath(); const o = new THREE.Mesh(mergeGeometries(parts), m); o.castShadow = cast; o.receiveShadow = true; to.add(o); return o; };

  // Белый войлок: купол и поля одной деталью, под полями и в складке темнее.
  const cols = phone ? 96 : 160, rows = phone ? 24 : 40;
  const bend = (x, v) => { const g = slit(v); return g + x * (TWO - 2 * g); };
  await add([
    await sheet((x, y, p) => crownAt(x * TWO, y, p), cols, rows, (v) => 0.66 + 0.34 * clamp(v * 4.2, 0, 1)),
    await sheet((x, y, p) => brimAt(bend(x, y), y, p), cols, phone ? 10 : 16, (v) => 0.8 + 0.2 * clamp(v * 2, 0, 1)),
  ], white);
  await breath();

  // Чёрное: кант по швам и краю полей, орнамент, шнурок и узелок на макушке.
  const dark = [], line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), on = (at, a, u, up = 0) => { const n = outward(at, a, u); return { p: at(a, u).addScaledVector(n, up), n }; }, fine = phone ? 0.6 : 1;
  for (const a of [0, PI / 2]) { // кант идёт от края через макушку к противоположному краю
    await breath();
    dark.push(await strip([...line(36, (t) => on(crownAt, a, t * 0.955)), { p: V(0, 1.72 + a * 0.004, 0), n: UP.clone() }, ...line(36, (t) => on(crownAt, a + PI, (1 - t) * 0.955))], () => 0.047, 0.032));
  }
  for (const a of [PI / 2, PI, -PI / 2]) { await breath(); dark.push(await strip(line(16, (t) => on(brimAt, a, 0.12 + t * 0.86)), () => 0.04, 0.026, 0)); }
  const edge = [...line(6, (t) => brimAt(slit(0.12 + t * 0.8), 0.12 + t * 0.8)), ...line(60, (t) => brimAt(bend(0.008 + t * 0.984, 1), 1)), ...line(6, (t) => brimAt(-slit(0.92 - t * 0.8), 0.92 - t * 0.8))];
  dark.push(await tube(edge, 0.042, phone ? 150 : 260));
  const hi = 1.09, onWedge = (c) => (x, y) => { let u = 0.5; for (let i = 0, s = 0.25; i < 12; i++, s /= 2) u += wedgeLine(u).y < hi + y ? s : -s; return on(crownAt, c + x / wedgeLine(u).x, u); };
  const onRim = (c, m) => (x, y) => on(brimAt, c + m * x / 0.95, 0.655 + y * 2.6);
  for (let i = 0; i < 4; i++) {
    await breath();
    const c = PI / 4 + i * PI / 2, to = onWedge(c), m = i % 2 ? -1 : 1;
    for (const l of [...WEDGE, ...WEDGE.map(mirror), STEM]) dark.push(await applique(l, to, 0.024, Math.round(l[0].length * 6 * fine)));
    for (const l of RIM) dark.push(await applique(l, onRim(c + m * 0.03, m), 0.018, Math.round(l[0].length * 6 * fine), 0)); // поля тонкие: утопленный край вышел бы с изнанки
    await breath();
  }
  // Шнурок лежит на куполе от макушки до плеча, дальше висит кисточка.
  const TA = 1.5, TU = 0.62, hang = on(crownAt, TA, TU, 0.06);
  dark.push(await tube([V(0, 1.775, 0), ...[0.94, 0.87, 0.79, 0.71].map((u, i) => on(crownAt, TA - 0.16 * Math.sin((i + 1) / 5 * PI), u, 0.035).p), hang.p], 0.018, 30), bead(0, 1.755, 0, 0.07, 0.045, 0.07));
  await breath();
  await add(dark, black);

  // Простёжка охристой нитью: дуга вдоль кантов каждого клина, как на настоящем калпаке.
  const sewn = [], dash = new THREE.CapsuleGeometry(0.0085, 0.05, 2, 6), q = new THREE.Quaternion(), one = V(1, 1, 1);
  const stitches = async (spots, step) => { await breath(); let acc = step / 2; for (let i = 1; i < spots.length; i++) { if (i % 24 === 0) await breath(); const a = spots[i - 1], b = spots[i], l = a.p.distanceTo(b.p); acc += l; if (acc < step) continue; acc -= step; q.setFromUnitVectors(UP, b.p.clone().sub(a.p).normalize()); sewn.push(dash.clone().applyMatrix4(new THREE.Matrix4().compose(b.p.clone().addScaledVector(b.n, 0.004), q, one))); } };
  for (let i = 0; i < 4; i++) { const c = PI / 4 + i * PI / 2, arch = (s) => (t) => { const u = 0.1 + t * 0.75; return on(crownAt, c + s * Math.max(0, PI / 4 - 0.115 / wedgeLine(u).x), u); }; await stitches([...line(80, arch(-1)), ...line(80, arch(1)).reverse()], 0.098); }
  await add(sewn, thread, group, false);

  // Короткий ворс: силуэт такой же пушистый, как у самой фигурки.
  const pick = (r, p, n) => { if (r() < 0.72) { const a = r() * TWO, u = r() * 0.97; crownAt(a, u, p); n.copy(outward(crownAt, a, u)); } else { const v = 0.1 + 0.88 * r(), a = bend(r(), v); brimAt(a, v, p); n.copy(outward(brimAt, a, v)); } };
  const fuzzParts = [], fuzzN = phone ? 1400 : 6000, fuzzStep = phone ? 700 : 2000;
  for (let from = 0; from < fuzzN; from += fuzzStep) {
    await breath();
    const count = Math.min(fuzzStep, fuzzN - from); let skip = from * 10, first = true;
    const at = (r, p, n) => { if (first) { first = false; for (let i = 0; i < skip; i++) r(); } pick(r, p, n); };
    fuzzParts.push(hairs(count, at, { seed: 23, bump: 0, len: 0.018, w: 0.004 }));
  }
  await breath();
  const fuzz = new THREE.Mesh(mergeGeometries(fuzzParts, false), heroMaterials().hair); fuzz.receiveShadow = true; group.add(fuzz);
  await breath();

  // Кисточка: петля шнурка, головка, охристая перетяжка в цвет простёжки и пряди. Ось y идёт вдоль купола, z наружу.
  { const r = seeded(31), wrap = new THREE.Color('#c98a3a'), dye = (g, c) => { const n = g.attributes.position.count, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.set([c.r, c.g, c.b], i * 3); return g.setAttribute('color', new THREE.BufferAttribute(C, 3)); }, ink = new THREE.Color('#231d1b'), parts = [await tube([V(0, 0, 0), V(0.006, -0.05, 0.004), V(0, -0.1, 0)], 0.018, 8), bead(0, -0.13, 0, 0.056, 0.052, 0.056), new THREE.TorusGeometry(0.043, 0.016, 8, 18).rotateX(PI / 2).translate(0, -0.175, 0)], n = phone ? 18 : 30;
    for (let i = 0; i < n; i++) { const a = i * 2.4, k = Math.sqrt((i + 0.5) / n), x = Math.sin(a) * k, z = Math.cos(a) * k, len = 0.27 + 0.05 * r(); parts.push(await tube([V(x * 0.035, -0.17, z * 0.035), V(x * 0.07, -0.24, z * 0.066), V(x * 0.078, -0.17 - len * 0.6, z * 0.07), V(x * (0.085 + 0.02 * r()), -0.17 - len, z * 0.075)], 0.0145, 6)); }
    const yarn = felt('#ffffff', 0.9); yarn.vertexColors = true; await add(parts.map((g, i) => dye(g, i === 2 ? wrap : ink)), yarn, tassel); }
  { const y = hang.p.clone().sub(on(crownAt, TA, TU - 0.3, 0.1).p).normalize(), x = V().crossVectors(y, hang.n).normalize(), z = V().crossVectors(x, y); const seat = new THREE.Group(); seat.position.copy(hang.p); seat.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); seat.add(tassel); group.add(seat); }

  /* ---------- движение ---------- */
  const tiltX = new Soft(0, 0.42, 0.38), tiltZ = new Soft(0, 0.42, 0.38), turn = new Spring(0, 0.4, 0.5), soft = new Soft(0, 0.3, 0.3), swing = new Soft(0, 0.95, 0.13), away = new Soft(0, 0.7, 0.2);
  const last = { x: 0, y: 0, z: 0 }, speed = { x: 0, y: 0, z: 0 }; let seen = false, y = 0, vy = 0, push = 0, time = 0, side = 1;
  const pose = () => {
    const s = clamp(soft.x, -0.1, 0.1); group.position.y = HEAD_Y + y; group.rotation.set(TILT_X + clamp(tiltX.x, -0.09, 0.05), clamp(turn.x, -0.14, 0.14), TILT_Z + clamp(tiltZ.x, -0.08, 0.08)); group.scale.set(1 + Math.max(0, s) * 0.4, 1 - s * 0.6, 1 + Math.max(0, s) * 0.4);
    // Наружу кисточка отлетает свободно, а внутрь её не пускает купол.
    tassel.rotation.set(-clamp(away.x, 0, 1), 0, clamp(swing.x + 0.045 * Math.sin(time * 1.3) + 0.025 * Math.sin(time * 2.1 + 1), -0.75, 0.75));
  };
  const kalpak = {
    group, tassel,
    /** Надевает или снимает калпак. Прошлое положение головы забывается: фигурку в этот миг переставляют. */
    wear(yes) { group.visible = yes; kalpak.finish(); if (yes) { swing.kick(2.4); away.kick(1.2); } },
    /** Нажатие на фигурку: калпак подпрыгивает и садится обратно. Частые нажатия складываются, но улететь он не может. */
    hop() { push = Math.min(2.5, push + 2.3); side = -side; tiltX.kick(-0.45); tiltZ.kick(side * 0.5); swing.kick(side * 3.2); away.kick(2.6); soft.kick(-0.9); },
    /** Мгновенно приводит всё в покой. */
    finish() { for (const s of [tiltX, tiltZ, turn, soft, swing, away]) s.set(0); y = vy = push = 0; seen = false; pose(); },
    /** Калпак и кисточка отстают от поворотов головы. Вызывать каждый кадр после hero.update. */
    update(dt, head) {
      if (!group.visible || !(dt > 0)) return; time += dt;
      for (const k of ['x', 'y', 'z']) { const now = head.rotation[k], v = seen ? clamp((now - last[k]) / dt, -4, 4) : 0, d = v - speed[k]; last[k] = now; speed[k] = v; if (k === 'y') { swing.kick(clamp(d, -1, 1) * 1.1); away.kick(Math.abs(clamp(d, -1, 1)) * 0.25); } else if (k === 'x') swing.kick(clamp(d, -1, 1) * 0.8); else away.kick(clamp(d, -1, 1) * 0.9); } seen = true;
      tiltX.to(clamp(-speed.x * 0.05, -0.06, 0.04)).update(dt); tiltZ.to(clamp(-speed.z * 0.05, -0.05, 0.05)).update(dt); turn.to(clamp(-speed.y * 0.07, -0.12, 0.12)).update(dt);
      if (push > 0 || y > 0 || vy > 0) {
        const d = Math.min(push, dt * 50); push -= d; vy = Math.min(2.6, vy + d) - 15 * dt * (push > 0 ? 0 : 1); y += vy * dt;
        if (y <= 0 && vy < 0) { const hit = -vy; y = 0; soft.kick(hit * 0.9); away.kick(hit * 0.8); tiltX.kick(hit * 0.12); vy = hit > 0.7 ? hit * 0.32 : 0; }
      }
      soft.update(dt); swing.update(dt); away.update(dt); if (away.x < 0) { away.x = 0; away.v = Math.abs(away.v) * 0.35; } pose();
    },
  };
  pose(); return kalpak;
}
