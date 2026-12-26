// Мягкие вещи для верёвки: ткань со складками вместо плоских вырезок.
import { T, pi, mat, felt, oak, brass, ivory, group, mesh, box, ball, disk, cord, sew, word } from './common.js';
import { seeded } from '../game/hero.js';
import { breath } from '../game/breath.js';

const cream = felt('#fff5d8'), navy = felt('#172946'), red = felt('#db462f');
const rope = mat('#dec395');

// Точка [x, y, 1] — угол, остальные точки соединяет плавная кривая.
function outline(points) {
  const first = points.findIndex(a => a[2]);
  const run = (list, loop) => list.length < 3 && !loop ? [list[0]] : new T.CatmullRomCurve3(
    list.map(([x, y]) => new T.Vector3(x, y, 0)), loop, 'centripetal')
    .getPoints(list.length * 9).slice(0, -1).map(a => [a.x, a.y]);
  if (first < 0) return run(points, true);
  const turn = [...points.slice(first), ...points.slice(0, first + 1)], out = [];
  let from = 0;
  for (let i = 1; i < turn.length; i++) if (turn[i][2]) {
    out.push(...run(turn.slice(from, i + 1), false));
    from = i;
  }
  return out.map(([x, y]) => [x, y]);
}
const mirror = points => points.map(([x, y, c]) => [-x, y, c]).reverse();
const both = half => [...half, ...mirror(half)];

/** Готовит контур к быстрому поиску: отрезки в типизированных массивах, BVH и полосы для проверки внутри. */
function nearBuild(loop) {
  const n = loop.length, ax = new Float64Array(n), ay = new Float64Array(n), bx = new Float64Array(n), by = new Float64Array(n), dx = new Float64Array(n), dy = new Float64Array(n), den = new Float64Array(n);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = loop[j], b = loop[i];
    ax[i] = a[0]; ay[i] = a[1]; bx[i] = b[0]; by[i] = b[1]; dx[i] = bx[i] - ax[i]; dy[i] = by[i] - ay[i];
    const d = dx[i] * dx[i] + dy[i] * dy[i]; den[i] = d || 1;
    if (ax[i] < x0) x0 = ax[i]; if (bx[i] < x0) x0 = bx[i]; if (ax[i] > x1) x1 = ax[i]; if (bx[i] > x1) x1 = bx[i];
    if (ay[i] < y0) y0 = ay[i]; if (by[i] < y0) y0 = by[i]; if (ay[i] > y1) y1 = ay[i]; if (by[i] > y1) y1 = by[i];
  }
  const S = y1 > y0 ? Math.max(4, Math.min(128, Math.ceil((y1 - y0) / 0.02))) : 0, sh = S ? (y1 - y0) / S : 0, slabs = [];
  for (let s = 0; s < S; s++) slabs.push([]);
  for (let i = 0; i < n; i++) {
    const a = ay[i], b = by[i]; if (a === b) continue;
    const lo = a < b ? a : b, hi = a < b ? b : a;
    let s0 = Math.floor((lo - y0) / sh), s1 = Math.floor((hi - y0) / sh);
    if (s0 < 0) s0 = 0; if (s1 >= S) s1 = S - 1;
    for (let s = s0; s <= s1; s++) slabs[s].push(i);
  }
  const nodes = [], build = (lo, hi) => {
    let nx0 = Infinity, nx1 = -Infinity, ny0 = Infinity, ny1 = -Infinity;
    for (let i = lo; i < hi; i++) {
      if (ax[i] < nx0) nx0 = ax[i]; if (bx[i] < nx0) nx0 = bx[i]; if (ax[i] > nx1) nx1 = ax[i]; if (bx[i] > nx1) nx1 = bx[i];
      if (ay[i] < ny0) ny0 = ay[i]; if (by[i] < ny0) ny0 = by[i]; if (ay[i] > ny1) ny1 = ay[i]; if (by[i] > ny1) ny1 = by[i];
    }
    const id = nodes.length; nodes.push({ nx0, nx1, ny0, ny1, lo, hi, l: -1, r: -1 });
    if (hi - lo > 8) { const mid = (lo + hi) >> 1; nodes[id].l = build(lo, mid); nodes[id].r = build(mid, hi); }
    return id;
  };
  const root = n ? build(0, n) : -1, m = nodes.length;
  const nx0 = new Float64Array(m), nx1 = new Float64Array(m), ny0 = new Float64Array(m), ny1 = new Float64Array(m), lft = new Int32Array(m), rgt = new Int32Array(m), lo = new Int32Array(m), hi = new Int32Array(m);
  for (let k = 0; k < m; k++) { const o = nodes[k]; nx0[k] = o.nx0; nx1[k] = o.nx1; ny0[k] = o.ny0; ny1[k] = o.ny1; lft[k] = o.l; rgt[k] = o.r; lo[k] = o.lo; hi[k] = o.hi; }
  return { ax, ay, bx, by, dx, dy, den, S, sh, y0, slabs, root, nx0, nx1, ny0, ny1, lft, rgt, lo, hi, stack: new Int32Array(128), last: -1, out: [0, 0, 0] };
}
// Ближайшая точка контура и расстояние до него: внутри плюс, снаружи минус.
function nearest(S, x, y) {
  const { ax, ay, dx, dy, den, by, slabs, sh, y0, S: ns } = S; let inside = false;
  if (ns) {
    const k = Math.floor((y - y0) / sh);
    if (k >= 0 && k < ns) { const list = slabs[k]; for (let t = 0; t < list.length; t++) { const i = list[t], a = ay[i]; if ((a > y) !== (by[i] > y) && x < dx[i] * (y - a) / dy[i] + ax[i]) inside = !inside; } }
  }
  let best = Infinity, bidx = Infinity, px = x, py = y;
  if (S.last >= 0) {
    const i = S.last, t = Math.min(1, Math.max(0, ((x - ax[i]) * dx[i] + (y - ay[i]) * dy[i]) / den[i]));
    px = ax[i] + dx[i] * t; py = ay[i] + dy[i] * t; best = (x - px) ** 2 + (y - py) ** 2; bidx = i;
  }
  const { nx0, nx1, ny0, ny1, lft, rgt, lo, hi, stack, root } = S;
  if (root >= 0) {
    let sp = 1; stack[0] = root;
    while (sp) {
      const k = stack[--sp];
      const ex = x < nx0[k] ? nx0[k] - x : x > nx1[k] ? x - nx1[k] : 0, ey = y < ny0[k] ? ny0[k] - y : y > ny1[k] ? y - ny1[k] : 0;
      if (ex * ex + ey * ey > best * (1 + 1e-12) + 1e-15) continue;
      if (lft[k] < 0) {
        for (let i = lo[k]; i < hi[k]; i++) {
          const t = Math.min(1, Math.max(0, ((x - ax[i]) * dx[i] + (y - ay[i]) * dy[i]) / den[i]));
          const qx = ax[i] + dx[i] * t, qy = ay[i] + dy[i] * t, d = (x - qx) ** 2 + (y - qy) ** 2;
          if (d < best || (d === best && i < bidx)) { best = d; bidx = i; px = qx; py = qy; }
        }
      } else {
        const l = lft[k], r = rgt[k];
        const lx = x < nx0[l] ? nx0[l] - x : x > nx1[l] ? x - nx1[l] : 0, ly = y < ny0[l] ? ny0[l] - y : y > ny1[l] ? y - ny1[l] : 0;
        const rx = x < nx0[r] ? nx0[r] - x : x > nx1[r] ? x - nx1[r] : 0, ry = y < ny0[r] ? ny0[r] - y : y > ny1[r] ? y - ny1[r] : 0;
        if (lx * lx + ly * ly < rx * rx + ry * ry) { stack[sp++] = r; stack[sp++] = l; } else { stack[sp++] = l; stack[sp++] = r; }
      }
    }
  }
  if (bidx < Infinity) S.last = bidx;
  const out = S.out;
  out[0] = Math.sqrt(best) * (inside ? 1 : -1); out[1] = px; out[2] = py; return out;
}
/** Быстрые нормали для индексированной геометрии: те же числа, что у computeVertexNormals, без объектов на вершину. */
function fastNormals(geo) {
  const pos = geo.attributes.position.array, idx = geo.index.array, count = geo.attributes.position.count, nor = new Float32Array(count * 3);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const cbx = pos[c] - pos[b], cby = pos[c + 1] - pos[b + 1], cbz = pos[c + 2] - pos[b + 2], abx = pos[a] - pos[b], aby = pos[a + 1] - pos[b + 1], abz = pos[a + 2] - pos[b + 2];
    const nx = cby * abz - cbz * aby, ny = cbz * abx - cbx * abz, nz = cbx * aby - cby * abx;
    nor[a] = nor[a] + nx; nor[a + 1] = nor[a + 1] + ny; nor[a + 2] = nor[a + 2] + nz;
    nor[b] = nor[b] + nx; nor[b + 1] = nor[b + 1] + ny; nor[b + 2] = nor[b + 2] + nz;
    nor[c] = nor[c] + nx; nor[c + 1] = nor[c + 1] + ny; nor[c + 2] = nor[c + 2] + nz;
  }
  for (let i = 0; i < count; i++) {
    const k = i * 3, x = nor[k], y = nor[k + 1], z = nor[k + 2], inv = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    nor[k] = x * inv; nor[k + 1] = y * inv; nor[k + 2] = z * inv;
  }
  geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
  return geo;
}

