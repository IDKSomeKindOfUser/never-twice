// Внешность кота: лепка морды и лап при загрузке, веки, нос, рот, усы. Скелет и веса не меняются.
// Координаты: поза покоя, морда +Z, верх +Y, ось симметрии x = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (h) => new THREE.Color(h).toArray(); // линейные значения
const gauss = (x, y, z, c, r) => Math.exp(-(((x - c[0]) / r[0]) ** 2) - ((y - c[1]) / r[1]) ** 2 - ((z - c[2]) / r[2]) ** 2);
export const EYE_R = 0.235;
const EYE = [0.275, 3.965, 3.66], TURN = 0.16, NOSE = [0.004, 3.735, 4.15];
const SEAL = rgb('#35251d'), DEEP = rgb('#170e0b'), PAD = rgb('#46342b');

// ---- дробление: рёбра выбранных граней делятся пополам, середина ложится на скруглённую поверхность
function split(A, index, want) {
  const P = A.position, N = A.normal, mid = new Map(), n0 = P.length / 3, key = (a, b) => (a < b ? a * 65536 * 4 + b : b * 65536 * 4 + a);
  for (let t = 0; t < index.length; t += 3) {
    const f = [index[t], index[t + 1], index[t + 2]];
    if (f.some((i) => want(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]))) for (let e = 0; e < 3; e++) mid.set(key(f[e], f[(e + 1) % 3]), -1);
  }
  let n = n0; for (const k of mid.keys()) mid.set(k, n++);
  const size = { position: 3, normal: 3, comb: 3, color: 3, furLen: 1, skinIndex: 4, skinWeight: 4 }, out = {};
  for (const k in size) { out[k] = new A[k].constructor(n * size[k]); out[k].set(A[k]); }
  for (const [k, m] of mid) {
    const a = Math.floor(k / 262144), b = k % 262144;
    for (const q of ['normal', 'comb', 'color', 'furLen']) for (let c = 0, s = size[q]; c < s; c++) out[q][m * s + c] = (A[q][a * s + c] + A[q][b * s + c]) / 2;
    const l = Math.hypot(...out.normal.subarray(m * 3, m * 3 + 3)) || 1; for (let c = 0; c < 3; c++) out.normal[m * 3 + c] /= l;
    const p = [0, 1, 2].map((c) => (P[a * 3 + c] + P[b * 3 + c]) / 2), h = (i) => [0, 1, 2].reduce((s, c) => s + (p[c] - P[i * 3 + c]) * N[i * 3 + c], 0), ha = h(a), hb = h(b);
    const flat = N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2] > 0.2 ? 0.36 : 0; // на острых краях губ не скругляем
    for (let c = 0; c < 3; c++) out.position[m * 3 + c] = p[c] - flat * (ha * N[a * 3 + c] + hb * N[b * 3 + c]);
    const w = new Map(); for (const i of [a, b]) for (let c = 0; c < 4; c++) { const j = A.skinIndex[i * 4 + c]; w.set(j, (w.get(j) ?? 0) + A.skinWeight[i * 4 + c] / 2); }
    const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1;
    top.forEach(([j, v], c) => { out.skinIndex[m * 4 + c] = j; out.skinWeight[m * 4 + c] = v / sum; });
  }
  const ix = [];
  for (let t = 0; t < index.length; t += 3) {
    let f = [index[t], index[t + 1], index[t + 2]], m = f.map((a, e) => mid.get(key(a, f[(e + 1) % 3])) ?? -1), c = m.filter((v) => v >= 0).length;
    if (!c) { ix.push(...f); continue; }
    while (!(c === 3 || (c === 1 && m[0] >= 0) || (c === 2 && m[2] < 0))) { f = [f[1], f[2], f[0]]; m = [m[1], m[2], m[0]]; }
    const [a, b, d] = f, [ab, bd, da] = m;
    if (c === 3) ix.push(a, ab, da, ab, b, bd, da, bd, d, ab, bd, da); else if (c === 1) ix.push(a, ab, d, ab, b, d); else ix.push(ab, b, bd, a, ab, bd, a, bd, d);
  }
  return [out, ix];
}

// Сглаживание убирает гранёность исходной сетки там, где вершин стало больше.
function relax(A, index, mask, times) {
  const P = A.position, n = P.length / 3, ring = Array.from({ length: n }, () => []);
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) { const a = index[t + e], b = index[t + ((e + 1) % 3)]; if (mask[a]) ring[a].push(b); }
  for (let k = 0; k < times * 2; k++) { const old = P.slice(), amount = k % 2 ? -0.52 : 0.5; for (let i = 0; i < n; i++) if (mask[i] && ring[i].length) for (let c = 0; c < 3; c++) { let s = 0; for (const j of ring[i]) s += old[j * 3 + c]; P[i * 3 + c] += (s / ring[i].length - old[i * 3 + c]) * amount * mask[i]; } }
}
function normals(A, index, mask) {
  const P = A.position, S = new Float32Array(P.length), a = V(), b = V(), c = V();
  for (let t = 0; t < index.length; t += 3) { const f = [index[t], index[t + 1], index[t + 2]]; a.fromArray(P, f[0] * 3); b.fromArray(P, f[1] * 3).sub(a); c.fromArray(P, f[2] * 3).sub(a); b.cross(c); for (const i of f) { S[i * 3] += b.x; S[i * 3 + 1] += b.y; S[i * 3 + 2] += b.z; } }
  for (let i = 0; i < mask.length; i++) if (mask[i]) { a.fromArray(S, i * 3).normalize(); b.fromArray(A.normal, i * 3).lerp(a, mask[i]).normalize().toArray(A.normal, i * 3); }
}

