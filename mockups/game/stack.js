// Мир Stack: стиральная машина, две верёвки с бельём и фигурка, которая сама вешает четыре вещи.
// Предметы, материалы и компоновка взяты из одобренного макета острова Stack.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Soft, Glide, seeded } from './hero.js';
import { Spring, clamp, lerp, ss, minJerk, uprightTablet, tabletFrame } from './motion.js';
import { sfx } from './sound.js';
import { breath } from './breath.js';
import { cells, islands } from './cells.js';
import {
  mat, felt, brass, ivory, oak, walnut, group, shade, mesh, box, ball, cyl, disk, ring, cord, word as feltWord,
} from '../islands/common.js';
import { garment } from '../islands/garments.js';
import { lang } from './lang.js';
import { ruFelt } from './ru-title.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, FELT_Y = 0.2;
const TAN15 = Math.tan(THREE.MathUtils.degToRad(15));
const ITEM_NAMES = ['React', 'TypeScript', 'Next.js', 'PostgreSQL', 'PHP', 'Supabase', 'Python', 'Node.js'];
const GARMENT_ALIAS = { PHP: 'Docker' }; // у PHP та же вещь, что была у Docker: носки
const INITIAL = new Set([0, 1, 2, 3]);
const WEIGHT = 0.035, SAG0 = 0.263, ACT_START = 1.2, HOP = 0.34, HOP_LEN = 1.45, RAISE = 0.32, FLY = 0.42;
const WHOOSH = 0.52; // громкая середина «вжуха» приходится на стык

const red = felt('#db462f'), blue = felt('#245998'), amber = felt('#ffba33');
const navy = felt('#22375c'), mint = felt('#5ad4a0'), cream = felt('#fff5d8');
const colors = { React: red, TypeScript: blue, 'Next.js': navy, PHP: amber, PostgreSQL: felt('#377ca8'), Supabase: mint, Python: amber, 'Node.js': red };
const ropeMat = mat('#dec395'), threadGreen = mat('#177456');
brass.metalness = 1; brass.roughness = 0.35;
const WHITE = new THREE.Color(1, 1, 1), pegMat = oak.clone(); pegMat.color.set(0xffffff); pegMat.vertexColors = true;
blue.side = amber.side = red.side = THREE.DoubleSide;
const GARMENT_WIDTHS = { React: 1.802, TypeScript: 2.328, 'Next.js': 1.859, PostgreSQL: 2.2, PHP: 1.442, Supabase: 1.948, Python: 1.742, 'Node.js': 1.738 };
const HAT_LIFT = 0.24, HAT_PEG_X = 0.36, SOCK_INK = '#172946';

