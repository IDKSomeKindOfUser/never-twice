// Кубики: честная физика Rapier, вид из three и запись броска наперёд.
// Оси как в scene.py: x вправо, y вверх, z к зрителю. Один кубик — группа с физической позой,
// внутри неё видимая часть с постоянным доворотом из 24 поворотов куба, чтобы сверху легло нужное число.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sfx } from './sound.js';
import { breath } from './breath.js';
import { loadRapier } from './rapier.js';

export const HALF = 0.825, TOP = -0.4, BOARD_TOP = 0.2, GRAVITY = 170, H = 1 / 240;
const ROUND = 0.23, CORE = HALF - ROUND;
const EDGE = HALF * 2;
const ZONE = { x0: 16.5, x1: 34, z0: -8, z1: 16 };
const BOARD = { x0: -15.2, x1: 15.2, z0: -13.2, z1: 9 };
const REST = [{ x: 18.0, z: 5.4, yaw: 0.5 }, { x: 20.6, z: 3.2, yaw: -0.35 }];
const MAX_STEPS = 960, CALM_STEPS = 30, CALM_V = 0.08, CALM_W = 0.12, MAX_TILT = 0.5 * Math.PI / 180;
const SETTLE_MIN = 1.1, SETTLE_MAX = 1.9, ATTEMPTS = 40, BLEND = 0.25;
const FRICTION = 0.55, RESTITUTION = 0.32, LIN_DAMP = 0, ANG_DAMP = 0;
// Запись идёт с шагом 1/240 с. Внутри шага три подшага физики (1/720 с) и мягкое предсказание контакта:
// на скорости около 50 ед/с кубик иначе за один шаг входит в стол глубже допустимых 0.03.
const SUB = 3, SOFT_CCD = 1.0, SALT = 17;

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const AX = V3(1, 0, 0), AY = V3(0, 1, 0), AZ = V3(0, 0, 1);
// Разметка граней как в scene.py, переведённая в оси three.
const FACES = [
  { v: 1, n: V3(0, 0, 1) }, { v: 6, n: V3(0, 0, -1) },
  { v: 5, n: V3(0, 1, 0) }, { v: 2, n: V3(0, -1, 0) },
  { v: 3, n: V3(1, 0, 0) }, { v: 4, n: V3(-1, 0, 0) },
];
const FACE = {}; for (const f of FACES) FACE[f.v] = f.n;
const G = 0.26 * EDGE, C4 = [[-G, -G], [G, G], [-G, G], [G, -G]];
const LAY = { 1: [[0, 0]], 2: C4.slice(0, 2), 3: [...C4.slice(0, 2), [0, 0]], 4: C4, 5: [...C4, [0, 0]], 6: [...C4, [-G, 0], [G, 0]] };

/** Все 24 поворота куба: кватернионы, переводящие оси куба в оси куба. */
const CUBE_ROT = (() => {
  const out = [], seen = new Set();
  for (const f of FACES) for (let k = 0; k < 4; k++) {
    const q = new THREE.Quaternion().setFromUnitVectors(AZ, f.n).multiply(new THREE.Quaternion().setFromAxisAngle(AZ, k * Math.PI / 2));
    if (q.w < 0) { q.x = -q.x; q.y = -q.y; q.z = -q.z; q.w = -q.w; }
    const key = [q.x, q.y, q.z, q.w].map((x) => Math.round(x * 1e4)).join(',');
    if (!seen.has(key)) { seen.add(key); out.push(q); }
  }
  return out;
})();

