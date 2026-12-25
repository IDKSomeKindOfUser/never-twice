// Касания руками: гладит кота и берёт со стола листок правил. Время только через update(dt), вызывать раньше hands.update(dt).
import * as THREE from 'three';
import { clamp, lerp, minJerk, ss, track } from './motion.js';
import { Glide, Grip, HAND, POSES, aim, pack } from './hands.js';
import { sfx } from './sound.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = THREE.Quaternion;

/* ---------- кот ---------- */
const STRAIGHT = -0.2, CUPPED = 0.6, NEIGHBOUR = 0.13; // сгибы пальцев на шерсти: самый прямой, самый согнутый, наибольшая разница соседних
const BEAT = 2.2; // одно поглаживание: вдоль шерсти с нажимом и назад чуть над ней
const ALONG = track([[0, 0], [0.1, 0], [1.4, 1], [BEAT, 0]]), LIFT = track([[0, 0], [1.3, 0], [1.72, 1], [BEAT, 0]]);
const SIDE = [[3.3, 2.75], [3.2, 2.55], [3.08, 2.35], [2.9, 2.05], [2.62, 1.75]], BACK = [2.0, 1.5, 1, 0.5, 0, -0.5, -1, -1.5]; // [y, z] сбоку на шее и z вдоль хребта, в осях исходной модели

/** Шкура кота для касаний: прореженные вершины со своими нормалями едут за костями. gap(q): расстояние от точки до гладкой поверхности, снаружи плюс. */
class Pelt {
  constructor(cat) {
    this.cat = cat; const A = cat.skin.geometry.attributes, P = A.position, N = A.normal, seen = new Set(), ids = []; this.A = A;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (y < 1.35 || z < -2.1 || (y > 4.2 && Math.abs(x) > 0.24 && z < 3.5)) continue; // без ушей, хвоста и лап
      const key = [x, y, z].map((v) => Math.round(v / 0.19)).join(); if (seen.has(key)) continue; seen.add(key); ids.push(i);
    }
    const pick = (ok, score) => { let best = -1, m = -1e9; for (let i = 0; i < P.count; i++) if (ok(P.getX(i), P.getY(i), P.getZ(i)) && score(i) > m) { m = score(i); best = i; } return best; };
    const path = { side: SIDE.map(([y, z]) => [1, -1].map((s) => pick((a, b, c) => a * s > 0.3 && Math.hypot(b - y, c - z) < 0.45, (i) => P.getX(i) * s - 2 * Math.hypot(P.getY(i) - y, P.getZ(i) - z)))), back: BACK.map((z) => pick((a, b, c) => Math.abs(a) < 0.2 && b > 3.3 && Math.abs(c - z) < 0.4, (i) => P.getY(i) - Math.abs(P.getX(i)) - 2 * Math.abs(P.getZ(i) - z))) };
    this.paths = { right: path.side.map((v) => v[0]), left: path.side.map((v) => v[1]), back: path.back };
    this.head = pick((a, b, c) => Math.abs(a) < 0.09 && c > 2.4, (i) => P.getY(i));
    this.ids = ids; this.n = ids.length; this.p = new Float32Array(this.n * 3); this.d = new Float32Array(this.n * 3); this.fur = Float32Array.from(ids, (i) => A.furLen.getX(i));
    this.rib = ids.map((i) => { const y = P.getY(i); return Math.exp(-(((P.getZ(i) - 0.5) / 1.25) ** 2)) * ss(y, 1.7, 2.5) * (1 - ss(y, 3.6, 4)); }); // дыхание, как в шейдере шкуры
    this.near = new Uint16Array(this.n); this.c = 0; this.normal = V(0, 0, 0); this.len = 0; this.src = [P, N]; this.w = new Float32Array(this.n);
  }
  /** Положение и нормаль вершины модели в сцене. */
  vertex(i, p, n, swell = 0) {
    const { skinIndex: I, skinWeight: W } = this.A, [P, N] = this.src, px = P.getX(i) + N.getX(i) * swell, py = P.getY(i) + N.getY(i) * swell, pz = P.getZ(i) + N.getZ(i) * swell, nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i); p.set(0, 0, 0); n.set(0, 0, 0);
    for (let k = 0; k < 4; k++) { const w = W.getComponent(i, k); if (!w) continue; const e = this.bone[I.getComponent(i, k)];
      p.x += w * (e[0] * px + e[4] * py + e[8] * pz + e[12]); p.y += w * (e[1] * px + e[5] * py + e[9] * pz + e[13]); p.z += w * (e[2] * px + e[6] * py + e[10] * pz + e[14]);
      n.x += w * (e[0] * nx + e[4] * ny + e[8] * nz); n.y += w * (e[1] * nx + e[5] * ny + e[9] * nz); n.z += w * (e[2] * nx + e[6] * ny + e[10] * nz); }
    n.normalize(); return p;
  }
  update(full = true) {
    this.cat.root.updateMatrixWorld(true); const K = this.cat.skin.skeleton; this.mats ??= K.bones.map(() => new THREE.Matrix4()); this.bone ??= this.mats.map((m) => m.elements); K.bones.forEach((b, i) => this.mats[i].multiplyMatrices(b.matrixWorld, K.boneInverses[i]));
    if (!full) return; const a = this.a ??= V(0, 0, 0), b = this.b ??= V(0, 0, 0), br = this.cat.breath ?? 0;
    for (let k = 0; k < this.n; k++) { this.vertex(this.ids[k], a, b, this.rib[k] * br); a.toArray(this.p, k * 3); b.toArray(this.d, k * 3); }
  }
  /** Оставить для замеров вершины не дальше r от точки. */
  focus(q, r) { this.c = 0; for (let k = 0; k < this.n; k++) { const x = this.p[k * 3] - q.x, y = this.p[k * 3 + 1] - q.y, z = this.p[k * 3 + 2] - q.z; if (x * x + y * y + z * z < r * r) this.near[this.c++] = k; } return this; }
  gap(x, y, z, h = 0.7, full = false) {
    let m = 1e9; const { near, c, p, d, w } = this; for (let j = 0; j < c; j++) { const k = near[j] * 3, a = x - p[k], b = y - p[k + 1], e = z - p[k + 2], s = (w[j] = a * a + b * b + e * e); if (s < m) m = s; }
    let W = 0, D = 0, X = 0, Y = 0, Z = 0, L = 0; const g = 1 / (h * h); for (let j = 0; j < c; j++) { const s = (w[j] - m) * g; if (s > 9) continue; const e = Math.exp(-s), k = near[j] * 3; W += e; D += e * ((x - p[k]) * d[k] + (y - p[k + 1]) * d[k + 1] + (z - p[k + 2]) * d[k + 2]); if (full) { X += e * d[k]; Y += e * d[k + 1]; Z += e * d[k + 2]; L += e * this.fur[near[j]]; } }
    if (!W) return 9; if (full) { this.normal.set(X, Y, Z).normalize(); this.len = L / W; } return D / W;
  }
}