/* ---------- путь камеры ---------- */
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
const settleSpring = (s) => { if (Math.abs(s.x) < 2e-4 && Math.abs(s.v) < 2e-4 && Math.abs(s.goal) < 2e-4) s.set(0); };
/* ---------- слияние геометрии ---------- */
/** Геометрия меша в системе координат space: сразу неиндексированная, без лишних копий и повторных проходов. */
function cleanOut(P, N, U, n, color) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (color) { const a = new Float32Array(n * 3), { r, g: gr, b } = color; for (let i = 0; i < n * 3; i += 3) { a[i] = r; a[i + 1] = gr; a[i + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
  return g;
}
function cleanGeometry(src, m, color, prune = 0.06) {
  const pa = src.attributes.position.array, pCount = src.attributes.position.count, idx = src.index ? src.index.array : null, count = idx ? idx.length : pCount;
  const na = src.attributes.normal ? src.attributes.normal.array : null, ua = src.attributes.uv ? src.attributes.uv.array : null;
  const e = m.elements, nm = na ? new THREE.Matrix3().getNormalMatrix(m).elements : null;
  const affine = e[3] === 0 && e[7] === 0 && e[11] === 0 && e[15] === 1;
  const e0 = e[0], e1 = e[1], e2 = e[2], e4 = e[4], e5 = e[5], e6 = e[6], e8 = e[8], e9 = e[9], e10 = e[10], e12 = e[12], e13 = e[13], e14 = e[14];
  const diag = affine && e1 === 0 && e2 === 0 && e4 === 0 && e6 === 0 && e8 === 0 && e9 === 0;
  if (na && ua && affine) {
    const n0 = nm[0], n1 = nm[1], n2 = nm[2], n3 = nm[3], n4 = nm[4], n5 = nm[5], n6 = nm[6], n7 = nm[7], n8 = nm[8];
    if (!idx && prune !== null) {
      // Неиндексированная геометрия (буквы): сначала отсекаем невидимые треугольники, нормали и uv считаем только для оставшихся.
      const pos = new Float32Array(count * 3), keepTris = new Int32Array(count / 3); let kept = 0;
      for (let v = 0; v < count; v += 3) {
        const i = v * 3;
        for (let s3 = i, e = i + 9; s3 < e; s3 += 3) {
          const x = pa[s3], y = pa[s3 + 1], z = pa[s3 + 2];
          pos[s3] = diag ? e0 * x + e12 : e0 * x + e4 * y + e8 * z + e12; pos[s3 + 1] = diag ? e5 * y + e13 : e1 * x + e5 * y + e9 * z + e13; pos[s3 + 2] = diag ? e10 * z + e14 : e2 * x + e6 * y + e10 * z + e14;
        }
        const ax = pos[i], ay = pos[i + 1], az = pos[i + 2], bx = pos[i + 3] - ax, by = pos[i + 4] - ay, bz = pos[i + 5] - az, cx = pos[i + 6] - ax, cy = pos[i + 7] - ay, cz = pos[i + 8] - az;
        const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
        if (nz > 0 && nz > prune * Math.sqrt(nx * nx + ny * ny + nz * nz)) keepTris[kept++] = v;
      }
      if (kept * 3 === count) {
        const nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
        for (let o3 = 0, o2 = 0; o3 < count * 3; o3 += 3, o2 += 2) {
          const nx = na[o3], ny = na[o3 + 1], nz = na[o3 + 2], rx = n0 * nx + n3 * ny + n6 * nz, ry = n1 * nx + n4 * ny + n7 * nz, rz = n2 * nx + n5 * ny + n8 * nz, inv = 1 / (Math.sqrt(rx * rx + ry * ry + rz * rz) || 1);
          nor[o3] = rx * inv; nor[o3 + 1] = ry * inv; nor[o3 + 2] = rz * inv; uv[o2] = ua[o2]; uv[o2 + 1] = ua[o2 + 1];
        }
        const P = new Float32Array(count * 3); P.set(pos.subarray(0, count * 3));
        return cleanOut(P, nor, uv, count, color);
      }
      const np = new Float32Array(kept * 9), nn = new Float32Array(kept * 9), nu = new Float32Array(kept * 6), nau = new Uint32Array(na.buffer, na.byteOffset, na.length);
      for (let q = 0; q < kept; q++) {
        const t5 = keepTris[q], t9 = t5 * 3, t6 = t5 * 2, o = q * 9, uo = q * 6;
        const same = nau[t9] === nau[t9 + 3] && nau[t9] === nau[t9 + 6] && nau[t9 + 1] === nau[t9 + 4] && nau[t9 + 1] === nau[t9 + 7] && nau[t9 + 2] === nau[t9 + 5] && nau[t9 + 2] === nau[t9 + 8];
        let sx = 0, sy = 0, sz = 0;
        if (same) {
          const nx = na[t9], ny = na[t9 + 1], nz = na[t9 + 2], rx = n0 * nx + n3 * ny + n6 * nz, ry = n1 * nx + n4 * ny + n7 * nz, rz = n2 * nx + n5 * ny + n8 * nz, inv = 1 / (Math.sqrt(rx * rx + ry * ry + rz * rz) || 1);
          sx = rx * inv; sy = ry * inv; sz = rz * inv;
        }
        for (let j = 0; j < 3; j++) {
          const si = t9 + j * 3, oi = o + j * 3, ui = t6 + j * 2, qi = uo + j * 2, nx = na[si], ny = na[si + 1], nz = na[si + 2];
          np[oi] = pos[si]; np[oi + 1] = pos[si + 1]; np[oi + 2] = pos[si + 2];
          if (same) { nn[oi] = sx; nn[oi + 1] = sy; nn[oi + 2] = sz; }
          else { const rx = n0 * nx + n3 * ny + n6 * nz, ry = n1 * nx + n4 * ny + n7 * nz, rz = n2 * nx + n5 * ny + n8 * nz, inv = 1 / (Math.sqrt(rx * rx + ry * ry + rz * rz) || 1); nn[oi] = rx * inv; nn[oi + 1] = ry * inv; nn[oi + 2] = rz * inv; }
          nu[qi] = ua[ui]; nu[qi + 1] = ua[ui + 1];
        }
      }
      return cleanOut(np, nn, nu, kept * 3, color);
    }
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
    if (idx) {
      const tp = new Float32Array(pCount * 3), tn = new Float32Array(pCount * 3);
      for (let s = 0, s3 = 0; s < pCount; s++, s3 += 3) {
        const x = pa[s3], y = pa[s3 + 1], z = pa[s3 + 2], nx = na[s3], ny = na[s3 + 1], nz = na[s3 + 2];
        tp[s3] = diag ? e0 * x + e12 : e0 * x + e4 * y + e8 * z + e12; tp[s3 + 1] = diag ? e5 * y + e13 : e1 * x + e5 * y + e9 * z + e13; tp[s3 + 2] = diag ? e10 * z + e14 : e2 * x + e6 * y + e10 * z + e14;
        const rx = n0 * nx + n3 * ny + n6 * nz, ry = n1 * nx + n4 * ny + n7 * nz, rz = n2 * nx + n5 * ny + n8 * nz, inv = 1 / (Math.sqrt(rx * rx + ry * ry + rz * rz) || 1);
        tn[s3] = rx * inv; tn[s3 + 1] = ry * inv; tn[s3 + 2] = rz * inv;
      }
      for (let o = 0, o3 = 0; o < count; o++, o3 += 3) {
        const s3 = idx[o] * 3;
        pos[o3] = tp[s3]; pos[o3 + 1] = tp[s3 + 1]; pos[o3 + 2] = tp[s3 + 2];
      }
      for (let o = 0, o3 = 0; o < count; o++, o3 += 3) {
        const s3 = idx[o] * 3;
        nor[o3] = tn[s3]; nor[o3 + 1] = tn[s3 + 1]; nor[o3 + 2] = tn[s3 + 2];
      }
      for (let o = 0, o2 = 0; o < count; o++, o2 += 2) {
        const s2 = idx[o] * 2;
        uv[o2] = ua[s2]; uv[o2 + 1] = ua[s2 + 1];
      }
    } else {
      for (let o3 = 0, o2 = 0; o3 < count * 3; o3 += 3, o2 += 2) {
        const x = pa[o3], y = pa[o3 + 1], z = pa[o3 + 2], nx = na[o3], ny = na[o3 + 1], nz = na[o3 + 2];
        pos[o3] = diag ? e0 * x + e12 : e0 * x + e4 * y + e8 * z + e12; pos[o3 + 1] = diag ? e5 * y + e13 : e1 * x + e5 * y + e9 * z + e13; pos[o3 + 2] = diag ? e10 * z + e14 : e2 * x + e6 * y + e10 * z + e14;
        const rx = n0 * nx + n3 * ny + n6 * nz, ry = n1 * nx + n4 * ny + n7 * nz, rz = n2 * nx + n5 * ny + n8 * nz, inv = 1 / (Math.sqrt(rx * rx + ry * ry + rz * rz) || 1);
        nor[o3] = rx * inv; nor[o3 + 1] = ry * inv; nor[o3 + 2] = rz * inv; uv[o2] = ua[o2]; uv[o2 + 1] = ua[o2 + 1];
      }
    }
    return finishPrune(pos, nor, uv, count, prune, color);
  }
  const pos = new Float32Array(count * 3), nor = na ? new Float32Array(count * 3) : null, uv = new Float32Array(count * 2);
  for (let o = 0; o < count; o++) {
    const si = idx ? idx[o] : o, x = pa[si * 3], y = pa[si * 3 + 1], z = pa[si * 3 + 2], o3 = o * 3;
    if (affine) {
      pos[o3] = diag ? e0 * x + e12 : e0 * x + e4 * y + e8 * z + e12; pos[o3 + 1] = diag ? e5 * y + e13 : e1 * x + e5 * y + e9 * z + e13; pos[o3 + 2] = diag ? e10 * z + e14 : e2 * x + e6 * y + e10 * z + e14;
    } else {
      const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      pos[o3] = (e0 * x + e4 * y + e8 * z + e12) * w; pos[o3 + 1] = (e1 * x + e5 * y + e9 * z + e13) * w; pos[o3 + 2] = (e2 * x + e6 * y + e10 * z + e14) * w;
    }
    if (na) {
      const nx = na[si * 3], ny = na[si * 3 + 1], nz = na[si * 3 + 2]; let rx = nm[0] * nx + nm[3] * ny + nm[6] * nz, ry = nm[1] * nx + nm[4] * ny + nm[7] * nz, rz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
      const inv = 1 / (Math.sqrt(rx * rx + ry * ry + rz * rz) || 1); nor[o3] = rx * inv; nor[o3 + 1] = ry * inv; nor[o3 + 2] = rz * inv;
    }
    if (ua) { uv[o * 2] = ua[si * 2]; uv[o * 2 + 1] = ua[si * 2 + 1]; }
  }
  let N = nor, n = count;
  if (!N) { const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.BufferAttribute(pos, 3)); t.computeVertexNormals(); N = t.attributes.normal.array; }
  return finishPrune(pos, N, uv, n, prune, color);
}
function finishPrune(P, N, U, count, prune, color) {
  let n = count;
  if (prune !== null) {
    const tris = count / 3, mask = new Uint8Array(tris); let kept = 0;
    for (let v = 0, t = 0; v < count; v += 3, t++) {
      const i = v * 3, ax = P[i], ay = P[i + 1], az = P[i + 2], bx = P[i + 3] - ax, by = P[i + 4] - ay, bz = P[i + 5] - az, cx = P[i + 6] - ax, cy = P[i + 7] - ay, cz = P[i + 8] - az;
      const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
      if (nz > 0 && nz > prune * Math.sqrt(nx * nx + ny * ny + nz * nz)) { mask[t] = 1; kept++; }
    }
    if (kept * 3 !== count) {
      const np = new Float32Array(kept * 9), nn = new Float32Array(kept * 9), nu = new Float32Array(kept * 6);
      for (let t = 0, k = 0; t < tris; t++) if (mask[t]) {
        const i = t * 9, o = k * 9, j = t * 6, q = k * 6;
        np[o] = P[i]; np[o + 1] = P[i + 1]; np[o + 2] = P[i + 2]; np[o + 3] = P[i + 3]; np[o + 4] = P[i + 4]; np[o + 5] = P[i + 5]; np[o + 6] = P[i + 6]; np[o + 7] = P[i + 7]; np[o + 8] = P[i + 8];
        nn[o] = N[i]; nn[o + 1] = N[i + 1]; nn[o + 2] = N[i + 2]; nn[o + 3] = N[i + 3]; nn[o + 4] = N[i + 4]; nn[o + 5] = N[i + 5]; nn[o + 6] = N[i + 6]; nn[o + 7] = N[i + 7]; nn[o + 8] = N[i + 8];
        nu[q] = U[j]; nu[q + 1] = U[j + 1]; nu[q + 2] = U[j + 2]; nu[q + 3] = U[j + 3]; nu[q + 4] = U[j + 4]; nu[q + 5] = U[j + 5];
        k++;
      }
      P = np; N = nn; U = nu; n = kept * 3;
    }
  }
  return cleanOut(P, N, U, n, color);
}
/** Геометрия меша в системе координат space. Экземпляры InstancedMesh запекаются в сетку. */
function meshGeometryIn(meshObj, inv, color, prune = 0.06) {
  const rel = new THREE.Matrix4().copy(inv).multiply(meshObj.matrixWorld);
  if (meshObj.isInstancedMesh) {
    const out = [], step = meshObj.count > 300 ? 3 : 1;
    for (let i = 0; i < meshObj.count; i += step) { const m = new THREE.Matrix4(); meshObj.getMatrixAt(i, m); m.premultiply(rel); out.push(cleanGeometry(meshObj.geometry, m, color, prune)); }
    return out;
  }
  return [cleanGeometry(meshObj.geometry, rel, color, prune)];
}
function mergeList(list) {
  if (!list.length) return null;
  return list.length === 1 ? list[0] : mergeGeometries(list, false);
}
/** Собирает меши из root в один меш на материал и кладёт их в parent. */
function mergeByMaterial(root, parent, prune = 0.06) {
  root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    // Двустороннюю ткань не режем: волна выворачивает часть треугольников, и на краях появляются дыры.
    const list = meshGeometryIn(o, inv, null, o.material.side === THREE.DoubleSide ? null : prune); if (!list.length) return;
    const id = o.material.uuid;
    if (!buckets.has(id)) buckets.set(id, { mat: o.material, list: [], cast: false });
    const b = buckets.get(id); b.cast = b.cast || o.castShadow;
    b.list.push(...list);
  });
  const out = [];
  for (const b of buckets.values()) {
    const geo = mergeList(b.list); if (!geo) continue;
    const m = new THREE.Mesh(geo, b.mat);
    m.castShadow = b.cast && !b.mat.transparent; m.receiveShadow = true; parent.add(m); out.push(m);
  }
  return out;
}
/* ---------- шейдер ткани: низ отстаёт от верха, комок и потяг ---------- */
const BEND_PARS = 'uniform float uT, uLump, uLag, uPull, uWind, uPhase;';
const BEND_MAIN = `
  vec3 transformed = vec3( position );
  vec3 p = position;
  float d = max(0.0, -p.y);
  float t = clamp(d / 1.8, 0.0, 1.25);
  float lump = clamp(uLump, 0.0, 1.0);
  p.x += uLag * t * t * 0.9 + sin(uT * 1.25 + uPhase + p.y * 1.6) * uWind * t * t * 0.055;
  p.z += (-0.3 * uLag * uLag + cos(uT * 0.95 + uPhase) * uWind * t) * 0.07;
  p.y -= uPull * t * 0.16;
  float li = 1.0 - lump;
  vec3 q = p;
  q.x *= 0.27 + 0.73 * li;
  q.y *= 0.25 + 0.75 * li;
  q.z = (q.z - 0.08) * (0.5 + 0.5 * li) + 0.08;
  q.x += lump * 0.24 * sin((p.y + uPhase) * 6.0 + p.x * 3.0);
  q.z += lump * 0.24 * cos((p.y - uPhase) * 5.0 - p.x * 4.0);
  q.y += lump * 0.11 * sin(p.x * 5.0 + uPhase);
  transformed = q;
`;
function bendMaterial(base, uni, metal) {
  const m = metal ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 1, vertexColors: true }) : base.clone();
  if (!metal) { m.color.set(0xffffff); m.vertexColors = true; m.side = THREE.DoubleSide; m.roughness = 1; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND_PARS).replace('#include <begin_vertex>', BEND_MAIN);
  };
  m.customProgramCacheKey = () => (metal ? 'stack-metal' : 'stack-cloth');
  return m;
}

