// Руки игрока: правая и левая кисть на костях, рукав синего вязаного свитера.
// Канонические оси кисти: пальцы +Y, ладонь смотрит в +Z, большой палец правой руки +X, левой -X. Начало в запястье.
import * as THREE from 'three';
import { Spring, SpringV3, clamp, lerp, ss } from './motion.js';
import { TOP } from './stage.js';
import binFile from './assets/hands.bin';
import { bytes } from './bytes.js';
import RIG from './assets/hands-rig.json';
import knitUrl from './assets/hands-knit.png';

export const HAND = 4.9; // масштаб кисти в сцене
const V3 = THREE.Vector3, Q = THREE.Quaternion, FING = ['index', 'middle', 'ring', 'pinky'], AX = new V3(1, 0, 0), AZ = new V3(0, 0, 1);

/* Позы. curl: четыре пары углов (основание, средние суставы) от указательного к мизинцу; thumb: [к ладони, сгиб, разворот];
   spread: веер пальцев; wrist: наклон кисти к ладони; live: сколько собственной жизни (дыхание, инерция); palm: 1 если предмет лежит в ладони, 0 если в кончиках. */
const POSES = {
  rest: { curl: [[0.22, 0.34], [0.3, 0.42], [0.36, 0.5], [0.42, 0.56]], thumb: [0.32, 0.18, 0], spread: 0.03, wrist: 0, live: 1, palm: 0 },
  open: { curl: [[-0.06, 0.1], [-0.03, 0.12], [0, 0.14], [0.04, 0.18]], thumb: [-0.12, 0.04, 0.02], spread: 0.11, wrist: -0.05, live: 0.8, palm: 0 },
  flat: { curl: [[-0.04, -0.02], [-0.03, 0], [-0.02, 0.02], [0, 0.04]], thumb: [0.05, 0.08, 0.05], spread: 0.04, wrist: 0, live: 0.3, palm: 1 },
  lid: { curl: [[0.017, 0.12], [0.036, 0.12], [0.072, 0.115], [0.104, 0.12]], thumb: [-0.13, 0, 0.45], spread: -0.05, wrist: 0, live: 0, palm: 1 },
  cup: { curl: [[0.62, 0.62], [0.66, 0.66], [0.7, 0.7], [0.74, 0.74]], thumb: [0.3, 0.38, 0.15], spread: -0.02, wrist: 0.1, live: 0.6, palm: 1 },
  fist: { curl: [[1.32, 1.5], [1.36, 1.52], [1.38, 1.54], [1.38, 1.54]], thumb: [1.0, 0.3, -0.05], spread: -0.02, wrist: 0, live: 0.7, palm: 1 },
  throw: { curl: [[0.04, 0.16], [0.06, 0.18], [0.1, 0.22], [0.16, 0.28]], thumb: [0, 0.05, 0], spread: 0.09, wrist: -0.12, live: 0.6, palm: 1 },
  pinch: { curl: [[0.87, 0.25], [0.85, 0.44], [0.78, 0.6], [0.74, 0.7]], thumb: [0.82, 0.12, -0.36], spread: -0.06, wrist: 0, live: 0.35, palm: 0 },
  sheet: { curl: [[1.02, 0], [0.85, 0], [0.76, 0.044], [0.62, 0.104]], thumb: [1.12, -0.12, -0.2], spread: 0, wrist: 0, live: 0, palm: 0 }, // лист за край: большой палец спереди, остальные сзади
  stroke: { curl: [[0.16, 0.14], [0.14, 0.14], [0.16, 0.16], [0.2, 0.2]], thumb: [0.12, 0.12, 0.05], spread: 0.03, wrist: 0, live: 0.3, palm: 1 },
};
const NCH = 15, pack = (p) => [...p.curl.flat(), ...p.thumb, p.spread, p.wrist, p.live, p.palm];
const LAG = [0, 0.05, 0.05, 0.11, 0.1, 0.17, 0.15, 0.23, 0.04, 0.09, 0.04, 0.02, 0, 0, 0]; // запаздывание каналов позы: кончики позже оснований, мизинец позже указательного

/** Несколько чисел, которые идут к цели полиномом пятой степени из любого текущего состояния: скорость и ускорение не рвутся даже при смене цели на ходу. */
class Glide {
  constructor(x) { this.n = x.length; this.x = [...x]; this.v = this.x.map(() => 0); this.a = this.x.map(() => 0); this.goal = [...x]; this.c = this.x.map(() => [0, 0, 0, 0, 0, 0]); this.T = this.x.map(() => 1); this.maxT = 1; this.t = 1e9; }
  to(goal, time, lag) {
    let maxT = 0;
    for (let i = 0; i < this.n; i++) {
      const T = Math.max(0.02, time * (1 + (lag ? lag[i] : 0))), D = goal[i] - this.x[i], V = this.v[i] * T, A = this.a[i] * T * T, c = this.c[i];
      c[0] = this.x[i]; c[1] = V; c[2] = A / 2; c[3] = 10 * D - 6 * V - 1.5 * A; c[4] = -15 * D + 8 * V + 1.5 * A; c[5] = 6 * D - 3 * V - 0.5 * A; this.T[i] = T; this.goal[i] = goal[i]; maxT = Math.max(maxT, T);
    }
    this.maxT = maxT; this.t = 0; return this;
  }
  set(x) { for (let i = 0; i < this.n; i++) { this.x[i] = this.goal[i] = x[i]; this.v[i] = this.a[i] = 0; } this.t = 1e9; return this; }
  update(dt) {
    this.t += dt;
    for (let i = 0; i < this.n; i++) {
      const T = this.T[i], u = this.t / T, c = this.c[i];
      if (u >= 1) { this.x[i] = this.goal[i]; this.v[i] = this.a[i] = 0; continue; }
      this.x[i] = c[0] + u * (c[1] + u * (c[2] + u * (c[3] + u * (c[4] + u * c[5]))));
      this.v[i] = (c[1] + u * (2 * c[2] + u * (3 * c[3] + u * (4 * c[4] + u * 5 * c[5])))) / T;
      this.a[i] = (2 * c[2] + u * (6 * c[3] + u * (12 * c[4] + u * 20 * c[5]))) / (T * T);
    }
    return this.x;
  }
  get done() { return this.t >= this.maxT; }
}

