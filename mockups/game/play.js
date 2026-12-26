// Ход игры: рука собирает кубики и бросает их, потом берёт фигурку и ведёт её по клеткам.
// Порядок в кадре: play.update(dt), затем hands.update(dt), dice.update(dt), hero.update(dt).
import * as THREE from 'three';
import { Spring, clamp, lerp, minJerk, ss } from './motion.js';
import { cells, along, STEP, COUNT, CELL_Y } from './cells.js';
import { Glide, Grip, POSES, aim, pack, pinchPose } from './hands.js';
import { sfx } from './sound.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
const HERO = 1.2, GRIP_Y = 1.74; // масштаб фигурки на поле и высота хвата за голову

/** Кубическая кривая через ключи [[время, [числа]], ...]: скорость и ускорение непрерывны, на концах скорость ноль. */
function curve(keys) {
  const T = keys.map((k) => k[0]), Y = keys.map((k) => k[1]), n = T.length, m = Y[0].length, D = Y.map(() => new Array(m).fill(0)), c = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const a = 1 / (T[i] - T[i - 1]), b = 1 / (T[i + 1] - T[i]), w = 2 * (a + b) - a * c[i - 1]; c[i] = b / w;
    for (let k = 0; k < m; k++) D[i][k] = (3 * ((Y[i][k] - Y[i - 1][k]) * a * a + (Y[i + 1][k] - Y[i][k]) * b * b) - a * D[i - 1][k]) / w;
  }
  for (let i = n - 2; i > 0; i--) for (let k = 0; k < m; k++) D[i][k] -= c[i] * D[i + 1][k];
  return (t, out) => {
    t = clamp(t, T[0], T[n - 1]); let i = 0; while (i < n - 2 && t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    for (let k = 0; k < m; k++) out[k] = Y[i][k] * (2 * u3 - 3 * u2 + 1) + D[i][k] * h * (u3 - 2 * u2 + u) + Y[i + 1][k] * (3 * u2 - 2 * u3) + D[i + 1][k] * h * (u3 - u2);
    return out;
  };
}
/** Затухание начального отличия d и его скорости v за время T. */
const fade = (d, v, t, T) => { if (t >= T) return 0; const u = t / T, u3 = u * u * u; return d * (1 - minJerk(u)) + v * T * (u - 6 * u3 + 8 * u3 * u - 3 * u3 * u * u); };
/** Нарастание поправки, которая к моменту T равна d и растёт со скоростью v. */
const rise = (d, v, t, T) => fade(d, -v, Math.max(0, T - t), T);

// Дорожка гладкой кривой, проходит ровно через центры клеток.
const road = curve(Array.from({ length: COUNT * 2 + 1 }, (_, i) => { const p = along(i * STEP / 2); return [i / 2 - 0.5, [p.x, p.z]]; })), tmp2 = [0, 0], tmp3 = [0, 0];
const cellY = (i) => CELL_Y + (cells[clamp(Math.round(i), 0, COUNT - 1)].island ? 0.05 : 0);
const restYaw = (i) => 0.12 - 0.8 * Math.atan(cells[i].pos.x / 45) + ((i * 7) % 5 - 2) * 0.03;