// ---- лепка: каждая черта сдвигает вершины плавным пятном
const PAWS = [{ x: 0.365, z: 2.24, front: 2.56, floor: 0.001 }, { x: 0.32, z: -1.78, front: -1.42, floor: 0.000 }];
const TOES = [-0.118, 0, 0.118]; // ложбинки между пальцами
const pawAt = (z) => PAWS[z > 0.5 ? 0 : 1];
function sculpt(P, N, i) {
  let x = P[i], y = P[i + 1], z = P[i + 2]; const s = x < 0 ? -1 : 1, X = Math.abs(x);
  if (z > 3.2 && y > 3) {
    const pad = gauss(X, y, z, [0.125, 3.6, 4.12], [0.1, 0.095, 0.2]), side = gauss(X, y, z, [0.36, 3.63, 3.92], [0.13, 0.17, 0.2]);
    const chin = gauss(X, y, z, [0, 3.37, 4.02], [0.13, 0.075, 0.16]), stop = gauss(X, y, z, [0.155, 3.93, 3.9], [0.055, 0.11, 0.14]), corner = gauss(X, y, z, [0.33, 3.42, 3.82], [0.15, 0.1, 0.22]), ridge = gauss(X, y, z, [0, 3.97, 4.02], [0.07, 0.16, 0.2]);
    const cleft = Math.exp(-((X / 0.02) ** 2)) * smoothstep(z, 4, 4.08) * smoothstep(y, 3.46, 3.52) * (1 - smoothstep(y, 3.66, 3.72));
    const seat = gauss(X, y, z, [0, 3.74, 4.17], [0.1, 0.07, 0.12]); // место под мочку носа
    x += s * (pad * 0.03 - side * 0.045 - stop * 0.02); y += -pad * 0.018 + corner * 0.075;
    z += pad * 0.05 - side * 0.05 + chin * 0.05 - stop * 0.06 + ridge * 0.012 - cleft * 0.045 - seat * 0.075;
  }
  if (y < 1.2) {
    const p = pawAt(z), u = X - p.x, w = z - p.z, low = 1 - smoothstep(y, 0.36, 0.6), fw = smoothstep(w, -0.02, 0.3) * low, len = p.front - p.z;
    // кисть вытянута вперёд и ниже к пальцам, средние пальцы длиннее крайних
    z += fw * (0.1 + 1.3 * u * u) * (w / len); y -= fw * smoothstep(w, 0.08, 0.36) * smoothstep(y, 0.1, 0.4) * 0.12;
    let dent = 0; for (const t of TOES) dent += Math.exp(-(((u - t * (1 + w * 0.12)) / 0.025) ** 2));
    const toe = smoothstep(w, 0.23, 0.4) * low; z -= dent * toe * 0.072; y -= dent * toe * 0.042 * smoothstep(y, 0.08, 0.22);
    x += s * u * (fw * 0.1 - low * 0.05 + 0.06 * Math.exp(-(((y - 0.56) / 0.16) ** 2))); y += Math.exp(-(((w - 0.3) / 0.09) ** 2)) * low * (1 - dent) * 0.018 * smoothstep(y, 0.15, 0.3);
    // подъём: всё, что лежит под вогнутой кривой между голенью и пальцами, выносится на неё, полки над кистью нет
    const face = smoothstep(N[i + 1] * 0.6 + N[i + 2] * 0.8, 0.15, 0.75) * smoothstep(y, 0.2, 0.3) * smoothstep(z - p.z, -0.2, -0.05) * (1 - smoothstep(z - p.z, 0.14, 0.27));
    if (face > 0) { const W = z - p.z, bow = 1 - 5 * u * u; let t = 0; while (t < 0.3 && y + 0.6 * t < 0.3 + 0.27 * bow * Math.exp(-(W + 0.8 * t) / 0.1)) t += 0.004; y += 0.6 * t * face; z += 0.8 * t * face; }
    y = Math.max(y - 0.045 * fw * (1 - smoothstep(y, 0, 0.14)), p.floor + 0.055 * smoothstep(z - p.z, 0.16, 0.44)); // подошва плоская, под пальцами чуть закруглена: в шаге носок не уходит ниже стола
  }
  P[i] = x; P[i + 1] = y; P[i + 2] = z;
}