/** Кусок ткани. over — ткань, поверх которой он нашит: повторяет её складки и край. */
function cloth(parent, m, points, { puff = 0.07, r = 0.11, fold = () => 0, step = 0.032, z = 0, over } = {}) {
  const loop = outline(points), S = nearBuild(loop);
  const near = (x, y) => {
    const own = nearest(S, x, y);
    if (!over) return own;
    const base = over.near(x, y);
    return base[0] < own[0] ? base : own;
  };
  const round = (d) => Math.sqrt(1 - (1 - Math.min(1, Math.max(0, d) / r)) ** 2);
  const under = over ? (x, y) => over.surf(x, y) + fold(x, y) : fold;
  const surf = (x, y) => under(x, y) + puff * round(near(x, y)[0]) + z;
  const xs = loop.map((a) => a[0]), ys = loop.map((a) => a[1]);
  const left = Math.min(...xs) - step, low = Math.min(...ys) - step;
  const cols = Math.ceil((Math.max(...xs) + step - left) / step) + 1, rows = Math.ceil((Math.max(...ys) + step - low) / step) + 1, total = rows * cols;
  const gD = new Float64Array(total), gX = new Float64Array(total), gY = new Float64Array(total);
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) { const q = near(left + i * step, low + j * step); gD[k] = q[0]; gX[k] = q[1]; gY[k] = q[2]; }
  const pos = new Float32Array(total * 6), uv = new Float32Array(total * 4), index = new Uint32Array((rows - 1) * (cols - 1) * 12), front = new Int32Array(total).fill(-1), back = new Int32Array(total).fill(-1);
  let nv = 0, ni = 0;
  const vertex = (n) => {
    if (front[n] !== -1) return;
    const d = gD[n], qx = gX[n], qy = gY[n], x = d > 0 ? left + n % cols * step : qx, y = d > 0 ? low + Math.floor(n / cols) * step : qy;
    const h = under(x, y) + z, up = d > 0 ? puff * Math.sqrt(1 - (1 - Math.min(1, Math.max(0, d) / r)) ** 2) : 0;
    let k = nv * 3, q = nv * 2, hh = h + up;
    pos[k] = x; pos[k + 1] = y; pos[k + 2] = hh; uv[q] = x * 0.6; uv[q + 1] = y * 0.6; front[n] = nv++;
    if (d > 0) { k = nv * 3; q = nv * 2; hh = h - up * (over ? 0 : 1); pos[k] = x; pos[k + 1] = y; pos[k + 2] = hh; uv[q] = x * 0.6; uv[q + 1] = y * 0.6; back[n] = nv++; } else back[n] = front[n];
  };
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    if (gD[a] > 0 || gD[b] > 0 || gD[d] > 0) {
      vertex(a); vertex(b); vertex(d);
      index[ni++] = front[a]; index[ni++] = front[b]; index[ni++] = front[d]; index[ni++] = back[d]; index[ni++] = back[b]; index[ni++] = back[a];
    }
    if (gD[a] > 0 || gD[d] > 0 || gD[c] > 0) {
      vertex(a); vertex(d); vertex(c);
      index[ni++] = front[a]; index[ni++] = front[d]; index[ni++] = front[c]; index[ni++] = back[c]; index[ni++] = back[d]; index[ni++] = back[a];
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos.subarray(0, nv * 3), 3));
  geo.setAttribute('uv', new T.BufferAttribute(uv.subarray(0, nv * 2), 2));
  geo.setIndex(new T.BufferAttribute(index.subarray(0, ni), 1));
  fastNormals(geo);
  return { near, surf, mesh: mesh(parent, geo, m) };
}
const onto = (piece, points, lift = 0.008) => points.map(([x, y]) => [x, y, piece.surf(x, y) + lift]);
function curve(points, n = 24) {
  return new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(x, y, 0))).getPoints(n).map(a => [a.x, a.y]);
}
const seam = (g, piece, points, m = ivory, r = 0.0105) => sew(g, m, onto(piece, curve(points)), r, 0.085);
// Надписи используют UV самой ткани. При изгибе ни один край буквы не отрывается от складки.
const finishes = { print: 1, thread: 2, knit: 3, leather: 4, rubber: 5 };
const labelVertex = `
  attribute float aFinish;
  varying float vLabelFinish;
  varying vec2 vLabelP;
  varying vec3 vLabelT, vLabelB;
`;
const labelFragment = `
  uniform sampler2D uLabel;
  uniform vec4 uLabelBounds;
  uniform vec3 uInk;
  varying float vLabelFinish;
  varying vec2 vLabelP;
  varying vec3 vLabelT, vLabelB;

  // Пара петельных ножек на каждую ячейку, с общей фазой по обе стороны границы буквы.
  float knitLight(vec2 p) {
    vec2 cell = p / vec2(0.018, 0.021);
    vec2 q = fract(cell) - 0.5;
    float leg = abs(q.x) - (0.25 + 0.34 * q.y);
    float yarn = exp(-leg * leg * 100.0);
    float rim = exp(-pow(abs(leg + 0.08) * 12.0, 2.0));
    float light = 0.76 + 0.42 * yarn + 0.18 * rim;
    return mix(light, 1.0, smoothstep(0.22, 0.75, length(fwidth(cell))));
  }
`;
const labelColor = `
  vec2 labelUv = (vLabelP - uLabelBounds.xy) * uLabelBounds.zw;
  vec4 labelPixel = vec4(0.0);
  float cover = 0.0;
  float finish = floor(vLabelFinish + 0.5);
  bool onCloth = finish > 0.5 && gl_FrontFacing;
  if (onCloth) {
    labelPixel = texture2D(uLabel, labelUv);
    // вне прямоугольника надписи край текстуры растягивался бы по всей вещи (полосы издали)
    if (any(lessThan(labelUv, vec2(0.0))) || any(greaterThan(labelUv, vec2(1.0)))) labelPixel = vec4(0.0);
    // издали мип-уровни усредняют прозрачность и буквы бледнеют: край остаётся резким на любом расстоянии
    float edge = 0.7 * fwidth(labelPixel.a) + 0.04;
    cover = smoothstep(0.45 - edge, 0.45 + edge, labelPixel.a);
    vec3 ink = uInk;
    if (finish < 1.5 || finish == 3.0) {
      // Сохраняем карту волокон, включая её перепады яркости.
      #ifdef USE_MAP
        ink *= mix(vec3(1.0), sampledDiffuseColor.rgb, 0.85);
      #endif
    }
    if (finish == 4.0) {
      ink = mix(vec3(0.52, 0.235, 0.087), uInk, labelPixel.r);
    }
    float shade = labelPixel.b * 1.2;
    diffuseColor.rgb = mix(diffuseColor.rgb, ink * shade * shade, cover);
    if (finish == 3.0) diffuseColor.rgb *= knitLight(vLabelP);
    if (finish == 2.0 || finish >= 4.0) {
      diffuseColor.rgb *= 1.0 - 0.22 * labelPixel.r * (1.0 - cover);
    }
  }
`;
const labelNormal = `
  if (cover > 0.0 && (finish == 2.0 || finish >= 4.0)) {
    vec2 px = 1.5 / vec2(textureSize(uLabel, 0));
    vec2 dx = vec2(px.x, 0.0), dy = vec2(0.0, px.y);
    vec2 slope = vec2(
      texture2D(uLabel, labelUv - dx).g - texture2D(uLabel, labelUv + dx).g,
      texture2D(uLabel, labelUv - dy).g - texture2D(uLabel, labelUv + dy).g
    );
    float relief = finish == 2.0 ? 0.65 : 1.4;
    vec3 raised = normalize(nonPerturbedNormal + relief * (vLabelT * slope.x + vLabelB * slope.y));
    normal = normalize(mix(normal, raised, cover));
  }
`;