export async function makePlay({ stage, phone = stage?.phone, hands, dice, hero }) {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
  const hand = hands.right, root = new THREE.Group();
  const HEAD = 2.05, WIDE = 3.5, SKULL = 1.02; // раствор щепоти на голове фигурки и перед хватом
  const CUP = V(-0.15, 4.25, 1.7), PINCH = hand.pinch(HEAD, 0.01).wristFor(V(), new THREE.Quaternion()).negate(); // точки хвата в осях запястья
  const OUT = phone ? V(40, 12, 22) : V(36, 10, 22); // место за краем кадра
  const RESTY = -0.4 + dice.half;

  // --- состояние кисти: запястье, направление пальцев, тыльная сторона
  const st = [OUT.x, OUT.y, OUT.z, -0.4, -0.4, -0.8, 0.1, 0.8, -0.5], sv = new Array(9).fill(0), prev = st.slice(), off = new Array(9).fill(0), offV = new Array(9).fill(0); let offT = 1, offD = 0.5;
  const hp = V(OUT.x, OUT.y, OUT.z), hq = new THREE.Quaternion(), mx = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), a = V(), b = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  const frame = (F, B, out) => { Y.copy(F).normalize(); X.crossVectors(B, Y).normalize(); Z.crossVectors(X, Y); return out.setFromRotationMatrix(mx.makeBasis(X, Y, Z)); };
  const nine = new Array(9), F = V(), B = V();
  /** Рука ставится так, чтобы точка хвата local оказалась в p. s: девять чисел, p, F, B. */
  function setHand(s, local) {
    F.set(s[3], s[4], s[5]); B.set(s[6], s[7], s[8]); frame(F, B, q); a.copy(local).applyQuaternion(q);
    nine[0] = s[0] - a.x; nine[1] = s[1] - a.y; nine[2] = s[2] - a.z; Y.copy(F).normalize(); nine[3] = Y.x; nine[4] = Y.y; nine[5] = Y.z; nine[6] = -Z.x; nine[7] = -Z.y; nine[8] = -Z.z;
    if (offT === 0) for (let k = 0; k < 9; k++) { off[k] = prev[k] - nine[k]; offV[k] = sv[k]; }
    for (let k = 0; k < 9; k++) st[k] = nine[k] + fade(off[k], offV[k], offT, offD);
    hp.set(st[0], st[1], st[2]); frame(F.set(st[3], st[4], st[5]), B.set(st[6], st[7], st[8]), hq);
  }
  const join = (d) => { offT = 0; offD = d; for (let k = 0; k < 9; k++) prev[k] = st[k]; };
  let shape = null; const pose = (n, time) => { if (n !== shape) { shape = n; if (typeof n === 'number') hand.pinch(n, time).pose({ live: 0 }, time); else hand.pose(n, time); } };

  // --- общее состояние
  let act = null, next = null, cell = 0, throws = 0, moves = 0, wide = 0; const pan0 = new Spring(0, 0.5, 1), pan = new Spring(0, 0.5, 1);
  const heroPos = V(), heroQ = new THREE.Quaternion(), tilt = [new Spring(0, 0.26, 0.75), new Spring(0, 0.26, 0.75)], soft = new Spring(0, 0.16, 0.45); let yaw = restYaw(0);
  const headY = () => GRIP_Y * HERO;
  const setHero = () => { hero.root.position.copy(heroPos); hero.root.quaternion.copy(heroQ); hero.root.scale.setScalar(HERO); hero.squash(soft.x); };
  function stand(i, still = true) { cell = i; const c = cells[i]; yaw = restYaw(i); heroPos.set(c.pos.x, cellY(i), c.pos.z); heroQ.setFromAxisAngle(UP, yaw); tilt[0].set(0); tilt[1].set(0); soft.set(0); setHero(); if (still) hero.still(); }

  // ------------------------------------------------------------------ бросок
  const grip = new Grip(hand), CORE = dice.half - 0.23, ROUND = 0.23, IN_PALM = [ // места в горсти в осях кисти: у мизинца и у указательного; n: куда смотрит ладонь под кубиком
    { c: V(-1.02, 4.2, 1.72), n: V(0, 0.1, 1).normalize(), tilt: -0.1 }, { c: V(0.72, 4.3, 1.95), n: V(0, 0.28, 0.96).normalize(), tilt: -0.28 }];
  const G = { // позы пальцев, к которым рука стремится; дальше касания они не идут
    reach: pack({ curl: [[0.12, 0.3], [0.16, 0.34], [0.2, 0.38], [0.22, 0.42]], thumb: [-0.26, 0.04, 0], spread: 0.08, wrist: 0, live: 0, palm: 1 }),
    first: pack({ curl: [[0.2, 0.4], [1.0, 1.25], [1.15, 1.35], [1.2, 1.4]], thumb: [-0.26, 0.04, 0], spread: 0.02, wrist: 0, live: 0, palm: 1 }),
    over: pack({ curl: [[0.2, 0.4], [0.3, 0.45], [1.15, 1.35], [1.2, 1.4]], thumb: [-0.2, 0.06, 0], spread: 0.02, wrist: 0, live: 0, palm: 1 }),
    both: pack({ curl: [[1.15, 1.3], [1.15, 1.35], [1.2, 1.4], [1.25, 1.45]], thumb: [0.75, 0.45, 0.2], spread: 0, wrist: 0, live: 0, palm: 1 }),
    let: pack({ ...POSES.throw, live: 0 }),
  };
  const soft1 = (x) => Math.sqrt(x * x + 0.0064) - 0.08, ex = V(), cubeAxis = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)];
  /** Сколько повёрнутый кубик занимает вдоль направления n сверх половины ребра. */
  const extra = (Q, n) => { let r = 0; for (const e of cubeAxis) r += soft1(ex.copy(e).applyQuaternion(Q).dot(n)); return CORE * (r - soft1(1)); };
  /** Поворот куба, ближайший к данному: кубик в ладони ложится той гранью, которой ему ближе. */
  const nearest = (rel, base) => { let best = -1; const out = new THREE.Quaternion(), c = new THREE.Quaternion(), e = new THREE.Quaternion(); for (const [x, y] of [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [0, 3]]) for (let z = 0; z < 4; z++) { c.setFromEuler(new THREE.Euler(x * TAU / 4, y * TAU / 4, z * TAU / 4)); e.copy(base).multiply(c); const d = Math.abs(e.dot(rel)); if (d > best) { best = d; out.copy(e); } } return out; };

  /** Просвет между двумя скруглёнными кубиками; меньше нуля, если они пересеклись. */
  const gapOf = (pa, qa, pb, qb) => {
    const A = cubeAxis.map((e) => e.clone().applyQuaternion(qa)), B = cubeAxis.map((e) => e.clone().applyQuaternion(qb)), d = pb.clone().sub(pa), L = [...A, ...B]; for (const x of A) for (const y of B) { const c = x.clone().cross(y); if (c.lengthSq() > 1e-6) L.push(c.normalize()); }
    let g = -9; for (const n of L) { let w = 0; for (const e of A) w += Math.abs(e.dot(n)); for (const e of B) w += Math.abs(e.dot(n)); g = Math.max(g, Math.abs(d.dot(n)) - CORE * w); } return g - 2 * ROUND;
  };

  function throwAct(values) {
    const k = throws++, j = k ? 1 : 0, r = () => rnd() * 0.35 * j, z0 = phone ? 24 : 34;
    const rest = dice.dice.map((d) => ({ p: d.position.clone(), q: d.quaternion.clone() }));
    // первым рука накрывает кубик, который дальше от большого пальца: он ложится к мизинцу, второй к указательному
    const thumbward = (p) => -0.8 * p.x + 0.6 * p.z, first = thumbward(rest[0].p) < thumbward(rest[1].p) ? 0 : 1, one = rest[first].p, two = rest[1 - first].p, more = clamp((one.distanceTo(two) - 3.5) / 22, 0, 0.3);
    const T1 = 0.86, T2 = 1.5 + more, S = (t) => t + more, T = { prep: S(1.72), rel: S(3.12), end: S(4.2) };
    const palmOf = (i) => IN_PALM[i === first ? 0 : 1];
    // кисть подстраивается под поворот кубика, насколько удобно руке
    const reachFor = (i) => { const e = new THREE.Euler().setFromQuaternion(rest[i].q, 'YXZ'), F0 = -0.6435; b.set(0, 0, -1); let best = 9; for (const v of [V(0, 0, -1), V(1, 0, 0), V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0), V(0, -1, 0)]) { v.applyQuaternion(rest[i].q); if (Math.abs(v.y) > 0.5) continue; let d = Math.atan2(v.x, -v.z) - F0; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < Math.abs(best)) best = d; } const az = F0 + clamp(best, -0.62, 0.62); return [Math.sin(az), -Math.cos(az)]; };
    /** Кисть над кубиком i так, чтобы он оказался в точке at в осях кисти. */
    const over = (i, at, pitch, roll) => { const [fx, fz] = reachFor(i), F1 = [fx * Math.cos(pitch), -Math.sin(pitch), fz * Math.cos(pitch)], X1 = V(fz, 0, -fx), B1 = V(fx * Math.sin(pitch), Math.cos(pitch), fz * Math.sin(pitch)).addScaledVector(X1, roll); frame(F.set(...F1), B.copy(B1), q); a.copy(CUP).sub(at).applyQuaternion(q).add(rest[i].p); return [a.x, a.y, a.z, ...F1, B1.x, B1.y, B1.z]; };
    const A0 = palmOf(first), A1 = palmOf(1 - first), g1 = over(first, V(A0.c.x, A0.c.y - 0.05, A0.c.z + 0.36), 0.16, -0.2), g2 = over(1 - first, V(A1.c.x + 0.5, A1.c.y + 0.1, A1.c.z + 0.95), 0.2, 0.22);
    const up = (g, dx, dy, dz, e = {}) => { const o = [...g]; o[0] += dx; o[1] += dy; o[2] += dz; for (const n in e) o[n] = e[n]; return o; }, half = g1.map((v, n) => (v + g2[n]) / 2);
    const path = curve([
      [0, [phone ? 48 : 35, 9, z0, -0.5, -0.2, -0.8, 0, 1, -0.3]],
      [0.46, up(g1, 3.4 + r(), 4.6, 4.6)],
      [T1 - 0.02, g1], [T1 + 0.12, up(g1, 0, 0.03, 0)],
      [(T1 + T2) / 2 + 0.06, up(half, 0.3, 2.5, 0.3)],
      [T2 - 0.02, g2], [T2 + 0.12, up(g2, 0, 0.05, 0)],
      [S(1.98), [22 + r(), 5.4, 6.2, -0.6, -0.05, -0.8, 0.6, 0.65, -0.45]],
      [S(2.22), [22.4 + r(), 6.8 + r(), 7, -0.5, 0.1, -0.85, 0.82, 0.3, -0.45]],
      [S(2.5), [22.6, 7, 8.2, -0.45, 0.14, -0.88, 0.82, 0.35, -0.4]],
      [S(2.76), [23.2 + r(), 6.1, 12.6, -0.3, 0.3, -0.9, 0.6, 0.75, 0.1]],
      [T.rel, [23.4 + r() * 0.5, 5.8, 8, -0.2, -0.12, -0.97, 0.25, 0.97, -0.15]],
      [S(3.36), [25.4, 8.4, 5.4, -0.2, -0.2, -0.95, 0.1, 0.98, -0.2]],
      [S(3.7), [30, 8, 12, -0.3, -0.2, -0.93, 0.1, 0.97, -0.25]],
      [T.end, [phone ? 48 : 36, 10, z0 + 2, -0.3, -0.2, -0.9, 0.1, 0.95, -0.2]],
    ]);
    const s = new Array(9), s1 = new Array(9), ph = rnd() * 0.4, fq = 3.4 + rnd() * 0.25;
    // встряхивание: три затухающих качка, кисть запаздывает за рукой
    const env = (t) => ss(t, S(1.92), S(2.24)) * (1 - ss(t, S(2.4), S(2.75))) * Math.exp(-1.1 * Math.max(0, t - S(2.12))), wave = (t) => env(t) * Math.sin(TAU * fq * (t - S(1.95)) + ph);
    const hs = V(), corrV = [V(), V()], grabbed = [false, false]; let plan = null, want = null, shook = false;
    const at = (t, o) => {
      path(t, o); const h = wave(t), l = wave(t - 0.055); o[1] += 0.85 * h; o[2] += 0.35 * h; o[4] -= 0.2 * l; o[6] += 0.1 * l;
      if (plan) for (let c = 0; c < 3; c++) o[c] += t <= T.rel ? rise(0, hs.getComponent(c), t - T.rel + 0.7, 0.7) : fade(0, hs.getComponent(c), t - T.rel, 0.5);
      return o;
    };
    const wrist = (t, pos, quat) => { at(t, s1); frame(F.set(s1[3], s1[4], s1[5]), B.set(s1[6], s1[7], s1[8]), quat); return pos.set(s1[0], s1[1], s1[2]).sub(a.copy(CUP).applyQuaternion(quat)); };
    const turn = [0, 1].map((i) => { const g = i === first ? g1 : g2; frame(F.set(g[3], g[4], g[5]), B.set(g[6], g[7], g[8]), q); return nearest(q.clone().invert().multiply(rest[i].q), new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), palmOf(i).tilt)); });
    // чтобы сверху легло нужное число, кубик перекатывается в горсти на встряхивании; swap: остаток этого переката
    const swap = [new THREE.Quaternion(), new THREE.Quaternion()], face = [new THREE.Quaternion(), new THREE.Quaternion()], one4 = new THREE.Quaternion(), SPIN = 0.13, spin = [V(), V()], ax = V(), hold = [0, 1].map(() => ({ p: V(), q: new THREE.Quaternion(), e: new THREE.Quaternion(), r: new THREE.Quaternion() })), wp = V(), wq = new THREE.Quaternion(), wi = new THREE.Quaternion(), X1 = V(1, 0, 0);
    /** Оба кубика в горсти в момент t: повёрнутый занимает больше места, поэтому отходит от ладони и от соседа. */
    const inHand = (t) => {
      wrist(t, wp, wq); wi.copy(wq).invert(); const l = wave(t - 0.08), e = T.rel - t;
      for (let i = 0; i < 2; i++) {
        const o = hold[i], w = minJerk((t - S(i === first ? 2.0 : 2.1)) / 0.52); o.q.copy(wq).multiply(turn[i]); o.e.copy(swap[i]).slerp(one4, w);
        if (e < SPIN) { const u = 1 - Math.max(0, e) / SPIN, n = spin[i].length(); o.q.premultiply(q2.setFromAxisAngle(ax.copy(spin[i]).divideScalar(n), -n * (e < 0 ? e : SPIN * (0.5 - 0.5 * u * u * u * (2 - u))))); }
        o.r.copy(wi).multiply(o.q).multiply(o.e);
      }
      const side = 0.5 * (extra(hold[0].r, X1) + extra(hold[1].r, X1)) + lerp(0.015, 0.13, ss(t, T.rel - 0.3, T.rel - 0.02));
      for (let i = 0; i < 2; i++) { const o = hold[i], P0 = palmOf(i), m = i === first ? -1 : 1; o.p.copy(P0.c).addScaledVector(P0.n, extra(o.r, P0.n) + 0.05 * Math.abs(l)); o.p.x += m * side; o.p.y += 0.06 * l * m; o.p.applyQuaternion(wq).add(wp); }
      return hold;
    };
    const grab = []; grab[first] = [T1 + 0.03, T1 + 0.4]; grab[1 - first] = [T2 + 0.03, T2 + 0.4]; const P = V(), Q = new THREE.Quaternion(), kept = [0, 1].map(() => ({ p: V(), q: new THREE.Quaternion() }));
    function request() {
      for (let i = 0; i < 2; i++) spin[i].set(-7 + rnd() * 2, rnd() * 2, -1.5 + rnd() * 2);
      const h = 1 / 960, p0 = inHand(T.rel - h).map((o) => o.p.clone()), p1 = inHand(T.rel + h).map((o) => o.p.clone()), now = inHand(T.rel);
      return { pos: now.map((o) => o.p.clone()), quat: now.map((o) => o.q.clone()), vel: p1.map((p, i) => p.sub(p0[i]).divideScalar(2 * h)), spin: spin.map((v) => v.clone()) };
    }
    function prepare() {
      want ??= request(); const inner = dice.dice.map((d) => d.children[0].quaternion.clone()), got = dice.prepare(values, want) ?? want;
      for (let i = 0; i < 2; i++) {
        corrV[i].copy(got.vel[i]).sub(want.vel[i]); spin[i].copy(got.spin[i]);
        // верх известен, а вокруг вертикали кубик можно повернуть любой стороной: берём ту, до которой катиться меньше
        const vis = dice.dice[i].children[0], n = V(0, 0, 1).applyQuaternion(vis.children.find((m) => m.userData.face === values[i]).quaternion).applyQuaternion(vis.quaternion).round(), base = vis.quaternion.clone(); let best = -1;
        for (let z = 0; z < 4; z++) { q.setFromAxisAngle(n, z * TAU / 4).multiply(base); q2.copy(inner[i]).multiply(Q.copy(q).invert()); if (Math.abs(q2.w) > best + 1e-4) { best = Math.abs(q2.w); vis.quaternion.copy(q); swap[i].copy(q2); if (q2.w < 0) swap[i].set(-q2.x, -q2.y, -q2.z, -q2.w); } }
      }
      for (let i = 0; i < 2; i++) face[i].copy(dice.dice[i].children[0].quaternion);
      hs.addVectors(corrV[0], corrV[1]).multiplyScalar(0.5); for (let i = 0; i < 2; i++) corrV[i].sub(hs); plan = got;
    }
    const seen = [0, 1].map(() => V()), box = [0, 1].map(() => ({ c: V(), i: new THREE.Quaternion(), core: CORE, round: ROUND })), floor = { n: V(), d: 0 };
    /** Пальцы закрываются вокруг кубиков и останавливаются на касании. */
    function fingers(t, dt) {
      wi.copy(hq).invert(); for (let i = 0; i < 2; i++) { const d = dice.dice[i]; P.copy(d.position); if (released) P.multiplyScalar(2).sub(seen[i]); seen[i].copy(d.position); box[i].c.copy(P).sub(hp).applyQuaternion(wi); box[i].i.copy(d.quaternion).multiply(d.children[0].quaternion).invert().multiply(hq); }
      floor.n.set(0, 1, 0).applyQuaternion(wi); floor.d = RESTY - dice.half - hp.y; grip.boxes = box; grip.floor = floor; grip.ball = null;
      const g = t < T1 - 0.06 ? G.reach : t < T2 - 0.36 ? G.first : t < T2 - 0.04 ? G.over : t < T.rel - 0.1 ? G.both : G.let; grip.update(dt, g, t < T1 - 0.06 ? 9 : t < T.rel - 0.1 ? 15 : 26);
    }
    let released = false, settled = false, holding = true;
    const release = () => { released = true; sfx.play('R15', { gain: 0.5, rate: 1.08 }); for (let i = 0; i < 2; i++) dice.dice[i].children[0].quaternion.copy(face[i]); dice.release().then(() => { settled = true; }); };
    const me = {
      kind: 'throw', t: 0, can: () => !plan, redirect(v) { values = v; },
      // последние 0.4 с шаг чуть растянут, чтобы вылет пришёлся ровно на кадр
      fit(t, dt) { const l = T.rel - t; return dt > 0 && l > 1e-6 && l < 0.4 ? l / Math.max(1, Math.round(l / dt)) : dt; },
      step(t, dt) {
        if (!released && t > T.rel + 1e-6) release();
        if (!plan) { if (t >= T.prep) prepare(); else if (!want) dice.begin?.(want = request()); else dice.think?.(); } // бросок считается, пока рука собирает кубики
        setHand(at(t, s), CUP);
        if (!shook && !released && t >= S(1.95)) { shook = true; sfx.play('R15', { gain: 0.55, rate: 1 }); }
        if (!released) {
          inHand(t);
          for (const i of [first, 1 - first]) {
            // кубик уходит в ладонь под тем углом, под каким лежал, и ложится в горсти уже над столом
            const w = minJerk((t - grab[i][0]) / (grab[i][1] - grab[i][0])); if (w <= 0) continue;
            if (!grabbed[i]) { grabbed[i] = true; sfx.play('R16', { gain: 0.42, rate: 1.05, pan: clamp((rest[i].p.x - 10) / 60, -0.3, 0.35) }); }
            P.copy(hold[i].p); Q.copy(hold[i].q);
            if (w < 1) { P.lerpVectors(rest[i].p, P, w); if (rest[i].q.dot(Q) < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w); q2.copy(Q); Q.copy(rest[i].q).slerp(q2, minJerk((t - grab[i][0] - 0.14) / (grab[i][1] - grab[i][0] - 0.14))); P.y = Math.max(P.y, RESTY + extra(Q, UP)); }
            const e = T.rel - t; if (plan && e < 0.3) for (let c = 0; c < 3; c++) P.setComponent(c, P.getComponent(c) + rise(0, corrV[i].getComponent(c), 0.3 - e, 0.3));
            kept[i].p.copy(P); kept[i].q.copy(Q).multiply(hold[i].e);
            if (i !== first) { ex.set(1, 0, 0).applyQuaternion(wq); for (let n = 0; n < 4; n++) { const g = gapOf(kept[first].p, kept[first].q, P, kept[i].q); if (g > 0.012) break; P.addScaledVector(ex, 1.2 * (0.015 - g)); } }
            dice.hold(i, P, Q); if (plan) dice.dice[i].children[0].quaternion.copy(hold[i].e).multiply(face[i]);
          }
        }
        if (t < T.rel + 0.4) { if (t === 0) { grip.take(); seen[0].copy(rest[0].p); seen[1].copy(rest[1].p); } fingers(t, dt); } else if (holding) { holding = false; shape = null; pose('rest', 0.5); }
        wide = 1;
      },
      done: (t) => t >= T.end && settled,
      finish() { if (!plan) prepare(); if (!released) release(); dice.finish(); shape = null; pose('rest', 0.01); at(T.end, s); offT = offD; setHand(s, CUP); },
    };
    return me;
  }

  // ------------------------------------------------------------------ ход фигурки
  function moveAct(target) {
    const fast = moves++ ? 0.84 : 1, IN = 0.76 * (fast === 1 ? 1 : 0.9), SHUT = 0.1, OPEN = 0.12, AWAY = 0.56;
    let now = cell, hops = [], from = cell, to = target, t0 = 0, mode = 'in', yaw0 = yaw, total = 0, dir = 1, touched = -1, carryT = 0;
    const g0 = V(), G = V(), s = new Array(9), vel = V(), old = V(), ld = V(), lv = V(), side0 = new Spring(0, 0.24, 1), side = new Spring(0, 0.24, 1); let lead = 0; const turn = [0, 0, yaw], turnV = [0, 0, 0], turnD = [0, 0, 0], turnW = [0, 0, 0]; // наклон по x и z, поворот; скорость; остаток после смены цели
    function plan(start, moving = false) {
      hops = []; to = target; const d = to - start, n = Math.abs(d); dir = Math.sign(d) || dir; yaw0 = yaw; touched = -1; let c = start;
      const add = (e, dur, H, fly = false) => { hops.push({ a: c, b: e, dur: dur * fast * (1 + rnd() * 0.07), H: H * (1 + rnd() * 0.1), fly }); c = e; };
      const list = []; for (let e = dir > 0 ? Math.floor(start + 1.02) : Math.ceil(start - 1.02); dir > 0 ? e < to : e > to; e += dir) list.push(e); list.push(to);
      if (list.length <= 6) { const D = [0.56, 0.44, 0.38, 0.35, 0.325, 0.305][list.length - 1]; list.forEach((e, i) => add(i < list.length - 1 ? e + rnd() * 0.025 : e, D * (i === 0 || i === list.length - 1 ? 1.06 : 0.97), n < 0.3 ? 0.45 : 0.85)); }
      else { const m = list.length; add(list[0] + rnd() * 0.02, 0.31, 0.8); add(list[1] + rnd() * 0.02, 0.27, 0.75); const far = m > 9; road(list[1], tmp2); road(list[m - 3], tmp3); add(list[m - 3], far ? 0.62 + 0.008 * Math.hypot(tmp2[0] - tmp3[0], tmp2[1] - tmp3[1]) : 0.46 + 0.04 * (m - 6), far ? 3.3 : 1.5, far); add(list[m - 2] + rnd() * 0.02, 0.27, 0.7); add(to, 0.32, 0.8); }
      if (moving) { hops[0].dur = Math.max(hops[0].dur, 0.46); lead = hops[0].dur; ld.set(0, 0, 0); ride(0, cur); ld.set(G.x - cur.x, G.y - cur.y, G.z - cur.z); lv.copy(vel); for (let k = 0; k < 3; k++) { turnD[k] = k < 2 ? turn[k] : 0; turnW[k] = turnV[k]; } } else lead = 0; total = hops.reduce((x, y) => x + y.dur, 0); carryT = 0;
    }
    /** Положение на дорожке и высота в момент t от начала переноса. */
    function ride(t, o) {
      let i = 0; while (i < hops.length - 1 && t >= hops[i].dur) { t -= hops[i].dur; i++; } const p = hops[i], u = clamp(t / p.dur, 0, 1);
      const m = minJerk(clamp((u - 0.05) / 0.88, 0, 1)); o.i = i; o.u = u; o.s = p.a + (p.b - p.a) * m;
      if (p.fly) { road(p.a, tmp2); road(p.b, tmp3); o.x = lerp(tmp2[0], tmp3[0], m); o.z = lerp(tmp2[1], tmp3[1], m); o.dx = (tmp3[0] - tmp2[0]) / Math.hypot(tmp3[0] - tmp2[0], tmp3[1] - tmp2[1]); }
      else { road(o.s + 0.3, tmp2); road(o.s - 0.3, tmp3); o.dx = (tmp2[0] - tmp3[0]) * dir / Math.hypot(tmp2[0] - tmp3[0], tmp2[1] - tmp3[1]); road(o.s, tmp2); o.x = tmp2[0]; o.z = tmp2[1]; }
      // высота: прыжок дугой, перелёт сначала поднимается, потом идёт вбок
      const v = 2 * Math.pow(u, 0.9) - 1, k = 1 - v * v, h = p.H * (p.fly ? minJerk(clamp(u / 0.42, 0, 1)) * minJerk(clamp((1 - u) / 0.42, 0, 1)) : k * k);
      o.y = lerp(cellY(p.a), cellY(p.b), ss(u, 0.2, 0.8)) + h;
      if (lead && i === 0) { o.x += fade(ld.x, lv.x, t, lead); const c = cellY(o.s), y = o.y + fade(ld.y, lv.y, t, lead) - c, e = 0.35 * ss(t, 0, 0.12) * (1 - ss(t, lead * 0.6, lead)); o.y = c + (y + Math.hypot(y, e)) / 2; o.z += fade(ld.z, lv.z, t, lead); }
      return o;
    }
    const cur = { s: 0, x: 0, y: 0, z: 0, dx: 0, i: 0, u: 0 };
    /** Кисть над точкой хвата: рука тянется справа спереди, тыльная сторона к плечу. */
    function reach(p, o, lift = 0) {
      a.set(p.x - 21, 0, p.z - 40).normalize(); o[0] = p.x; o[1] = p.y; o[2] = p.z; o[3] = -0.96 + a.x * 0.06; o[4] = -0.22 + lift * 0.12; o[5] = 0.08 - lift * 0.4; o[6] = 0.1; o[7] = 1; o[8] = 0.12; return o;
    }
    const topOf = (o) => o.copy(heroPos).setY(heroPos.y + headY());
    let inPath = null, outPath = null;
    const build = () => {
      topOf(g0); const e = new Array(9), m = new Array(9), n = new Array(9), g = new Array(9); reach(g0, g); reach(a.clone().set(g0.x + 0.35, g0.y + 2.1, g0.z + 0.4), m, 0.2); reach(V(lerp(OUT.x, g0.x, 0.45), g0.y + 6.5, lerp(OUT.z, g0.z, 0.5)), n, 0.9); reach(OUT, e, 1);
      const mid = (k) => e.map((v, i) => lerp(v, n[i], k)); inPath = curve([[0, e], [IN * 0.12, mid(0.1)], [IN * 0.5, n], [IN * 0.8, m], [IN, g]]); reach(a.clone().set(g0.x + 1.0, g0.y + 1.9, g0.z + 1.1), m, 0.35); outPath = curve([[0, g], [AWAY * 0.3, m], [AWAY * 0.6, n], [AWAY * 0.9, mid(0.1)], [AWAY, e]]);
    };
    build(); plan(cell);
    function carry(t, dt) {
      ride(t, cur); old.copy(G); G.set(cur.x, cur.y, cur.z); if (dt > 0) vel.copy(G).sub(old).divideScalar(dt); now = cur.s;
      const air = minJerk(clamp(cur.u / 0.5, 0, 1)) * minJerk(clamp((1 - cur.u) / 0.6, 0, 1)); tilt[0].to(0.34 * Math.tanh(0.05 * vel.x)); tilt[1].to(0.34 * Math.tanh(0.05 * vel.z)); const turned = [tilt[0].update(dt) * air, tilt[1].update(dt) * air, 0];
      // лицо поворачивается по ходу, но остаётся видным зрителю
      const dx = side.to(side0.to(cur.dx).update(dt)).update(dt);
      const went = clamp(t / total, 0, 1), k = ss(t, 0, 0.35), e = minJerk((t - total + 0.42) / 0.38); turned[2] = lerp(lerp(yaw0, dx * (0.4 - 0.2 * dx), k), restYaw(to), e);
      for (let i = 0; i < 3; i++) { if (lead) turned[i] += fade(turnD[i], turnW[i], t, lead); if (dt > 0) turnV[i] = (turned[i] - turn[i]) / dt; turn[i] = turned[i]; }
      const [tx, tz] = turn; yaw = turn[2];
      heroQ.setFromAxisAngle(UP, yaw); const an = Math.hypot(tx, tz); if (an > 1e-6) heroQ.premultiply(q.setFromAxisAngle(a.set(tz, 0, -tx).normalize(), an));
      // фигурка качается вокруг точки хвата, подошва отстаёт
      a.set(0, headY(), 0).applyQuaternion(heroQ); heroPos.set(G.x, G.y + headY(), G.z).sub(a);
      if (cur.i > touched + 1) { touched = cur.i - 1; knock(hops[touched]); }
      return went >= 1;
    }
    const AJAR = pinchPose(WIDE); AJAR.live = 0; AJAR.curl = AJAR.curl.map(([x, y]) => [x - 0.3, y]); // пальцы разведены шире головы
    /** Щепоть на голове: пальцы идут внутрь, пока подушечки не лягут на неё. */
    const headAt = V(), snug = pack({ ...pinchPose(HEAD), live: 0 }); [0.34, 0, 0.36, 0, 0.12, 0, 0.1, 0, 0.12].forEach((v, i) => { snug[i] += v; }); let hold = false, touchSnd = false; const SNUG = [15, 15, 15, 15, 26];
    const squeeze = (dt) => {
      if (!hold) { hold = true; grip.take(); grip.boxes = []; grip.floor = null; grip.ball = { c: headAt, r: SKULL, thumb: SKULL + 0.07 }; }
      hero.root.updateMatrixWorld(true); hero.head.localToWorld(headAt.set(0, 0.7, 0)).sub(hand.node.position).applyQuaternion(q.copy(hand.node.quaternion).invert()); grip.update(dt, snug, SNUG);
      if (!touchSnd) for (let k = 0; k < 5; k++) if (grip.depth(k, grip.x[k * 2], grip.x[k * 2 + 1]) > 0) { touchSnd = true; sfx.play('R17', { gain: 0.4, rate: 0.96 }); break; }
    };
    const loose = () => { if (!hold) return; hold = false; grip.ball = null; shape = null; for (let i = 0; i < grip.v.length; i++) hand.fing.v[i] = grip.v[i]; };
    /** Касание подошвой клетки: тап R17, короткий тканевый подскок R12, в конце серии — мягкий плюх R07. */
    const knock = (hop, last = false) => {
      soft.kick(3.6 + rnd() * 0.5);
      const speed = hop ? 4 * hop.H / hop.dur : 8, pan = clamp(heroPos.x / 55, -0.28, 0.28);
      sfx.play('R17', { gain: clamp(0.3 + speed * 0.022, 0.32, 0.88), rate: 0.96, pan });
      if (last) sfx.play('R07', { gain: clamp(0.3 + speed * 0.02, 0.32, 0.6), rate: 1.12, pan });
    };
    const me = {
      kind: 'move', t: 0, can: () => mode !== 'out',
      redirect(i) { target = i; if (mode === 'in') plan(cell); else plan(now, true); },
      step(t, dt) {
        t -= t0;
        if (mode === 'in') { if (t < IN - 0.1) pose(t < IN * 0.4 ? 'open' : AJAR, 0.26); else squeeze(dt); inPath(t, s); setHand(s, PINCH); if (t >= IN + SHUT) { mode = 'carry'; t0 += IN + SHUT; ride(0, cur); G.set(cur.x, cur.y, cur.z); side0.set(cur.dx); side.set(cur.dx); } }
        else if (mode === 'carry') {
          carryT += dt; const end = carry(carryT, dt); squeeze(dt); reach(a.set(G.x, G.y + headY(), G.z).clone(), s); s[3] -= 0.006 * vel.x; s[5] -= 0.006 * vel.z; setHand(s, PINCH); setHero();
          if (end) { mode = 'out'; t0 = me.t; knock(hops[hops.length - 1], true); stand2(to); build(); }
        } else { loose(); pose(t < OPEN + AWAY * 0.42 ? AJAR : 'rest', t < OPEN + AWAY * 0.42 ? 0.14 : 0.4); outPath(t - OPEN, s); setHand(s, PINCH); }
      },
      held: () => mode === 'carry',
      done: () => mode === 'out' && me.t - t0 >= AWAY + OPEN,
      finish() { loose(); stand(target); build(); pose('rest', 0.01); outPath(AWAY, s); offT = offD; setHand(s, PINCH); },
    };
    return me;
  }
  const stand2 = (i) => { const x = soft.x, v = soft.v; stand(i, false); soft.x = x; soft.v = v; };
  const leaveAct = () => { const from = st.slice(), e = [OUT.x, OUT.y, OUT.z, ...from.slice(3)], p = curve([[0, from], [0.3, from.map((v, k) => lerp(v, e[k], 0.35) + (k === 1 ? 2 : 0))], [0.7, e]]), s = new Array(9), zero = V(); return { kind: 'leave', t: 0, can: () => false, step(t) { pose('rest', 0.4); p(t, s); setHand(s, zero); }, done: (t) => t >= 0.7, finish() { p(1, s); offT = offD; setHand(s, zero); } }; };

  // ------------------------------------------------------------------ очередь
  const deferred = () => { let ok; const p = new Promise((r) => { ok = r; }); return { p, ok }; };
  function run(make, d) { take(); act = make(); act.d = d; join(0.5); act.step(0, 0); }
  function call(kind, value, make) {
    const d = deferred();
    if (!act || act.kind === 'leave' || (act.kind === 'move' && kind === 'move' && !act.can())) { act?.d?.ok(true); run(make, d); }
    else if (act.kind === kind && act.can()) { act.d.ok(false); act.d = d; act.redirect(value); }
    else { next?.d.ok(false); next = { make, d }; }
    return d.p;
  }
  function end(ok = true) { const d = act.d; act = null; d?.ok(ok); if (next) { const n = next; next = null; run(n.make, n.d); } }

  // Рука ведётся точно по hp и hq. Если до нас её двигал другой модуль, продолжаем с её места и скорости.
  const target = { pos: hp, quat: hq }, elbow = V(); let job = null;
  function take() {
    if (job && hand.job === job) return;
    const x = hand.base.x, v = hand.base.v, e = 1 / 240, h = new THREE.Quaternion(x[3], x[4], x[5], x[6]).normalize(), h2 = new THREE.Quaternion(x[3] + v[3] * e, x[4] + v[4] * e, x[5] + v[5] * e, x[6] + v[6] * e).normalize();
    const now9 = (w, o) => [x[0] + o * v[0], x[1] + o * v[1], x[2] + o * v[2], ...V(0, 1, 0).applyQuaternion(w).toArray(), ...V(0, 0, -1).applyQuaternion(w).toArray()], n = now9(h, 0), m = now9(h2, e);
    for (let k = 0; k < 9; k++) { st[k] = n[k]; sv[k] = (m[k] - n[k]) / e; }
    hp.set(x[0], x[1], x[2]); hq.copy(h); hand.base.v.fill(0); hand.base.a.fill(0); hand.follow(() => target, 1e9); job = hand.job; shape = null;
  }
  function park() { setHand([OUT.x, OUT.y, OUT.z, -0.4, -0.3, -0.85, 0.1, 0.95, -0.3], V()); hand.place(hp, hq); job = null; }
  offT = offD; stand(0); park();
  /** Локоть держится справа, но не дальше от оси кисти, чем гнётся запястье. */
  const bend = () => { const m = act.kind === 'move', k = m ? 0.35 : 0.78; a.set(0, -1, 0).applyQuaternion(hq).multiplyScalar(k); a.x += (m ? 0.62 : 0.8) * (1 - k); a.y += (m ? 0.42 : 0.05) * (1 - k); a.z += (m ? 0.68 : 0.6) * (1 - k); if (!m && stage?.short?.()) { a.x *= 0.45; a.z += 0.3; } elbow.copy(a.normalize()).multiplyScalar(24).add(hp); elbow.y = Math.max(elbow.y, 5); return elbow; };
  const base = V();
  return {
    root,
    throwDice: (values) => call('throw', values, () => throwAct(values)),
    moveTo: (i) => { i = clamp(Math.round(i), 0, COUNT - 1); wide = 0; return !act && i === cell ? Promise.resolve(true) : call('move', i, () => moveAct(i)); },
    place(i) { const had = act?.kind === 'move'; next?.d.ok(false); next = null; if (had) { act.d.ok(false); act = null; run(leaveAct, null); } stand(clamp(Math.round(i), 0, COUNT - 1)); },
    finish() { while (act) { act.finish(); end(true); } wide = 0; pan0.set(0); pan.set(0); hand.finish(); hand.place(hp, hq); job = null; },
    /** Камера на время броска: общий вид сдвигается вправо к кубикам. view: результат stage.view('board'). */
    camera(view) {
      if (stage?.short?.()) {
        const w = clamp(pan.x, 0, 1); if (w <= 1e-4) return { at: view.at.slice(), to: view.to.slice(), fov: view.fov };
        const A = V(...view.at), T = V(...view.to), dir = T.sub(A), dist = dir.length(); dir.normalize();
        const up = V(0, -dir.z, dir.y);
        A.x += 15 * w; A.addScaledVector(up, -2 * w); return { at: A.toArray(), to: A.addScaledVector(dir, dist).toArray(), fov: view.fov };
      }
      const w = pan.x, k = phone ? 0.62 : 0.94, t = base.set(...view.to), at = V(...view.at).sub(t).multiplyScalar(lerp(1, k, w)); t.x += (phone ? 21 : 8.5) * w; t.z += 5 * w; return { at: at.add(t).toArray(), to: t.toArray(), fov: view.fov };
    },
    get busy() { return !!act; }, get cell() { return cell; }, get phase() { return act?.kind ?? null; }, get held() { return act?.kind === 'move' && act.held(); },
    update(dt) {
      for (let k = 0; k < 9; k++) prev[k] = st[k];
      if (act) { dt = act.fit?.(act.t, dt) ?? dt; act.t += dt; offT += dt; act.step(act.t, dt); if (act.done(act.t)) end(); }
      if (dt > 0) for (let k = 0; k < 9; k++) sv[k] = (st[k] - prev[k]) / dt;
      soft.update(dt); pan.to(pan0.to(wide).update(dt)).update(dt); setHero();
      hand.elbow = act ? bend() : null;
    },
    probes: () => ({ hand: hp.toArray(), handQ: hq.toArray(), hero: heroPos.toArray(), heroQ: heroQ.toArray(), pan: [pan.x, 0, 0] }),
  };
}