export function refineCat(attr, index) {
  let A = Object.fromEntries(Object.entries(attr).map(([k, v]) => [k, v[0]])), ix = Array.from(index);
  const ear = (x, y, z) => y > 4.2 && Math.abs(x) > 0.3 && z > 2.4; // уши не трогаем
  const face = (x, y, z) => z > 3.42 && y > 3.1 && y < 4.45 && !ear(x, y, z), muzzle = (x, y, z) => z > 3.72 && y > 3.28 && y < 4.2 && Math.abs(x) < 0.42, paw = (x, y, z) => y < 1.3 && z > -2.9, toes = (x, y, z) => (y > 0.05 && y < 0.42 && z - pawAt(z).z > 0.08) || (y > 0.25 && y < 0.8 && z - pawAt(z).z > -0.2 && z - pawAt(z).z < 0.3);
  [A, ix] = split(A, ix, (x, y, z) => face(x, y, z) || paw(x, y, z));
  [A, ix] = split(A, ix, (x, y, z) => muzzle(x, y, z) || toes(x, y, z));
  const P = A.position, n = P.length / 3, mask = new Float32Array(n), hidden = new Uint8Array(n), base = P.slice();
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    mask[i] = Math.max(ear(x, y, z) ? 0 : smoothstep(z, 3.35, 3.55) * smoothstep(y, 3, 3.15) * (1 - smoothstep(y, 4.25, 4.45)), z > -2.9 ? 1 - smoothstep(y, 0.7, 1.15) : 0);
  }
  // внутренность рта: точка, у которой впереди есть ещё поверхность
  const front = []; for (let t = 0; t < ix.length; t += 3) if (P[ix[t] * 3 + 2] > 3.7 && P[ix[t] * 3 + 1] < 3.75) front.push(t);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (z < 3.35 || y < 3.36 || y > 3.62 || Math.abs(x) > 0.46) continue;
    for (const t of front) {
      const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], d = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1]); if (Math.abs(d) < 1e-9) continue;
      const u = ((x - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (y - P[a + 1])) / d, v = ((P[b] - P[a]) * (y - P[a + 1]) - (x - P[a]) * (P[b + 1] - P[a + 1])) / d;
      if (u >= 0 && v >= 0 && u + v <= 1 && P[a + 2] + u * (P[b + 2] - P[a + 2]) + v * (P[c + 2] - P[a + 2]) > z + 0.02) { hidden[i] = 1; break; }
    }
  }
  relax(A, ix, mask.map((m, i) => (hidden[i] ? 0 : m)), 3);
  for (let i = 0; i < n; i++) if (mask[i]) sculpt(P, A.normal, i * 3);
  relax(A, ix, P.reduce((q, _, i) => { if (i % 3 === 0) { const y = P[i + 1], w = P[i + 2] - pawAt(P[i + 2]).z; q[i / 3] = P[i + 2] > -2.9 && w > -0.3 ? smoothstep(y, 0.24, 0.36) * (1 - smoothstep(y, 0.75, 1)) * (1 - smoothstep(w, 0.12, 0.24)) : 0; } return q; }, new Float32Array(n)), 4);
  normals(A, ix, mask);
  const grain = new Float32Array(n), v = V(), nn = V(), dir = V();
  for (let i = 0; i < n; i++) { const y = base[i * 3 + 1], leg = y < 1.2 && base[i * 3 + 2] > -2.9 ? 1 - smoothstep(y, 0.5, 1.15) : 0; if (mask[i] || leg) dress(A, grain, i, base, Math.max(mask[i], leg), hidden[i], v, nn, dir); }
  for (let i = 0; i < n; i++) { const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2]; 
    if (y < 2.4 && z > -2.9 && y > 0.5) { const c = mix(rgb('#e6d3b7'), SEAL, (1 - smoothstep(y, 0.5, 2)) ** 0.6), t = 1 - smoothstep(y, 1.7, 2.3); for (let q = 0; q < 3; q++) A.color[i * 3 + q] = lerp(A.color[i * 3 + q], c[q], t); 
      dir.set(0, -1, 0.05); nn.fromArray(A.normal, i * 3); dir.addScaledVector(nn, -dir.dot(nn)); dir.divideScalar(Math.max(dir.length(), 0.3)); if (y > 0.6) for (let q = 0; q < 3; q++) A.comb[i * 3 + q] = lerp(A.comb[i * 3 + q], dir.getComponent(q), t); } // шерсть растёт вниз по ноге, носочки переходят в светлую шерсть плавно
    if (y < 1 && z > -2.9) { const Y = P[i * 3 + 1], w = P[i * 3 + 2] - pawAt(P[i * 3 + 2]).z, up = 0.5 * Math.exp(-(((Y - 0.48) / 0.2) ** 2)) * smoothstep(w, -0.25, -0.05) * (1 - smoothstep(w, 0.15, 0.3)); for (let q = 0; q < 3; q++) A.comb[i * 3 + q] += A.normal[i * 3 + q] * up; } // на вогнутом подъёме волос приподнят, иначе уходит под кожу
    if (!ear(x, y, z)) grain[i] = Math.max(grain[i], z > -2.9 ? 0.9 * (1 - smoothstep(y, 1, 2.1)) : 0, 0.85 * smoothstep(z, 2.7, 3.3) * smoothstep(y, 2.9, 3.3)); }
  A.grain = grain;
  const eyes = [-1, 1].map((side) => socket(A, ix, side));
  // шерсть делится на длинную и короткую: короткой хватает трети слоёв. Под веками граней нет
  const long = [], short = []; for (let t = 0; t < ix.length; t += 3) { const f = [ix[t], ix[t + 1], ix[t + 2]]; if (!eyes.some((e) => f.every((i) => e.inside(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])))) (f.every((i) => A.furLen[i] < 0.17 && grain[i] > 0.5) ? short : long).push(...f); }
  const size = { ...Object.fromEntries(Object.entries(attr).map(([k, q]) => [k, q[1]])), grain: 1 };
  return { attr: Object.fromEntries(Object.entries(A).map(([k, q]) => [k, [q, size[k]]])), index: new Uint16Array(index), // первые вершины те же, что в исходной сетке: для тени её хватает
     long: new Uint16Array(long), short: new Uint16Array(short), A, ix, eyes };
}