/** Генератор с зерном: только он даёт «случайность» вариантам броска. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const readV = (v) => (Array.isArray(v) ? [v[0], v[1], v[2]] : [v.x, v.y, v.z]);
const readQ = (q) => (Array.isArray(q) ? [q[0], q[1], q[2], q[3]] : [q.x, q.y, q.z, q.w]);
function normQ(q) { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }
function clonePlan(p) {
  return {
    pos: [readV(p.pos[0]), readV(p.pos[1])],
    quat: [normQ(readQ(p.quat[0])), normQ(readQ(p.quat[1]))],
    vel: [readV(p.vel[0]), readV(p.vel[1])],
    spin: [readV(p.spin[0]), readV(p.spin[1])],
  };
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
/** Наклон кубика: угол между ближайшей осью кубика и вертикалью. */
function tiltOf(q) {
  _m.makeRotationFromQuaternion(q); const e = _m.elements;
  const c = Math.max(Math.abs(e[1]), Math.abs(e[5]), Math.abs(e[9]));
  return Math.acos(Math.min(1, c));
}
/** Ближайший поворот куба к данному кватерниону. */
function flatQuat(q, out) {
  // снимаем только остаточный наклон: поворот кубика вокруг вертикали остаётся таким, каким он остановился
  let best = 0; const up = V3(0, 0, 0), e = V3(0, 0, 0);
  for (const a of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { e.set(...a).applyQuaternion(q); if (Math.abs(e.y) > Math.abs(best)) { best = e.y; up.copy(e); } }
  if (best < 0) up.negate();
  return out.setFromUnitVectors(up.normalize(), e.set(0, 1, 0)).multiply(q);
}
/** Постоянный доворот видимой части: нужная грань смотрит вверх после поворота тела qBody. */
const _vt = V3(0, 0, 0);
function innerFor(qBody, value, out) {
  const n = FACE[value];
  _q.copy(qBody).invert(); _vt.set(0, 1, 0).applyQuaternion(_q); // куда должна смотреть грань в системе тела
  let best = -2, bi = 0;
  for (let i = 0; i < CUBE_ROT.length; i++) { const d = _v.copy(n).applyQuaternion(CUBE_ROT[i]).dot(_vt); if (d > best + 1e-6) { best = d; bi = i; } }
  return out.copy(CUBE_ROT[bi]);
}

// --- Проверка пересечения двух скруглённых коробок (для отбора удачного броска).
function quatAxes(q, out) {
  _q.set(q[0], q[1], q[2], q[3]);
  out[0] = _v.copy(AX).applyQuaternion(_q).toArray(); out[1] = _v.copy(AY).applyQuaternion(_q).toArray(); out[2] = _v.copy(AZ).applyQuaternion(_q).toArray(); return out;
}
function satGap(ca, qa, cb, qb) {
  const A = quatAxes(qa, [[], [], []]), B = quatAxes(qb, [[], [], []]), d = [cb[0] - ca[0], cb[1] - ca[1], cb[2] - ca[2]];
  const axes = [...A, ...B];
  for (const a of A) for (const b of B) { const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...c); if (l > 1e-6) axes.push([c[0] / l, c[1] / l, c[2] / l]); }
  let gap = -1e9;
  for (const n of axes) {
    const sa = CORE * (Math.abs(n[0] * A[0][0] + n[1] * A[0][1] + n[2] * A[0][2]) + Math.abs(n[0] * A[1][0] + n[1] * A[1][1] + n[2] * A[1][2]) + Math.abs(n[0] * A[2][0] + n[1] * A[2][1] + n[2] * A[2][2]));
    const sb = CORE * (Math.abs(n[0] * B[0][0] + n[1] * B[0][1] + n[2] * B[0][2]) + Math.abs(n[0] * B[1][0] + n[1] * B[1][1] + n[2] * B[1][2]) + Math.abs(n[0] * B[2][0] + n[1] * B[2][1] + n[2] * B[2][2]));
    gap = Math.max(gap, Math.abs(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) - sa - sb);
  }
  return gap - 2 * ROUND; // просвет между скруглёнными телами; меньше нуля — взаимное проникновение
}