/* ---------- стиральная машина ---------- */
async function buildWasher(parent, phone) {
  const base = group(parent, phone ? 2.19 : 2.99, 0, 0);
  if (phone) base.scale.setScalar(0.78);
  shade(base, 0, 0, 5.547, 4.35, 0.65); shade(base, 0, 2.3, 2.7, 2.3, 0.5);
  const body = group(base, 0, 0, 0), tmp = new THREE.Group(); body.add(tmp);
  const shell = mat('#fff1d2', 0.42), dark = mat('#30273a'), edge = mat('#30525b', 0.48);
  const rnd = seeded(47);
  for (const x of [-1.22, 1.22]) for (const z of [-1, 1]) cyl(tmp, walnut, x, 0.1, z, 0.163, 0.2);
  box(tmp, shell, 0, 1.875, 0, 3.27, 3.41, 2.52, 0.194);
  box(tmp, oak, 0, 3.614, 0, 3.42, 0.213, 2.69, 0.09);
  box(tmp, edge, 0, 2.989, 1.25, 2.97, 0.573, 0.1, 0.05);
  box(tmp, shell, -0.783, 2.99, 1.333, 1.088, 0.32, 0.1);
  box(tmp, brass, -0.783, 3.045, 1.41, 0.625, 0.067, 0.078);
  for (const [x, r, m] of [[0.982, 0.22, ivory], [0.33, 0.127, red], [-0.02, 0.093, amber]]) {
    disk(tmp, brass, x, 2.992, 1.354, r + 0.024, 0.096);
    disk(tmp, m, x, 2.992, 1.447, r, 0.126);
  }
  box(tmp, dark, 1.034, 3.101, 1.516, 0.025, 0.125, 0.016).rotation.z = -0.48;
  const flecks = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 7), dark, 450), obj = new THREE.Object3D();
  for (let i = 0; i < 450; i++) {
    obj.position.set((rnd() - 0.5) * 2.91, 0.37 + rnd() * 2.985, 1.262);
    obj.scale.setScalar(0.004 + 0.013 * rnd()); obj.scale.y *= 0.7; obj.updateMatrix(); flecks.setMatrixAt(i, obj.matrix);
  }
  tmp.add(flecks);
  await breath();
  // Барабан: тёмный диск, латунный обод и шесть невысоких рёбер, по которым видно вращение.
  const drum = group(body, 0, 1.534, 1.3), dt = new THREE.Group(); drum.add(dt);
  disk(dt, dark, 0, 0, -0.026, 1.082, 0.05);
  ring(dt, brass, 0, 0, 0.029, 1.076, 0.109);
  ring(dt, edge, 0, 0, 0.057, 0.937, 0.068);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI + 0.3; const b = box(dt, edge, Math.cos(a) * 0.61, Math.sin(a) * 0.61, 0.04, 0.38, 0.11, 0.07, 0.03); b.rotation.z = a; }
  await breath();
  const drumMerged = mergeByMaterial(dt, drum); for (const m of drumMerged) m.castShadow = false; dt.removeFromParent();
  await breath();
  // Дверца открыта влево, стекло прозрачное.
  const door = group(body, -1.119, 1.534, 1.49), dt2 = new THREE.Group(); door.add(dt2); door.rotation.y = -2.135;
  box(dt2, brass, 0, 0, 0, 0.208, 0.585, 0.213);
  ring(dt2, brass, 1.095, 0, 0, 1.016, 0.116);
  ring(dt2, edge, 1.095, 0, 0, 0.883, 0.044);
  const glass = mat('#87b3b0', 0.35); Object.assign(glass, { transparent: true, opacity: 0.31, depthWrite: false });
  mesh(dt2, new THREE.SphereGeometry(1, 32, 20).scale(0.868, 0.868, 0.136), glass, 1.095, 0, 0).castShadow = false;
  mergeByMaterial(dt2, door, null); dt2.removeFromParent(); // дверца повёрнута, поэтому не отсекаем её по нормали
  await breath();
  // Полотенца с поперечными складками и подшитым краем.
  // Сдвиг вперёд уводит волну от диска и рёбер барабана, а красное вынесено ещё дальше, чтобы соседи не прокалывали его каймой.
  const lift = 0.08;
  for (const [x, m, h, d] of [[-0.448, blue, 1.51, 0], [0.407, amber, 1.37, 0.03], [-0.04, red, 1.76, 0.49]]) {
    await breath();
    const path = new THREE.CatmullRomCurve3([[x, h, 1.302 + lift], [x - 0.093, h - 0.072, 1.53 + d + lift], [x, 0.919, 1.706 + d + lift], [x - 0.063, 0.27 + d / 3, 1.861 + d + lift], [x + 0.083, 0.128 + d / 3, 2.194 + d + lift], [x + 0.159, 0.167, 2.65 + d + lift]].map((a) => new THREE.Vector3(...a)));
    const surface = (u, t) => {
      const q = path.getPointAt(t), dir = path.getTangentAt(t), wave = 0.073 * Math.cos(u * 3.5 * PI + t * 2) + 0.04 * Math.sin(7 * t + u * 5);
      q.x += (u - 0.5) * (0.589 + 0.164 * t); q.y += wave * dir.z; q.z -= wave * dir.y; return q;
    };
    const geo = new THREE.PlaneGeometry(1, 1, 24, 36), P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) P.setXYZ(i, ...surface((i % 25) / 24, Math.floor(i / 25) / 36).toArray());
    geo.computeVertexNormals(); mesh(tmp, geo, m);
    for (const t of [0.914, 0.952, 1]) { const pts = Array.from({ length: 25 }, (_, i) => surface(i / 24, t).toArray()); cord(tmp, t === 1 ? m : ivory, pts, t === 1 ? 0.035 : 0.018); }
  }
  await breath();
  mergeByMaterial(tmp, body, null); tmp.removeFromParent(); // корпус качается: без отсечения, иначе нет боков и видно заднюю ножку
  await breath();
  // Сложенное бельё лежит у дальнего столба: перед барабаном нужно место для фигурки.
  const folds = new THREE.Group(), fx = phone ? 5.72 : 7.05; base.add(folds); shade(base, fx, -0.15, 2.1, 1.6, 0.45);
  for (const [i, m] of [cream, mint, blue].entries()) { const fold = box(folds, m, fx + i * 0.061, 0.155 + i * 0.302, -0.15, 1.43, 0.304, 0.904, 0.145); fold.rotation.y = 0.1 - i * 0.143; }
  mergeByMaterial(folds, base); folds.removeFromParent();
  return { base, body, drum, jigX: new Spring(0, 2.3, 0.45), jigZ: new Spring(0, 2.3, 0.45), jigY: new Spring(0, 1.6, 0.45), drumV: new Spring(0, 1.8, 0.35), scale: phone ? 0.78 : 1, x: phone ? 2.19 : 2.99 };
}