export function applyLabel(shader, label) {
  shader.uniforms.uLabel = { value: label.texture };
  shader.uniforms.uLabelBounds = { value: label.bounds };
  shader.uniforms.uInk = { value: label.color };
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + labelVertex)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLabelFinish = aFinish;
      vLabelP = uv / 0.6;
      vLabelT = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
      vLabelB = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
    `);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + labelFragment)
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + labelColor)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      if (finish == 2.0) roughnessFactor = mix(roughnessFactor, 0.74, cover);
      if (finish == 4.0) roughnessFactor = mix(roughnessFactor, 0.81, cover);
      if (finish == 5.0) roughnessFactor = mix(roughnessFactor, 0.42, cover);
    `)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + labelNormal);
}

// Два прохода распространяют координаты ближайшей точки фона внутрь силуэта.
// Тяжёлые циклы проверяют breath(): при конечном бюджете метка уступает кадр.
async function glyphDistance(mask, w, h) {
  const d = new Float32Array(w * h), nearest = new Int32Array(d.length);
  for (let i = 0; i < d.length; i++) {
    nearest[i] = i;
    if (mask[i * 4 + 3] >= 128) d[i] = Infinity;
    if ((i & 8191) === 8191) { const wait = breath(); if (wait) await wait; }
  }
  for (const step of [1, -1]) {
    const offsets = [-step, -step * w, -step * (w - 1), -step * (w + 1)];
    for (let i = step > 0 ? 0 : d.length - 1; i >= 0 && i < d.length; i += step) {
      if ((i & 8191) === 8191) { const wait = breath(); if (wait) await wait; }
      if (!d[i]) continue;
      for (const offset of offsets) {
        const j = nearest[i + offset];
        const dx = i % w - j % w, dy = Math.floor(i / w) - Math.floor(j / w);
        const q = dx * dx + dy * dy;
        if (q < d[i]) { d[i] = q; nearest[i] = j; }
      }
    }
  }
  for (let i = 0; i < d.length; i++) {
    d[i] = Math.sqrt(d[i]);
    if ((i & 8191) === 8191) { const wait = breath(); if (wait) await wait; }
  }
  return d;
}