/** n точек из набора, как можно дальше друг от друга. */
function spread(p, n) {
  const N = p.length / 3, d = new Float64Array(N).fill(1e9), out = []; let i = 0; for (let k = 1; k < N; k++) if (p[k * 3 + 1] > p[i * 3 + 1]) i = k;
  while (out.length < Math.min(n, N) * 3) { out.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); let j = 0; for (let k = 0; k < N; k++) { d[k] = Math.min(d[k], (p[k * 3] - p[i * 3]) ** 2 + (p[k * 3 + 1] - p[i * 3 + 1]) ** 2 + (p[k * 3 + 2] - p[i * 3 + 2]) ** 2); if (d[k] > d[j]) j = k; } i = j; }
  return out;
}

/** Точки кожи одной кисти: ладонь жёсткая, пальцы сгибаются одним числом. Всё в осях запястья. */
class Palm {
  constructor(hand) {
    this.hand = hand; const g = new Grip(hand); this.root = g.root; this.chain = g.chain.map((c) => c.map((o) => ({ p: spread(o.p, 9) }))); this.rigid = []; const P = hand.mesh.geometry.attributes.position, SI = hand.mesh.geometry.attributes.skinIndex.array, SW = hand.mesh.geometry.attributes.skinWeight.array, seen = new Set(), ok = new Set(hand.bones.map((b, i) => (/^(hand|palm_|forearm)/.test(b.name) ? i : -1)));
    this.center = V(0, 0, 0); let n = 0; for (let i = 0; i < P.count; i++) { let k = 0; for (let j = 1; j < 4; j++) if (SW[i * 4 + j] > SW[i * 4 + k]) k = j; if (!ok.has(SI[i * 4 + k])) continue; const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (z < 0.02 || y < -0.6) continue;
      if (Math.abs(x) < 0.16 && Math.abs(y - 0.88) < 0.14) { this.center.x += x; this.center.y += y; this.center.z += z; n++; } const key = [x, y, z].map((v) => Math.round(v / 0.15)).join(); if (!seen.has(key)) { seen.add(key); this.rigid.push(x * HAND, y * HAND, z * HAND); } }
    this.rigid = spread(this.rigid, 26); this.center.multiplyScalar(HAND / n); this.t = new Float64Array(5); this.v = new Float64Array(5); this.m = Array.from({ length: 4 }, () => new THREE.Matrix4()); this.fresh = true;
  }
  /** Углы пальца при сгибе t. */
  curl(k, t) { return k < 4 ? [0.1 + 0.02 * k + t, 0.16 + 0.03 * k + t * 0.75] : [0.25 + t * 0.8, 0.12 + t * 0.35]; }
  /** Перебирает точки пальца при сгибе t: f(x, y, z). */
  each(k, t, f) {
    const H = this.hand, [a, b] = this.curl(k, t), j = k < 4 ? H.joints[k] : H.thumb, q = this.q ??= new Q(), q2 = this.q2 ??= new Q(), M = this.m[0], N = this.m[1], one = this.one ??= V(1, 1, 1); M.makeTranslation(this.root[k].x, this.root[k].y, this.root[k].z);
    for (let i = 0; i < 3; i++) {
      if (k < 4) { q.setFromAxisAngle(j.axis, i === 0 ? a : Math.max(-0.12, b) * (i === 2 ? 0.65 : 1)); if (!i) q.premultiply(q2.setFromAxisAngle(AZ, SPREAD * (k - 1.2))); }
      else if (!i) q.setFromAxisAngle(AY, -a).multiply(q2.setFromAxisAngle(AZ, TURN)); else q.setFromAxisAngle(j.axis, b);
      if (H.left) { q.y = -q.y; q.z = -q.z; } M.multiply(N.compose(j.b[i].position, q, one)); const e = M.elements, p = this.chain[k][i].p;
      for (let n = 0; n < p.length; n += 3) { const x = p[n], y = p[n + 1], z = p[n + 2]; f((e[0] * x + e[4] * y + e[8] * z + e[12]) * HAND, (e[1] * x + e[5] * y + e[9] * z + e[13]) * HAND, (e[2] * x + e[6] * y + e[10] * z + e[14]) * HAND); }
    }
  }
}
const AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1), SPREAD = 0.05, TURN = 0.02, SKIN = 0.18; // SKIN: зазор между кожей руки и шкурой