// ---- шерсть морды и лап: длина, направление роста, окрас, мелкое зерно
function dress(A, grain, i, base, m, hidden, v, nn, dir) {
  const P = A.position, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], X = Math.abs(x), k = i * 3; nn.fromArray(A.normal, k);
  let len = A.furLen[i], c = [A.color[k], A.color[k + 1], A.color[k + 2]], g = 0;
  if (y > 2) {
    const d = Math.hypot(x * 0.74, (z - 4.02) * 0.8, (y - 3.76) * 0.92), dn = Math.hypot(x - NOSE[0], (y - NOSE[1]) * 1.25), de = Math.hypot(X - EYE[0], y - EYE[1], z - EYE[2]);
    const dark = Math.max(1 - smoothstep(d, 0.3, 0.86), (1 - smoothstep(de, 0.25, 0.6)) * 0.95), light = rgb('#ead8bd');
    const coat = mix(light, SEAL, dark ** 0.8), pad = gauss(X, y, z, [0.16, 3.6, 4.14], [0.13, 0.1, 0.2]);
    c = mix(c, mix(coat, PAD, pad * 0.7), m); c = mix(c, DEEP, m * 0.6 * (1 - smoothstep(dn, 0.08, 0.15)));
    // объём анфас: светлый гребень от лба к носу, тень от внутреннего угла глаза к щеке, края и низ подушечек темнее
    const ridge = Math.exp(-((X / 0.052) ** 2)) * smoothstep(y, 3.79, 3.86) * (1 - smoothstep(y, 4.05, 4.3)), hollow = Math.exp(-(((X - 0.15 - (3.92 - y) * 0.45) / 0.055) ** 2)) * smoothstep(y, 3.6, 3.7) * (1 - smoothstep(y, 3.9, 4.02));
    const edge = smoothstep(X, 0.2, 0.34) * smoothstep(y, 3.42, 3.52) * (1 - smoothstep(y, 3.68, 3.85)), under = Math.max(gauss(X, y, 0, [0, 3.645, 0], [0.09, 0.022, 1]), gauss(X, y, 0, [0.13, 3.515, 0], [0.13, 0.03, 1]) * 0.8) * smoothstep(z, 3.8, 3.95);
    const bulge = gauss(X, y, 0, [0.1, 3.6, 0], [0.07, 0.05, 1]) * smoothstep(z, 3.9, 4.05), shade = (1 - 0.5 * hollow) * (1 - 0.45 * edge) * (1 - 0.6 * under); c = mix(c, rgb('#75604f'), m * (0.44 * ridge + 0.25 * bulge)).map((q) => q * lerp(1, shade, m));
    nn.x += Math.sign(x) * m * 0.4 * Math.exp(-(((X - 0.085) / 0.045) ** 2)) * smoothstep(y, 3.8, 3.88) * (1 - smoothstep(y, 4, 4.2)); nn.normalize().toArray(A.normal, k);
    g = (1 - smoothstep(d, 0.55, 1)) * m;
    const short = lerp(0.085, 0.42, smoothstep(d, 0.34, 0.95)) * lerp(0.62, 1, smoothstep(dn, 0.1, 0.3));
    len = lerp(len, Math.max(short, d > 0.8 ? len : 0), m);
    // от носа вверх ко лбу и назад к щекам, у глаза в сторону от глаза
    dir.set(x * 1.2, (y - 3.7) * 1.1 + (y > 3.7 ? 0.08 : -0.05), -0.16 - Math.max(0, 4.15 - z) * 0.5).normalize(); v.set(X - EYE[0], y - EYE[1], 0).normalize(); v.x *= x < 0 ? -1 : 1; dir.addScaledVector(v, 0.9 * (1 - smoothstep(de, 0.28, 0.5))).normalize();
    // край губ тёмный, волос короче
    const lip = Math.exp(-(((y - 3.485 + X * X * 0.35) / 0.03) ** 2)) * smoothstep(z, 3.7, 3.85) * (1 - smoothstep(X, 0.2, 0.32)), cleft = Math.exp(-((X / 0.013) ** 2)) * smoothstep(y, 3.47, 3.52) * (1 - smoothstep(y, 3.66, 3.7)) * smoothstep(z, 4, 4.06);
    c = mix(c, rgb('#0b0605'), clamp(lip * 0.75 + cleft * 0.85, 0, 1)); len *= 1 - 0.6 * clamp(lip + cleft, 0, 1);
    if (hidden) { len = 0; c = rgb('#080403'); }
  } else {
    const p = pawAt(z), u = X - p.x, w = z - p.z, low = 1 - smoothstep(y, 0.36, 0.62), toe = smoothstep(w, 0.24, 0.46) * low;
    let dent = 0; for (const t of TOES) dent = Math.max(dent, Math.exp(-(((u - t * (1 + w * 0.12)) / 0.026) ** 2)));
    g = m; len = lerp(len, lerp(lerp(0.09, 0.13, smoothstep(y, 0.3, 0.6)), 0.05, toe), m) * (1 - 0.45 * dent * toe);
    c = mix(c, mix(SEAL, PAD, 0.35 * toe), m); c = mix(c, rgb('#080403'), dent * toe * 0.92);
    { const top = smoothstep(y, 0.3, 0.75); dir.set(u * (x < 0 ? -1 : 1) * 0.8 * (1 - top), lerp(-0.55 + 0.35 * toe, -1, top), lerp(0.7, 0.05, top)).normalize(); }
  }
  dir.addScaledVector(nn, -dir.dot(nn)); const l = dir.length(); dir.divideScalar(Math.max(l, 0.3));
  for (let q = 0; q < 3; q++) { A.comb[k + q] = lerp(A.comb[k + q], dir.getComponent(q), m); A.color[k + q] = c[q]; }
  A.furLen[i] = len; grain[i] = g;
}