// Усредняем удвоенный угол градиента. Нити с противоположных сторон штриха
// тогда продолжают друг друга, даже там, где сам градиент меняет знак.
async function stitchAxes(d, w, h) {
  const a = new Float32Array(d.length), b = new Float32Array(d.length);
  for (let i = w; i < d.length - w; i++) {
    const dx = d[i + 1] - d[i - 1], dy = d[i + w] - d[i - w];
    a[i] = dx * dx - dy * dy;
    b[i] = 2 * dx * dy;
    if ((i & 8191) === 8191) { const wait = breath(); if (wait) await wait; }
  }
  const tmp = new Float32Array(d.length);
  for (const axis of [a, b]) {
    for (let pass = 0; pass < 2; pass++) {
      for (const step of [1, w]) {
        let sum = 0;
        for (let i = 0; i < axis.length; i++) {
          sum += (axis[i + 8 * step] || 0) - (axis[i - 9 * step] || 0);
          tmp[i] = sum / 17;
          if ((i & 8191) === 8191) { const wait = breath(); if (wait) await wait; }
        }
        axis.set(tmp);
      }
    }
  }
  for (let i = 0; i < d.length; i++) {
    const length = Math.hypot(a[i], b[i]) || 1;
    a[i] /= length;
    b[i] /= length;
    if ((i & 8191) === 8191) { const wait = breath(); if (wait) await wait; }
  }
  return [a, b];
}

// Стежок идёт вдоль нормали к штриху. Сначала прокладываем нити из центра,
// затем добавляем недостающие у внешнего края изгиба.
async function satinThreads(d, a, b, w, pitch) {
  const dist = new Float32Array(d.length).fill(Infinity);
  const light = new Float32Array(d.length).fill(1);
  const owner = new Int32Array(d.length);
  const rows = [];
  for (let i = 0; i < d.length; i++) {
    if (d[i]) (rows[Math.floor(d[i])] ??= []).push(i);
    if ((i & 8191) === 8191) { const wait = breath(); if (wait) await wait; }
  }
  const random = seeded(47), radius = Math.ceil(pitch);
  let seen = 0, ticks = 0;
  for (let level = rows.length - 1; level > 0; level--) {
    for (const seed of rows[level] ?? []) {
      if ((++seen & 4095) === 0) { const wait = breath(); if (wait) await wait; }
      if (dist[seed] < (pitch - 0.5) ** 2) continue;
      const brightness = 0.96 + 0.08 * random();
      for (const sign of [-1, 1]) {
        let x = seed % w, y = Math.floor(seed / w), dx = sign, dy = 0;
        for (let step = 0; step < 160; step++) {
          const ix = Math.round(x), iy = Math.round(y), i = iy * w + ix;
          if (!d[i] || (step > 2 && owner[i] !== seed && dist[i] < (pitch * 0.48) ** 2)) break;
          const angle = 0.5 * Math.atan2(b[i], a[i]);
          const u = Math.cos(angle), v = Math.sin(angle);
          const direction = u * dx + v * dy < 0 ? -1 : 1;
          dx = u * direction;
          dy = v * direction;
          for (let j = -radius; j <= radius; j++) {
            for (let k = -radius; k <= radius; k++) {
              const p = i + k + j * w;
              const q = (ix + k - x) ** 2 + (iy + j - y) ** 2;
              if (q < dist[p] && q <= radius * radius) {
                owner[p] = seed;
                dist[p] = q;
                light[p] = brightness;
              }
              if ((++ticks & 1023) === 0) { const wait = breath(); if (wait) await wait; }
            }
          }
          x += dx;
          y += dy;
        }
      }
    }
  }
  return { dist, light };
}