/* ---- геометрия ---- */
const mirQ = (q, left) => { if (left) { q.y = -q.y; q.z = -q.z; } return q; };
let bin = null; // приходит в makeHands до сборки рук
function handGeometry(left) {
  const { n, m, scale } = RIG, buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength); let o = 0;
  const pi = new Int16Array(buf, o, n * 3); o += n * 6; const ix = new Uint16Array(buf.slice(o, o + m * 6)); o += m * 6;
  const si = new Uint8Array(buf, o, n * 4), sw = new Uint8Array(buf, o + n * 4, n * 4), red = new Uint8Array(buf, o + n * 8, n), nail = new Uint8Array(buf, o + n * 9, n);
  const p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = pi[i * 3] * scale * (left ? -1 : 1); p[i * 3 + 1] = pi[i * 3 + 1] * scale; p[i * 3 + 2] = pi[i * 3 + 2] * scale; }
  if (left) for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } // зеркало выворачивает грани, порядок вершин возвращаем
  // кожа предплечья привязана к forearm.R, а за рукавом поворачивается forearm.R.001 в запястье: без этой замены предплечье торчало из рукава при каждом сгибе
  const from = RIG.bones.findIndex((b) => b.name === 'forearm.R'), to = RIG.bones.findIndex((b) => b.name === 'forearm.R.001'); for (let i = 0; i < si.length; i++) if (si[i] === from) si[i] = to;
  // предплечье глубоко в рукаве не рисуем: остаток чуть сужаем, чтобы он не доставал до подкладки
  for (let i = 0; i < n; i++) { const f = 1 - 0.24 * ss(-p[i * 3 + 1], 0.17, 0.42); p[i * 3] *= f; p[i * 3 + 2] = 0.03 + (p[i * 3 + 2] - 0.03) * f; }
  const keep = []; for (let i = 0; i < ix.length; i += 3) if (Math.max(p[ix[i] * 3 + 1], p[ix[i + 1] * 3 + 1], p[ix[i + 2] * 3 + 1]) > -0.42) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setAttribute('aRed', new THREE.BufferAttribute(red, 1, true)); g.setAttribute('aNail', new THREE.BufferAttribute(nail, 1, true));
  g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeVertexNormals(); g.setIndex(new THREE.BufferAttribute(new Uint16Array(keep), 1)); return g;
}
function skinMaterial(phone) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.56, sheen: 0.15, sheenColor: new THREE.Color('#ff9a78'), sheenRoughness: 0.5, specularIntensity: 0.7 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRed, aNail; varying float vRed, vNail; varying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRed = aRed; vNail = aNail; vBind = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vRed, vNail; varying vec3 vBind;
      float hh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
        return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mott = vn(vBind * 5.) * .6 + vn(vBind * 13.) * .4, redness = clamp(vRed * .85 + (mott - .5) * .55, 0., 1.);
        vec3 skinC = mix(vec3(.58, .335, .215), vec3(.46, .175, .12), redness);
        skinC = mix(skinC, vec3(.64, .33, .24), vNail); diffuseColor.rgb = skinC * diffuse;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + (mott - .5) * .12, .3, vNail);')
      .replace('#include <normal_fragment_maps>', phone ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
        { // поры и мелкие складки: рельеф по точке на коже, вдаль он гаснет
          float px = length(fwidth(vBind)), fade = (1. - vNail) * smoothstep(.02, .004, px);
          if (fade > .01) { float h0 = vn(vBind * vec3(44., 26., 44.)) * .6 + vn(vBind * 90.) * .4;
            vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float dx = dFdx(h0), dy = dFdy(h0);
            vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
            normal = normalize(abs(det) * normal - sign(det) * (dx * r1 + dy * r2) * .016 * fade); } }`)
      // свет немного заходит в тень и краснеет на границе, как в живой коже
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance', 'vec3 wrapL = vec3(.30, .11, .06); vec3 skinIrr = saturate((dot(geometryNormal, directLight.direction) + wrapL) / (1. + wrapL)) * directLight.color;\n\treflectedLight.directDiffuse += skinIrr'));
  };
  m.customProgramCacheKey = () => 'hand-skin' + (phone ? 1 : 0); return m;
}

/* ---- рукав ---- */
const NB = 20, CUFF = 0.18 * HAND, SL = 64, STEP = SL / (NB - 1); // костей в рукаве, отступ резинки от запястья, длина, шаг костей
function sleeveGeometry(left, phone) {
  const n = phone ? 72 : 120, ribs = phone ? 18 : 30, ph = (left ? [0.7, 3.9, 1.8, 5.2] : [2.4, 0.6, 4.4, 1.1]), rows = [[0.3, 0.335], [0.02, 0.35], [-0.03, 0.385], [-0.005, 0.425], [0.05, 0.445], [0.2, 0.452], [0.38, 0.452], [0.52, 0.455], [0.6, 0.485], [0.68, 0.55], [0.8, 0.61], [1, 0.655]];
  const L = SL / HAND, more = phone ? 44 : 80; for (let i = 1; i <= more; i++) { const s = 1 + (L - 1) * i / more; rows.push([s, 0.655 + 0.3 * (1 - Math.exp(-(s - 1) / 2.6))]); }
  const pos = [], uv = [], si = [], sw = [], ix = [];
  rows.forEach(([s, r], k) => {
    for (let i = 0; i <= n; i++) {
      const th = 2 * Math.PI * (i % n) / n, f = ss(s, 0.58, 1.15), fold = f * (0.05 * Math.sin(s * 4.3 + ph[0] + 1.3 * Math.sin(th + ph[1])) * (0.55 + 0.45 * Math.sin(th + ph[3])) + 0.026 * Math.sin(s * 9 + 2 * th + ph[2]) + 0.02 * Math.sin(3 * th + ph[3] + s * 2)), rib = k > 1 ? (1 - ss(s, 0.5, 0.75)) * 0.013 * Math.cos(ribs * th) : 0, rr = (r + fold + rib) * HAND;
      pos.push(rr * 1.1 * Math.cos(th) * (left ? -1 : 1), -s * HAND, rr * 0.94 * Math.sin(th)); uv.push(i / n * 18, s * HAND / 1.35);
      // квадратичный сплайн: вес делят три соседние кости, рукав гнётся без изломов; резинка жёстко сидит на запястье
      const x = Math.max(0, s * HAND - 0.62 * HAND) / STEP, c = Math.round(x), d = x - c, w = [0.5 * (0.5 - d) ** 2, 0.75 - d * d, 0.5 * (0.5 + d) ** 2];
      for (let j = 0; j < 3; j++) si.push(clamp(c - 1 + j, 0, NB - 1)); si.push(0); sw.push(...w, 0);
    }
  });
  const W = n + 1; for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * W + i, b = a + 1, c = a + W, d = c + 1; if (left) ix.push(a, c, b, b, c, d); else ix.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(ix); g.computeVertexNormals();
  const N = g.attributes.normal; for (let k = 0; k < rows.length; k++) { const a = k * W, b = a + n, v = new V3().fromBufferAttribute(N, a).add(new V3().fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
function sleeveMaterial(tex) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#28427c', roughness: 0.95, normalMap: tex, normalScale: new THREE.Vector2(0.55, 0.55), sheen: 0.3, sheenColor: new THREE.Color('#6f8bd0'), sheenRoughness: 0.55, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat kn = texture2D(normalMap, vNormalMapUv).b; diffuseColor.rgb *= mix(.42, 1.16, kn);') .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale; mapN.z = sqrt(max(.05, 1. - dot(mapN.xy, mapN.xy)));')); };
  m.customProgramCacheKey = () => 'hand-knit'; return m;
}

/* ---- одна рука ---- */
const _v = new V3(), _w = new V3(), _q = new Q(), _q2 = new Q(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), ONE = new V3(1, 1, 1);
const _g0 = new V3(), _g1 = new V3(), _g4 = new V3(), _wristL = new V3(), _chain = [], _rx = new V3(0, -1, 0);
const _setBone = (b, ax, a, left) => mirQ(b.quaternion.setFromAxisAngle(ax, a), left);
const _arm = { p: new V3(), e: new V3(), d0: new V3(), d: new V3(), g: new V3(), up: new V3(), X: new V3(), Y: new V3(), Z: new V3(), zh: new V3(), rX: new V3(), rZ: new V3() };
class Hand {
  constructor(left, mats, phone) {
    this.left = left; this.side = left ? -1 : 1; this.root = new THREE.Group(); this.root.name = left ? 'левая рука' : 'правая рука';
    const node = this.node = new THREE.Object3D(), rig = this.rig = new THREE.Object3D(); rig.scale.setScalar(HAND); node.add(rig); this.root.add(node);
    this.grip = new THREE.Object3D(); node.add(this.grip);
    // кости: у чужой руки и плеча работы нет, они лежат в покое; кисть и предплечье независимы, чтобы запястье гнулось от рукава
    const at = RIG.bones.map((b) => new V3(b.head[0] * this.side, b.head[1], b.head[2])), id = {}; RIG.bones.forEach((b, i) => { id[b.name] = i; });
    const bones = this.bones = RIG.bones.map((b, i) => { const o = new THREE.Bone(); o.name = b.name; o.position.copy(at[i]); return o; });
    RIG.bones.forEach((b, i) => { if (b.parent < 0 || b.name === 'hand.R' || b.name === 'forearm.R.001') rig.add(bones[i]); else { bones[b.parent].add(bones[i]); bones[i].position.sub(at[b.parent]); } });
    const inv = at.map((p) => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)), B = (n) => bones[id[n]], raw = (n) => new V3(...RIG.bones[id[n]].head);
    this.hand = B('hand.R'); this.fore = B('forearm.R.001');
    this.joints = FING.map((f, k) => ({ b: [1, 2, 3].map((k) => B(`f_${f}.0${k}.R`)), tip: this.pad(k).sub(at[id[`f_${f}.03.R`]]), axis: raw(`f_${f}.03.R`).sub(raw(`f_${f}.01.R`)).normalize().cross(AZ).normalize() }));
    this.thumb = { b: [1, 2, 3].map((k) => B(`thumb.0${k}.R`)), tip: this.pad(4).sub(at[id['thumb.03.R']]), axis: raw('thumb.03.R').sub(raw('thumb.02.R')).normalize().cross(AZ).normalize() };
    const mesh = this.mesh = new THREE.SkinnedMesh(handGeometry(left), mats.skin); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; rig.add(mesh); mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
    // рукав
    this.sb = Array.from({ length: NB }, () => { const o = new THREE.Bone(); this.root.add(o); return o; });
    const rest = (k) => (k ? 0.62 * HAND + k * STEP : 0); this.rest = this.sb.map((_, k) => rest(k));
    const sl = this.sleeve = new THREE.SkinnedMesh(sleeveGeometry(left, phone), mats.knit); sl.frustumCulled = false; sl.castShadow = sl.receiveShadow = true; this.root.add(sl);
    sl.bind(new THREE.Skeleton(this.sb, this.sb.map((_, k) => new THREE.Matrix4().makeTranslation(0, rest(k), 0))), new THREE.Matrix4());
    // состояние
    this.home = { pos: new V3(this.side * 15, 1, 44), quat: aim(new V3(-0.25 * this.side, 0.1, -1), new V3(0, -1, 0)) };
    this.base = new Glide([...this.home.pos.toArray(), ...this.home.quat.toArray()]); this.fing = new Glide(pack(POSES.rest)); this.job = null; this.wait = null; this._goal = new Array(7);
    this.elbow = null; this.shoulder = new V3(this.side * 26, 7, 58); this.elb = new SpringV3(this.elbowGoal(new V3()).sub(this.home.pos), 0.42, 0.9); // смещение локтя от запястья: рука не может обогнать свой локоть
    this.drag = new Spring(0, 0.34, 0.6); this.dragW = new Spring(0, 0.4, 0.75); this.t = left ? 1.7 : 0; this.twist = 0; this.pos = new V3(); this.quat = new Q(); this.settle(0); this.park();
  }
  pad(k) { const p = RIG.pads[k].p; return new V3(p[0] * this.side, p[1], p[2]); }
  /* --- команды --- */
  goalOf(pos, quat, out = new Array(7)) {
    const x = this.base.x;
    if (pos) { if (pos.isVector3) { out[0] = pos.x; out[1] = pos.y; out[2] = pos.z; } else { out[0] = pos[0]; out[1] = pos[1]; out[2] = pos[2]; } }
    else { out[0] = x[0]; out[1] = x[1]; out[2] = x[2]; }
    let qx, qy, qz, qw;
    if (quat) { if (quat.isQuaternion) { qx = quat.x; qy = quat.y; qz = quat.z; qw = quat.w; } else { qx = quat[0]; qy = quat[1]; qz = quat[2]; qw = quat[3]; } }
    else { const g = this.base.goal; qx = g[3]; qy = g[4]; qz = g[5]; qw = g[6]; }
    if (qx * x[3] + qy * x[4] + qz * x[5] + qw * x[6] < 0) { qx = -qx; qy = -qy; qz = -qz; qw = -qw; }
    out[3] = qx; out[4] = qy; out[5] = qz; out[6] = qw; return out;
  }
  interrupt() { const w = this.wait, j = this.job; this.wait = this.job = null; w?.(false); j?.done(false); }
  /** Отвести запястье в точку. Обещание: true, когда рука пришла; false, если дали другую команду. */
  move(pos, quat, time = 0.6) { this.wake(); this.interrupt(); this.base.to(this.goalOf(pos, quat), time); return new Promise((r) => { this.wait = r; }); }
  /** Вести запястье по функции времени. Начало подхватывается с текущего места и скорости. */
  follow(f, dur) {
    this.wake(); this.interrupt(); const B = this.base, at = (t, out = this._goal) => { const r = f(t); return this.goalOf(r.pos, r.quat, out); }, e = 1 / 240, a = at(0, []), b = at(Math.min(dur, e), []), c = at(Math.min(dur, 2 * e), []), off = new Glide(B.x.map((x, i) => x - a[i]));
    off.v = B.v.map((v, i) => v - (b[i] - a[i]) / e); off.a = B.a.map((v, i) => v - (c[i] - 2 * b[i] + a[i]) / (e * e)); off.to(a.map(() => 0), Math.min(0.4, dur * 0.6));
    return new Promise((done) => { this.job = { t: 0, dur, at, off, done }; });
  }
  resolvePose(p) { const cur = { ...POSES.rest }; if (typeof p === 'string') { if (!POSES[p]) throw new Error('нет такой позы: ' + p); return pack(POSES[p]); } const from = POSES[p.name] ?? null, g = this.fing.goal; return pack(from ? { ...from, ...p } : { curl: [0, 2, 4, 6].map((i) => [g[i], g[i + 1]]), thumb: g.slice(8, 11), spread: g[11], wrist: g[12], live: g[13], palm: g[14], ...(cur && p) }); }
  /** Прямое управление: каждый кадр владелец сам отдаёт место, поворот и каналы пальцев. Подхват с текущего положения сглажен. */
  drive(f) { return this.follow(f, Infinity); }
  /** Имя позы или поправка к текущей: { curl, thumb, spread, wrist, live, palm }, с полем name поправка к названной позе. */
  pose(p, time = 0.3) { this.fing.to(this.resolvePose(p), time / 1.1, LAG); return this; }
  /** Щепоть под предмет шириной d (в единицах сцены). */
  pinch(d = 1.8, time = 0.3) { return this.pose(pinchPose(d), time); }
  /** Где должно стоять запястье, чтобы точка хвата пришла в point. pose: поза, в которой держим. */
  wristFor(point, quat, p = null) { const g = p == null ? this.fing.goal : this.resolvePose(p); this.fk(g, 0, 0); const l = this.gripAt(g[14], _wristL); this.fk(this.fing.x, this.drag.x, this.dragW.x); return new V3().copy(point).sub(l.applyQuaternion(quat)); }
  place(pos, quat) { if (this.parked) this.show(); this.interrupt(); this.base.set(this.goalOf(pos, quat)); this.drag.set(0); this.dragW.set(0); this.settle(0); this.elb.set(this.elbowGoal(new V3()).sub(this.pos)); this.settle(0); return this; }
  hide() { if (this.parked && this._parkSkipped) this.syncPark(); this.root.visible = false; this.parked = false; this._parkSkipped = false; return this; }
  show() { const was = this.parked; this.root.visible = true; this.parked = false; if (was && this._parkSkipped) this.syncPark(); this._parkSkipped = false; return this; }
  /** Убрать за нижний край кадра. Рука не рисуется, пока не получит move, follow или place. */
  park() { this.elbow = null; this.place(this.home.pos, this.home.quat); this.fing.set(pack(POSES.rest)); this.root.visible = false; this.parked = true; this._parkSkipped = false; this._parkZ = this.shoulder.z; this._parkHomeZ = this.home.pos.z; this._parkElbow = this.elbow; this._parkElbSettled = true; return this; }
  wake() { if (this.parked) { this.show(); this.place(this.home.pos, this.home.quat); } }
  /** Довести кисть и рукав до состояния последнего кадра, пропущенного в покое. */
  syncPark() { this.settle(this.fing.x[13]); this.arm(); }
  finish() {
    if (this.parked && this._parkSkipped) this.syncPark();
    this._parkSkipped = false;
    const j = this.job, w = this.wait; this.job = this.wait = null; if (j) this.base.set(j.at(j.dur === Infinity ? j.t : j.dur)); else this.base.set(this.base.goal);
    this.fing.set(this.fing.goal); this.drag.set(0); this.dragW.set(0); this.settle(0); this.elb.set(this.elbowGoal(new V3()).sub(this.pos)); this.settle(0); j?.done(true); w?.(true);
  }
  /* --- кадр --- */
  update(dt) {
    if (dt <= 0) return; this.t += dt; const B = this.base; let end = null;
    if (this.parked && !this.job && !this.wait) {
      const quiet = this._parkZ === this.shoulder.z && this._parkHomeZ === this.home.pos.z && this._parkElbow === this.elbow && this._parkElbSettled
        && B.done && this.fing.done && this.drag.x === 0 && this.drag.v === 0 && this.drag.goal === 0 && this.dragW.x === 0 && this.dragW.v === 0 && this.dragW.goal === 0;
      if (quiet) { this._parkSkipped = true; return; }
      B.update(dt); this.fing.update(dt);
      _q.set(B.x[3], B.x[4], B.x[5], B.x[6]).normalize(); _v.set(0, 0, 1).applyQuaternion(_q); const push = clamp(-(B.a[0] * _v.x + B.a[1] * _v.y + B.a[2] * _v.z), -400, 400);
      this.drag.to(push * 0.0011); this.dragW.to(push * 0.00045); this.drag.update(dt); this.dragW.update(dt);
      this.pos.set(B.x[0], B.x[1], B.x[2]);
      const ex = this.elb.value.x, ey = this.elb.value.y, ez = this.elb.value.z;
      this.elb.to(this.elbowGoal(_w).sub(this.pos)); this.elb.update(dt);
      this._parkZ = this.shoulder.z; this._parkHomeZ = this.home.pos.z; this._parkElbow = this.elbow;
      this._parkElbSettled = this.elb.value.x === ex && this.elb.value.y === ey && this.elb.value.z === ez;
      this._parkSkipped = true; return;
    }
    if (this.parked) this._parkSkipped = false;
    if (this.job) {
      const j = this.job; j.t = Math.min(j.dur, j.t + dt); const g = j.at(j.t), o = j.off.update(dt);
      for (let i = 0; i < 7; i++) { const x = g[i] + o[i], v = (x - B.x[i]) / dt; B.a[i] = (v - B.v[i]) / dt; B.v[i] = v; B.x[i] = x; }
      if (j.t >= j.dur) { this.job = null; if (Math.hypot(B.v[0], B.v[1], B.v[2]) > 0.05 || Math.hypot(B.v[3], B.v[4], B.v[5], B.v[6]) > 0.01) B.to(g, 0.35); else { B.set(g); } end = j.done; }
    } else { B.update(dt); if (this.wait && B.done) { end = this.wait; this.wait = null; } }
    this.fing.update(dt);
    // инерция: пальцы и кисть отстают от запястья
    const live = this.fing.x[13]; _q.set(B.x[3], B.x[4], B.x[5], B.x[6]).normalize(); _v.set(0, 0, 1).applyQuaternion(_q); const push = clamp(-(B.a[0] * _v.x + B.a[1] * _v.y + B.a[2] * _v.z), -400, 400);
    this.drag.to(push * 0.0011); this.dragW.to(push * 0.00045); this.drag.update(dt); this.dragW.update(dt);
    this.settle(live); this.elb.to(this.elbowGoal(_w).sub(this.pos)); this.elb.update(dt); this.arm(); end?.(true);
  }
  elbowGoal(out) { if (this.elbow) return out.copy(this.elbow); const p = _v.set(this.base.x[0], this.base.x[1], this.base.x[2]); out.copy(this.shoulder); out.z = Math.max(out.z, p.z + 26); out.sub(p).normalize().multiplyScalar(24).add(p); out.y = Math.max(out.y, lerp(TOP + 6.2, TOP - 8, ss(out.z, 24, 36))); return out; }
  settle(live) {
    const x = this.base.x, t = this.t; this.pos.set(x[0], x[1], x[2]); this.quat.set(x[3], x[4], x[5], x[6]).normalize();
    this.node.position.copy(this.pos); this.node.position.y += live * 0.05 * Math.sin(t * 1.55); this.node.position.x += live * 0.025 * Math.sin(t * 0.83 + 1);
    this.node.quaternion.copy(this.quat).multiply(_q.setFromAxisAngle(AX, live * 0.012 * Math.sin(t * 1.55 - 0.6)));
    this.fk(this.fing.x, this.drag.x * live, this.dragW.x * live, live); this.gripAt(this.fing.x[14], this.grip.position); this.arm();
  }
  /** Повороты костей из каналов позы. */
  fk(g, drag, dragW, live = 0) {
    const L = this.left, J = this.joints;
    _setBone(this.hand, AX, g[12] + dragW, L);
    for (let k = 0; k < J.length; k++) {
      const j = J[k], br = live * 0.018 * Math.sin(this.t * 1.55 - 0.5 - k * 0.35), a = g[k * 2] + br + drag * (0.8 + k * 0.12), b = Math.max(-0.12, g[k * 2 + 1] + br + drag * 0.7);
      _q2.setFromAxisAngle(AZ, g[11] * (k - 1.2)); j.b[0].quaternion.setFromAxisAngle(j.axis, a).premultiply(_q2); mirQ(j.b[0].quaternion, L); _setBone(j.b[1], j.axis, b, L); _setBone(j.b[2], j.axis, b * 0.65, L);
    }
    const T = this.thumb; _q2.setFromAxisAngle(AZ, g[10]); T.b[0].quaternion.setFromAxisAngle(_v.set(0, 1, 0), -g[8] - drag * 0.3).multiply(_q2); mirQ(T.b[0].quaternion, L); _setBone(T.b[1], T.axis, g[9] + drag * 0.3, L); _setBone(T.b[2], T.axis, g[9] + drag * 0.3, L);
  }
  /** Подушечка пальца в осях запястья, в единицах сцены: 0..3 пальцы, 4 большой. */
  tipAt(k, out) {
    const j = k < 4 ? this.joints[k] : this.thumb, b = j.b[0];
    _m.compose(this.hand.position, this.hand.quaternion, ONE);
    _chain.length = 0; for (let p = b.parent; p && p !== this.hand; p = p.parent) _chain.push(p);
    for (let i = _chain.length - 1; i >= 0; i--) { const p = _chain[i]; _m.multiply(_m2.compose(p.position, p.quaternion, ONE)); }
    for (let i = 0; i < j.b.length; i++) { const bone = j.b[i]; _m.multiply(_m2.compose(bone.position, bone.quaternion, ONE)); }
    out.copy(j.tip); return out.applyMatrix4(_m).multiplyScalar(HAND);
  }
  gripAt(palm, out) { const a = this.tipAt(0, _g0), b = this.tipAt(1, _g1), t = this.tipAt(4, _g4); a.lerp(b, 0.4).lerp(t, 0.5); out.set(0.02 * this.side, 0.95, 0.42).multiplyScalar(HAND).applyQuaternion(this.hand.quaternion); return out.lerp(a, 1 - palm); }
  /** Рукав: направление плавно переходит от запястья к локтю, скрутка затухает к локтю. */
  arm() {
    const A = _arm, p = A.p, e = A.e, d0 = A.d0, d = A.d, g = A.g, up = A.up, X = A.X, Y = A.Y, Z = A.Z, rx = _rx;
    const nq = this.node.quaternion, down = _w.set(0, -1, 0).applyQuaternion(nq);
    p.copy(this.node.position); e.copy(p).add(this.elb.value); d0.copy(e).sub(p).normalize().lerp(down, 0.5).normalize(); d.copy(d0); up.set(0, 0, 1).applyQuaternion(nq);
    // предплечье кисти смотрит туда же, куда резинка
    this.fore.quaternion.setFromUnitVectors(_v.copy(down), d0).multiply(nq).premultiply(_q2.copy(nq).invert());
    // скрутка запястья относительно спокойного предплечья, без перескока через пол-оборота
    X.crossVectors(_v.copy(d0).negate(), up).normalize(); A.zh.crossVectors(X, _v); A.rX.crossVectors(_v, rx).normalize(); A.rZ.crossVectors(A.rX, _v); let tw = Math.atan2(A.zh.dot(A.rX), A.zh.dot(A.rZ)); while (tw - this.twist > Math.PI) tw -= 2 * Math.PI; while (tw - this.twist < -Math.PI) tw += 2 * Math.PI; this.twist = tw;
    let s = 0; p.addScaledVector(d0, 0);
    for (let k = 0; k < NB; k++) {
      const to = k ? this.rest[k] + CUFF : CUFF, m = 4, h = (to - s) / m;
      for (let i = 0; i < m; i++) { g.copy(e).sub(p); const near = 0.5 * ss(g.length(), 3, 10) * (1 - ss(s, 18, 24)); if (near > 0) d.lerp(_v.copy(d0).lerp(g.normalize(), ss(s, CUFF + 1, 15)), near).normalize(); p.addScaledVector(d, h); s += h; }
      Y.copy(d).negate(); X.crossVectors(Y, rx).normalize(); Z.crossVectors(X, Y); this.sb[k].quaternion.setFromRotationMatrix(_m.makeBasis(X, Y, Z)); this.sb[k].quaternion.multiply(_q2.setFromAxisAngle(_v.set(0, 1, 0), tw * (1 - 0.65 * ss(s, 4, 30)))); this.sb[k].position.copy(p);
    }
  }
}
/* ---- хват с касанием ---- */
const _c = [0, 1, 2].map(() => new THREE.Matrix4()), _b = new V3(), TOL = 0.015;
/** Пальцы закрываются к заданной позе, пока не коснутся препятствий: кубиков, шара (голова фигурки) или стола.
    Каждый палец останавливается сам, а если предмет в него въезжает, отступает. Препятствия заданы в осях запястья. */
export class Grip {
  constructor(hand) {
    this.hand = hand; this.x = new Float64Array(NCH); this.v = new Float64Array(NCH); this.boxes = []; this.ball = null; this.floor = null;
    // точки кожи каждой фаланги в осях её кости, прорежены до одной на ячейку
    const g = hand.mesh.geometry, P = g.attributes.position, SI = g.attributes.skinIndex.array, SW = g.attributes.skinWeight.array, seen = new Set(), of = new Map();
    this.chain = [...hand.joints, hand.thumb].map((j, k) => j.b.map((b, i) => { const at = hand.bones.indexOf(b), h = RIG.bones[at].head, o = { b, k, i, h: new V3(h[0] * hand.side, h[1], h[2]), p: [] }; of.set(at, o); return o; }));
    for (let i = 0; i < P.count; i++) {
      let k = 0; for (let j = 1; j < 4; j++) if (SW[i * 4 + j] > SW[i * 4 + k]) k = j;
      const o = of.get(SI[i * 4 + k]); if (!o || SW[i * 4 + k] < 140) continue; const x = P.getX(i), y = P.getY(i), z = P.getZ(i), key = [o.k, o.i, Math.round(x * 24), Math.round(y * 22), Math.round(z * 24)].join(); if (seen.has(key)) continue; seen.add(key);
      o.p.push(x - o.h.x, y - o.h.y, z - o.h.z);
    }
    this.root = this.chain.map((c) => { const v = new V3(); for (let p = c[0].b.parent; p && p !== hand.hand; p = p.parent) v.add(p.position); return v; });
  }
  /** Подхватить пальцы там, где они сейчас. */
  take() { for (let i = 0; i < NCH; i++) { this.x[i] = this.hand.fing.x[i]; this.v[i] = this.hand.fing.v[i]; } return this; }
  /** Глубина, на которую палец k входит в препятствия при углах a, b. */
  depth(k, a, b) {
    const H = this.hand, L = H.left, x = this.x, j = k < 4 ? H.joints[k] : H.thumb, B = j.b, set = (o, ax, r) => mirQ(o.quaternion.setFromAxisAngle(ax, r), L);
    if (k < 4) { _q2.setFromAxisAngle(AZ, x[11] * (k - 1.2)); B[0].quaternion.setFromAxisAngle(j.axis, a).premultiply(_q2); mirQ(B[0].quaternion, L); b = Math.max(-0.12, b); set(B[1], j.axis, b); set(B[2], j.axis, b * 0.65); }
    else { _q2.setFromAxisAngle(AZ, x[10]); B[0].quaternion.setFromAxisAngle(_v.set(0, 1, 0), -a).multiply(_q2); mirQ(B[0].quaternion, L); set(B[1], j.axis, b); set(B[2], j.axis, b); }
    _m.makeRotationAxis(AX, x[12]).multiply(_m2.makeTranslation(this.root[k].x, this.root[k].y, this.root[k].z)); let deep = -1;
    for (let i = 0; i < 3; i++) {
      _m.multiply(_m2.compose(B[i].position, B[i].quaternion, ONE)); const p = this.chain[k][i].p, f = this.floor;
      for (let n = 0; n < p.length; n += 3) {
        _v.set(p[n], p[n + 1], p[n + 2]).applyMatrix4(_m).multiplyScalar(HAND);
        if (f) deep = Math.max(deep, f.d - _v.dot(f.n));
        if (this.ball) deep = Math.max(deep, (k === 4 ? this.ball.thumb : this.ball.r) - _v.distanceTo(this.ball.c));
        for (const o of this.boxes) {
          _b.subVectors(_v, o.c); if (_b.lengthSq() > 2.4) continue; _b.applyQuaternion(o.i); const X = Math.abs(_b.x) - o.core, Y = Math.abs(_b.y) - o.core, Z = Math.abs(_b.z) - o.core;
          deep = Math.max(deep, o.round - Math.hypot(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) - Math.min(Math.max(X, Y, Z), 0));
        }
      }
    }
    return deep;
  }
  /** goal: пятнадцать каналов позы, w: быстрота пружины (число или по каналам пальцев 0..4). */
  update(dt, goal, w) {
    const x = this.x, v = this.v, old = this.old ??= new Float64Array(NCH); old.set(x);
    for (let i = 0; i < NCH; i++) { const r = typeof w === 'number' ? w : w[i < 8 ? i >> 1 : 4], e = Math.exp(-r * dt), d = x[i] - goal[i], c = v[i] + r * d; x[i] = goal[i] + (d + c * dt) * e; v[i] = (v[i] - r * c * dt) * e; }
    if (this.boxes.length || this.ball || this.floor) for (let k = 0; k < 5; k++) {
      const ia = k * 2, ib = ia + 1, a1 = x[ia], b1 = x[ib]; if (this.depth(k, a1, b1) <= TOL) continue;
      let a = old[ia], b = old[ib];
      if (this.depth(k, a, b) > TOL) { // предмет сам вошёл в палец: самый короткий отход
        let best = 9, A = a, B = b; for (const [da, db] of k < 4 ? [[1, 0], [0.7, 1], [0, 1]] : [[1, 0], [0, 1], [1, 0.6]]) {
          let hi = 0; do hi += hi < 0.2 ? 0.05 : 0.12; while (hi < best && this.depth(k, a - hi * da, b - hi * db) > TOL); if (hi >= best) continue;
          let lo = hi - (hi <= 0.21 ? 0.05 : 0.12); for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (this.depth(k, a - m * da, b - m * db) > TOL) lo = m; else hi = m; } best = hi; A = a - hi * da; B = b - hi * db;
        } a = A; b = B;
      }
      const far = (f) => { if (f(1) <= TOL) return 1; let lo = 0, hi = 1; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (f(m) > TOL) hi = m; else lo = m; } return lo; };
      const p = far((m) => this.depth(k, a + (a1 - a) * m, b)); a += (a1 - a) * p; const q = far((m) => this.depth(k, a, b + (b1 - b) * m)); b += (b1 - b) * q;
      x[ia] = a; x[ib] = b; if (p < 1) v[ia] *= 0.5; if (q < 1) v[ib] *= 0.5;
    }
    this.hand.fing.set(x); return this;
  }
}
/** Поворот кисти по двум направлениям сцены: куда смотрят пальцы и куда ладонь. Одинаково для обеих рук. */
export function aim(fingers, palm) { const y = new V3().copy(fingers).normalize(), z = new V3().copy(palm); z.addScaledVector(y, -z.dot(y)).normalize(); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(y, z), y, z)); }
// подобрано численно: подушечки большого против указательного и среднего, просвет равен ширине предмета
const PINCH = [[1.2, 0.84, 0.3, 0.82, 0.49, 0.92, 0, -0.26], [1.8, 0.87, 0.25, 0.85, 0.44, 0.82, 0.12, -0.36], [2.4, 0.9, 0.25, 0.88, 0.44, 0.62, 0.38, -0.46], [3.6, 0.79, 0.4, 0.76, 0.61, 0.19, 0.98, -0.57]];
export const pinchPose = (d) => { d = clamp(d, 1, 4); let i = 0; while (i < 2 && d > PINCH[i + 1][0]) i++; const a = PINCH[i], b = PINCH[i + 1], u = (d - a[0]) / (b[0] - a[0]), x = a.map((v, k) => v + (b[k] - v) * u); return { ...POSES.pinch, curl: [[x[1], x[2]], [x[3], x[4]], [x[3] - 0.07, x[4] + 0.16], [x[3] - 0.1, x[4] + 0.26]], thumb: x.slice(5, 8) }; };

export async function makeHands({ stage, phone = stage?.phone } = {}) {
  bin ??= await bytes(binFile);
  const knit = await new THREE.TextureLoader().loadAsync(knitUrl); knit.wrapS = knit.wrapT = THREE.RepeatWrapping; knit.anisotropy = phone ? 4 : 8;
  const mats = { skin: skinMaterial(phone), knit: sleeveMaterial(knit) }, right = new Hand(false, mats, phone), left = new Hand(true, mats, phone), root = new THREE.Group(); root.name = 'руки'; root.add(right.root, left.root);
  const v = new V3(), both = [right, left];
  return {
    root, right, left, aim, mats,
    update(dt) { const z = Math.max(58, stage.camera.position.z + 14); right.shoulder.z = left.shoulder.z = z; right.home.pos.z = left.home.pos.z = Math.max(44, z - 22); right.update(dt); left.update(dt); },
    finish() { right.finish(); left.finish(); },
    probes() { const o = {}; for (const h of both) { if (!h.root.visible) continue; const n = h.left ? 'левая' : 'правая'; o[n] = h.node.position.toArray(); o[n + '.поворот'] = h.node.quaternion.toArray(); h.tipAt(0, v).applyQuaternion(h.node.quaternion).add(h.node.position); o[n + '.указательный'] = v.toArray(); h.tipAt(3, v).applyQuaternion(h.node.quaternion).add(h.node.position); o[n + '.мизинец'] = v.toArray(); h.tipAt(4, v).applyQuaternion(h.node.quaternion).add(h.node.position); o[n + '.большой'] = v.toArray(); o[n + '.хват'] = h.grip.getWorldPosition(v).toArray(); o[n + '.локоть'] = h.sb[6].position.toArray(); } return o; },
  };
}
export { POSES, Glide, LAG, pack };