// ------------------------------------------------------------------ листок правил
// Лист считается полосками вдоль длины: v идёт от ближнего края к дальнему, у каждой полоски свой наклон, поэтому бумага гнётся, но не тянется.
// Взять и положить это две разные дорожки по своему времени p. Прервать можно в любой момент: время просто идёт назад.
const TAKE = 3.05, BACK = 2.75, NV = 32;
/** Хват листа в осях правой кисти: нормаль к стороне большого пальца, направление от края внутрь листа, высота плоскости, отступ края от запястья. */
const HOLD = { n: V(-0.11, -0.455, 0.884).normalize(), e: V(-0.209, 0.88, 0.427), h: 0.216, edge: 4.669 }; HOLD.e.addScaledVector(HOLD.n, -HOLD.e.dot(HOLD.n)).normalize();
const span = (p, a, b) => minJerk((p - a) / (b - a)), mix = (o, A, B, k) => { for (let i = 0; i < o.length; i++) o[i] = lerp(A[i], B[i], k); return o; };

export function makeSheet({ stage, hands, sheet, calm = false }) {
  const page = []; sheet.traverse((o) => { if (o.isMesh) page.push(o); }); const mesh = page[0], geo = mesh.geometry, P = geo.attributes.position, NN = geo.attributes.normal, uv = geo.attributes.uv; mesh.frustumCulled = false;
  { // лист в модели лежит чуть повёрнутым: поворот и середину переносим из геометрии в сам лист, буквы ложатся ровно по листу
    const c = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => { let best = 1e9, at = null; for (let i = 0; i < P.count; i++) { const d = Math.hypot(uv.getX(i) - u, uv.getY(i) - v); if (d < best) { best = d; at = new THREE.Vector3().fromBufferAttribute(P, i); } } return at; });
    const mid = c[0].clone().add(c[1]).add(c[2]).add(c[3]).multiplyScalar(0.25), dx = c[1].clone().sub(c[0]).add(c[3]).sub(c[2]), yaw = Math.atan2(-dx.z, dx.x); mid.y = 0; geo.translate(-mid.x, 0, -mid.z); geo.rotateY(-yaw);
    const w = c[0].distanceTo(c[1]), h = c[0].distanceTo(c[2]), flip = c[2].z < c[0].z ? -1 : 1; for (let i = 0; i < P.count; i++) uv.setXY(i, clamp(P.getX(i) / w + 0.5, 0.002, 0.998), clamp((P.getZ(i) * flip) / h + 0.5, 0.002, 0.998)); uv.needsUpdate = true;
    sheet.position.add(mid.multiplyScalar(sheet.scale.x).applyQuaternion(sheet.quaternion)); sheet.rotateY(yaw); }
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  const flatP = P.array.slice(), flatN = NN.array.slice(), HW = Math.min(-geo.boundingBox.min.x, geo.boundingBox.max.x), HH = Math.min(-geo.boundingBox.min.z, geo.boundingBox.max.z), LEN = 2 * HH;
  const paper = mesh.material, tone = paper.color.clone(); paper.emissiveMap = paper.map; paper.emissive.set('#fff'); paper.emissiveIntensity = 0;
  const home = { pos: sheet.position.clone(), quat: sheet.quaternion.clone(), yaw: 2 * Math.atan2(sheet.quaternion.y, sheet.quaternion.w), scale: sheet.scale.x };
  const goal = { pos: V(), pitch: 1, scale: 2.1 }, far = V(), RX = 1.7, VH = 0.3 * LEN; // место хвата справа у ближнего края и по бокам

  // --- форма листа в момент p
  const F = { scale: 1, yaw: 0, roll: 0, sag: 0, relief: 1, th: 0, L: 3, pitch: (v) => 0, T: V() };
  const tabs = [0, 1].map(() => ({ f: new Float32Array(NV + 1), y: new Float32Array(NV + 1), a: new Float32Array(NV + 1) })), ax = V(), ad = V(), tv = V();
  function profile() {
    ax.set(Math.cos(F.yaw), 0, -Math.sin(F.yaw)); ad.set(-Math.sin(F.yaw), 0, -Math.cos(F.yaw)); const h = LEN / NV * F.scale;
    tabs.forEach((t, c) => { for (let i = 0; i <= NV; i++) { const v = i * LEN / NV; t.a[i] = F.pitch(v) - F.th * (c ? 0.62 : 1) * (1 - ss(v / F.L)); }
      t.f[NV] = LEN * F.scale; t.y[NV] = 0; for (let i = NV - 1; i >= 0; i--) { const a = (t.a[i] + t.a[i + 1]) / 2; t.f[i] = t.f[i + 1] - Math.cos(a) * h; t.y[i] = t.y[i + 1] - Math.sin(a) * h; } });
  }
  /** Точка листа: x поперёк, v от ближнего края. o: место, лицевая нормаль, направление вдаль и поперёк. */
  const pt = () => ({ p: V(), n: V(), t: V(), x: V() });
  function surf(x, v, o, up = 0) {
    const i = clamp(v / LEN * NV, 0, NV - 1e-4), k = i | 0, r = v / LEN * NV - k, w = clamp(((x - RX) / (2 * HW)) ** 2 * 1.6, 0, 1), A = tabs[0], B = tabs[1], g = (n) => lerp(A[n][k] + (A[n][k + 1] - A[n][k]) * r, B[n][k] + (B[n][k + 1] - B[n][k]) * r, w), f = g('f'), y = g('y'), a = g('a'), c = Math.cos(a), s = Math.sin(a);
    o.t.copy(ad).multiplyScalar(c).setY(s); o.n.copy(ad).multiplyScalar(-s).setY(c); const cr = Math.cos(F.roll), sr = Math.sin(F.roll), b = 2 * F.sag * x; tv.copy(o.n);
    o.x.copy(ax).multiplyScalar(cr).addScaledVector(tv, sr); o.n.multiplyScalar(cr).addScaledVector(ax, -sr);
    o.p.copy(F.T).addScaledVector(ad, f).setY(F.T.y + y).addScaledVector(o.x, x * F.scale).addScaledVector(o.n, (up * F.relief + F.sag * (x * x - HW * HW * 0.4)) * F.scale); o.n.addScaledVector(o.x, -b).normalize(); return o;
  }
  /** Сдвигает лист так, чтобы точка (0, v) оказалась в to. */
  const s0 = pt(), pinAt = (v, to, w = 1) => { surf(0, v, s0); F.T.addScaledVector(tv.copy(to).sub(s0.p), w); };

  function aimAtReader() {
    const v = stage.view('board'), from = V(...v.at), to = V(...v.to), tan = Math.tan(THREE.MathUtils.degToRad(v.fov / 2)) * 2, asp = stage.camera.aspect, dir = to.clone().sub(from).normalize();
    goal.scale = stage.short?.() ? 1.2 : 2.1; // низкий широкий экран: лист ближе к глазам, чтобы не уйти под стол
    const dist = Math.max((LEN * goal.scale) / (tan * 0.86), (2 * HW * goal.scale) / (tan * asp * 0.78)); goal.pitch = Math.PI / 2 - Math.asin(-dir.y) - 0.06; goal.dist = dist;
    goal.pos.copy(dir).multiplyScalar(dist).add(from); goal.k = clamp((V(...v.at).distanceTo(to) / 51.9 - 1) / 1.1, 0, 1); goal.pos.y += 0.012 * dist;
    ends.right.set(lerp(-3, 6, goal.k), lerp(6, 8, goal.k), lerp(35, 74, goal.k)); ends.left.set(lerp(-33, -24, goal.k), lerp(5, 8, goal.k), lerp(31, 74, goal.k)); plan();
  }
  const ends = { right: V(), left: V() }, nearHome = V(), farHome = V(); let takePath = null, backPath = null, clock = 0; const o3 = [0, 0, 0], tmp = V();
  { const d = V(-Math.sin(home.yaw), 0, -Math.cos(home.yaw)); farHome.copy(home.pos).addScaledVector(d, -HH); nearHome.copy(farHome); } // T: ближний край лежащего листа
  function plan() {
    // середина листа идёт дугой: сперва вверх и к себе, потом к глазам
    const G = goal.pos, H0 = home.pos; takePath = curve([[1.42, [H0.x + 1, 2, H0.z + 3.6]], [1.86, [H0.x + 5.4, 5, H0.z + 9.6]], [2.3, [lerp(H0.x + 5.4, G.x, 0.55), lerp(7, G.y, 0.5), lerp(H0.z + 9, G.z, 0.6)]], [2.95, G.toArray()]]);
    backPath = curve([[0, G.toArray()], [0.45, [lerp(G.x, H0.x, 0.42), lerp(G.y, 6, 0.42), lerp(G.z, H0.z, 0.3)]], [0.98, [H0.x + 0.55, 4.4, H0.z + 3.1]]]);
  }
  const breathe = (w) => { if (calm) return; F.T.y += 0.1 * w * Math.sin(clock * 1.5); F.T.x += 0.05 * w * Math.sin(clock * 0.83 + 1); };
  const lagged = (p, a, b, lag) => (v) => span(p - lag * v / LEN, a, b);
  function shapeTake(p) {
    const w = span(p, TAKE - 0.5, TAKE), tilt = lagged(p, 1.5, 2.78, 0.13), life = calm ? 0 : 0.012 * w; F.scale = home.scale * lerp(1, goal.scale, span(p, 1.7, 2.9)); F.yaw = home.yaw * (1 - span(p, 1.3, 2.6)); F.relief = lerp(1, 0.3, span(p, 1.2, 2.6));
    F.th = 0.66 * span(p, 0.72, 1.2) * (1 - span(p, 1.75, 2.45)); F.L = lerp(4, 17, span(p, 0.8, 2.1)); F.pitch = (v) => goal.pitch * tilt(v) + life * Math.sin(clock * 1.5 - 0.7 - 0.12 * v);
    F.roll = -0.13 * span(p, 1.95, 2.2) * (1 - span(p, 2.45, 2.8)) + life * 0.6 * Math.sin(clock * 0.83); F.sag = 0.006 * span(p, 1.6, 2.1) + 0.004 * span(p, 2.3, 2.9);
    const d = (1.1 * span(p, 0.74, 1.2) + 2.4 * span(p, 1.05, 1.9)) * (stage.short?.() ? 0.3 : 1); F.T.copy(nearHome).addScaledVector(ad.set(-Math.sin(home.yaw), 0, -Math.cos(home.yaw)), -d); profile();
    const air = span(p, 1.36, 1.8); if (air > 0) { takePath(p, o3); pinAt(HH, tmp.set(...o3), air); } breathe(w);
  }
  function shapeBack(p) {
    const w = 1 - span(p, 0, 0.5), life = calm ? 0 : 0.012 * w, a = lagged(p, 0.05, 0.95, 0.05), b = lagged(p, 1.0, 1.52, 0.16), land = span(p, 0.62, 1.12), set = span(p, 1.78, 2.22);
    F.scale = home.scale * lerp(goal.scale, 1, span(p, 0.05, 0.95)); F.yaw = (home.yaw + 0.07) * span(p, 0.1, 0.95) - 0.07 * set; F.relief = lerp(0.3, 1, span(p, 1.2, 2.3)); F.th = 0; F.L = 3;
    F.pitch = (v) => lerp(goal.pitch, 0.82, a(v)) - 0.82 * b(v) + life * Math.sin(clock * 1.5 - 0.7 - 0.12 * v); F.roll = life * 0.6 * Math.sin(clock * 0.83); F.sag = 0.01 * (1 - span(p, 0.9, 1.3)); F.T.set(0, 0, 0); profile();
    backPath(p, o3); pinAt(HH, tmp.set(...o3)); // ближний край встаёт на стол чуть ближе к себе, ладонь потом поправляет лист
    if (land > 0) { ad.set(-Math.sin(home.yaw), 0, -Math.cos(home.yaw)); surf(0, 0, s0); tmp.copy(nearHome).addScaledVector(ad, -0.8 * (1 - set)); tmp.x += 0.35 * (1 - set); tmp.y += F.sag * -HW * HW * 0.4 * F.scale; ad.set(-Math.sin(F.yaw), 0, -Math.cos(F.yaw)); F.T.addScaledVector(tmp.sub(s0.p), land); } breathe(w);
  }
  const back = V(), inv = new THREE.Quaternion(), mt = new THREE.Matrix4(), cp = pt(), vp = pt();
  /** Записывает форму в сетку. Сам узел стоит в середине листа, чтобы место листа читалось снаружи как раньше. */
  function draw() {
    surf(0, HH, cp); sheet.position.copy(cp.p); sheet.quaternion.setFromRotationMatrix(mt.makeBasis(cp.x, cp.n, back.copy(cp.t).negate())); sheet.scale.setScalar(F.scale); inv.copy(sheet.quaternion).invert();
    const a = P.array, n = NN.array; for (let i = 0; i < a.length; i += 3) {
      surf(flatP[i], HH - flatP[i + 2], vp, flatP[i + 1]); vp.p.sub(cp.p).applyQuaternion(inv).multiplyScalar(1 / F.scale); a[i] = vp.p.x; a[i + 1] = vp.p.y; a[i + 2] = vp.p.z;
      tv.copy(vp.x).multiplyScalar(flatN[i]).addScaledVector(vp.n, flatN[i + 1]).addScaledVector(vp.t, -flatN[i + 2]).applyQuaternion(inv).normalize(); n[i] = tv.x; n[i + 1] = tv.y; n[i + 2] = tv.z;
    }
    P.needsUpdate = NN.needsUpdate = true;
  }
  function restore() { P.array.set(flatP); NN.array.set(flatN); P.needsUpdate = NN.needsUpdate = true; sheet.position.copy(home.pos); sheet.quaternion.copy(home.quat); sheet.scale.setScalar(home.scale); }

  // --- кисти
  const HOLDP = pack(POSES.sheet), REST = pack({ ...POSES.rest, live: 0 }), wide = (p, thumb, open) => { const o = [...p]; for (let i = 0; i < 4; i++) o[i * 2] -= open; o[8] -= thumb; o[10] += 0.1; return o; };
  const LOOSE = wide(HOLDP, 0.75, 0.22), v1 = V(), v2 = V(), v3 = V();
  /** Поворот кисти, при котором хват ложится на лист: N к стороне большого пальца, e внутрь листа. */
  const basis = (e, n, s, o) => o.makeBasis(e, v3.crossVectors(e, n).multiplyScalar(s), n), mh = { 1: new THREE.Matrix4(), [-1]: new THREE.Matrix4() }, hold = {}, mw = new THREE.Matrix4();
  for (const s of [1, -1]) { const e = V(HOLD.e.x * s, HOLD.e.y, HOLD.e.z), n = V(HOLD.n.x * s, HOLD.n.y, HOLD.n.z); hold[s] = { e, n }; basis(e, n, s, mh[s]).transpose(); }
  const handTurn = (e, n, s, q) => { v1.copy(n).normalize(); v2.copy(e).addScaledVector(v1, -e.dot(v1)).normalize(); return q.setFromRotationMatrix(basis(v2, v1, s, mw).multiply(mh[s])); };
  /** Ставит запястье o так, чтобы точка хвата на глубине inset от края попала в at. */
  const seat = (o, s, at, inset) => { const c = hold[s]; o.pos.copy(c.n).multiplyScalar(HOLD.h).addScaledVector(c.e, HOLD.edge + inset).applyQuaternion(o.quat).negate().add(at); return o; };
  /** Пальцы, которые всеми подушечками стоят на плоскости: up и глубина плоскости в осях правой кисти. */
  function onPlane(from, up, h) {
    const H = hands.right, g = [...from], t = V(); for (let k = 0; k < 4; k++) { let best = 9, at = g[k * 2]; for (let a = from[k * 2] - 0.6; a < from[k * 2] + 0.6; a += 0.005) { g[k * 2] = a; H.fk(g, 0, 0); const d = Math.abs(H.tipAt(k, t).dot(up) + h) + 0.02 * Math.abs(a - from[k * 2]); if (d < best) { best = d; at = a; } } g[k * 2] = at; }
    H.fk(H.fing.x, H.drag.x, H.dragW.x); return g;
  }
  const PRESS_TILT = 0.74, PADS = 2.8, slant = (o, a, b, k) => o.copy(a).multiplyScalar(Math.cos(k)).addScaledVector(b, Math.sin(k));
  const press = (() => { const u = V().copy(HOLD.n).multiplyScalar(-Math.cos(PRESS_TILT)).addScaledVector(HOLD.e, -Math.sin(PRESS_TILT)), c = V().copy(HOLD.n).multiplyScalar(HOLD.h).addScaledVector(HOLD.e, HOLD.edge + PADS); return onPlane(wide(HOLDP, 0.55, 0), u, 0.03 - c.dot(u) - 0.06); })();
  const PALM_TILT = 0.3, palmUp = V(0, -Math.sin(PALM_TILT), -Math.cos(PALM_TILT)), PALM_H = 4.3, palm = onPlane(pack({ curl: [[0.1, 0.16], [0.08, 0.18], [0.1, 0.2], [0.16, 0.24]], thumb: [-0.1, 0.05, 0], spread: 0.05, wrist: 0, live: 0, palm: 1 }), palmUp, PALM_H);
  const A = pt(), e = V(), n = V(), start = V(), pq = new THREE.Quaternion(), spot = () => ({ pos: V(), quat: new THREE.Quaternion() }), g1 = spot(), g2 = spot(), out = { right: spot(), left: spot() }, chan = { right: new Array(15).fill(0), left: new Array(15).fill(0) }, elbows = { right: V(), left: V() };
  /** Правая кисть сверху на ближнем крае: пальцы на лицевой стороне, большой снизу. */
  function onNear(p, o) { surf(RX, PADS / F.scale, A); const own = Math.asin(clamp(-A.t.y, -1, 1)), k = span(p, 1.02, 1.24), t = lerp(PRESS_TILT, 0.5 * (own + 0.3 + Math.hypot(own - 0.3, 0.25)), k); tmp.copy(ad).multiplyScalar(Math.cos(t)).setY(-Math.sin(t)); slant(e, tmp, ax, -0.42); n.copy(ad).multiplyScalar(-Math.sin(t)).setY(-Math.cos(t)); handTurn(e, n, 1, o.quat); seat(o, 1, A.p, PADS); o.pos.y += 0.05; return o; }
  /** Кисть держит лист сбоку: большой палец спереди, остальные сзади. gap: насколько кисть ещё не дошла. */
  function onSide(s, o, gap = 0, turn = 0.42, v = VH) { const inset = 1.15; surf(s * (HW - inset / F.scale), v, A); slant(e, tmp.copy(A.x).multiplyScalar(-s), A.t, turn); handTurn(e, A.n, s, o.quat); seat(o, s, A.p, inset); o.pos.addScaledVector(A.x, s * gap); return o; }
  const between = (o, a, b, k) => { o.pos.lerpVectors(a.pos, b.pos, k); o.quat.slerpQuaternions(a.quat, b.quat, k); return o; };
  const HOVER = { right: aim(V(-0.45, -0.1, -0.9), V(0, -1, 0.1)), left: aim(V(0.5, 0.1, -0.85), V(0.7, 0.6, 0.2)), leftDown: aim(V(0.35, 0.1, -0.9), V(0.3, -0.9, 0.1)) };
  /** Дорога из-за кадра: по столу рука доходит раньше, чем опускается. */
  const come = (o, name, q0, p, a, b, h) => { const k = span(p, a, b); if (k >= 1) return o; const y = span(p, a + (b - a) * 0.3, b), s = ends[name]; o.pos.set(lerp(s.x, o.pos.x, k), lerp(s.y + h * k, o.pos.y, y), lerp(s.z, o.pos.z, k)); pq.copy(o.quat); o.quat.copy(q0).slerp(pq, span(p, a + (b - a) * 0.15, b - 0.05)); return o; };
  function handsTake(p) {
    const r = out.right, l = out.left; onNear(p, g1); onSide(1, g2, 3.2 * (1 - span(p, 2.3, 2.7)));
    const k = span(p, 1.92, 2.58); between(r, g1, g2, k); { const m = Math.sin(Math.PI * k) ** 2; r.pos.addScaledVector(A.x, 3.6 * m).addScaledVector(A.n, -1.2 * m); } come(r, 'right', HOVER.right, p, 0, 0.68, 3);
    const c = chan.right; mix(c, REST, press, span(p, 0.1, 0.6)); if (p > 0.98) mix(c, press, HOLDP, span(p, 0.98, 1.22)); if (p > 1.9) mix(c, HOLDP, LOOSE, span(p, 1.9, 2.24)); if (p > 2.52) mix(c, LOOSE, HOLDP, span(p, 2.52, 2.8));
    onSide(-1, l, -0); l.pos.addScaledVector(A.x, -3.4 * (1 - span(p, 1.6, 1.88))); come(l, 'left', HOVER.left, p, 1.05, 1.74, 1.5); mix(chan.left, REST, LOOSE, span(p, 1.2, 1.6)); if (p > 1.82) mix(chan.left, LOOSE, HOLDP, span(p, 1.82, 1.98));
    bendArm('right', 1 - span(p, 1.9, 2.55)); bendArm('left', 0);
  }
  function handsBack(p) {
    const r = out.right, l = out.left;
    // левая отпускает, когда ближний край уже стоит на столе, и дальше не идёт за падающим листом
    const stay = p < 0.8 ? p : 0.8 + 0.2 * (1 - Math.exp((0.8 - p) / 0.2)); if (p > 0.8) shapeBack(stay); onSide(-1, l, 1.3 * span(stay, 0.15, 0.55), 0.42, lerp(VH, 0.45 * LEN, span(stay, 0.1, 0.8))); if (p > 0.8) shapeBack(p); { const k = span(p, 1.04, 1.85); l.pos.addScaledVector(A.x, -3.2 * span(p, 1.0, 1.3)); if (k > 0) { l.pos.lerp(ends.left, k); l.pos.y += 3 * Math.sin(Math.PI * k) ** 2; l.quat.slerp(HOVER.leftDown, k); } } mix(chan.left, HOLDP, LOOSE, span(p, 0.84, 1.12)); if (p > 1.2) mix(chan.left, LOOSE, REST, span(p, 1.2, 1.6));
    onSide(1, r); r.pos.addScaledVector(A.x, 5.4 * span(p, 0.36, 0.7)); { // отпустила, поднялась над листом и пригладила его пальцами
      const rub = span(p, 1.66, 2.22); surf(lerp(-1.3, 1.1, rub), lerp(5.6, 3.1, rub), A, 0.2); e.set(-0.42, 0, -0.9).normalize(); tmp.copy(e).multiplyScalar(Math.cos(PALM_TILT)).setY(-Math.sin(PALM_TILT)); n.copy(e).multiplyScalar(-Math.sin(PALM_TILT)).setY(-Math.cos(PALM_TILT)); g1.quat.copy(aim(tmp, n)); g1.pos.copy(padMid).applyQuaternion(g1.quat).negate().add(A.p); g1.pos.y += 0.06 + 4 * (1 - span(p, 1.2, 1.68)) + 2.4 * span(p, 2.16, 2.4); g1.pos.z += 6 * (1 - span(p, 1.05, 1.6));
      const k = span(p, 0.66, 1.4); if (k > 0) { onSide(1, g2); g2.pos.copy(r.pos); g2.quat.copy(r.quat); between(r, g2, g1, k); const m = Math.sin(Math.PI * k) ** 2; r.pos.addScaledVector(A.n, 2.5 * m).addScaledVector(A.x, 2.5 * m); }
      const z = span(p, 2.14, BACK); if (z > 0) { r.pos.lerp(ends.right, z); r.quat.slerp(HOVER.right, z); } }
    const c = chan.right; mix(c, HOLDP, LOOSE, span(p, 0.32, 0.48)); if (p > 0.75) mix(c, LOOSE, palm, span(p, 0.75, 1.35)); if (p > 2.2) mix(c, palm, REST, span(p, 2.2, 2.6));
    bendArm('right', span(p, 0.6, 1.2)); bendArm('left', span(p, 1.2, 1.7));
  }
  const padMid = (() => { const H = hands.right, a = V(), o = V(); H.fk(palm, 0, 0); for (const k of [0, 1, 2]) o.add(H.tipAt(k, a)); H.fk(H.fing.x, H.drag.x, H.dragW.x); return o.multiplyScalar(1 / 3); })();
  /** Предплечье решается после кисти: продолжает её и тянется к плечу, локоть не опускается к столу. over: рука сверху над столом. */
  function bendArm(name, over) { const o = out[name], s = name === 'right' ? 1 : -1; tmp.set(0, -1, 0).applyQuaternion(o.quat); v1.set(s * lerp(0.5, 0.32, over), lerp(-0.1, 0.3, over), 0.9).normalize(); tmp.lerp(v1, 0.75).normalize(); elbows[name].copy(tmp).multiplyScalar(24).add(o.pos); elbows[name].y = clamp(elbows[name].y, 4.4, 7.5); hands[name].elbow = elbows[name]; }

  // --- время
  const rate = new Glide([0]); let p = 0, back2 = false, dir = 0, done = null, held = false, takes = 0, pace = 1; const full = () => (back2 ? BACK : TAKE);
  const reading = () => (back2 ? p === 0 : p === TAKE), lying = () => (back2 ? p === BACK : p === 0);
  function put() {
    if (back2) { shapeBack(p); if (held) handsBack(p); } else { shapeTake(p); if (held) handsTake(p); } draw();
    const k = back2 ? 1 - span(p, 0.1, 0.9) : span(p, 1.6, 2.8); paper.emissiveIntensity = 0.5 * k; paper.color.copy(tone).multiplyScalar(1 - 0.62 * k); hands.mats.skin.color.setScalar(1 - 0.42 * k); hands.mats.knit.color.copy(knit).multiplyScalar(1 - 0.3 * k);
    if (held) for (const m of ['right', 'left']) hands[m].fing.set(chan[m]);
  }
  const knit = hands.mats.knit.color.clone(), free = () => { held = false; for (const m of ['right', 'left']) { hands[m].elbow = null; hands[m].park(); } };
  const stop = (ok) => { const f = done; done = null; dir = 0; rate.set([0]); if (lying()) { back2 = false; p = 0; put(); restore(); if (held) free(); } f?.(ok); };
  /** d: 1 к глазам, -1 на стол. На дорожке «положить» время идёт в обратную сторону. */
  const go = (d) => {
    if (dir === d || (!dir && (d > 0 ? reading() : lying()))) return Promise.resolve(true);
    const prev = done; done = null; if (!held) { aimAtReader(); held = true; back2 = false; p = 0; put(); for (const m of ['right', 'left']) { const h = hands[m], o = out[m]; if (!h.root.visible || Math.abs(h.base.x[0]) > 30) h.place(o.pos, o.quat); h.drive(() => out[m]); } }
    if (!dir) { if (d > 0) pace = takes++ ? 1.28 : 1; if (d < 0 && reading()) { back2 = true; p = 0; } }
    const turn = dir ? 0.5 : 0.3; dir = d; rate.to([(back2 ? -d : d) * pace], turn); prev?.(false); return new Promise((r) => { done = r; });
  };
  return {
    /** Взять листок со стола и поднести к глазам. */
    take: () => go(1), /** Положить на место. */ back: () => go(-1),
    finish() { if (!dir) return; p = (dir > 0) === back2 ? 0 : full(); put(); if (held) for (const m of ['right', 'left']) { const h = hands[m]; h.finish(); if (!lying()) h.drive(() => out[m]); } stop(true); },
    resize() { if (held) { aimAtReader(); put(); } },
    update(dt) {
      if (held) clock += dt; if (!dir) { if (held && !calm) put(); return; }
      const r = rate.update(dt)[0], to = (dir > 0) === back2 ? 0 : full(), p0 = p; p = clamp(p + r * dt, 0, full()); const end = p === to && r * (to ? 1 : -1) > 0; put();
      if (back2 && dir < 0) {
        if (p0 < 0.62 && p >= 0.62) sfx.play('R13', { gain: 0.46, rate: 0.95 });
        if (p0 < 1.66 && p >= 1.66) sfx.play('R13', { gain: 0.42, rate: 0.92, pan: 0.15 });
      } else if (dir > 0) {
        if (p0 < 0.68 && p >= 0.68) sfx.play('R13', { gain: 0.6, rate: 1, pan: 0.12 });
        if (p0 < 1.82 && p >= 1.82) sfx.play('R13', { gain: 0.5, rate: 1.05, pan: -0.12 });
      }
      if (end) stop(true);
    },
    get out() { return held; }, get read() { return !dir && held && reading(); }, get time() { return [back2 ? 'back' : 'take', p]; },
    /** Точка листа для проверок: место, лицевая нормаль. */ point: (x, v) => { const o = surf(x, v, pt()); return { p: o.p, n: o.n }; }, size: [HW, LEN],
    probes: () => ({ листок: sheet.position.toArray(), 'листок.поворот': sheet.quaternion.toArray() }),
  };
}