const clamp = x => Math.max(0, Math.min(1, x));
const labelMaps = new Map();
async function labelMap(name, glyphs, kind) {
  if (labelMaps.has(name)) return labelMaps.get(name);
  const scale = 1000, pitch = 0.016 * scale;
  let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
  for (const o of glyphs.children) {
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      left = Math.min(left, p.getX(i)); right = Math.max(right, p.getX(i));
      bottom = Math.min(bottom, p.getY(i)); top = Math.max(top, p.getY(i));
      if ((i & 8191) === 8191) { const wait = breath(); if (wait) await wait; }
    }
  }
  const pad = kind === 'leather' ? 0.07 : 0.018;
  left -= pad;
  bottom -= pad;
  const w = Math.ceil((right + pad - left) * scale), h = Math.ceil((top + pad - bottom) * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, -left * scale, -bottom * scale);
  ctx.beginPath();
  let pathTicks = 0;
  for (const o of glyphs.children) {
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      if ((++pathTicks & 255) === 0) { const wait = breath(); if (wait) await wait; }
      if (p.getZ(i) !== p.getZ(i + 1) || p.getZ(i) !== p.getZ(i + 2) || p.getZ(i) <= 0) continue;
      ctx.moveTo(p.getX(i), p.getY(i));
      ctx.lineTo(p.getX(i + 1), p.getY(i + 1));
      ctx.lineTo(p.getX(i + 2), p.getY(i + 2));
      ctx.closePath();
    }
  }
  { const wait = breath(); if (wait) await wait; }
  ctx.fill();
  const mask = ctx.getImageData(0, 0, w, h).data;
  const d = await glyphDistance(mask, w, h);
  const threads = kind === 'thread' ? await satinThreads(d, ...(await stitchAxes(d, w, h)), w, pitch) : null;
  const random = seeded(71);
  const pixels = new Uint8ClampedArray(mask.length);
  for (let i = 0; i < d.length; i++) {
    if ((i & 2047) === 2047) { const wait = breath(); if (wait) await wait; }
    const x = i % w, y = Math.floor(i / w);
    const depth = d[i], noise = random() - 0.5;
    let coverage = mask[i * 4 + 3] / 255, height = 0, shade = 1, detail = 0;
    if (threads) {
      const strand = threads.light[i];
      const groove = Math.sin(Math.PI * Math.min(0.5, Math.sqrt(threads.dist[i]) / pitch)) ** 2;
      shade = strand * (1 - 0.20 * groove) + 0.035 * noise;
      height = clamp(depth / 5) * (1 - 0.35 * groove);
      coverage *= clamp(depth - 0.3 + (strand - 1) * 32 + noise);
    } else if (kind === 'print') {
      // Неравномерная кромка и мелкие пропуски краски в переплетении.
      const fleck = Math.sin(x * 1.65 + y * 0.32) * Math.cos(y * 1.48 - x * 0.42);
      coverage *= clamp(depth - 0.2 + noise * 1.6);
      if (fleck + noise > 1.18) coverage *= 0.07;
      shade = 0.97 + 0.09 * noise;
    } else if (kind === 'knit') {
      coverage *= clamp(depth - 0.12 + noise * 0.8);
    } else if (kind === 'rubber') {
      height = clamp(depth / 4);
      shade = 1 + 0.18 * (1 - height) * (mask[(i + 3 * w) * 4 + 3] ? -1 : 1);
    } else {
      const radius = 52, inset = 24;
      const px = Math.abs(x - w / 2) - (w / 2 - 8 - radius);
      const py = Math.abs(y - h / 2) - (h / 2 - 8 - radius);
      const edge = radius - Math.hypot(Math.max(px, 0), Math.max(py, 0)) - Math.min(0, Math.max(px, py));
      const seam = Math.abs(edge - inset) < 5;
      let stitch = false;
      if (seam) {
        // Длина по шву от начала закругления, с непрерывной фазой на углах.
        const arc = (radius - inset) * Math.PI / 2;
        const along = px < 0 ? px : py < 0 ? arc - py : (radius - inset) * Math.atan2(py, px);
        const end = Math.abs(along - 29 * Math.round(along / 29));
        stitch = Math.hypot(Math.max(0, end - 9), edge - inset) < 3;
      }
      const bevel = clamp(depth / 4);
      detail = coverage;
      coverage = clamp(edge + 0.5);
      height = clamp(edge / 6) * (0.76 - bevel * 0.57 + (stitch ? 0.24 : 0));
      shade = 0.98 + noise * 0.12 + 0.03 * Math.sin(x * 0.19 + y * 0.23);
      if (edge < 6) shade *= 0.72;
      if (seam) shade = stitch ? 1.2 : 0.66;
      if (detail) shade *= 0.64 + 0.36 * bevel;
      if (edge < 0 && edge > -4) detail = 1;
    }
    // R: тень у кромки или тиснение, G: рельеф, B: яркость, A: покрытие.
    if (threads || kind === 'rubber') {
      detail = Math.max(mask[i * 4 + 3], mask[(i - 3 * w) * 4 + 3] || 0) / 255;
    }
    pixels[i * 4] = 255 * detail;
    pixels[i * 4 + 1] = 255 * height;
    pixels[i * 4 + 2] = 255 * shade / 1.2;
    pixels[i * 4 + 3] = 255 * coverage;
  }
  const texture = new T.DataTexture(new Uint8Array(pixels.buffer), w, h);
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  const map = { texture, left, bottom, scale, w, h };
  labelMaps.set(name, map);
  return map;
}

async function label(g, piece, text, m, x, y, width, kind) {
  const glyphs = word(g, text, m, x, y, 0, width, 0.4);
  const { texture, left, bottom, scale, w, h } = await labelMap(text, glyphs, kind);
  g.remove(glyphs);
  for (const o of glyphs.children) o.geometry.dispose();
  const bounds = new T.Vector4(x + left, y + bottom, scale / w, scale / h);
  const data = { texture, bounds, color: m.color };
  const o = piece.mesh;
  o.userData.label = data;
  o.userData.labelFinish = finishes[kind];
  const finish = new Float32Array(o.geometry.attributes.position.count).fill(finishes[kind]);
  o.geometry.setAttribute('aFinish', new T.BufferAttribute(finish, 1));
  o.material = o.material.clone();
  o.material.onBeforeCompile = shader => applyLabel(shader, data);
  o.material.customProgramCacheKey = () => 'garment-label';
}

const drape = (pins, length, power = 0.03, phase = 0) => (x, y) => {
  const t = Math.min(1, Math.max(0, -y / length));
  let z = power * t * Math.sin(x * 7.3 + phase + y * 0.6) + power * 0.5 * t * Math.sin(x * 13 - y + phase * 2);
  for (const p of pins) z += 0.05 * Math.exp(-(((x - p) / (0.07 + t * 0.32)) ** 2)) * Math.exp(-t * 4.5);
  return z;
};
const knit = (gap, size) => x => size * Math.abs(Math.cos(x * pi / gap));

function peg(g, x, y = 0) {
  const clip = group(g, x, 0.06 + y, 0.09);
  clip.rotation.z = x * 0.12;
  for (const s of [-1, 1]) box(clip, oak, 0, 0, s * 0.085, 0.102, 0.395, 0.074, 0.018).rotation.x = s * 0.12;
  disk(clip, brass, 0, -0.02, 0.13, 0.038, 0.018);
}
// Рукав висит от плеча, шов виден на стыке с телом.
function sleeve(g, m, s, points, cuff, phase) {
  const side = s < 0 ? points : mirror(points);
  const piece = cloth(g, m, side, { z: -0.035, puff: 0.09, r: 0.15,
    fold: (x, y) => 0.022 * Math.sin(y * 9 + x * 5 * s + phase) * Math.min(1, -y * 1.4) });
  if (cuff) cloth(g, m, s < 0 ? cuff : mirror(cuff), { z: 0.005, puff: 0.1, r: 0.07, step: 0.018, fold: knit(0.055, 0.018) });
  return piece;
}