// ---- глазница: рельеф морды вокруг глаза, снятый спереди. a растёт к виску, b вверх, оба от центра глаза
const GRID = 41, A0 = -0.25, A1 = 0.35, B0 = -0.3, B1 = 0.31, FIELDS = { normal: 3, comb: 3, color: 3, furLen: 1, grain: 1 }, STRIDE = 12;
const OUTER = [0.215, 0.3, 0.255, 0.27]; // край века: к носу, к виску, вниз, вверх
function socket(A, ix, side) {
  const P = A.position, E = V(side * EYE[0], EYE[1], EYE[2]), turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), side * TURN), grid = new Float32Array(GRID * GRID * STRIDE).fill(0);
  for (let i = 0; i < grid.length; i += STRIDE) grid[i] = -9;
  const ca = (i) => ((side * (P[i * 3] - E.x) - A0) / (A1 - A0)) * (GRID - 1), cb = (i) => ((P[i * 3 + 1] - E.y - B0) / (B1 - B0)) * (GRID - 1);
  for (let t = 0; t < ix.length; t += 3) {
    const f = [ix[t], ix[t + 1], ix[t + 2]]; if (P[f[0] * 3 + 2] < 3.4) continue; const [x0, x1, x2] = f.map(ca), [y0, y1, y2] = f.map(cb), d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(d) < 1e-7) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(y0, y1, y2))); j <= Math.min(GRID - 1, Math.max(y0, y1, y2)); j++) for (let i = Math.max(0, Math.ceil(Math.min(x0, x1, x2))); i <= Math.min(GRID - 1, Math.max(x0, x1, x2)); i++) {
      const u = ((i - x0) * (y2 - y0) - (x2 - x0) * (j - y0)) / d, v = ((x1 - x0) * (j - y0) - (i - x0) * (y1 - y0)) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const w = [1 - u - v, u, v], z = w.reduce((s, q, c) => s + q * P[f[c] * 3 + 2], 0), o = (j * GRID + i) * STRIDE; if (z <= grid[o]) continue;
      grid[o] = z; let n = o + 1; for (const k in FIELDS) for (let c = 0; c < FIELDS[k]; c++) grid[n++] = w.reduce((s, q, e) => s + q * A[k][f[e] * FIELDS[k] + c], 0);
    }
  }
  const at = (a, b, out) => {
    const x = clamp((a - A0) / (A1 - A0), 0, 0.9999) * (GRID - 1), y = clamp((b - B0) / (B1 - B0), 0, 0.9999) * (GRID - 1), i = x | 0, j = y | 0, fx = x - i, fy = y - j, o = (j * GRID + i) * STRIDE;
    for (let c = 0; c < STRIDE; c++) out[c] = (grid[o + c] * (1 - fx) + grid[o + STRIDE + c] * fx) * (1 - fy) + (grid[o + GRID * STRIDE + c] * (1 - fx) + grid[o + (GRID + 1) * STRIDE + c] * fx) * fy;
    return out;
  };
  const tmp = new Float32Array(STRIDE), inside = (x, y, z) => { const a = side * (x - E.x), b = y - E.y; return Math.hypot(a / OUTER[a < 0 ? 0 : 1], b / OUTER[b < 0 ? 2 : 3]) < 0.9 && Math.abs(z - at(a, b, tmp)[0]) < 0.08; };
  const ray = (u, v, out) => out.set(side * Math.sin(u) * Math.cos(v), Math.sin(v), Math.cos(u) * Math.cos(v)).applyQuaternion(turn);
  return { side, E, ray, at, inside };
}

