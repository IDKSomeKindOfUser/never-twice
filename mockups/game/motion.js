// Общая математика движений. Время идёт только через dt, таймеров здесь нет.
import * as THREE from 'three';
export const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
export const ss = (x, a = 0, b = 1) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Движение без рывка: скорость и ускорение на концах равны нулю. */
export const minJerk = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

/** Пружина. Новую цель можно дать на полпути: скорость сохраняется, рывка нет. zeta 1 без перелёта, 0.5 заметно качается. */
export class Spring {
  constructor(x = 0, time = 0.3, zeta = 1) { this.x = x; this.v = 0; this.goal = x; this.time = time; this.zeta = zeta; }
  to(goal, time = this.time) { this.goal = goal; this.time = time; return this; }
  set(x) { this.x = this.goal = x; this.v = 0; return this; }
  kick(v) { this.v += v; return this; }
  update(dt) {
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n, w = 2 * Math.PI / Math.max(0.02, this.time) * 0.75;
    for (let i = 0; i < n; i++) { this.v += (w * w * (this.goal - this.x) - 2 * this.zeta * w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}
export class SpringV3 {
  constructor(p = new THREE.Vector3(), time = 0.3, zeta = 1) { this.s = [p.x, p.y, p.z].map((x) => new Spring(x, time, zeta)); this.value = p.clone(); }
  to(p, time) { this.s.forEach((s, i) => s.to(p.getComponent(i), time)); return this; }
  set(p) { this.s.forEach((s, i) => s.set(p.getComponent(i))); this.value.copy(p); return this; }
  update(dt) { this.s.forEach((s, i) => this.value.setComponent(i, s.update(dt))); return this.value; }
}

/** Дорожка по ключам [[время, значение], ...], значение: число или массив чисел. Скорость непрерывна, на концах ноль, без перелётов между ключами. */
export function track(keys) {
  const T = keys.map((k) => k[0]), Y = keys.map((k) => [].concat(k[1])), n = T.length, m = Y[0].length, scalar = typeof keys[0][1] === 'number';
  const V = Y.map((_, i) => Array.from({ length: m }, (_, c) => {
    if (!i || i === n - 1) return 0;
    const a = (Y[i][c] - Y[i - 1][c]) / (T[i] - T[i - 1]), b = (Y[i + 1][c] - Y[i][c]) / (T[i + 1] - T[i]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }));
  const f = (t) => {
    t = clamp(t, T[0], T[n - 1]); let i = 0; while (i < n - 2 && t > T[i + 1]) i++;
    const h = T[i + 1] - T[i] || 1, u = (t - T[i]) / h, u3 = u ** 3, u4 = u3 * u, u5 = u4 * u;
    const out = Y[i].map((y0, c) => y0 + (Y[i + 1][c] - y0) * (10 * u3 - 15 * u4 + 6 * u5) + V[i][c] * h * (u - 6 * u3 + 8 * u4 - 3 * u5) + V[i + 1][c] * h * (-4 * u3 + 7 * u4 - 3 * u5));
    return scalar ? out[0] : out;
  };
  f.end = T[n - 1]; return f;
}

/** Очередь сцен по времени: play(длительность, f(t, u)) возвращает Promise<boolean>. false: сцену прервали. finish() мгновенно доводит до конца. */
export class Timeline {
  constructor() { this.list = []; }
  play(dur, f) { return new Promise((done) => { this.list.push({ t: 0, dur, f, done }); f(0, 0); }); }
  update(dt) { for (const a of [...this.list]) { a.t = Math.min(a.dur, a.t + dt); a.f(a.t, a.dur ? a.t / a.dur : 1); if (a.t >= a.dur) { this.list.splice(this.list.indexOf(a), 1); a.done(true); } } }
  finish() { for (const a of this.list.splice(0)) { a.f(a.dur, 1); a.done(true); } }
  cancel() { for (const a of this.list.splice(0)) a.done(false); }
  get busy() { return this.list.length > 0; }
}

/** Планшет стоймя: ширина от 600 px, высота больше ширины. */
export const uprightTablet = () => innerWidth >= 600 && innerHeight > innerWidth;

/**
 * Кадр для планшета стоймя: берёт телефонный кадр (375×812) и вписывает его содержимое
 * box = [x0, y0, x1, y1] в полосу между top и bottom пикселями экрана, по центру.
 */
export function tabletFrame(base, box, bottom, top = innerHeight * 0.085) {
  const W = innerWidth, H = innerHeight, k = H / 812, m = Math.max(24, W * 0.045);
  const z = Math.min((bottom - top) / (k * (box[3] - box[1])), (W - 2 * m) / (k * (box[2] - box[0])));
  const usedH = z * k * (box[3] - box[1]), yt = top + (bottom - top - usedH) / 2;
  const fov = 2 * Math.atan(Math.tan(base.fov * Math.PI / 360) / z), tf = Math.tan(fov / 2);
  const sh = (yt + usedH / 2) / H - 0.5 - z * ((box[1] + box[3]) / 2 - 406) / 812;
  const shx = 0.5 - (0.5 + z * ((box[0] + box[2]) / 2 - 187.5) * k / W);
  const a = 2 * sh * tf, g = 2 * shx * (W / H) * tf;
  const at = base.at.slice(), d = base.to.map((v, i) => v - at[i]);
  const y = d[1] * Math.cos(a) - d[2] * Math.sin(a), zz = d[1] * Math.sin(a) + d[2] * Math.cos(a), x = d[0];
  return { at, to: [at[0] + x * Math.cos(g) + zz * Math.sin(g), at[1] + y, at[2] - x * Math.sin(g) + zz * Math.cos(g)], fov: fov * 180 / Math.PI };
}