export function makePetting({ hands, cat }) {
  const pelt = new Pelt(cat), palms = { right: new Palm(hands.right), left: new Palm(hands.left) }, reach = new Glide([0]), lean = new Glide([0]), stay = new Glide([0]); // stay: насколько рука уже села на шерсть
  const live = pelt.paths.back.map(() => V(0, 0, 0)), top = V(0, 0, 0), nn = V(0, 0, 0), line = { back: live, side: SIDE.map(() => V(0, 0, 0)) }, curves = { back: new THREE.CatmullRomCurve3(line.back, false, 'centripetal'), side: new THREE.CatmullRomCurve3(line.side, false, 'centripetal') };
  const at = V(0, 0, 0), n = V(0, 0, 0), fin = V(0, 0, 0), off = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), q = new Q(), qOff = new Q(), out = { pos: V(0, 0, 0), quat: new Q() }, elbow = V(0, 0, 0), fing = pack(POSES.stroke), pads = Array.from({ length: 6 }, () => ({ p: V(0, 0, 0), n: V(0, 1, 0), r: 1 }));
  let hand = null, palm = null, way = 'back', side = 1, clock = 0, left = 0, leaving = false, done = null, owns = false, dts = 1 / 60;
  let purr = null, purrGain = 0, purrRate = 1, purrFade = null, purrFrom = 0;
  const facing = () => Math.cos(cat.state.yaw) > 0.35 && cat.state.mode !== 'lie' && cat.state.shown !== 'lie';
  function read(full) { pelt.update(full); pelt.vertex(pelt.head, top, nn); pelt.paths.back.forEach((i, k) => pelt.vertex(i, live[k], nn)); if (hand && way === 'side') pelt.paths[side > 0 ? 'right' : 'left'].forEach((i, k) => pelt.vertex(i, line.side[k], nn)); }
  /** Место и поворот запястья в этом кадре и сгибы пальцев: ладонь лежит на шерсти, пальцы повторяют форму кота. */
  function spot() {
    const s = hand.side, k = reach.x[0];
    // пальцы смотрят к голове: ладонь ложится дальше по спине, чтобы они не упирались в затылок
    const ahead = way === 'side' ? 0 : Math.max(0, a.copy(live[0]).sub(live[live.length - 1]).normalize().dot(b.set(-s * 0.85, 0.05, -0.55).normalize()));
    const u = lerp(way === 'side' ? 0.02 : 0.1 + 0.32 * ahead, way === 'side' ? 0.98 : 0.85, ALONG(clock)), lift = LIFT(clock);
    curves[way].getPoint(u, at); pelt.focus(at, 8.5); const g0 = pelt.gap(at.x, at.y, at.z, 2, true); n.copy(pelt.normal); const rest = 0.18 + 0.3 * pelt.len; at.addScaledVector(n, rest - g0);
    // пальцы смотрят от зрителя вдоль шкуры, а у лежащего кота поперёк спины: предплечье идёт сбоку и не закрывает голову
    fin.copy(way === 'side' ? a.set(-s * 0.16, 0.5, -0.98) : a.set(-s * 0.85, 0.05, -0.55)).normalize(); fin.addScaledVector(n, -fin.dot(n)).normalize(); q.copy(aim(fin, a.copy(n).negate())); b.copy(palm.center).applyQuaternion(q); at.sub(b);
    if (way === 'side') off.set(s * 34, 14, 30); else off.set(s * 44, 13, 14); qOff.copy(aim(a.set(-s * 0.5, 0.15, -0.85), b.set(-s * 0.5, -0.8, 0)));
    // касание: ладонь выше шкуры в каждой своей точке, пальцы по форме кота
    out.pos.copy(at); out.quat.copy(q); pelt.focus(a.copy(palm.center).applyQuaternion(q).add(at), 11); let low; const R = palm.rigid, push = (x, y, z) => { a.set(x, y, z).applyQuaternion(q).add(out.pos); const g = pelt.gap(a.x, a.y, a.z); if (g < low) low = g; };
    for (let j = 0; j < 3; j++) { low = 9; for (let i = 0; i < R.length; i += 3) push(R[i], R[i + 1], R[i + 2]); for (let i = 0; i < 5; i++) palm.each(i, i < 4 ? STRAIGHT : -0.65, push); const d = SKIN - low; if (d < -0.3) break; out.pos.addScaledVector(n, (d + Math.hypot(d, 0.05)) / 2); }
    const e = clamp(k, 0, 1), m = 1 - e; solve(e, lift);
    // подход по дуге: сначала место над шерстью, потом вниз по нормали уже готовой ладонью
    at.copy(out.pos); b.copy(at).addScaledVector(n, way === 'side' ? 6 : 7.5); if (way === 'back') b.add(a.set(s * 7, 3, -10)); out.pos.copy(off).multiplyScalar(m * m).addScaledVector(b, 2 * m * e).addScaledVector(at, e * e).addScaledVector(n, 0.75 * lift); out.quat.copy(qOff).slerp(q, ss(e, 0.05, 0.6)); return out;
  }
  function solve(e, lift) {
    const gap = (i, t) => { let m = 9; palm.each(i, t, (x, y, z) => { a.set(x, y, z).applyQuaternion(out.quat).add(out.pos); const g = pelt.gap(a.x, a.y, a.z); if (g < m) m = g; }); return m; }, on = ss(e, 0.6, 0.98) * (1 - 0.8 * lift), w = palm.fresh ? 1e3 : 16, tops = palm.tops ??= new Float64Array(5);
    for (let i = 0; i < 5; i++) {
      const skin = SKIN + (i > 3 ? 0.14 : i > 2 ? 0.12 : 0); let top = 0.95; {
        const mid = b.set(0, 0, 0); let c = 0; palm.each(i, palm.t[i], (x, y, z) => { mid.x += x; mid.y += y; mid.z += z; c++; }); pelt.focus(mid.multiplyScalar(1 / c).applyQuaternion(out.quat).add(out.pos), 5.2);
        const from = i < 4 ? -0.4 : -0.75, step = (0.95 - from) / 6; let lo = from, gl = gap(i, lo) - skin; if (gl <= 0) top = lo; else for (let j = 1; j < 7; j++) { // сгибаем прямой палец до первого касания
          const hi = from + step * j, gh = gap(i, hi) - skin; if (gh >= 0) { lo = hi; gl = gh; continue; }
          const m = lo + (hi - lo) * gl / (gl - gh), g = gap(i, m) - skin; top = g < 0 ? lo + (m - lo) * gl / (gl - g) : m + (hi - m) * g / (g - gh); break;
        }
      }
      tops[i] = top;
    }
    for (let i = 0; i < 5; i++) {
      // пальцы держатся вместе: упёрся один, выпрямляются и соседи; без опоры палец не поджимается один
      let top = tops[i]; if (i < 4) { for (let j = 0; j < 4; j++) top = Math.min(top, tops[j] + NEIGHBOUR * Math.abs(i - j)); top = clamp(top, STRAIGHT, CUPPED); }
      const goal = Math.min(top, lerp(Math.min(top, 0) - 0.12, Math.min(top, i < 4 ? CUPPED : 0.5), on)), hurry = palm.t[i] > top ? Math.max(w, 26) : w, k = Math.exp(-hurry * dts), d = palm.t[i] - goal, c = palm.v[i] + hurry * d; palm.t[i] = goal + (d + c * dts) * k; palm.v[i] = (palm.v[i] - hurry * c * dts) * k;
      const [x, y] = palm.curl(i, palm.t[i]); fing[i * 2] = x; fing[i * 2 + 1] = y;
    }
    palm.fresh = false; fing[10] = TURN; fing[11] = SPREAD; fing[12] = 0; fing[13] = 0.04; fing[14] = 1;
    // куда шерсть прижата: середина ладони, её пятка и четыре пальца
    const amt = stay.x[0]; pads[0].p.copy(palm.center); pads[0].r = 2.3; pads[1].p.set(palm.center.x, palm.center.y * 0.45, palm.center.z); pads[1].r = 2.1;
    for (let i = 0; i < 4; i++) { let c = 0; const p = pads[i + 2].p.set(0, 0, 0); palm.each(i, palm.t[i], (x, y, z) => { p.x += x; p.y += y; p.z += z; c++; }); p.multiplyScalar(1 / c); pads[i + 2].r = 1.7; }
    pelt.focus(out.pos, 11); for (const o of pads) { o.p.applyQuaternion(out.quat).add(out.pos); pelt.gap(o.p.x, o.p.y, o.p.z, 1.4, true); o.n.copy(pelt.normal); } cat.palm?.(pads, amt);
  }
  const over = (ok) => { const f = done, h = hand; done = null; hand = null; if (h) { cat.pet({ level: 0 }); cat.palm?.(pads, 0); h.elbow = null; if (owns) h.park(); } stay.set([0]); owns = false; f?.(ok); };
  const press = () => { hand.fing.set(fing); };
  // Мурчание: громкость по силе нажима, при конце или обрыве гаснет за секунду
  function purrStep(dt, press) {
    if (!purr && press > 0.05) { purrGain = 0.15 + 0.3 * press; purrRate = 0.97 + 0.04 * press; purr = sfx.loop('R18', { gain: purrGain, rate: purrRate }); purrFade = null; return; }
    if (!purr) return;
    if (press > 0.05) {
      const g = 0.15 + 0.3 * press, r = 0.97 + 0.04 * press; purrFade = null;
      if (Math.abs(g - purrGain) > 0.008 || Math.abs(r - purrRate) > 0.004) { purrGain = g; purrRate = r; purr.set(g, r); }
    } else {
      if (purrFade === null) { purrFade = 1; purrFrom = purrGain; }
      purrFade -= dt;
      if (purrFade <= 0) { purr.stop(0.12); purr = null; purrGain = 0; purrFade = null; }
      else { const g = purrFrom * purrFade; if (Math.abs(g - purrGain) > 0.004) { purrGain = g; purr.set(g, purrRate); } }
    }
  }
  const purrOff = () => { if (purr) { purr.stop(0.12); purr = null; purrGain = 0; purrFade = null; } };
  return {
    /** Погладить. Повторный вызов продлевает. Обещание: true, рука погладила и ушла. */
    pet() {
      if (hand && owns) { left = Math.min(3, Math.max(left, clock > 0.5 ? 2 : 1)); if (leaving) { leaving = false; reach.to([1], 0.7); } return Promise.resolve(true); }
      const h = cat.root.position.x >= 0 ? 'right' : 'left'; hand = hands[h]; palm = palms[h]; palm.fresh = true; way = facing() ? 'side' : 'back'; side = hand.side; clock = 0; left = 2; leaving = false; owns = true; reach.set([0]); reach.to([1], 1.15); stay.set([0]); read(true);
      const o = spot(); if (!hand.root.visible) hand.place(o.pos, o.quat); press(); hand.drive(spot).then(() => { if (owns) { owns = false; over(false); } });
      return new Promise((r) => { done = r; });
    },
    /** Убрать руку раньше срока. */
    release() { if (hand && !leaving) { leaving = true; left = 0; reach.to([0], 0.9); stay.to([0], 0.35); cat.pet({ level: 0 }); } },
    /** Рука нужна другому делу: отдать её с того места, где она есть. */
    drop() { this.release(); }, // кто возьмёт руку, прервёт наше движение, и over() вызовется сам; не нужна никому, уйдёт плавно
    finish() { purrOff(); if (hand) over(true); lean.set([0]); },
    update(dt) {
      lean.update(dt); const want = hand && !leaving ? 1 : 0; if (lean.goal[0] !== want) lean.to([want], want ? 1.1 : 1.3);
      if (!hand) { purrStep(dt, 0); if (lean.x[0]) read(false); return; } dts = dt; read(true); reach.update(dt); stay.update(dt); const k = reach.x[0]; let purrPress = 0;
      if (!leaving) {
        if (k > 0.8 && !hand.touching) { hand.touching = true; stay.to([1], 0.4); }
        if (k > 0.985) { const was = clock; clock += dt; if (clock >= BEAT) { clock -= BEAT; if (--left <= 0) { clock = 0; this.release(); } } if (!leaving && was < 0.1 && clock >= 0.1) sfx.play('R12', { gain: 0.42, rate: 1, pan: hand.side * 0.22 }); }
        const press = ss(k, 0.9, 1) * (1 - 0.6 * LIFT(clock)); if (!leaving) cat.pet({ level: Math.max(0.001, press), side: hand.side * Math.sign(Math.cos(cat.state.yaw) || 1) }); if (!leaving) purrPress = press;
      } else if (k < 0.004) { purrStep(dt, 0); hand.touching = false; over(true); return; }
      // предплечье приходит со стороны зрителя и не ложится на кота
      if (way === 'side') elbow.set(hand.side * 0.75, -0.12, 0.8); else elbow.set(hand.side * 0.9, 0.36, 0.42); hand.elbow = (hand.reachElbow ??= V(0, 0, 0)).copy(elbow.normalize().multiplyScalar(24)).add(out.pos);
      if (leaving) hand.touching = false; press(); purrStep(dt, purrPress);
    },
    /** 0…1: насколько рука у кота, по ней камера подаётся ближе. */ get near() { return lean.x[0]; }, get head() { return top; },
    get busy() { return !!hand; }, get spine() { return live; }, pelt, palms,
  };
}