// ---- веки: кожа натянута на глазное яблоко и плавно переходит в морду
const LN = 64, ROWS = [0, 0.03, 0.08, 0.18, 0.3, 0.42, 0.55, 0.7, 0.85, 1], RIM = 7;
export const top = (o) => lerp(-0.37, 0.74, Math.max(o, 0)), bottom = (o) => lerp(-0.39, -0.52, smoothstep(o, 0, 0.5));
function slit(f, open, out) { // край века: миндалина, внутренний угол вытянут вниз к носу
  const c = Math.cos(f), s = Math.sin(f), inner = smoothstep(-c, 0.72, 1), calm = smoothstep(open, 0.25, 0.75);
  out[0] = c * (c < 0 ? 0.72 : 0.84) - inner * 0.12; out[1] = (s > 0 ? top(open) : -bottom(open)) * Math.sign(s) * Math.abs(s) ** (s > 0 ? lerp(1.15, 0.9, calm) : 1.1) + lerp(-0.02, 0.04, calm) * c - inner * lerp(0.035, 0.08, calm); // при прищуре внешний угол опускается, взгляд не злой
  const mid = lerp(-0.24, 0, smoothstep(open, 0, 0.6)); out[1] += mid * (1 - Math.abs(s)); return out;
}
const quads = (rows, cols, wrap, flip) => { const ix = []; for (let j = 0; j < (wrap ? rows : rows - 1); j++) for (let i = 0; i < cols; i++) { const a = j * cols + i, b = j * cols + ((i + 1) % cols), c = ((j + 1) % rows) * cols + i, d = ((j + 1) % rows) * cols + ((i + 1) % cols); if (flip) ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d); } return ix; };

export const shortShells = (shells) => Math.max(8, Math.round(shells * 0.42));
export function makeLids({ look, head, hp, furMat, shells, eyeMat }) {
  const count = ROWS.length * LN, rimM = new THREE.MeshPhysicalMaterial({ color: '#080404', roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.25 });
  const steps = shortShells(shells), shell = Float32Array.from({ length: steps }, (_, i) => i / (steps - 1));
  const lids = look.eyes.map((eye) => {
    const { side } = eye, g = new THREE.Group(); g.position.copy(eye.E).sub(hp); g.rotation.y = side * TURN; head.add(g);
    const cap = new THREE.SphereGeometry(EYE_R, 48, 28, 0, 2 * Math.PI, 0, 1.5); cap.rotateX(Math.PI / 2);
    const ball = new THREE.Mesh(cap, eyeMat); g.add(ball);
    const lg = new THREE.InstancedBufferGeometry(), arr = {}; lg.instanceCount = steps; lg.setAttribute('shell', new THREE.InstancedBufferAttribute(shell, 1)); lg.setAttribute('soft', new THREE.InstancedBufferAttribute(shell, 1));
    for (const [k, s] of Object.entries({ position: 3, root: 3, ...FIELDS })) { arr[k] = new Float32Array(count * s); lg.setAttribute(k, new THREE.BufferAttribute(arr[k], s)); }
    lg.setIndex(quads(ROWS.length, LN, false, side < 0)); const lid = new THREE.Mesh(lg, furMat); lid.position.copy(hp).negate(); lid.receiveShadow = true;
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LN * RIM * 3), 3)); rg.setIndex(quads(LN, RIM, true, side < 0)); const rim = new THREE.Mesh(rg, rimM); rim.position.copy(lid.position);
    head.add(lid, rim); for (const o of [ball, lid, rim]) o.frustumCulled = false;
    return { side, ball, lid, lg, rg, eye, arr };
  });
  const uv = [0, 0], S = new Float32Array(STRIDE), d = V(), nn = V(), surf = V(), t1 = V();
  function shape(l, open, root) {
    const { eye, arr } = l, P = root ? arr.root : arr.position;
    for (let i = 0; i < LN; i++) {
      const f = (2 * Math.PI * i) / LN, c = Math.cos(f), s = Math.sin(f); slit(f, open, uv); eye.ray(uv[0], uv[1], d).multiplyScalar(EYE_R * 1.035);
      const a0 = d.x * eye.side, b0 = d.y, z0 = d.z, a1 = c * OUTER[c < 0 ? 0 : 1], b1 = s * OUTER[s < 0 ? 2 : 3];
      for (let j = 0; j < ROWS.length; j++) {
        const t = ROWS[j], a = lerp(a0, a1, t), b = lerp(b0, b1, t), k = (j * LN + i) * 3; eye.at(a, b, S);
        const skin = EYE_R * (1.035 + 0.065 * smoothstep(t, 0, 0.25)), ballZ = Math.sqrt(Math.max(skin * skin - a * a - b * b, 0)), faceZ = S[0] - eye.E.z, h = 0.05 * (1 - smoothstep(t, 0.6, 1)), m = (ballZ + faceZ + Math.sqrt((ballZ - faceZ) ** 2 + h * h)) / 2;
        // у самой кромки кожа лежит на глазе, дальше выходит на поверхность морды
        P[k] = eye.E.x + a * eye.side; P[k + 1] = eye.E.y + b; P[k + 2] = eye.E.z + lerp(lerp(z0, m, smoothstep(t, 0, 0.22)), faceZ + 0.002, smoothstep(t, 0.55, 0.95));
        if (root) continue;
        const near = 1 - smoothstep(t, 0.03, 0.3); nn.set(S[1], S[2], S[3]).toArray(arr.normal, k); // пока нормаль морды, ниже смешаем с нормалью века
        t1.set(c * eye.side, s, 0); for (let q = 0; q < 3; q++) { arr.comb[k + q] = lerp(S[4 + q], t1.getComponent(q) * 0.55, near * 0.8); arr.color[k + q] = lerp(S[7 + q], DEEP[q], near * 0.9); }
        arr.furLen[k / 3] = lerp(S[10], 0.06, 1 - smoothstep(t, 0.1, 0.5)) * smoothstep(t, 0, 0.06); arr.grain[k / 3] = lerp(1, S[11], smoothstep(t, 0.5, 1));
      }
    }
    if (root) return;
    const face = arr.normal.slice(); l.lg.computeVertexNormals();
    for (let j = 0; j < ROWS.length; j++) for (let i = 0; i < LN; i++) { const k = (j * LN + i) * 3; nn.fromArray(arr.normal, k).lerp(surf.fromArray(face, k), smoothstep(ROWS[j], 0.5, 0.95)).normalize().toArray(arr.normal, k); }
    // влажная кромка: тонкий валик по краю
    const R = l.rg.attributes.position.array;
    for (let i = 0; i < LN; i++) {
      const c = i * 3, a = ((i + LN - 1) % LN) * 3, b = ((i + 1) % LN) * 3; surf.set(P[c], P[c + 1], P[c + 2]); d.copy(surf).sub(eye.E).normalize(); t1.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]).normalize(); nn.crossVectors(d, t1);
      const w = 0.0054 + 0.0035 * smoothstep(-Math.cos((2 * Math.PI * i) / LN), 0.6, 1); for (let q = 0; q < RIM; q++) { const z = (q / RIM) * 2 * Math.PI, e = Math.cos(z) * w * 0.8, h = Math.sin(z) * w; for (let x = 0; x < 3; x++) R[(i * RIM + q) * 3 + x] = surf.getComponent(x) + d.getComponent(x) * e + nn.getComponent(x) * h; }
    }
    l.rg.computeVertexNormals(); for (const g of [l.lg, l.rg]) for (const k in g.attributes) if (k !== 'shell' && k !== 'soft' && k !== 'root') g.attributes[k].needsUpdate = true;
  }
  lids.forEach((l) => shape(l, 0.5, true));
  return { lids, shape: (open) => { for (const l of lids) shape(l, open); } };
}