/* ---------- верёвка ---------- */
function buildRope(parent, cfg, phone, z = 0.178) {
  const seg = phone ? 32 : 56, rad = 8, rows = seg + 1, cols = rad + 1;
  const pos = new Float32Array(rows * cols * 3), nor = new Float32Array(rows * cols * 3), idx = [];
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * cols + j, b = a + cols, c = a + 1, d = b + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, ropeMat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m);
  const line = { ...cfg, srcItems: cfg.items, z, seg, rad, rows, cols, geo, mesh: m, items: [], countS: new Glide(0), extra: new Spring(0, 1.35, 0.42), load: 0, sagCur: SAG0 };
  line.sagAt = (count = line.countS.x, extra = line.extra.x) => SAG0 * (1 + WEIGHT * count + extra);
  line.yAt = (x, sag) => { const u = (x - line.left) / (line.right - line.left) * 2 - 1; return line.height - sag * (1 - u * u); };
  let lastSag = NaN;
  line.update = (sag) => {
    if (sag === lastSag) return; lastSag = sag;
    const { left, right, height, z: zz } = line; let k = 0;
    for (let i = 0; i < rows; i++) {
      const s = i / seg, u = s * 2 - 1, x = left + (right - left) * s, y = height - sag * (1 - u * u), slope = 4 * sag * u / (right - left), n = 1 / Math.sqrt(1 + slope * slope), nx = -slope * n, ny = n;
      for (let j = 0; j < cols; j++) {
        const a = j / rad * 2 * PI, c = Math.cos(a), sn = Math.sin(a), vx = nx * c, vy = ny * c, vz = sn;
        pos[k] = x + 0.041 * vx; pos[k + 1] = y + 0.041 * vy; pos[k + 2] = zz + 0.041 * vz;
        nor[k] = vx; nor[k + 1] = vy; nor[k + 2] = vz; k += 3;
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
  };
  line.update(line.sagAt(0, 0));
  return line;
}
function isPegClip(o) { return o.isGroup && o.children.length === 3 && o.children.filter((c) => c.material === oak).length === 2 && o.children.some((c) => c.material === brass); }

export async function makeStack({ stage, phone = stage.phone, hero }) {
  const rnd = seeded(31), scene = new THREE.Scene(), root = new THREE.Group(), waits = [hero.ready]; scene.add(root);
  const aspect0 = innerWidth / innerHeight, WIDE = aspect0 > 0.9;
  const LAY = WIDE ? {
    word: [5.49, 7.097, 7.79], hero: [8.32, 1.596, 1.273], drum: [4.66, 2.2],
    lines: [
      { left: 0.43, right: 11.106, height: 6.409, items: [['React', 1.492, 1.802], ['TypeScript', 3.697, 2.328], ['Next.js', 5.938, 1.859], ['PostgreSQL', 8.186, 2.412], ['PHP', 10.13, 1.442]] },
      { left: 5.132, right: 11.106, height: 3.897, items: [['Supabase', 6.258, 1.948], ['Python', 8.234, 1.742], ['Node.js', 10.078, 1.738]] },
    ],
  } : {
    word: [4, 11.31, 7.3], hero: [5.368, 1.596, 1.154], drum: [3.66, 2.02],
    lines: [
      { left: 0.34, right: 7.66, height: 10.016, items: [['React', 1.479, 2.04], ['TypeScript', 3.971, 2.634], ['Next.js', 6.46, 2.046]] },
      { left: 0.34, right: 7.66, height: 7.283, items: [['PostgreSQL', 1.966, 2.84], ['PHP', 4.548, 1.97], ['Supabase', 6.573, 1.84]] },
      { left: 3.88, right: 7.66, height: 4.489, items: [['Python', 4.925, 1.63], ['Node.js', 6.743, 1.562]] },
    ],
  };
  const HERO = { x: LAY.hero[0], z: LAY.hero[1], s: LAY.hero[2] };

  // Ждём, пока загрузятся общие текстуры войлока и дерева из набора островов.
  const texWaits = [], seenTex = new Set();
  for (const m of [red, blue, amber, navy, mint, cream, oak, walnut]) for (const tx of [m.map, m.normalMap]) {
    const img = tx?.image; if (!img || seenTex.has(img)) continue; seenTex.add(img);
    texWaits.push(img.decode ? img.decode().catch(() => {}) : Promise.resolve());
  }
  waits.push(Promise.all(texWaits));

  /* ---------- место мира, камера и свет ---------- */
  const home = cells[islands.stack.cell].pos, J = [home.x, FELT_Y + 1.0, home.z], JTo = [home.x - 0.15, FELT_Y, home.z - 1.15];
  function finalRel(a = stage.camera.aspect) {
    if (WIDE) {
      const halfH = Math.max(5.5, 10.1 / a), halfW = halfH * a, D = halfH / TAN15, tx = 6.3 + 0.195 * halfW, ty = 4.2;
      return { at: [tx, ty + D * Math.sin(13 * PI / 180), 0.6 + D * Math.cos(13 * PI / 180)], to: [tx, ty, 0.6], fov: 30 };
    }
    // На телефоне сверху справа две круглые кнопки 110×64: слово Stack стоит ниже 64 px и всё добро выше карточки.
    const halfH = Math.max(12.25, (8.3 / (2 * 0.8)) / a), D = halfH / TAN15, tx = 4.05, ty = 6.3 - 0.325 * halfH;
    const phone = { at: [tx, ty + D * Math.sin(4 * PI / 180), 0.5 + D * Math.cos(4 * PI / 180)], to: [tx, ty, 0.5], fov: 30 };
    if (uprightTablet()) return tabletFrame({ at: [4.05, 6.3 - 0.325 * 12.25 + (12.25 / TAN15) * Math.sin(4 * PI / 180), 0.5 + (12.25 / TAN15) * Math.cos(4 * PI / 180)], to: [4.05, 6.3 - 0.325 * 12.25, 0.5], fov: 30 }, [55, 92, 316, 490], innerHeight - 304);
    return phone;
  }
  const offX = WIDE ? 1.4 : -0.6, O = V(J[0] - offX, FELT_Y, J[2] - 5.5 - finalRel(aspect0).at[2]); root.position.copy(O);
  const finalView = () => { const f = finalRel(); return { at: f.at.map((x, i) => x + O.getComponent(i)), to: f.to.map((x, i) => x + O.getComponent(i)), fov: f.fov }; };

  await breath();
  scene.background = new THREE.Color('#0b6b4a'); scene.environment = stage.scene.environment; scene.environmentIntensity = 0.3;
  const lamp = new THREE.SpotLight('#ffe9d2', 4300, 0, phone ? 0.98 : 0.88, 0.75); lamp.position.set(-11, 21, phone ? 20 : 15).add(O); lamp.target.position.set(0.6, 1, phone ? 8 : 2.5).add(O); lamp.castShadow = true; lamp.shadow.mapSize.setScalar(phone ? 1024 : 2048); lamp.shadow.radius = phone ? 2.5 : 4.5; lamp.shadow.bias = -0.0002; lamp.shadow.normalBias = 0.03; lamp.shadow.camera.near = 8; lamp.shadow.camera.far = 60;
  const back = new THREE.DirectionalLight('#ffb9a0', 0.7); back.position.set(14, 9, -8).add(O); back.target.position.copy(O);
  const fill = new THREE.DirectionalLight('#fff0e4', 0.42); fill.position.set(9, 10, 22).add(O); fill.target.position.copy(O);
  scene.add(lamp, lamp.target, back, back.target, fill, fill.target);

  await breath();
  { // Войлок пола без углов переходит в стену.
    const prof = [[60, 0], [30, 0], [12, 0], [2, 0]]; for (let i = 0; i <= 16; i++) { const a = i / 16 * PI / 2; prof.push([-2.2 - 5 * Math.sin(a), 5 - 5 * Math.cos(a)]); } prof.push([-7.2, 14], [-7.2, 40]);
    const g = new THREE.PlaneGeometry(1, 1, 1, prof.length - 1), P = g.attributes.position, U = g.attributes.uv, col = new Float32Array(prof.length * 6), cF = new THREE.Color('#0e7756'), cW = new THREE.Color('#0b6b4a'), c = new THREE.Color(); let s = 0;
    for (let i = 0; i < prof.length; i++) {
      if (i) s += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); c.copy(cF).lerp(cW, ss(prof[i][1], 0, 3));
      for (let j = 0; j < 2; j++) { P.setXYZ(i * 2 + j, j ? 70 : -70, prof[i][1], prof[i][0]); U.setXY(i * 2 + j, (j ? 70 : -70) * 0.22, s * 0.22); col.set([c.r, c.g, c.b], (i * 2 + j) * 3); }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const floor = mesh(root, g, felt('#ffffff', 0.45, { vertexColors: true, side: THREE.DoubleSide })); floor.castShadow = false; floor.receiveShadow = true;
  }

  await breath();
  const main = new THREE.Group(); root.add(main);
  const washer = await buildWasher(main, !WIDE);
  await breath();
  const word = new THREE.Group(); main.add(word);
  {
    const tmp = new THREE.Group(); word.add(tmp);
    if (lang === 'ru') ruFelt(tmp, 'Stack', cream, LAY.word[0], LAY.word[1], -3.61, LAY.word[2], 2.22, threadGreen);
    else feltWord(tmp, 'Stack', cream, LAY.word[0], LAY.word[1], -3.61, LAY.word[2], 2.22, threadGreen);
    await breath();
    for (const m of mergeByMaterial(tmp, word)) m.castShadow = false; tmp.removeFromParent();
  }

  /* ---------- верёвки, столбы и вещи ---------- */
  await breath();
  const lines = [], posts = new Set();
  for (const cfg of LAY.lines) {
    await breath();
    const line = buildRope(main, cfg, !WIDE); lines.push(line);
    const postTmp = new THREE.Group(); main.add(postTmp);
    for (const x of [line.left, line.right]) {
      const yy = line.yAt(x, SAG0);
      for (const d of [-0.051, 0, 0.051]) ring(postTmp, ropeMat, x, yy + d, 0, 0.159, 0.03, true);
      if (posts.has(x)) continue; posts.add(x);
      cyl(postTmp, walnut, x, yy / 2 + 0.075, -0.019, 0.069, yy + 0.15);
      ball(postTmp, oak, x, yy + 0.16, -0.019, 0.114);
      cyl(postTmp, oak, x, 0.073, -0.019, 0.272, 0.146);
    }
    mergeByMaterial(postTmp, main); postTmp.removeFromParent();
    await breath();
  }
  for (const line of lines) line.initCount = line.srcItems.filter(([name]) => INITIAL.has(ITEM_NAMES.indexOf(name))).length;
  const items = ITEM_NAMES.map((name, idx) => ({
    name, idx, anchor: new THREE.Group(), g: null, line: null, x: 0, w: 0, s: 1, isInitial: INITIAL.has(idx), pegs: [], uni: null, cloth: null, metal: null,
    swing: new Soft(0, 1.25, 0.22), sway: new Soft(0, 1.1, 0.25), lag: new Spring(0, 0.6, 0.35), pull: new Soft(0, 0.5, 0.25), lump: new Glide(INITIAL.has(idx) ? 0 : 1),
    px: [0, 0], flags: {}, state: INITIAL.has(idx) ? 'hung' : 'pending',
  }));
  for (const line of lines) for (const [name, x, w] of line.srcItems) {
    await breath();
    const it = items[ITEM_NAMES.indexOf(name)], s = Math.min(1.2, w / GARMENT_WIDTHS[name]);
    it.line = line; it.x = x; it.w = w; it.s = s; line.items.push(it);
    const anchor = it.anchor; anchor.position.set(x, 0, 0.23); main.add(anchor);
    const uni = { uT: { value: 0 }, uLump: { value: it.isInitial ? 0 : 1 }, uLag: { value: 0 }, uPull: { value: 0 }, uWind: { value: 1 }, uPhase: { value: 0.7 + it.idx * 1.37 } };
    it.uni = uni; anchor.userData.uni = uni;
    await garment(anchor, GARMENT_ALIAS[name] ?? name, colors[name], 0, 0, w, 0);
    const g = anchor.children[anchor.children.length - 1]; g.position.z = 0; it.g = g;
    await breath();
    anchor.updateWorldMatrix(true, true);
    const invG = new THREE.Matrix4().copy(g.matrixWorld).invert(), clips = g.children.filter(isPegClip);
    if (clips.length === 1) { // у шапки одна прищепка в макете; ставим пару симметрично по краям купола
      const c0 = clips[0], c1 = c0.clone(true); c1.position.x = HAT_PEG_X; c1.rotation.z = HAT_PEG_X * 0.12; c0.position.x = -HAT_PEG_X; c0.rotation.z = -HAT_PEG_X * 0.12; g.add(c1); clips.push(c1);
    }
    const clothParts = [], metalParts = [], oakParts = [], builtClips = [], pegLocal = [];
    for (const clip of clips) {
      pegLocal.push([clip.position.x, clip.position.y, clip.position.z]);
      clip.updateWorldMatrix(true, true);
      if (it.isInitial) {
        clip.traverse((o) => {
          if (!o.isMesh) return; const gg = meshGeometryIn(o, invG, o.material === brass ? brass.color : null, 0.14);
          if (o.material === brass) metalParts.push(...gg); else oakParts.push(...gg);
        });
        g.remove(clip);
      } else { // Прищепку собираем в один меш: дерево и латунный кружок цветом вершин.
        const inv = new THREE.Matrix4().copy(clip.matrixWorld).invert(), parts = [];
        clip.traverse((o) => { if (o.isMesh) parts.push(...meshGeometryIn(o, inv, o.material === brass ? brass.color : WHITE, 0.14)); });
        for (const c of [...clip.children]) clip.remove(c);
        const pm = new THREE.Mesh(mergeList(parts), pegMat); pm.castShadow = false; pm.receiveShadow = true; clip.add(pm);
        clip.scale.setScalar(0.001); clip.visible = false; g.remove(clip);
        it.pegs.push({ clip, mesh: pm, scale: new Glide(0) }); builtClips.push(clip);
      }
    }
    it.px = pegLocal.length ? [pegLocal[0][0], pegLocal[1]?.[0] ?? pegLocal[0][0]] : [0, 0];
    const labelMeshes = new Set(), labelGroups = [];
    g.traverse((c) => { if (c.isGroup && c.children.length >= 3 && c.children.every((x) => x.isMesh && !x.isInstancedMesh && x.material === c.children[0].material)) { labelGroups.push(c); c.traverse((x) => { if (x.isMesh) labelMeshes.add(x); }); } });
    if (name === 'PHP') { // на носке вышито старое имя: убираем его и вышиваем PHP по той же поверхности ткани
      const old = labelGroups.find((c) => c.position.y < -0.5); if (old) old.removeFromParent();
    }
    g.traverse((o) => {
      if (!o.isMesh) return; const matm = o.material;
      if (matm === oak) oakParts.push(...meshGeometryIn(o, invG, null, 0.14));
      else if (matm === brass) metalParts.push(...meshGeometryIn(o, invG, brass.color, 0.14));
      else clothParts.push(...meshGeometryIn(o, invG, matm.color, labelMeshes.has(o) ? 0.15 : null)); // у букв оставляем лицевую сторону, порог низкий: на складках при 0.72 в буквах появлялись щели; ткань не режем — складки наклоняют нормаль вбок
    });
    if (name === 'PHP') {
      const cells = new Map();
      for (const geo of clothParts) {
        const p = geo.attributes.position, c = geo.attributes.color; if (!c) continue;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (x < -0.45 || x > 0.6 || y < -1.05 || y > -0.5 || z < -0.02) continue;
          if (c.getX(i) < 0.9 || c.getY(i) < 0.35 || c.getZ(i) > 0.15) continue; // только переднее полотно носка, без изнанки и заднего носка
          const key = Math.round(x / 0.01) + ',' + Math.round(y / 0.01), prev = cells.get(key);
          if (!prev || z > prev[2]) cells.set(key, [x, y, z]);
        }
      }
      const samples = [...cells.values()], ink = new THREE.Color(SOCK_INK), word = feltWord(g, 'PHP', felt(SOCK_INK), 0.07, -0.79, 0, 0.8, 0.4);
      word.traverse((o) => {
        if (!o.isMesh) return; const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const tx = 0.07 + p.getX(i), ty = -0.79 + p.getY(i); let sum = 0, wz = 0;
          for (const s of samples) { const w = 1 / (((s[0] - tx) ** 2 + (s[1] - ty) ** 2) ** 2 + 1e-8); sum += w; wz += w * s[2]; }
          p.setZ(i, p.getZ(i) + wz / sum + 0.006);
        }
        p.needsUpdate = true;
      });
      g.updateWorldMatrix(true, true);
      word.traverse((o) => { if (o.isMesh) clothParts.push(...meshGeometryIn(o, invG, ink, 0.15)); });
    }
    for (const clip of builtClips) g.add(clip);
    for (const c of [...g.children]) if (!builtClips.includes(c)) g.remove(c); // оставляем только слитые куски и прищепки
    const cloth = new THREE.Mesh(mergeList(clothParts), bendMaterial(colors[name], uni, false));
    if (name === 'Node.js') cloth.geometry.translate(0, HAT_LIFT, 0); // купол шапки поднимаем к прищепкам: верх ткани входит в их зажим
    cloth.castShadow = cloth.receiveShadow = true; g.add(cloth); it.cloth = cloth;
    if (metalParts.length) { const mm = new THREE.Mesh(mergeList(metalParts), bendMaterial(brass, uni, true)); mm.castShadow = false; mm.receiveShadow = true; g.add(mm); it.metal = mm; }
    if (oakParts.length) { const om = new THREE.Mesh(mergeList(oakParts), oak); om.castShadow = false; om.receiveShadow = true; g.add(om); }
    const sg0 = SAG0 * (1 + WEIGHT * line.initCount);
    it.homeY0 = line.yAt(x, sg0); it.sagInit = sg0; it.tilt = (line.yAt(x + 0.1, sg0) - line.yAt(x - 0.1, sg0)) * 5; g.rotation.z = it.tilt;
    await breath();
  }

  /* ---------- фигурка ---------- */
  const HEAD_Y = 1.39 * HERO.s, heroHome = [HERO.x, 0, HERO.z];

  /* ---------- пелена и состояние ---------- */
  const vc = [0.05, 0.41, 0.29];
  const veilMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uC: { value: new THREE.Vector3(...vc) }, uK: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy * 2., 0., 1.); }', fragmentShader: 'uniform vec3 uC; uniform float uK; void main() { gl_FragColor = vec4(uC, uK); }' });
  const veils = [scene, stage.scene].map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), veilMat); m.frustumCulled = false; m.renderOrder = 999; m.visible = false; s.add(m); return m; });
  const cam = still([0, 0, 0, 0, 0, 0, 38]), saved = { parent: null, p: V(), q: new THREE.Quaternion(), s: V(1, 1, 1) };
  let camReady = false;
  let mode = 'board', path = null, pt = 0, joint = -1, done = null, visitT = 0, T = 0, visits = 0, veil = 0, freshSwap = true;
  let act = null, nextAct = 0, nextAt = ACT_START, idle = null, idleCount = -1, idleNext = Infinity;
  const t1 = V(), t3 = V(), t4 = V(), probeP = V(), probeQ = new THREE.Quaternion();
  const pose = { rz: new Glide(0), rx: new Glide(0), yaw: new Glide(0), crouch: new Glide(0) }, POSE_KEYS = ['rz', 'rx', 'yaw', 'crouch'];
  const reach = { left: new Glide(0), right: new Glide(0) }, heroHit = new Spring(0, 1.4, 0.4), air = new Spring(0, 0.22, 1);
  const PEND = items.filter((o) => !o.isInitial);
  const wS = washer.scale, wX = washer.x;
  const DRUM_IN = V(wX + 0.36 * wS, 1.5 * wS, 0.95 * wS), GRAB = V(wX + 0.38 * wS, 1.5 * wS, 1.68 * wS);
  const sagDelta = (it) => { const ln = it.line, u = (it.x - ln.left) / (ln.right - ln.left) * 2 - 1; return -(ln.sagCur - it.sagInit) * (1 - u * u); };

  /* ---------- звук барабана: луп живёт, пока он крутится ---------- */
  let drumSfx = null, warming = false;
  const drumGain = (sp) => clamp(0.15 + sp * 0.07, 0.15, 0.5);
  const startDrum = (gain = 0.2) => { if (!drumSfx && !warming) drumSfx = sfx.loop('R28', { gain }); };
  const stopDrum = (fade = 0.35) => { if (drumSfx) { drumSfx.stop(fade); drumSfx = null; } };
  const washerKnock = (gain) => sfx.play('R09', { m: 'M4', gain, rate: clamp(1.12 - 0.14 * wS, 0.9, 1.15), pan: -0.22 });
  const itemPan = (it) => clamp((it.x - (WIDE ? 5.7 : 4.0)) * 0.06, -0.4, 0.4);

  /* ---------- прыжки: ног у фигурки нет, она скачет на подставке ---------- */
  const walk = { n: 0, t: 0, x0: 0, z0: 0, x1: 0, z1: 0, x: HERO.x, z: HERO.z, y: 0 }; let leap = null;
  const hops = (x0, z0, x1, z1) => { const d = Math.hypot(x1 - x0, z1 - z0); return d < 0.05 ? 0 : Math.max(1, Math.ceil(d / HOP_LEN)); };
  function hopTo(x, z) { const n = hops(walk.x, walk.z, x, z); Object.assign(walk, { n, t: 0, x0: walk.x, z0: walk.z, x1: x, z1: z }); return n * HOP; }
  /** Высокий прыжок на месте: h высота, up время взлёта. */
  function leapUp(h, up) { leap = { t: 0, h, up }; }
  function stepWalk(dt) {
    let inAir = 0; walk.y = 0;
    if (walk.n) {
      const was = Math.floor(walk.t / HOP); walk.t += dt; const i = Math.floor(walk.t / HOP + 1e-6); if (i > was) { hero.kick(1.5); sfx.play('R17', { gain: 0.47, rate: clamp(1.25 - 0.2 * HERO.s, 0.85, 1.25) }); }
      if (i >= walk.n) { walk.n = 0; walk.x = walk.x1; walk.z = walk.z1; } else {
        const u = clamp((walk.t - i * HOP - 0.05) / (HOP - 0.08), 0, 1), k = (i + u * u * (3 - 2 * u)) / walk.n; inAir = 4 * u * (1 - u); walk.y = 0.34 * inAir; walk.x = lerp(walk.x0, walk.x1, k); walk.z = lerp(walk.z0, walk.z1, k);
      }
    }
    if (leap) { leap.t += dt; const u = leap.t / leap.up; if (u >= 2) { const v = 2 * leap.h / leap.up; leap = null; hero.kick(3.2); sfx.play('R07', { gain: clamp(v * 0.055, 0.5, 0.9), rate: 0.9 }); } else { walk.y = leap.h * u * (2 - u); inAir = u > 1 ? 1.2 : 0; } }
    air.to(inAir).update(dt);
  }

  const settle = (ok) => { const d = done; done = null; d?.(ok); };
  const resetPose = () => { for (const k of POSE_KEYS) pose[k].set(0); reach.left.set(0); reach.right.set(0); air.set(0); };
  const setHeroAtHome = () => { Object.assign(walk, { n: 0, x: HERO.x, z: HERO.z, y: 0 }); leap = null; hero.root.position.set(HERO.x, 0, HERO.z); hero.root.rotation.set(0, 0, 0); };
  function resetItem(it) {
    it.flags = {}; it.swing.set(0); it.sway.set(0); it.lag.set(0); it.pull.set(0);
    it.anchor.rotation.set(0, 0, 0);
    if (it.isInitial) {
      it.state = 'hung'; it.lump.set(0); it.uni.uLump.value = 0; it.anchor.visible = true; it.anchor.position.set(it.x, it.homeY0, 0.23);
    } else {
      it.state = 'pending'; it.lump.set(1); it.uni.uLump.value = 1; it.anchor.visible = false; it.anchor.position.set(it.x, it.homeY0, 0.23);       for (const p of it.pegs) { p.scale.set(0); p.clip.scale.setScalar(0.001); p.clip.visible = false; }
    }
  }
  /** Вещи и верёвки как в начале визита. Фигурку не трогает: при сборке мира она занята на поле или в другом мире. */
  function resetThings() {
    act = null; nextAct = 0; nextAt = ACT_START; idle = null; idleCount = -1; idleNext = Infinity; visitT = 0;
    resetPose(); heroHit.set(0);
    for (const line of lines) { line.countS.set(line.initCount); line.extra.set(0); line.load = 0; line.sagCur = line.sagAt(); line.update(line.sagCur); }
    for (const it of items) resetItem(it);
  }
  function resetVisit() { resetThings(); setHeroAtHome(); hero.squash(0); hero.still(); }
  function hangInstantly(it) {
    it.state = 'hung'; it.flags = {};
    it.anchor.visible = true; it.anchor.position.set(it.x, it.homeY0, 0.23); it.anchor.rotation.set(0, 0, 0);
    it.lump.set(0); it.uni.uLump.value = 0; it.swing.set(0); it.sway.set(0); it.lag.set(0); it.pull.set(0);
    for (const p of it.pegs) { p.scale.set(1); p.clip.scale.setScalar(1); p.clip.visible = true; }
  }
  function finishEnterState() {
    for (const it of items) if (!it.isInitial) hangInstantly(it);
    for (const line of lines) { line.countS.set(line.items.length); line.extra.set(0); line.load = 0; line.sagCur = line.sagAt(); line.update(line.sagCur); }
    act = null; nextAct = PEND.length; idle = null; idleCount = -1; idleNext = visitT + 1.2;
    resetPose(); setHeroAtHome(); heroHit.set(0); hero.squash(0);
  }

  function swap(inside) {
    if (inside === api.active) return; api.active = inside;
    if (inside) {
      if (!camReady) { Object.assign(cam, still(flat(stage.view('board')))); camReady = true; }
      saved.parent = hero.root.parent; saved.p.copy(hero.root.position); saved.q.copy(hero.root.quaternion); saved.s.copy(hero.root.scale);
      root.add(hero.root); setHeroAtHome(); hero.root.quaternion.identity(); hero.root.scale.setScalar(HERO.s); hero.lag = 0; hero.look(0, -0.08, 0.4); // голова поворачивается плавно, без мелкой тряски от рывков корпуса
      if (freshSwap) resetVisit();
      if (!warming) sfx.play('R12', { gain: 0.4, rate: 0.95 });
      hero.root.updateMatrixWorld(true); hero.still(); if (hero.arms.grow.x < 0.01) hero.arms.show(0.6);
    } else {
      stopDrum(0.4);
      if (act) { // ушли посреди работы: вещь к следующему взгляду уже висит
        const it = act.it, ln = it.line; hangInstantly(it); ln.countS.set(ln.items.filter((o) => o.state === 'hung').length); ln.extra.set(0); ln.load = 0; ln.sagCur = ln.sagAt(); ln.update(ln.sagCur);
        act = null; nextAt = visitT + 1; if (nextAct >= PEND.length) idleNext = visitT + 2;
      }
      if (idle) { idle = null; idleNext = visitT + 2; }
      for (const p of puffs) p.visible = false; resetPose(); leap = null; walk.n = 0; walk.x = HERO.x; walk.z = HERO.z;
      heroHit.set(0); hero.arms.grow.set(0); hero.squash(0);
      (saved.parent ?? stage.scene).add(hero.root); hero.root.position.copy(saved.p); hero.root.quaternion.copy(saved.q); hero.root.scale.copy(saved.s);
    }
    hero.root.updateMatrixWorld(true); hero.still();
  }
  const go = (keys, jt) => { path = new Path({ p: [...cam.p], v: [...cam.v], a: [...cam.a] }, keys); pt = 0; joint = jt; return new Promise((r) => { done = r; }); };
  const boardHero = () => hero.root.parent === root ? saved : { p: hero.root.position };
  function enter({ from } = {}) {
    if (mode === 'in' || mode === 'enter') return Promise.resolve(mode === 'in');
    settle(false); if (mode === 'board') { Object.assign(cam, still(flat(from ?? stage.view('board')))); camReady = true; }
    const fresh = mode === 'board', quick = visits > 0; mode = 'enter'; const f = finalView();
    if (api.active) { hero.arms.show(0.5); return go([{ t: 1.25, p: flat(f) }], -1); }
    const h = boardHero().p, k = quick || !fresh ? 0.74 : phone ? 1.04 : 1, s = hero.root.scale.x; visits++; freshSwap = fresh;
    hero.look(0.34, 0.5, 0.8);
    if (!fresh && cam.p[2] < h.z + 11) return go([{ t: 0.85, p: [h.x + 2.35, 4.8, h.z + 3.1, h.x + 0.6, 0.9, h.z - 1.6, 36] }, { t: 1.25, p: [...J, ...JTo, 36] }, { t: 2.2, p: flat(f) }], 1.25);
    return go([
      { t: 1.05 * k, p: [h.x + 3.6, 9.2, h.z + 9.6, h.x + 0.1, 0.2 + 1.15 * s, h.z, 36] },
      { t: 1.34 * k, p: [h.x + 2.35, 4.8, h.z + 3.1, h.x + 0.6, 0.9, h.z - 1.6, 36] },
      { t: 1.73 * k, p: [...J, ...JTo, 36] },
      { t: 2.68 * k, p: flat(f) }], 1.73 * k);
  }
  function exit({ to } = {}) {
    if (mode === 'board' || mode === 'exit') return Promise.resolve(mode === 'board'); settle(false); const q = mode === 'enter' ? 1.28 : 1; mode = 'exit';
    const b = flat(to ?? stage.view('board')), h = boardHero().p;
    if (!api.active) { hero.look(0, 0, 0.6); return go([{ t: 1.25, p: b }], -1); }
    if (!act && !idle) { hero.look(0.2, 0.25, 1); hero.arms.hide(0.72); } // занятые руки не прячем на виду: их уберёт пелена
    const c = cam.p;
    return go([
      { t: (q > 1 ? 0.57 : 0.5) * q, p: [lerp(c[0], J[0], 0.42) - 0.9, lerp(c[1], J[1], 0.4), lerp(c[2], J[2], 0.34), lerp(c[3], J[0], 0.4) - 0.5, FELT_Y + 0.4, lerp(c[5], J[2], 0.52), 35] },
      { t: 0.86 * q, p: [J[0] - 0.1, J[1] + 0.05, J[2] + 0.1, JTo[0] + 0.1, FELT_Y, JTo[2] + 0.15, 36] },
      { t: 1.2 * q, p: [h.x + 3.9, 5.6, h.z + 5.4, h.x + 0.5, 1.2, h.z - 0.6, 37] },
      { t: 1.95 * q, p: b }], 0.86 * q);
  }
  const arrive = () => { path = null; const ok = mode === 'enter' ? 'in' : 'board'; mode = ok; if (ok === 'board') hero.look(0, 0, 0.6); settle(true); };
  const move = (dt) => {
    if (path) {
      const before = pt; pt = Math.min(path.end, pt + dt); path.at(pt, cam);
      if (joint >= 0 && before < joint - WHOOSH && pt >= joint - WHOOSH) sfx.play('R03');
      if (joint >= 0 && before < joint && pt >= joint) { swap(mode === 'enter'); if (mode === 'exit') { hero.look(0.8, 0.35, 0); hero.look(0.3, 0.3, 0.8); hero.kick(1.6); } }
      veil = joint < 0 ? 0 : pt < joint ? ss(pt, joint - 0.15, joint - 0.01) : 1 - ss(pt, joint + 0.01, joint + 0.19);
      if (pt >= path.end) { const e = path.K.at(-1).p; Object.assign(cam, still(e)); arrive(); }
    } else if (veil) veil = 0;
    veilMat.uniforms.uK.value = veil; for (const v of veils) v.visible = veil > 0.001;
  };

  /* ---------- вешает бельё: достал из барабана, допрыгал, подпрыгнул и накинул на верёвку ---------- */
  // Точки в системе туловища: где держит комок у груди и откуда отпускает его в прыжке.
  const HOLD = V(0, 0.5, 0.84), UP = V(0, 1.0, 1.02), SIDE = 1.0;
  const gaze = (x, y, time = 0.9, depth = 2.4) => hero.look(clamp(Math.atan2(x - walk.x, depth) - pose.yaw.x, -0.8, 0.8), clamp(Math.atan2(y - walk.y - HEAD_Y, depth + 0.6), -0.4, 0.58), time);
  const spotFor = (it) => { const gap = 1.1 * HERO.s / 1.273, side = Math.abs(it.x - gap - HERO.x) <= Math.abs(it.x + gap - HERO.x) ? 1 : -1; return { side, x: it.x - side * gap }; };
  function startAction() {
    const it = PEND[nextAct++], { side, x } = spotFor(it), z = HERO.z - 0.2, [dx, dz] = LAY.drum, f = {};
    const come = hopTo(dx, dz), take = come + 0.36, go = take + 0.62, jump = go + hops(dx, dz, x, z) * HOP + 0.36;
    const h = Math.max(0.6, it.homeY0 - 0.42 - (0.19 + UP.y) * HERO.s), up = 0.36 + 0.055 * h, rel = jump + 0.84 * up;
    act = { it, side, x, z, f, t: 0, come, take, go, jump, h, up, rel, hung: rel + FLY, land: jump + 2 * up, from: V(), vy: 0 };
    act.end = Math.max(act.land, act.hung) + 0.75;
    it.state = 'acting'; it.anchor.visible = false; it.lump.set(1); it.swing.set(0); it.sway.set(0); it.lag.set(0); it.pull.set(0);
    for (const p of it.pegs) { p.scale.set(0); p.clip.visible = false; }
    pose.yaw.to(-0.4, 0.5);
  }
  const once = (a, name, at) => { if (a.f[name] || a.t < at) return false; return a.f[name] = true; };
  function stepAction(a, dt) {
    a.t += dt; const { it, side, t } = a;
    if (once(a, 'lean', a.come - 0.12)) { pose.yaw.to(-0.42, 0.4); pose.rz.to(0.16, 0.4); reach.right.to(1, 0.42); }
    if (once(a, 'tug', a.take)) { washer.drumV.goal = clamp(washer.drumV.goal + 1.1, -8, 8); washer.jigZ.goal = clamp(washer.jigZ.goal + 0.04, -0.22, 0.22); pose.rz.to(-0.05, 0.45); reach.left.to(1, 0.5); washerKnock(0.72); startDrum(); }
    if (once(a, 'go', a.go)) { hopTo(a.x, a.z); pose.rz.to(0, 0.4); pose.yaw.to(side * 0.55, 0.7); }
    if (once(a, 'crouch', a.jump - 0.32)) { pose.crouch.to(0.17, 0.26); pose.yaw.to(side * SIDE, 0.4); }
    if (once(a, 'jump', a.jump)) { leapUp(a.h, a.up); pose.crouch.to(-0.12, 0.16); }
    if (once(a, 'open', a.rel - 0.12)) it.lump.to(0, 0.42);
    if (once(a, 'free', a.rel + 0.1)) { reach.left.to(0, 0.6); reach.right.to(0, 0.6); pose.crouch.to(0, 0.3); pose.yaw.to(side * 0.45, 0.8); }
    if (once(a, 'hung', a.hung)) { it.state = 'hung'; it.line.countS.to(it.line.countS.goal + 1, 0.9); it.line.load = Math.min(0.6, it.line.load + 0.5); it.swing.goal = clamp(it.swing.goal + side * 0.2, -0.35, 0.35); it.sway.goal = clamp(it.sway.goal + 0.14, -0.2, 0.2); it.pull.goal = clamp(it.pull.goal + 0.1, -0.15, 0.15); sfx.play('R12', { gain: 0.58, rate: clamp(1.35 - 0.16 * it.w, 0.85, 1.25), pan: itemPan(it) }); sfx.play('R10', { gain: 0.4, rate: 1.15, pan: itemPan(it) }); }
    for (const [i, p] of it.pegs.entries()) if (once(a, 'peg' + i, a.hung + 0.04 + 0.14 * i)) { p.scale.to(1, 0.24); sfx.play('R29', { gain: 0.42, rate: 1.06, pan: itemPan(it) }); }
    if (t < a.take) gaze(GRAB.x, GRAB.y, 0.7); else if (t < a.go + 0.2) hero.look(0, -0.1, 0.8); else if (t < a.jump - 0.4) gaze(it.x, it.homeY0 - 1, 0.7); else gaze(it.x, it.homeY0 - 0.5, 0.6);
    if (t >= a.end) {
      act = null; pose.yaw.to(0, 0.7);
      if (nextAct < PEND.length) nextAt = visitT + 0.35; else idleNext = visitT + hopTo(HERO.x, HERO.z) + 2;
    }
  }
  /** Где вещь сейчас: в барабане, в руках, в полёте. Вызывать после обновления фигурки. */
  function placeItem(a) {
    const { it, t } = a, p = it.anchor.position, r = clamp((t - a.rel + RAISE) / RAISE, 0, 1);
    a.hold = t3.lerpVectors(HOLD, UP, r * r);
    if (t < a.rel) {
      hero.body.localToWorld(t4.copy(a.hold)).sub(O);
      p.lerpVectors(DRUM_IN, GRAB, ss(t, a.take - 0.04, a.take + 0.16)).lerp(t4, minJerk((t - a.take - 0.06) / 0.52));
      it.anchor.visible = t >= a.take - 0.04; a.from.copy(p); a.t0 = t; a.vy = a.h / a.up * 2 * (1 - (t - a.jump) / a.up) + 2 * (UP.y - HOLD.y) * HERO.s / RAISE;
    } else { // от рук до верёвки: дуга с той же скоростью, что была у кистей
      const T1 = a.hung - a.t0, u = clamp((t - a.t0) / T1, 0, 1), y1 = it.homeY0 + sagDelta(it), k = ss(u), dy = y1 - a.from.y, v = Math.max(a.vy * T1, 2 * dy + 0.9 * Math.sqrt(Math.max(0.1, dy)));
      p.set(lerp(a.from.x, it.x, k), a.from.y + v * u + (dy - v) * u * u, lerp(a.from.z, 0.23, k));
    }
  }

  /* ---------- холостая жизнь: набирает воздух и дует на бельё ---------- */
  const IDLE_ITEMS = WIDE ? [6, 7, 5, 3, 4, 2] : [7, 5, 2, 1, 4, 6], CUP = V(0, 0.95, 0.99);
  const puffs = Array.from({ length: 4 }, () => { const m = mesh(main, new THREE.SphereGeometry(0.13, 14, 10), cream); m.visible = false; return m; });
  function startIdle() {
    const it = items[IDLE_ITEMS[++idleCount % IDLE_ITEMS.length]], { side, x } = spotFor(it), come = hopTo(x, HERO.z);
    idle = { it, side, f: {}, t: 0, come, blow: come + 0.95, end: come + 2.7 }; pose.yaw.to(side * 0.4, 0.6);
  }
  function stepIdle(a, dt) {
    a.t += dt; const { it, side, t } = a, k = ss(t, a.blow, a.blow + 0.15) * (1 - ss(t, a.blow + 0.6, a.blow + 0.95));
    if (once(a, 'breath', a.come + 0.2)) { pose.crouch.to(-0.15, 0.65); pose.rx.to(-0.1, 0.65); reach.left.to(1, 0.6); reach.right.to(1, 0.6); }
    if (once(a, 'blow', a.blow - 0.06)) { pose.crouch.to(0.14, 0.5); pose.rx.to(0.05, 0.4); sfx.play('R27', { gain: 0.4, pan: itemPan(it) }); }
    if (once(a, 'rest', a.blow + 0.95)) { pose.crouch.to(0, 0.6); pose.rx.to(0, 0.6); reach.left.to(0, 0.7); reach.right.to(0, 0.7); }
    if (k > 0) for (const o of it.line.items) { if (!o.anchor.visible) continue; const f = k * dt * Math.exp(-Math.abs(o.x - it.x) / 1.3), w = 0.75 + 0.25 * Math.sin(t * 17); o.swing.goal = clamp(o.swing.goal + side * 0.75 * f * w, -0.35, 0.35); o.sway.goal = clamp(o.sway.goal + 0.9 * f * w, -0.3, 0.3); }
    gaze(it.x, it.homeY0 - 0.9, 0.8);
    if (t >= a.end) { idle = null; pose.yaw.to(0, 0.7); idleNext = visitT + hopTo(HERO.x, HERO.z) + 2.2 + 1.6 * rnd(); }
  }
  function placePuffs(a) {
    for (const [i, m] of puffs.entries()) {
      const u = a ? (a.t - a.blow - i * 0.16) / 0.55 : -1; m.visible = u > 0 && u < 1; if (!m.visible) continue;
      hero.head.localToWorld(t3.set(0, 0.74, 1.0)).sub(O); m.position.set(lerp(t3.x, a.it.x, u), lerp(t3.y, a.it.homeY0 - 0.8 * a.it.s, u) + 0.1 * Math.sin(u * 6 + i), lerp(t3.z, 0.5, u)); m.scale.setScalar(Math.sin(PI * Math.sqrt(u)) * (1 - 0.12 * i));
    }
  }

  /* ---------- жизнь мира ---------- */
  /** Кисть: от покоя к точке в системе туловища. В воздухе руки сами взлетают. */
  function placeArm(arm, side, k, to, grow) {
    arm.target.copy(arm.rest); arm.target.y += 0.3 * air.x * (1 - k); arm.target.x += side * 0.05 * air.x * (1 - k); if (to) arm.target.lerp(to, k);
    arm.target.z += 0.1 * Math.sin(PI * k); arm.sag = lerp(0.16, 0.07, k); arm.place(grow);
  }
  const palm = V(), lastPalm = { left: V(), right: V() };
  function live(dt) {
    T += dt; visitT += dt;
    if (!act && !idle && mode !== 'exit' && dt > 0) { if (nextAct < PEND.length) { if (visitT >= nextAt) startAction(); } else if (visitT >= idleNext) startIdle(); }
    if (act) stepAction(act, dt); else if (idle) stepIdle(idle, dt); else if (!walk.n) hero.look(0.07, 0.05, 1.4);
    for (const line of lines) { line.countS.update(dt); line.load *= Math.exp(-dt * 1.9); line.extra.goal += (line.load - line.extra.goal) * (1 - Math.exp(-dt * 9)); line.extra.update(dt); if (Math.abs(line.extra.x) < 2e-4 && Math.abs(line.extra.v) < 2e-4) line.extra.set(0); line.sagCur = line.sagAt(); line.update(line.sagCur); }
    washer.jigX.goal *= Math.exp(-dt * 1.4); washer.jigZ.goal *= Math.exp(-dt * 1.4); washer.jigY.goal *= Math.exp(-dt * 1.6); washer.drumV.goal *= Math.exp(-dt * 1.6);
    washer.jigX.update(dt); washer.jigZ.update(dt); washer.jigY.update(dt); washer.drumV.update(dt);
    settleSpring(washer.jigX); settleSpring(washer.jigZ); settleSpring(washer.jigY); settleSpring(washer.drumV);
    const sp = Math.abs(washer.drumV.x);
    if (drumSfx) {
      drumSfx.set(drumGain(sp), clamp(0.9 + sp * 0.03, 0.9, 1.15));
      if (sp < 0.12 && Math.abs(washer.drumV.goal) < 0.08) stopDrum();
    } else if (!warming && sp > 0.12) startDrum(drumGain(sp));
    washer.drum.rotation.z = washer.drumV.x;
    washer.body.rotation.set(washer.jigX.x, 0, washer.jigZ.x);
    washer.body.position.y = washer.jigY.x * 0.1;

    stepWalk(dt); for (const k of POSE_KEYS) pose[k].update(dt); reach.left.update(dt); reach.right.update(dt);
    hero.root.position.set(walk.x, walk.y, walk.z); hero.root.rotation.set(pose.rx.x, pose.yaw.x, pose.rz.x);
    heroHit.goal *= Math.exp(-dt * 1.5); heroHit.update(dt); settleSpring(heroHit); hero.squash(clamp(heroHit.x + pose.crouch.x, -0.35, 0.42));
    hero.update(dt); hero.root.updateMatrixWorld(true);

    for (const it of items) {
      it.swing.goal *= Math.exp(-dt * 1.9); it.sway.goal *= Math.exp(-dt * 2.2); it.pull.goal *= Math.exp(-dt * 3.2);
      it.swing.update(dt); it.sway.update(dt); it.pull.update(dt);
      settleSpring(it.swing); settleSpring(it.sway); settleSpring(it.pull);
      it.lag.goal = clamp(-it.swing.x * 1.45 - it.swing.v * 0.085, -0.7, 0.7); it.lag.update(dt); settleSpring(it.lag);
      const lv = it.lump.update(dt); it.uni.uT.value = T; it.uni.uLump.value = it.isInitial ? 0 : lv; it.uni.uLag.value = it.lag.x; it.uni.uPull.value = it.pull.x;
      for (const p of it.pegs) { const v = p.scale.update(dt); p.clip.scale.setScalar(Math.max(0.001, v)); p.clip.visible = v > 0.01; }
      if (it.state === 'hung') { it.anchor.visible = true; it.anchor.position.set(it.x, it.homeY0 + sagDelta(it), 0.23); }
      else if (act?.it === it) placeItem(act); else it.anchor.visible = false;
      if (it.anchor.visible) it.anchor.rotation.set(it.sway.x, 0, it.swing.x);
    }
    placePuffs(idle);

    if (act) {
      if (act.t < act.rel) { palm.copy(act.t < act.take ? GRAB : act.it.anchor.position).add(O); hero.body.worldToLocal(palm); lastPalm.left.set(palm.x + 0.3, palm.y - 0.1, palm.z); lastPalm.right.set(palm.x - 0.3 * ss(act.t, act.take, act.take + 0.5), palm.y - 0.1, palm.z); }
      else { const e = 0.14 * (1 - Math.exp(-(act.t - act.rel) * 14)); lastPalm.left.set(0.3 + e * 0.6, UP.y - 0.1 + e, UP.z - e * 0.4); lastPalm.right.set(-0.3 - e * 0.6, UP.y - 0.1 + e, UP.z - e * 0.4); }
    } else if (idle) { lastPalm.left.set(0.36, CUP.y, CUP.z); lastPalm.right.set(-0.36, CUP.y, CUP.z); }
    placeArm(hero.arms.left, 1, reach.left.x, lastPalm.left, hero.arms.grow.x); placeArm(hero.arms.right, -1, reach.right.x, lastPalm.right, hero.arms.grow.x);
  }

  /** Живой ответ на нажатие. Для вещей возвращает название технологии. */
  const poke = (name, x = rnd() - 0.5) => {
    if (!api.active || !name) return false; const k = Math.sign(x || 1);
    if (name === 'machine') {
      washer.drumV.goal = clamp(washer.drumV.goal + k * 2.3, -8, 8); washer.jigZ.goal = clamp(washer.jigZ.goal - k * 0.09, -0.09, 0.09); washer.jigX.goal = clamp(washer.jigX.goal + 0.032, -0.04, 0.04); washer.jigY.goal = clamp(washer.jigY.goal + 0.38, -0.4, 0.65);
      washerKnock(0.85); startDrum();
      hero.look(k * 0.12, 0.02, 1.75); return true;
    }
    if (name === 'hero') { heroHit.goal = clamp(heroHit.goal + 0.24, -0.32, 0.38); hero.look(0.08, 0.08, 1.75); sfx.play('R07', { gain: 0.9, rate: 0.85 }); return true; }
    const m = /^item(\d+)$/.exec(name);
    if (m) {
      const i = +m[1]; if (i < 0 || i >= items.length) return false; const it = items[i];
      if (it.anchor.visible) {
        it.swing.goal = clamp(it.swing.goal + k * 0.24, -0.38, 0.38); it.sway.goal = clamp(it.sway.goal - k * 0.06, -0.2, 0.2); it.pull.goal = clamp(it.pull.goal + k * 0.08, -0.2, 0.2);
        for (const o of items) { if (o === it || !o.anchor.visible) continue; const same = o.line === it.line, dx = same ? Math.abs(o.x - it.x) : 2.4 + Math.abs(o.x - it.x) * 0.5, f = Math.exp(-dx / 1.9); o.swing.goal = clamp(o.swing.goal + k * 0.22 * f, -0.32, 0.32); }
        const other = lines[0] === it.line ? lines[1] : lines[0]; it.line.extra.load = Math.min(0.45, it.line.extra.load + 0.09); if (other) other.extra.load = Math.min(0.45, other.extra.load + 0.03);
        const pan = itemPan(it), rate = clamp(1.35 - 0.16 * it.w, 0.85, 1.25);
        sfx.play('R12', { gain: 0.68, rate, pan });
        sfx.play('R29', { gain: 0.42, rate: 1.06, pan, delay: 0.03 });
        sfx.play('R10', { gain: 0.4, rate: 1.15, pan, delay: 0.12 });
      }
      return it.name;
    }
    return false;
  };
  const ray = new THREE.Raycaster(), ballS = new THREE.Sphere(), hitP = V();
  const pick = (x, y) => {
    if (!api.active) return null; stage.camera.updateMatrixWorld(); ray.setFromCamera({ x, y }, stage.camera); let best = null, near = 1e9;
    const test = (name, c, r) => { ballS.set(c, r); if (ray.ray.intersectSphere(ballS, hitP)) { const d = hitP.distanceTo(ray.ray.origin); if (d < near) { near = d; best = name; } } };
    for (const it of items) if (it.anchor.visible) test('item' + it.idx, t1.set(it.x, it.anchor.position.y - 0.8 * it.s, 0.34).add(O), 0.95 * it.s);
    test('hero', hero.head.localToWorld(t1.set(0, 0.7, 0)), 0.98);
    test('machine', t1.set(wX, 1.9 * wS, 0.1).add(O), 1.75 * wS);
    return best;
  };

  const view = { at: [0, 0, 0], to: [0, 0, 0], fov: 38 }, tmpCam = still(cam.p), pack = (p) => { for (let i = 0; i < 3; i++) { view.at[i] = p[i]; view.to[i] = p[i + 3]; } view.fov = p[6]; return view; };
  const layout = () => {};
  const api = {
    scene, root, active: false, ready: null, enter, exit, poke, pick, layout,
    get mode() { return mode; },
    camera(t) { return pack(t === undefined || !path ? cam.p : path.at(t, tmpCam).p); },
    finish() {
      if (path) {
        stopDrum(0.4);
        if (joint >= 0 && pt < joint) swap(mode === 'enter');
        pt = path.end; Object.assign(cam, still(path.K.at(-1).p)); veil = 0; const inside = mode === 'enter'; arrive();
        if (inside) finishEnterState();
        hero.finish(); move(0);
      }
    },
    resize() { if (mode === 'in') Object.assign(cam, still(flat(finalView()))); },
    update(dt) { move(dt); if (api.active) live(dt); else hero.update(dt); },
    render() { const c = api.camera(); stage.look(c.at, c.to, c.fov); stage.renderer.render(api.active ? scene : stage.scene, stage.camera); },
    async warm() {
      await api.ready;
      warming = true; swap(true);
      const vis = PEND.map((it) => it.anchor.visible);
      for (const it of PEND) { it.anchor.visible = true; it.anchor.position.set(it.x, it.homeY0, 0.23); it.uni.uLump.value = 0; for (const q of it.pegs) { q.clip.visible = true; q.clip.scale.setScalar(1); } }
      const c = finalView(); stage.look(c.at, c.to, c.fov); live(0); stage.renderer.render(scene, stage.camera);
      PEND.forEach((it, i) => { it.anchor.visible = vis[i]; }); swap(false); warming = false;
      hero.update(0);
    },
    probes() {
      const c = cam.p, o = { камера: c.slice(0, 3), 'точка взгляда': c.slice(3, 6), ...(hero.root.parent === root ? hero.probes() : {}) }; if (!api.active) return o;
      const w = (p) => [p.x + O.x, p.y + O.y, p.z + O.z];
      for (const it of items) if (it.anchor.visible) { it.anchor.localToWorld(probeP.set(0, -0.72 * it.s, 0)); o[it.name] = w(probeP); }
      for (let i = 0; i < lines.length; i++) { const l = lines[i], mx = (l.left + l.right) / 2; o['верёвка' + i] = [O.x + mx, O.y + l.yAt(mx, l.sagCur), O.z + l.z]; }
      o.машинка = w(washer.body.localToWorld(probeP.set(0, 3.6, 0))); o.барабан = washer.drum.getWorldQuaternion(probeQ).toArray();
      return o;
    },
    debug: { O, J, items, lines, washer, word, heroHome, final: finalView, view: finalRel, reach, pose, get visitT() { return visitT; }, get act() { return act; }, get idle() { return idle; }, get walk() { return walk; }, resetVisit, finishEnterState, get cam() { return cam; } },
  };
  api.ready = Promise.all(waits); resetThings(); return api;
}