/* ---------- листок правил ---------- */
const W = 6.6, H = 8.8, READ = 2.75;
export function makeSheet({ stage, hands, sheet }) {
  // лист в модели лежит чуть повёрнутым: поворот и середину переносим из геометрии в сам лист, чтобы у глаз он встал ровно
  const page = []; sheet.traverse((o) => { if (o.isMesh) page.push(o); });
  { const g = page[0].geometry, P = g.attributes.position, uv = g.attributes.uv, c = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => { let best = 1e9, at = null; for (let i = 0; i < P.count; i++) { const d = Math.hypot(uv.getX(i) - u, uv.getY(i) - v); if (d < best) { best = d; at = new THREE.Vector3().fromBufferAttribute(P, i); } } return at; });
    const mid = c[0].clone().add(c[1]).add(c[2]).add(c[3]).multiplyScalar(0.25), dx = c[1].clone().sub(c[0]).add(c[3]).sub(c[2]), yaw = Math.atan2(-dx.z, dx.x); mid.y = 0;
    g.translate(-mid.x, 0, -mid.z); g.rotateY(-yaw);
    // буквы ложатся ровно по листу, а не по неровной сетке
    const w = c[0].distanceTo(c[1]), h = c[0].distanceTo(c[2]), flip = c[2].z < c[0].z ? -1 : 1; for (let i = 0; i < P.count; i++) uv.setXY(i, clamp(P.getX(i) / w + 0.5, 0.002, 0.998), clamp((P.getZ(i) * flip) / h + 0.5, 0.002, 0.998)); uv.needsUpdate = true; sheet.position.add(mid.multiplyScalar(sheet.scale.x).applyQuaternion(sheet.quaternion)); sheet.rotateY(yaw); }
  const paper = page[0].material, tone = paper.color.clone(); paper.emissiveMap = paper.map; paper.emissive.set('#fff'); paper.emissiveIntensity = 0;
  const home = { pos: sheet.position.clone(), quat: sheet.quaternion.clone(), scale: sheet.scale.x };
  // бумага чуть прогибается, пока её несут
  const bend = { value: 0 }; sheet.traverse((o) => { if (o.isMesh) { o.material.onBeforeCompile = (s) => { s.uniforms.uBend = bend; s.vertexShader = 'uniform float uBend;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal.x -= 2.0 * uBend * position.x * sign(objectNormal.y);').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += uBend * (position.x * position.x - 3.6);'); }; o.material.customProgramCacheKey = () => 'sheet'; } });
  const S = { pos: V(0, 0, 0), quat: new Q(), scale: 1 }, goal = { pos: V(0, 0, 0), quat: new Q(), scale: 1.9 }, m4 = new THREE.Matrix4(), a = V(0, 0, 0), b = V(0, 0, 0);
  function aimAtReader() {
    const v = stage.view('board'), from = a.set(...v.at), to = b.set(...v.to), tan = Math.tan(THREE.MathUtils.degToRad(v.fov / 2)) * 2, asp = stage.camera.aspect;
    const dist = Math.max((H * goal.scale) / (tan * 0.9), (W * goal.scale) / (tan * asp * 0.8)); m4.lookAt(from, to, V(0, 1, 0)); goal.quat.setFromRotationMatrix(m4).multiply(new Q().setFromAxisAngle(V(1, 0, 0), Math.PI / 2));
    goal.pos.copy(to).sub(from).normalize().multiplyScalar(dist).add(from);
  }
  const sheetAt = (p, o = S) => {
    const y = minJerk((p - 0.95) / 1.45), k = minJerk((p - 1.0) / 1.6), r = minJerk((p - 1.1) / 1.45);
    o.pos.lerpVectors(home.pos, goal.pos, k); o.pos.y = lerp(home.pos.y, goal.pos.y, y) + 1.2 * Math.sin(Math.PI * y) ** 2; o.quat.slerpQuaternions(home.quat, goal.quat, r); o.scale = home.scale * lerp(1, goal.scale, k); return o;
  };
  const OPEN = pack({ ...POSES.open, thumb: [0.1, 0, -0.35], live: 0.2 }), HOLD_POSE = { ...POSES.pinch, curl: [[0.34, 0.2], [0.32, 0.24], [0.34, 0.28], [0.38, 0.32]], thumb: [0.98, 0.1, -0.2], spread: 0.02, live: 0.12, palm: 0 }, HOLD = pack(HOLD_POSE), REST = pack({ ...POSES.rest, live: 0.6 });
  const arm = (hand) => {
    const s = hand.side, late = s > 0 ? 0.05 : 0, o = { pos: V(0, 0, 0), quat: new Q() }, T = { pos: V(0, 0, 0), quat: new Q(), scale: 1 }, x = new Array(HOLD.length).fill(0), start = V(0, 0, 0), g = V(0, 0, 0), low = aim(V(-s * 0.5, -0.3, -0.85), V(-s * 0.2, 1, 0)), high = aim(V(-s * 0.62, -0.05, -0.78), V(0, 1, 0)), q0 = aim(V(-s * 0.3, 0.1, -1), V(-s * 0.9, 0.3, 0)), ql = new Q();
    return {
      x, at(p) {
        sheetAt(p, T); const k = minJerk((p - late) / (0.95 - late)), gap = 1 - minJerk((p - 0.5 - late) / (0.5 - late)), turn = minJerk((p - 1.0) / 1.2);
        o.quat.copy(T.quat).multiply(ql.copy(low).slerp(high, turn));
        g.set(s * (W / 2 - 0.92), 0.02 + bend.value * ((W / 2 - 0.5) ** 2 - 3.6), H * 0.4).multiplyScalar(T.scale); g.x += s * 2.6 * gap; g.applyQuaternion(T.quat).add(T.pos);
        o.pos.copy(hand.wristFor(g, o.quat, HOLD_POSE)); if (k < 1) { start.set(home.pos.x + (s > 0 ? 3.5 : -7), 1.5, 36); const h = 5 * Math.sin(Math.PI * k) ** 2; o.pos.lerpVectors(start, o.pos.clone(), k); o.pos.y += h; o.quat.slerpQuaternions(q0, o.quat.clone(), minJerk((p - late - 0.1) / 0.75)); }
        return o;
      },
      fing(p) { for (let i = 0; i < x.length; i++) { const u = minJerk((p - 0.1) / 0.45), v = minJerk((p - 0.62 - late) / 0.36); x[i] = lerp(lerp(REST[i], OPEN[i], u), HOLD[i], v); } return x; },
    };
  };
  const arms = { right: arm(hands.right), left: arm(hands.left) }, rate = new Glide([0]);
  let p = 0, dir = 0, done = null, held = false;
  const put = () => { sheetAt(p); bend.value = 0.022 * minJerk((p - 0.95) / 0.7); sheet.position.copy(S.pos); sheet.quaternion.copy(S.quat); sheet.scale.setScalar(S.scale); { const k = minJerk((p - 1.2) / 1.3); paper.emissiveIntensity = 0.5 * k; paper.color.copy(tone).multiplyScalar(1 - 0.62 * k); } if (held) for (const n of ['right', 'left']) { const h = hands[n], o = arms[n].at(p); h.fing.set(arms[n].fing(p)); h.elbow = (arms[n].elbow ??= V(0, 0, 0)).set(h.side * lerp(0.1, 0.75, minJerk((p - 1.2) / 1.2)), lerp(0.2, -0.25, minJerk((p - 1.2) / 1.2)), 1).normalize().multiplyScalar(24).add(o.pos); } };
  const free = () => { held = false; hands.right.park(); hands.left.park(); };
  const stop = (ok) => { const f = done; done = null; dir = 0; rate.set([0]); if (p === 0 && held) free(); f?.(ok); };
  const go = (d) => {
    if (dir === d || (!dir && p === (d > 0 ? READ : 0))) return Promise.resolve(true);
    const prev = done; done = null; dir = d; if (!held) { aimAtReader(); held = true; for (const n of ['right', 'left']) { const h = hands[n], o = arms[n].at(p); if (!h.root.visible) h.place(o.pos, o.quat); h.drive(() => arms[n].at(p)); } }
    rate.to([d], 0.4); prev?.(false); return new Promise((r) => { done = r; });
  };
  return {
    /** Взять листок со стола и поднести к глазам. */
    take: () => go(1), /** Положить на место. */ back: () => go(-1),
    finish() { if (!dir) return; p = dir > 0 ? READ : 0; put(); if (held) { hands.right.finish(); hands.left.finish(); if (p) for (const n of ['right', 'left']) hands[n].drive(() => arms[n].at(p)); } stop(true); },
    resize() { if (held) { aimAtReader(); put(); } },
    update(dt) { if (!dir) return; p = clamp(p + rate.update(dt)[0] * dt, 0, READ); const end = p === (dir > 0 ? READ : 0) && rate.x[0] * dir > 0; put(); if (end) stop(true); },
    get out() { return p > 0 || dir !== 0; }, get read() { return !dir && p === READ; },
    probes: () => ({ листок: sheet.position.toArray(), 'листок.поворот': sheet.quaternion.toArray() }),
  };
}