// ---- точка на поверхности морды спереди
function front(look, x, y) {
  const { A: { position: P, normal: N }, ix } = look; let z = -9, n = null;
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3; if (P[a + 2] < 3.6 || Math.abs(P[a] - x) > 0.12 || Math.abs(P[a + 1] - y) > 0.12) continue;
    const d = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1]); if (Math.abs(d) < 1e-10) continue;
    const u = ((x - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (y - P[a + 1])) / d, v = ((P[b] - P[a]) * (y - P[a + 1]) - (x - P[a]) * (P[b + 1] - P[a + 1])) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) continue;
    const q = P[a + 2] + u * (P[b + 2] - P[a + 2]) + v * (P[c + 2] - P[a + 2]); if (q > z) { z = q; n = V(N[a], N[a + 1], N[a + 2]); }
  }
  return n && { p: V(x, y, z), n };
}

// ---- мочка носа: перевёрнутый треугольник, ноздри-запятые, желобок вниз
function makeNose(look) {
  const W = 57, H = 45, pos = new Float32Array(W * H * 3), col = new Float32Array(W * H * 3), skin = rgb('#3b2622'), rose = rgb('#4e3330'), hole = rgb('#050202');
  const zs = []; for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) zs.push(front(look, NOSE[0] + (i / 4 - 1) * 0.12, NOSE[1] + 0.085 - (j / 8) * 0.17)?.p.z + 0.027 || 4.1);
  const depth = (a, b) => { const x = clamp((a + 1) * 4, 0, 7.999), y = clamp(b * 8, 0, 7.999), i = x | 0, j = y | 0, u = x - i, v = y - j; return lerp(lerp(zs[j * 9 + i], zs[j * 9 + i + 1], u), lerp(zs[j * 9 + 9 + i], zs[j * 9 + 10 + i], u), v); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = (i / (W - 1)) * 2 - 1, b = j / (H - 1), k = (j * W + i) * 3, half = 0.107 * Math.sin(Math.PI * clamp(0.27 + b * 0.75, 0, 1)) ** 0.8 * (b < 0.12 ? 0.86 + 0.14 * Math.sqrt(b / 0.12) : 1) + 0.006, x = a * half, y = 0.072 - b * 0.142 + 0.012 * (1 - a * a) * (1 - b) - 0.01 * Math.abs(a) * b, X = Math.abs(x);
    const edge = Math.min(1 - Math.abs(a), b * 1.4, (1 - b) * 1.6), dome = Math.sqrt(clamp(edge / 0.42, 0, 1) * (2 - clamp(edge / 0.42, 0, 1)));
    // ноздря: круглая ямка и хвостик к щеке
    const n1 = Math.exp(-(((X - 0.044) / 0.015) ** 2) - ((y + 0.012) / 0.014) ** 2), tail = Math.exp(-((((y + 0.012) - (X - 0.05) * 0.45) / 0.0075) ** 2)) * smoothstep(X, 0.042, 0.052) * (1 - smoothstep(X, 0.082, 0.1)), dent = clamp(n1 * 1.2 + tail * 0.9, 0, 1);
    const wing = Math.exp(-(((X - 0.07) / 0.02) ** 2) - ((y - 0.012) / 0.02) ** 2), groove = Math.exp(-((X / 0.0055) ** 2)) * (1 - smoothstep(y, -0.012, 0.022)), pebble = (Math.sin(x * 900 + Math.sin(y * 700) * 2) * Math.sin(y * 950 + Math.sin(x * 640) * 2)) * 0.0011 * dome;
    pos[k] = NOSE[0] + x; pos[k + 1] = NOSE[1] + y; pos[k + 2] = depth(x / 0.12, (0.085 - y) / 0.17) - 0.002 - 0.045 * (1 - smoothstep(b, 0, 0.22)) + dome * 0.05 + wing * 0.01 - dent * 0.036 - groove * 0.012 + pebble;
    const c = mix(mix(mix(DEEP, skin, dome), rose, 0.35 * dome * smoothstep(y, -0.03, 0.05)), hole, clamp(dent * 1.25 + groove * 0.7, 0, 1)); col.set(c, k);
  }
  const ix = []; for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; ix.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, clearcoat: 0.22, clearcoatRoughness: 0.5 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
    float open = smoothstep(.004, .022, vColor.r); material.clearcoat *= open; material.specularColor *= open; // в ноздрях блика нет`); };
  return new THREE.Mesh(g, m);
}