const make = {
  async React(g, m) {
    const pins = [-0.47, 0.47];
    for (const s of [-1, 1]) {
      const arm = sleeve(g, m, s, [[-0.42, -0.06, 1], [-0.62, -0.09], [-0.79, -0.27], [-0.95, -0.56, 1],
        [-0.8, -0.66], [-0.62, -0.72, 1], [-0.5, -0.5]], null, s);
      seam(g, arm, [[s * 0.895, -0.53], [s * 0.77, -0.605], [s * 0.645, -0.65]]);
      await breath();
    }
    cloth(g, felt('#a92f1f'), both([[-0.27, 0.0, 1], [-0.24, -0.2], [-0.1, -0.3]]), { z: -0.05, puff: 0.02 });
    const body = cloth(g, m, [...both([[-0.26, 0.015, 1], [-0.45, -0.03], [-0.64, -0.11, 1], [-0.6, -0.36], [-0.62, -0.68],
      [-0.63, -1.2], [-0.67, -1.6, 1], [-0.34, -1.66]]), [0.17, -0.17], [0, -0.23], [-0.17, -0.17]],
    { fold: drape(pins, 1.65, 0.034, 0.6) });
    cord(g, cream, onto(body, curve([[-0.265, 0], [-0.18, -0.175], [0, -0.24], [0.18, -0.175], [0.265, 0]]), 0.015), 0.036);
    seam(g, body, [[-0.63, -1.53], [0, -1.58], [0.63, -1.53]]);
    await breath();
    await label(g, body, 'React', cream, 0, -0.78, 1.04, 'print');
    return pins;
  },
  async TypeScript(g, m) {
    const pins = [-0.6, 0.6];
    for (const s of [-1, 1]) {
      sleeve(g, m, s, [[-0.5, -0.06, 1], [-0.75, -0.1], [-0.93, -0.32], [-1.03, -0.8],
        [-1.09, -1.3, 1], [-0.96, -1.35], [-0.83, -1.33, 1], [-0.8, -0.95], [-0.72, -0.6]],
      [[-1.085, -1.27, 1], [-1.09, -1.47], [-1.07, -1.53, 1], [-0.86, -1.555, 1], [-0.835, -1.49], [-0.84, -1.3, 1]], s * 2);
      await breath();
    }
    cloth(g, felt('#1a4274'), both([[-0.29, 0.0, 1], [-0.26, -0.2], [-0.1, -0.3]]), { z: -0.05, puff: 0.02 });
    const body = cloth(g, m, [...both([[-0.28, 0.015, 1], [-0.52, -0.03], [-0.77, -0.12, 1], [-0.73, -0.4], [-0.75, -0.8],
      [-0.77, -1.2], [-0.74, -1.5, 1]]), [0.18, -0.15], [0, -0.21], [-0.18, -0.15]],
    { puff: 0.09, r: 0.15, fold: drape(pins, 1.6, 0.036, 2) });
    cloth(g, m, both([[-0.755, -1.45, 1], [-0.74, -1.58], [-0.71, -1.65, 1]]), { puff: 0.1, r: 0.07, step: 0.018,
      fold: (x, y) => drape(pins, 1.6, 0.036, 2)(x, y) + knit(0.058, 0.02)(x) });
    cord(g, m, onto(body, curve([[-0.29, 0], [-0.19, -0.155], [0, -0.22], [0.19, -0.155], [0.29, 0]]), 0.012), 0.05);
    await breath();
    await label(g, body, 'TypeScript', cream, 0, -0.76, 1.3, 'knit');
    return pins;
  },
  async 'Next.js'(g, m) {
    const pins = [-0.5, 0.5], inner = felt('#0d1830'), rim = felt('#22385f');
    cloth(g, m, both([[-0.4, -0.1, 1], [-0.45, 0.12], [-0.34, 0.36], [-0.12, 0.47]]), { z: -0.13, puff: 0.13, r: 0.26 });
    cloth(g, inner, both([[-0.06, -0.4, 1], [-0.27, -0.14], [-0.31, 0.08], [-0.22, 0.26], [-0.07, 0.33]]), { z: 0.005, puff: 0.012 });
    await breath();
    for (const s of [-1, 1]) {
      sleeve(g, m, s, [[-0.4, -0.06, 1], [-0.62, -0.11], [-0.77, -0.32], [-0.84, -0.8],
        [-0.89, -1.27, 1], [-0.77, -1.32], [-0.64, -1.3, 1], [-0.62, -0.95], [-0.58, -0.6]],
      [[-0.885, -1.24, 1], [-0.89, -1.42], [-0.87, -1.48, 1], [-0.67, -1.5, 1], [-0.645, -1.44], [-0.645, -1.27, 1]], s * 3);
      await breath();
    }
    const fold = drape(pins, 1.65, 0.03, 4);
    const body = cloth(g, m, [...both([[-0.3, 0.0, 1], [-0.45, -0.04], [-0.63, -0.12, 1], [-0.59, -0.4], [-0.61, -0.8],
      [-0.63, -1.2], [-0.6, -1.5, 1]]), [0.17, -0.18], [0, -0.3], [-0.17, -0.18]], { puff: 0.09, r: 0.15, fold });
    cloth(g, m, both([[-0.615, -1.45, 1], [-0.6, -1.59], [-0.57, -1.65, 1]]), { puff: 0.1, r: 0.07, step: 0.018,
      fold: (x, y) => fold(x, y) + knit(0.058, 0.02)(x) });
    cord(g, rim, [[-0.02, -0.29, 0.13], [-0.2, -0.15, 0.13], [-0.32, 0.06, 0.08], [-0.24, 0.27, 0.05], [0, 0.36, 0.04],
      [0.24, 0.27, 0.05], [0.32, 0.06, 0.08], [0.2, -0.15, 0.13], [0.02, -0.29, 0.13]], 0.045);
    for (const s of [-1, 1]) {
      const end = [s * 0.17, -0.56 - s * 0.03];
      cord(g, cream, onto(body, curve([[s * 0.09, -0.27], [s * 0.14, -0.4], end], 10), 0.014), 0.017);
      ball(g, brass, end[0], end[1] - 0.03, body.surf(...end) + 0.015, 0.023, 0.045, 0.023);
    }
    const pocket = cloth(g, m, both([[-0.27, -1.08, 1], [-0.44, -1.38, 1], [-0.43, -1.45, 1]]), { over: body, puff: 0.035, r: 0.05 });
    await breath();
    for (const s of [-1, 1]) seam(g, pocket, [[s * 0.25, -1.12], [s * 0.33, -1.25], [s * 0.405, -1.38]], rope);
    await label(g, body, 'Next.js', cream, 0, -0.84, 0.98, 'thread');
    return pins;
  },
  async PostgreSQL(g, m) {
    const pins = [-0.62, 0.62], fold = drape(pins, 2, 0.035, 1), light = felt('#8fbcd6'), thread = mat('#eeb457');
    cloth(g, felt('#1f4f70'), both([[-0.78, 0.02, 1], [-0.76, -0.12, 1]]), { z: -0.07, puff: 0.03 });
    await breath();
    // Цельная ткань над разрезом между штанинами.
    const half = [[-0.8, -0.1, 1], [-0.91, -0.5], [-0.96, -1.0], [-0.99, -1.84, 1], [-0.6, -1.88],
      [-0.17, -1.85, 1], [-0.1, -1.35], [0, -0.93, 1]];
    const body = cloth(g, m, [...half, ...mirror(half).slice(1)], { puff: 0.1, r: 0.2, fold });
    for (const s of [-1, 1]) {
      const cuff = [[-1.02, -1.7, 1], [-0.6, -1.735], [-0.12, -1.71, 1], [-0.13, -1.91, 1], [-0.6, -1.94], [-1.035, -1.9, 1]];
      cloth(g, light, s < 0 ? cuff : mirror(cuff), { puff: 0.135, r: 0.06, z: 0.012, fold });
    }
    await breath();
    const hips = { surf: (x, y) => fold(x, y) + 0.1 };
    const band = cloth(g, m, both([[-0.8, 0.02, 1], [-0.825, -0.17, 1], [-0.4, -0.195]]), { puff: 0.125, r: 0.05, fold });
    for (const y of [-0.025, -0.145]) seam(g, band, [[-0.77, y], [0, y - 0.015], [0.77, y]], thread, 0.008);
    for (const s of [-1, 1]) {
      seam(g, hips, [[s * 0.42, -0.21], [s * 0.52, -0.4], [s * 0.84, -0.46]], thread);
      box(g, m, s * 0.4, -0.085, band.surf(s * 0.4, -0.085) + 0.012, 0.07, 0.25, 0.04, 0.015);
      ball(g, brass, s * 0.8, -0.43, hips.surf(s * 0.8, -0.43) + 0.005, 0.022, 0.022, 0.014);
    }
    seam(g, hips, [[0.13, -0.22], [0.13, -0.42], [0.02, -0.52]], thread);
    disk(g, brass, 0, -0.085, band.surf(0, -0.085) + 0.012, 0.062, 0.035);
    await breath();
    await label(g, body, 'PostgreSQL', cream, 0, -0.71, 1.62, 'leather');
    return pins;
  },
  async Docker(g, m, name) {
    // Пара носков: второй выглядывает из-за первого.
    const leg = [[-0.36, 0, 1], [-0.37, -0.5], [-0.38, -0.95], [-0.42, -1.16], [-0.62, -1.31], [-0.83, -1.44], [-0.95, -1.62],
      [-0.9, -1.8], [-0.72, -1.88], [-0.4, -1.83], [-0.05, -1.75], [0.27, -1.68], [0.47, -1.52], [0.53, -1.27], [0.5, -0.95],
      [0.51, -0.5], [0.51, 0, 1]];
    const sock = async (p, front) => {
      const body = cloth(p, m, leg, { puff: 0.13, r: 0.26, step: 0.026, fold: (x, y) =>
        0.018 * Math.sin(y * 11 + x * 3) * Math.exp(-(((y + 1.12) / 0.34) ** 2)) + 0.012 * Math.sin(x * 9 + y * 2) });
      await breath();
      const patch = (color, points) => cloth(p, color, points, { over: body, puff: 0.022, r: 0.03, step: 0.02 });
      const toe = patch(red, [[-0.62, -1.2, 1], [-1.2, -1.2, 1], [-1.2, -2.1, 1], [-0.52, -2.1, 1], [-0.6, -1.85], [-0.7, -1.6], [-0.7, -1.4]]);
      const heel = patch(red, [[0.7, -1.02, 1], [0.42, -1.1], [0.2, -1.34], [0.08, -1.6], [0.06, -2, 1], [0.7, -2, 1]]);
      await breath();
      for (const y of [-0.41, -0.53]) patch(y < -0.5 ? cream : red, [[-0.6, y, 1], [0.7, y, 1], [0.7, y - 0.075, 1], [-0.6, y - 0.075, 1]]);
      cloth(p, cream, [[-0.395, 0.03, 1], [-0.405, -0.3, 1], [0.08, -0.325], [0.55, -0.3, 1], [0.54, 0.03, 1]],
        { puff: 0.15, r: 0.09, step: 0.016, fold: knit(0.062, 0.026) });
      await breath();
      if (!front) return;
      seam(p, toe, [[-0.655, -1.39], [-0.655, -1.6], [-0.56, -1.82]], navy);
      seam(p, heel, [[0.42, -1.16], [0.25, -1.36], [0.14, -1.62]], navy);
    await label(p, body, name, navy, 0.07, -0.79, 0.8, 'knit');
    };
    const rear = group(g, 0.1, 0, -0.2);
    rear.rotation.z = 0.07;
    await sock(rear, false);
    await sock(g, true);
    return [-0.13, 0.31];
  },
  async Supabase(g, m) {
    const pins = [-0.45, 0.45], fold = drape(pins, 1.3, 0.036, 3);
    // Цельная ткань над разрезом между штанинами.
    const half = [[-0.68, -0.1, 1], [-0.79, -0.45], [-0.88, -0.85], [-0.95, -1.17, 1], [-0.55, -1.27],
      [-0.13, -1.25, 1], [-0.07, -1.05], [0, -0.86, 1]];
    const body = cloth(g, m, [...half, ...mirror(half).slice(1)], { puff: 0.1, r: 0.18, fold });
    for (const s of [-1, 1]) {
      const trim = [[-1.1, -1.075, 1], [-0.55, -1.165], [-0.0, -1.15, 1], [0, -1.4, 1], [-1.1, -1.4, 1]];
      cloth(g, cream, s < 0 ? trim : mirror(trim), { over: body, puff: 0.02, r: 0.03, step: 0.02 });
      const side = [[-0.6, 0, 1], [-0.72, -0.45], [-0.82, -0.85], [-0.88, -1.13, 1], [-1.2, -1.1, 1], [-1.2, 0, 1]];
      cloth(g, cream, s < 0 ? side : mirror(side), { over: body, puff: 0.018, r: 0.03, step: 0.02 });
      await breath();
    }
    const hips = { surf: (x, y) => fold(x, y) + 0.1 };
    const band = cloth(g, m, both([[-0.67, 0.03, 1], [-0.7, -0.19, 1], [-0.35, -0.215]]), { puff: 0.13, r: 0.08, step: 0.018,
      fold: (x, y) => fold(x, y) + knit(0.075, 0.024)(x) });
    for (const s of [-1, 1]) {
      const end = [s * 0.13, -0.42 + s * 0.03];
      cord(g, cream, onto(band, [[s * 0.03, -0.1]], 0.02).concat(onto(hips, [[s * 0.1, -0.26], end], 0.03)), 0.017);
      ball(g, cream, ...onto(hips, [end], 0.03)[0], 0.03);
    }
    await breath();
    await label(g, body, 'Supabase', navy, 0, -0.64, 1.26, 'rubber');
    return pins;
  },
  async Python(g, m) {
    // Шарф перекинут через верёвку: передний конец короче заднего.
    const stripe = felt('#245998'), end = async (p, width, length, phase) => {
      const a = width / 2, wave = (x, y) => 0.035 * Math.sin(x * 5 + phase) * Math.min(1, -y) + knit(0.085, 0.02)(x);
      const panel = cloth(p, m, [[-a, 0.05, 1], [-a - 0.02, -length * 0.5], [-a + 0.01, -length, 1], [0, -length - 0.02],
        [a - 0.01, -length, 1], [a + 0.02, -length * 0.5], [a, 0.05, 1]], { puff: 0.1, r: 0.12, step: 0.021, fold: wave });
      for (const y of [length - 0.36, length - 0.2]) cloth(p, stripe, [[-1, -y, 1], [1, -y, 1], [1, -y - 0.09, 1], [-1, -y - 0.09, 1]],
        { over: panel, puff: 0.014, r: 0.02, step: 0.021 });
      await breath();
      for (let i = 0; i < 11; i++) {
        const x = (i / 10 - 0.5) * (width - 0.1), sway = 0.03 * Math.sin(i * 2.4 + phase);
        cord(p, i % 2 ? rope : m, [[x, -length + 0.03, 0.03], [x + sway * 0.4, -length - 0.1, 0.05], [x + sway, -length - 0.23, 0.02]], 0.024);
      }
      return panel;
    };
    const rear = group(g, 0.17, 0, -0.17);
    rear.rotation.z = 0.06;
    await end(rear, 1.3, 1.36, 2);
    await breath();
    const front = await end(g, 1.34, 1.02, 0);
    await breath();
    await label(g, front, 'Python', navy, 0, -0.38, 1.12, 'thread');
    return [-0.42, 0.42];
  },
  async 'Node.js'(g, m) {
    cloth(g, m, both([[-0.79, -1.3, 1], [-0.78, -0.95], [-0.64, -0.58], [-0.36, -0.33], [-0.1, -0.25]]), { puff: 0.24, r: 0.55, step: 0.024,
      fold: (x, y) => 0.036 * Math.abs(Math.cos(x / Math.sqrt(Math.max(0.03, 1 - ((y + 1.2) / 1.05) ** 2)) * 13)) });
    await breath();
    const cuff = cloth(g, m, both([[-0.83, -1.12, 1], [-0.86, -1.36], [-0.82, -1.64, 1], [-0.4, -1.7]]), { puff: 0.3, r: 0.16, step: 0.02,
      fold: knit(0.082, 0.024) });
    await breath();
    await label(g, cuff, 'Node.js', cream, 0, -1.4, 1.3, 'thread');
    // Помпон из отдельных ниток.
    const tuft = new T.InstancedMesh(new T.CapsuleGeometry(0.02, 0.12, 2, 5), cream, 420), o = new T.Object3D(), rnd = seeded(9);
    for (let i = 0; i < 420; i++) {
      const y = 1 - 2 * (i + 0.5) / 420, a = i * 2.39996, q = Math.sqrt(1 - y * y);
      const d = new T.Vector3(q * Math.cos(a), y, q * Math.sin(a)), l = 0.145 + rnd() * 0.035;
      o.position.copy(d).multiplyScalar(l).add(new T.Vector3(0, -0.13, 0.04));
      o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.add(new T.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.7)).normalize());
      o.updateMatrix();
      tuft.setMatrixAt(i, o.matrix);
    }
    tuft.castShadow = tuft.receiveShadow = true;
    g.add(tuft);
    ball(g, cream, 0, -0.13, 0.04, 0.15);
    return [0];
  },
};
const widths = { React: 1.802, TypeScript: 2.328, 'Next.js': 1.859, PostgreSQL: 2.2, Docker: 1.442, Supabase: 1.948, Python: 1.742, 'Node.js': 1.738 };

export async function garment(parent, name, m, x, y, w, tilt) {
  const g = group(parent, x, y, 0.23);
  g.rotation.z = tilt;
  const style = name === 'PHP' ? 'Docker' : name;
  g.scale.setScalar(Math.min(1.2, w / widths[style]));
  const pegs = await make[style](g, m, name);
  await breath();
  for (const at of pegs) peg(g, at);
}