/** Мягкая тень-пятно под кубиком: радиальный градиент в DataTexture, без canvas. */
function blobTexture(size) {
  const d = new Uint8Array(size * size * 4), h = (size - 1) / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.min(1, Math.hypot(x - h, y - h) / (size / 2)), a = (1 - r * r) ** 2, i = (y * size + x) * 4;
    d[i + 3] = Math.round(a * 255);
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export async function makeDice({ phone = false, seed = 1 } = {}) {
  const root = new THREE.Group(), dice = [];
  let far = ZONE.z1; // дальний край зоны покоя: на низком широком экране кадр поля уже

  // --- Видимая часть: скруглённый кубик цвета слоновой кости и вдавленные красные точки.
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#ecd6ae', roughness: 0.65 });
  const pipMat = new THREE.MeshStandardMaterial({ color: '#5a0d08', roughness: 0.88 });
  const boxGeo = new RoundedBoxGeometry(EDGE, EDGE, EDGE, phone ? 3 : 4, ROUND);
  const pipGeo = new THREE.SphereGeometry(0.1 * EDGE, phone ? 12 : 20, phone ? 8 : 12);
  const pitch = HALF - 0.028; // центр приплюснутой сферы чуть под гранью, сверху виден небольшой бугорок
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group(), vis = new THREE.Group(); vis.name = 'visual'; g.add(vis);
    const box = new THREE.Mesh(boxGeo, bodyMat); box.castShadow = box.receiveShadow = true; vis.add(box);
    for (const f of FACES) {
      const q = new THREE.Quaternion().setFromUnitVectors(AZ, f.n);
      for (const [u, w] of LAY[f.v]) {
        const m = new THREE.Mesh(pipGeo, pipMat);
        m.quaternion.copy(q); m.scale.set(1, 1, 0.25);
        m.position.set(u, w, 0).applyQuaternion(q).addScaledVector(f.n, pitch);
        m.userData.face = f.v; vis.add(m);
      }
    }
    root.add(g); dice.push(g);
  }
  // Тень-пятно под каждым кубиком, гаснет с высотой.
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(phone ? 32 : 64), color: 0x000000, transparent: true, depthWrite: false, toneMapped: false, fog: false, opacity: 0.55 });
  const blobGeo = new THREE.PlaneGeometry(2.9, 2.9); blobGeo.rotateX(-Math.PI / 2);
  const blobs = [0, 1].map(() => { const m = new THREE.Mesh(blobGeo, blobMat.clone()); m.renderOrder = 1; root.add(m); return m; });

  // --- Физика: движок, стол, поле и два кубика создаются в load(), когда кубики уже видны.
  let R = null, world = null, bodies = null, loaded = false, loading = null;
  function createWorld() {
    world = new R.World({ x: 0, y: -GRAVITY, z: 0 });
    world.timestep = H / SUB;
    const fixed = world.createRigidBody(R.RigidBodyDesc.fixed());
    world.createCollider(R.ColliderDesc.cuboid(60, 1, 60).setTranslation(0, TOP - 1, 0).setFriction(FRICTION).setRestitution(RESTITUTION), fixed);
    world.createCollider(R.ColliderDesc.cuboid((BOARD.x1 - BOARD.x0) / 2, (BOARD_TOP - TOP) / 2, (BOARD.z1 - BOARD.z0) / 2).setTranslation(0, (BOARD_TOP + TOP) / 2, (BOARD.z0 + BOARD.z1) / 2).setFriction(0.6).setRestitution(0.28), fixed);
    bodies = [];
    const colDesc = () => R.ColliderDesc.roundCuboid(CORE, CORE, CORE, ROUND).setDensity(1).setFriction(FRICTION).setRestitution(RESTITUTION);
    for (let i = 0; i < 2; i++) {
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(REST[i].x, TOP + HALF, REST[i].z).setCanSleep(false).setLinearDamping(LIN_DAMP).setAngularDamping(ANG_DAMP).setSoftCcdPrediction(SOFT_CCD));
      bodies.push(b); world.createCollider(colDesc(), b);
    }
  }
  /** Тела берут позы, которые видимые кубики занимают сейчас: до load() их двигали только rest и hold. */
  function syncBodies() {
    for (let i = 0; i < 2; i++) { const b = bodies[i]; b.setBodyType(R.RigidBodyType.KinematicPositionBased, true); b.setTranslation(dice[i].position, true); b.setRotation(dice[i].quaternion, true); }
  }

  // --- Запись броска: позы обоих тел на каждом шаге 1/240 с.
  const recP = [new Float32Array((MAX_STEPS + 1) * 3), new Float32Array((MAX_STEPS + 1) * 3)];
  const recQ = [new Float32Array((MAX_STEPS + 1) * 4), new Float32Array((MAX_STEPS + 1) * 4)];
  let mode = 'rest', frames = 0, dur = 0, playT = 0, pending = null, resolvePlay = null;
  let impacts = [], impactAt = 0; const r16 = [];
  let acceptedOk = true, acceptedTries = 1; const attemptLimit = ATTEMPTS;
  const flatEnd = [new THREE.Quaternion(), new THREE.Quaternion()], deltaEnd = [new THREE.Quaternion(), new THREE.Quaternion()];
  const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _p2 = new THREE.Vector3();

  function setBody(b, p, q) { b.setTranslation({ x: p[0], y: p[1], z: p[2] }, false); b.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }, false); }
  function toKinematic(i, p, q) {
    if (!loaded) return; // до готовности физики тела не трогаем: load() сам возьмёт текущие позы кубиков
    const b = bodies[i]; b.setBodyType(R.RigidBodyType.KinematicPositionBased, true);
    b.setTranslation({ x: p[0], y: p[1], z: p[2] }, true); b.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }, true);
  }
  function writeRec(i, at) {
    const t = bodies[i].translation(), r = bodies[i].rotation(), P = recP[i], Q = recQ[i];
    P[at * 3] = t.x; P[at * 3 + 1] = t.y; P[at * 3 + 2] = t.z;
    Q[at * 4] = r.x; Q[at * 4 + 1] = r.y; Q[at * 4 + 2] = r.z; Q[at * 4 + 3] = r.w;
  }
  function poseFromRec(i, idx, p, q) {
    const P = recP[i], Q = recQ[i];
    p.set(P[idx * 3], P[idx * 3 + 1], P[idx * 3 + 2]);
    q.set(Q[idx * 4], Q[idx * 4 + 1], Q[idx * 4 + 2], Q[idx * 4 + 3]);
  }

  // Попытка броска: возвращает { ok, reason, idx } и оставляет позы в записи.
  function* simulate(att) {
    // В руке кубики не должны пересекаться и должны иметь зазор: иначе на первых шагах они входят друг в друга.
    if (!(satGap(att.pos[0], att.quat[0], att.pos[1], att.quat[1]) >= 0.2)) return { ok: false, reason: 'старт внахлёст', idx: 0 };
    for (let i = 0; i < 2; i++) {
      const b = bodies[i];
      b.setBodyType(R.RigidBodyType.Dynamic, false);
      setBody(b, att.pos[i], att.quat[i]);
      b.setLinvel({ x: att.vel[i][0], y: att.vel[i][1], z: att.vel[i][2] }, false);
      b.setAngvel({ x: att.spin[i][0], y: att.spin[i][1], z: att.spin[i][2] }, false);
      b.wakeUp(); writeRec(i, 0);
    }
    let calm = 0, settled = -1;
    for (let s = 1; s <= MAX_STEPS; s++) {
      if (s % 60 === 0) yield; // место, где расчёт можно отложить до следующего кадра
      for (let k = 0; k < SUB; k++) world.step();
      let still = true;
      for (let i = 0; i < 2; i++) {
        const b = bodies[i]; writeRec(i, s);
        if (calm < CALM_STEPS) { // скорости и наклон проверяем, пока копим окно покоя
          const v = b.linvel(), w = b.angvel();
          if (v.x * v.x + v.y * v.y + v.z * v.z > CALM_V * CALM_V || w.x * w.x + w.y * w.y + w.z * w.z > CALM_W * CALM_W) still = false;
        }
      }
      if (calm < CALM_STEPS) {
        if (still) {
          for (let i = 0; i < 2 && still; i++) { poseFromRec(i, s, _p, _q1); if (tiltOf(_q1) > MAX_TILT * 1.2) still = false; }
        }
        calm = still ? calm + 1 : 0;
        if (calm === CALM_STEPS) { settled = s; break; }
      }
    }
    if (settled < 0) return { ok: false, reason: 'не сел за 4 с', idx: MAX_STEPS };
    // Разбор позы в покое.
    const P = [], Q = [];
    for (let i = 0; i < 2; i++) { poseFromRec(i, settled, _p, _q1); P.push(_p.toArray()); Q.push(_q1.toArray()); if (tiltOf(_q1) > MAX_TILT) return { ok: false, reason: 'наклон', idx: settled }; }
    for (let i = 0; i < 2; i++) {
      const [x, y, z] = P[i];
      if (Math.abs(y - (TOP + HALF)) > 0.02) return { ok: false, reason: 'не на столе', idx: settled };
      if (x - HALF < ZONE.x0 - 1e-6 || x + HALF > ZONE.x1 + 1e-6 || z - HALF < ZONE.z0 - 1e-6 || z + HALF > far + 1e-6) return { ok: false, reason: 'вне зоны', idx: settled };
    }
    if (satGap(P[0], Q[0], P[1], Q[1]) < 0.05) return { ok: false, reason: 'кубики соприкасаются', idx: settled };
    const time = settled * H;
    if (time < SETTLE_MIN - 1e-9 || time > SETTLE_MAX + 1e-9) return { ok: false, reason: 'время покоя', idx: settled };
    return { ok: true, reason: '', idx: settled };
  }

  // Небольшие изменения скорости и вращения с зерном; поза старта та же.
  function vary(base, k) {
    const r = rng((seed * 7919 + k * 104729 + SALT) >>> 0), p = clonePlan(base), grow = 1 + 0.03 * Math.floor(k / 4);
    for (let i = 0; i < 2; i++) {
      for (let a = 0; a < 3; a++) { p.vel[i][a] += (r() * 2 - 1) * 0.85 * grow; p.spin[i][a] = p.spin[i][a] * (0.88 + 0.24 * r()) + (r() * 2 - 1) * 1.5 * grow; }
    }
    return p;
  }

  function needPhysics() { if (!loaded) throw new Error('Кубики: физика ещё не загружена, сначала дождитесь await dice.load()'); }

  // Ни один вариант не подошёл — остаётся запись последней попытки, чтобы модуль не был пуст.
  function* attempts(base, limit = attemptLimit) {
    let acc = base, res = null, k = 0;
    for (k = 0; k < limit; k++) {
      acc = k === 0 ? base : vary(base, k);
      res = yield* simulate(acc);
      if (res.ok) break;
      yield;
    }
    return { acc, res, k };
  }
  let search = null;
  /** Расчёт заранее, по кусочку за кадр: begin(plan), потом think() каждый кадр, в конце prepare(values, plan) с тем же plan. */
  function begin(plan) { needPhysics(); if (mode === 'play') endPlayback(); search = { plan, run: attempts(clonePlan(plan)), out: null }; const run = search.run, me = search; search.run = { next: () => (me.out ??= ((o) => (o.done ? o : null))(run.next())) ?? { done: false } }; }
  function think() { needPhysics(); search?.run.next(); }

  /** Контакты из записи: скачки скорости тел и сближение кубиков (после prepare, до выпуска). */
  function scanImpacts(last) {
    const raw = [], gap = new Float32Array(last + 1), pa = [0, 0, 0], pb = [0, 0, 0], qa = [0, 0, 0, 0], qb = [0, 0, 0, 0];
    for (let s = 0; s <= last; s++) {
      const o = s * 3, r = s * 4;
      for (let k = 0; k < 3; k++) { pa[k] = recP[0][o + k]; pb[k] = recP[1][o + k]; }
      for (let k = 0; k < 4; k++) { qa[k] = recQ[0][r + k]; qb[k] = recQ[1][r + k]; }
      gap[s] = satGap(pa, qa, pb, qb);
    }
    for (let i = 0; i < 2; i++) {
      const P = recP[i];
      for (let s = 1; s < last; s++) {
        const a = (s - 1) * 3, b = s * 3, c = (s + 1) * 3;
        const vpx = (P[b] - P[a]) / H, vpy = (P[b + 1] - P[a + 1]) / H, vpz = (P[b + 2] - P[a + 2]) / H;
        const vnx = (P[c] - P[b]) / H, vny = (P[c + 1] - P[b + 1]) / H, vnz = (P[c + 2] - P[b + 2]) / H;
        const dxz = Math.hypot(vnx - vpx, vnz - vpz), vy = vny - vpy, speed = -vpy;
        const hitV = speed > 3.2 && vy > 4, hitH = !hitV && Math.hypot(vpx, vpz) > 2.5 && dxz > 4.5;
        if (!hitV && !hitH) continue;
        const x = P[b], y = P[b + 1], z = P[b + 2], board = x > BOARD.x0 && x < BOARD.x1 && z > BOARD.z0 && z < BOARD.z1;
        const floor = board ? BOARD_TOP : TOP, nearFloor = Math.abs(y - (floor + HALF)) < 0.6;
        raw.push({ t: s * H, speed: hitV ? Math.max(speed, vy * 0.5) : Math.hypot(vpx, vpz), kind: hitV && nearFloor ? 'floor' : hitH ? 'wall' : 'die', pan: clamp((x - 10) / 60, -0.35, 0.35) });
      }
    }
    for (let s = 1; s < last; s++) {
      if (!(gap[s] < 0.02 && gap[s] <= gap[s - 1] && gap[s] <= gap[s + 1])) continue;
      const a = (s - 1) * 3, b = s * 3;
      const rel = Math.hypot((recP[0][b] - recP[0][a] - recP[1][b] + recP[1][a]) / H, (recP[0][b + 1] - recP[0][a + 1] - recP[1][b + 1] + recP[1][a + 1]) / H, (recP[0][b + 2] - recP[0][a + 2] - recP[1][b + 2] + recP[1][a + 2]) / H);
      if (rel > 3) raw.push({ t: s * H, speed: rel, kind: 'die', pan: clamp(((recP[0][b] + recP[1][b]) * 0.5 - 10) / 60, -0.35, 0.35) });
    }
    raw.sort((x, y) => x.t - y.t);
    const out = [];
    for (const e of raw) {
      const p = out[out.length - 1];
      if (p && e.t - p.t < 0.015) {
        if (e.kind === 'floor') p.kind = e.kind;
        if (e.speed > p.speed) p.speed = e.speed;
        p.pan = (p.pan + e.pan) * 0.5;
      } else out.push({ ...e });
    }
    return out;
  }
  /** Один удар R16 по событию записи; не больше 14 в скользящую секунду. */
  function canPlayR16(t) {
    while (r16.length && t - r16[0] >= 1) r16.shift();
    if (r16.length >= 14) return false;
    r16.push(t); return true;
  }
  function hitR16(ev) {
    if (!canPlayR16(ev.t)) return;
    const gain = clamp(0.22 + ev.speed * 0.024, 0.28, 0.95);
    sfx.play('R16', { gain, rate: ev.kind === 'die' ? 1.08 : 1, pan: ev.pan });
  }
  function emitImpacts(a, b) {
    while (impactAt < impacts.length && impacts[impactAt].t <= b) hitR16(impacts[impactAt++]);
  }

  /** Подготовка броска: считаем весь полёт наперёд, подбираем доворот и при нужде — вариант скоростей. */
  function prepare(values, plan) {
    needPhysics();
    if (mode === 'play') endPlayback();
    if (!Array.isArray(values) || values.length < 2) throw new Error('нужны два значения');
    const job = search && (!plan || plan === search.plan) ? search.run : attempts(clonePlan(plan)); search = null;
    let out; do out = job.next(); while (!out.done);
    const { acc, res, k } = out.value;
    const endIdx = res.idx;
    impacts = scanImpacts(endIdx); impactAt = 0; r16.length = 0;
    frames = endIdx + 1; dur = endIdx * H; acceptedOk = res.ok; acceptedTries = res.ok ? k + 1 : attemptLimit;
    for (let i = 0; i < 2; i++) {
      poseFromRec(i, endIdx, _p, _q1);
      flatQuat(_q1, flatEnd[i]); deltaEnd[i].copy(flatEnd[i]).multiply(_q2.copy(_q1).invert());
      innerFor(_q1, values[i], dice[i].children[0].quaternion);
      poseFromRec(i, 0, _p2, _q2);
      dice[i].position.copy(_p2); dice[i].quaternion.copy(_q2);
      toKinematic(i, _p2.toArray(), _q2.toArray());
    }
    mode = 'prepared'; playT = 0;
    return {
      pos: [V3(...acc.pos[0]), V3(...acc.pos[1])],
      quat: [new THREE.Quaternion(...acc.quat[0]), new THREE.Quaternion(...acc.quat[1])],
      vel: [V3(...acc.vel[0]), V3(...acc.vel[1])],
      spin: [V3(...acc.spin[0]), V3(...acc.spin[1])],
      dur, attempts: acceptedTries, ok: acceptedOk, reason: res.ok ? '' : res.reason,
    };
  }

  // Поза записи на момент t с интерполяцией; в последние 0.25 с плавно снимаем остаточный наклон.
  function applyPose(t) {
    let s = 0, u = 0;
    if (t >= dur) s = frames - 1;
    else { const x = t / H; s = Math.floor(x); u = x - s; if (s > frames - 2) { s = Math.max(0, frames - 2); u = t / H - s; } }
    const b = clamp(1, 0, u);
    let blend = 0;
    if (dur > 0 && t > dur - BLEND) { const bv = Math.min(1, (t - (dur - BLEND)) / BLEND); blend = bv * bv * (3 - 2 * bv); }
    for (let i = 0; i < 2; i++) {
      const P = recP[i], Q = recQ[i], j = Math.min(frames - 1, s + 1);
      _p.set(P[s * 3] + (P[j * 3] - P[s * 3]) * b, P[s * 3 + 1] + (P[j * 3 + 1] - P[s * 3 + 1]) * b, P[s * 3 + 2] + (P[j * 3 + 2] - P[s * 3 + 2]) * b);
      _q1.set(Q[s * 4], Q[s * 4 + 1], Q[s * 4 + 2], Q[s * 4 + 3]);
      _q2.set(Q[j * 4], Q[j * 4 + 1], Q[j * 4 + 2], Q[j * 4 + 3]);
      _q1.slerp(_q2, b);
      if (blend > 0) { _q2.identity().slerp(deltaEnd[i], blend); _q1.premultiply(_q2); }
      dice[i].position.copy(_p); dice[i].quaternion.copy(_q1);
      bodies[i].setTranslation({ x: _p.x, y: _p.y, z: _p.z }, true); bodies[i].setRotation({ x: _q1.x, y: _q1.y, z: _q1.z, w: _q1.w }, true);
    }
  }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }

  function shadows() {
    for (let i = 0; i < 2; i++) {
      const p = dice[i].position, m = blobs[i];
      const onBoard = p.x > BOARD.x0 && p.x < BOARD.x1 && p.z > BOARD.z0 && p.z < BOARD.z1;
      const ground = onBoard ? BOARD_TOP : TOP, h = Math.max(0, p.y - HALF - ground);
      const fade = clamp(1 - h / 4.5, 0, 1), a = 0.55 * fade * fade;
      m.visible = a > 0.004;
      if (m.visible) { m.position.set(p.x, ground + 0.006, p.z); m.scale.setScalar(1 + h * 0.1); m.material.opacity = a; }
    }
  }

  function topValue(i) {
    const g = dice[i], vis = g.children[0]; g.updateWorldMatrix(true, false);
    _q.setFromRotationMatrix(vis.matrixWorld);
    let best = -2, v = 0;
    for (const f of FACES) { const y = _v.copy(f.n).applyQuaternion(_q).y; if (y > best) { best = y; v = f.v; } }
    return v;
  }
  function topValues() { root.updateMatrixWorld(true); return [topValue(0), topValue(1)]; }

  function endPlayback() {
    if (mode !== 'play') return;
    applyPose(dur); mode = 'rest'; impacts = []; impactAt = 0;
    const vals = topValues(), res = resolvePlay; pending = null; resolvePlay = null;
    if (res) res(vals);
  }

  /** Покой: оба кубика лежат на столе справа от поля с заданными числами сверху. */
  function rest(values) {
    if (mode === 'play') endPlayback();
    search = null; frames = 0; dur = 0; playT = 0; mode = 'rest'; impacts = []; impactAt = 0;
    for (let i = 0; i < 2; i++) {
      const r = REST[i], q = new THREE.Quaternion().setFromAxisAngle(AY, r.yaw), p = V3(r.x, TOP + HALF, r.z);
      innerFor(q, values[i], dice[i].children[0].quaternion);
      dice[i].position.copy(p); dice[i].quaternion.copy(q);
      toKinematic(i, p.toArray(), q.toArray());
    }
    shadows();
  }

  /** Кубик i точно следует за внешней позой (рука): кинематическое тело и та же поза у группы. */
  function hold(i, position, quaternion) {
    if (mode === 'play') endPlayback();
    const p = readV(position), q = normQ(readQ(quaternion));
    dice[i].position.set(p[0], p[1], p[2]); dice[i].quaternion.set(q[0], q[1], q[2], q[3]);
    if (!search) toKinematic(i, p, q); mode = 'hold'; shadows(); // пока идёт расчёт, тела заняты им
  }

  /** Запуск записи броска: интерполяция между шагами 1/240 с; промис отдаёт итоговые числа сверху. */
  function release() {
    needPhysics();
    if (mode === 'play' && pending) return pending;
    if (!frames) return Promise.resolve(topValues());
    mode = 'play'; playT = 0; impactAt = 0; r16.length = 0; applyPose(0);
    pending = new Promise((res) => { resolvePlay = res; });
    return pending;
  }

  function update(dt) {
    if (mode === 'play') {
      const a = playT;
      playT += Math.max(0, dt);
      if (playT >= dur) {
        emitImpacts(a, dur);
        if (canPlayR16(dur)) sfx.play('R16', { gain: 0.3, rate: 0.95 });
        endPlayback();
      } else { emitImpacts(a, playT); applyPose(playT); }
    }
    shadows();
  }

  // Прогрев в load(): первый расчёт компилируется дольше 60 мс, поэтому один длинный пробный полёт
  // считается здесь, пока кубики стоят или их поднимает рука. Видимые кубики, режим, звук и запись он не трогает.
  const warm = {
    pos: [V3(15, 7, 13), V3(17, 7.9, 12.3)], quat: [new THREE.Quaternion(-0.41, 0.76, 0.02, 0.51).normalize(), new THREE.Quaternion(0.68, 0.51, 0.15, 0.5).normalize()],
    vel: [V3(0, 22, 0), V3(0, 22, 0)], spin: [V3(6, 2, 4), V3(-5, 3, 2)],
  };
  async function warmUp() {
    const job = attempts(clonePlan(warm), 1); let out;
    do { await breath(); out = job.next(); } while (!out.done);
    const idx = out.value.res.idx;
    await breath(); scanImpacts(idx); // только чтобы прогреть разбор ударов, результат никуда не пишем
    await breath(); for (let i = 0; i < 2; i++) { poseFromRec(i, idx, _p, _q1); flatQuat(_q1, _q2); innerFor(_q1, 1, _q2); }
  }
  /** Загрузка физики: один раз импортирует движок, создаёт мир и греет расчёт; после сбоя следующий вызов повторит попытку. */
  function load() {
    if (loading) return loading;
    const p = (async () => {
      R = await loadRapier();
      await breath();
      createWorld();
      await warmUp();
      syncBodies(); loaded = true;
    })();
    loading = p;
    p.catch(() => { if (loading === p) { loading = null; loaded = false; R = null; world = null; bodies = null; } });
    return p;
  }

  rest([1, 6]);
  // Массив значений обновляется на месте, чтобы не выделять память в кадре.
  const values = [0, 0];
  return {
    root, dice, half: HALF, load,
    get loaded() { return loaded; },
    get values() { const [a, b] = topValues(); values[0] = a; values[1] = b; return values; },
    get busy() { return mode === 'play'; },
    setFar(z) { far = Math.min(z, ZONE.z1); },
    rest, hold, begin, think, prepare, release, finish: endPlayback, update,
    probes: () => ({ d0: dice[0].position.toArray(), d1: dice[1].position.toArray(), q0: dice[0].quaternion.toArray(), q1: dice[1].quaternion.toArray() }),
  };
}