// ---- усы: ряды на подушечках, основание утоплено в шерсть
function makeWhiskers(look) {
  const out = [], root = rgb('#2a1d17'), tip = rgb('#efe8dc'); let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const hair = (a, u, l, r, sag) => { const c = new THREE.CatmullRomCurve3([0, 0.33, 0.66, 1].map((t) => a.clone().addScaledVector(u, l * t).add(V(0, -sag * t * t * l, -0.14 * t * t * l)))), g = new THREE.TubeGeometry(c, 12, r, 5), p = g.attributes.position, q = V(), col = []; for (let k = 0; k <= 12; k++) { const o = c.getPointAt(k / 12); for (let e = 0; e <= 5; e++) { const n = k * 6 + e; q.fromBufferAttribute(p, n).sub(o).multiplyScalar((1 - 0.88 * (k / 12)) * [0.45, 0.7, 0.9][k] || 1 - 0.88 * (k / 12)).add(o); const w = smoothstep(k / 12, 0.03, 0.3); col.push(...mix(root, tip, w)); p.setXYZ(n, q.x, q.y, q.z); } } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); out.push(g); };
  for (const s of [-1, 1]) {
    for (let row = 0; row < 4; row++) for (let i = 0; i < (row === 0 || row === 3 ? 3 : 4); i++) {
      const x = 0.195 + i * 0.036 + (row % 2) * 0.016 + rnd() * 0.006, y = 3.655 - row * 0.034 - i * 0.004, h = front(look, s * x, y); if (!h) continue;
      const l = (0.42 + 0.17 * i + 0.2 * rnd()) * (row === 3 ? 0.8 : 1), u = V(s * (0.95 + 0.1 * i), 0.24 - row * 0.17 + (rnd() - 0.5) * 0.14, 0.12 - i * 0.16 - rnd() * 0.12).normalize(); hair(h.p.addScaledVector(h.n, -0.02), u, l, 0.0038, 0.2);
    }
    for (let i = 0; i < 3; i++) { const h = front(look, s * (0.25 + i * 0.035), 4.225 + i * 0.012); if (h) hair(h.p.addScaledVector(h.n, -0.005), V(s * (0.25 + i * 0.22), 0.9, 0.35).normalize(), 0.3 + rnd() * 0.12, 0.0026, 0.35); } // брови
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }); return new THREE.Mesh(mergeGeometries(out), m);
}

export function makeMuzzle({ look, head, hp }) {
  const g = new THREE.Group(); g.position.copy(hp).negate(); head.add(g); g.add(makeNose(look), makeWhiskers(look)); g.traverse((o) => { o.frustumCulled = false; }); return g;
}
