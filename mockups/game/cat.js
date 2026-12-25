// Кот: скелет, слоистая шерсть, глаза с веками, шаг по настоящим точкам опоры.
// Морда +Z, верх +Y, высота в холке около 3,6. Лапы ставит обратная кинематика, поэтому они не скользят.
import * as THREE from 'three';
import data from './cat-data.js';
import { EYE_R, refineCat, makeLids, makeMuzzle, shortShells } from './cat-look-parts.js';
import { sfx } from './sound.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const UP = V(0, 1, 0);
const CX = -0.23; // ось симметрии исходной модели
const buf = (s, T) => new T(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);

// Всё, что ниже стола, прижимается к нему: мягкое тело расплющивается, а не проваливается.
const ground = { value: 0 };
const life = { breath: { value: 0 }, ear: { value: null } };
// Рука на шерсти: шесть кругов { место и радиус, нормаль }. Шерсть внутри круга не поднимается выше ладони.
const touch = { at: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 1)) }, n: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, 1, 0)) }, on: { value: 0 } };
const press = (s, up) => { s.uniforms.ground = ground; s.uniforms.breath = life.breath; s.uniforms.ear = life.ear; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform float ground, breath; uniform vec2 ear;`).replace('#include <begin_vertex>', `#include <begin_vertex>
{ float rib = exp(-pow((position.z - .5) / 1.25, 2.)) * smoothstep(1.7, 2.5, position.y) * (1. - smoothstep(3.6, 4., position.y)); transformed += normal * rib * breath;
  float tip = smoothstep(4.3, 4.85, position.y) * smoothstep(2.6, 2.9, position.z), e = position.x > 0. ? ear.x : ear.y; transformed += vec3(sign(position.x) * .16, -.05, -.2) * tip * e; }`).replace('#include <project_vertex>', `transformed.y = max(transformed.y, ground + ${up});\n#include <project_vertex>`); };

function furMaterial(lid = false) { // lid: веко, у него нет костей, а рисунок шерсти берётся из позы покоя (root)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    if (!lid) {
      press(s, '.012 + shell * .03'); s.uniforms.palmAt = touch.at; s.uniforms.palmN = touch.n; s.uniforms.palmOn = touch.on;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 palmAt[6]; uniform vec3 palmN[6]; uniform float palmOn;').replace('#include <project_vertex>', `if (palmOn > .001) for (int i = 0; i < 6; i++) { vec3 o = transformed - palmAt[i].xyz; float up = dot(o, palmN[i]), far = length(o - palmN[i] * up) / palmAt[i].w; transformed -= palmN[i] * max(0., up) * (1. - smoothstep(.62, 1.25, far)) * step(up, .9) * palmOn; }\n#include <project_vertex>`);
    }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float shell, soft, furLen, grain; attribute vec3 comb;${lid ? ' attribute vec3 root;' : '\n#define root position'}
        varying float vShell, vLen, vGrain; varying vec3 vRoot, vRootN;`)
      .replace('#include <begin_vertex>', `
        // слои сгущены к краю на туловище; уши (rear.x) и хвост (rear.y) остаются с равным шагом
        vec2 rear = vec2(smoothstep(4.1, 4.22, root.y) * smoothstep(.22, .3, abs(root.x)) * step(2.4, root.z), 1. - smoothstep(-2.7, -2.4, root.z)); float sh = mix(soft, shell, max(rear.x, rear.y));
        vShell = sh; vLen = furLen; vGrain = grain; vRoot = root; vRootN = normal;
        float wave = sin(root.x * 9. + root.y * 5.) * sin(root.z * 6. - root.y * 7.);
        float len = furLen * (.62 + .14 * wave), lie = grain * (1. - smoothstep(.1, .28, furLen));
        vec3 transformed = position + len * (normal * sh * (.66 - .24 * sh) * (1. - .4 * lie) + (comb + vec3(wave * .3, -.12, 0.)) * mix(sh * sh * .8, sh * 1.05, lie)); // короткий волос прилегает к коже`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vShell, vLen, vGrain; varying vec3 vRoot, vRootN;
        vec3 h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // на морде и лапах волос тоньше и чаще: два размера ячейки сменяют друг друга по vGrain
        vec3 q0 = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6) * vRoot, n0 = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6) * normalize(vRootN);
        float far = 1. - smoothstep(.45, 1.1, length(fwidth(q0)) * 84.); // издалека мелкий волос рябит, поэтому остаётся крупный
        float fine = step(h3(floor(q0 * 27. + 200.)).z * .8 + .1, vGrain * far), size = mix(mix(27., 40., vGrain), 84., fine);
        vec3 q = q0 * size + 200., id = floor(q), rnd = h3(id), off = q - id - .28 - rnd * .44;
        off -= n0 * dot(off, n0);
        float tip = .55 + .45 * rnd.x;
        float edge = .62 * (1. - pow(vShell / tip, 1.6)) - length(off);
        if (vShell > .001) {
          float a = clamp(edge / max(fwidth(edge), .02) + .5, 0., 1.) * step(.004, vLen);
          if (a < .06) discard;
          diffuseColor.a = a;
        }
        float cover = smoothstep(0., .12, vLen);
        diffuseColor.rgb *= mix(1., (mix(.34, .42, vGrain) + .72 * vShell) * mix(.86 + .28 * rnd.y, .72 + .56 * rnd.y, vGrain), cover);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + (rnd - .5) * .55 * fine * step(.001, vShell)); // каждый волосок ловит свет по-своему`);
  };
  return m;
}

function eyeMaterial() {
  const lidTop = { value: 0.5 };
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02 });
  const pupil = { value: 1 };
  m.onBeforeCompile = (s) => {
    s.uniforms.pupil = pupil; s.uniforms.lidTop = lidTop;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform float pupil, lidTop;')
      .replace('#include <color_fragment>', `
        vec2 e = vP.xy / ${EYE_R}; float r = length(e), a = atan(e.y, e.x);
        float slit = length(vec2(e.x * (1.046 * pupil - .168), e.y));
        float fib = .8 + .2 * sin(a * 37. + sin(a * 11.) * 3.) * sin(r * 14. + a * 5.);
        vec3 iris = mix(vec3(.13, .42, .72), vec3(.05, .2, .42), smoothstep(.42, .74, r)) * fib;
        iris += vec3(.10, .16, .12) * smoothstep(.62, .44, slit);
        iris *= 1. - .9 * smoothstep(.64, .84, r);
        diffuseColor.rgb = mix(vec3(.003), iris, smoothstep(.39, .43, slit));
        float shadeV = lidTop - asin(clamp(e.y, -1., 1.)) - .55 * e.x * e.x; diffuseColor.rgb *= .3 + .7 * smoothstep(-.02, .34, shadeV); // тень верхнего века`);
  };
  return { m, pupil, lidTop };
}

/** edge: z заднего края стола. Кот не ставит за него лапы: разворачивается через зрителя и отходит от края. */
export function makeCat({ shells = 34, edge = -31 } = {}) {
  const root = new THREE.Group(); // стоит на точке между лапами
  const shade = new THREE.Group(); // добавить в сцену отдельно от корня
  const bones = data.bones.map((b) => Object.assign(new THREE.Bone(), { name: b.name }));
  data.bones.forEach((b, i) => {
    const h = V(...b.head), p = b.parent < 0 ? V(CX, 0, 0) : V(...data.bones[b.parent].head);
    bones[i].position.copy(h.sub(p)); (b.parent < 0 ? root : bones[b.parent]).add(bones[i]);
  });
  const B = (k) => bones[data.bones.findIndex((b) => b.name === (k ? `Bone.${String(k).padStart(3, '0')}` : 'Bone'))];
  const rest = new Map(bones.map((b, i) => [b, V(...data.bones[i].head).sub(V(CX, 0, 0))]));
  const attr = {
    position: [buf(data.position, Float32Array), 3], normal: [buf(data.normal, Float32Array), 3], comb: [buf(data.comb, Float32Array), 3],
    color: [buf(data.color, Float32Array), 3], furLen: [buf(data.len, Float32Array), 1], skinIndex: [buf(data.skinIndex, Uint16Array), 4], skinWeight: [buf(data.skinWeight, Float32Array), 4],
  };
  for (let i = 0; i < attr.position[0].length; i += 3) attr.position[0][i] -= CX;
  const geometry = (g, part = 'index') => { for (const k in attr) g.setAttribute(k, new THREE.BufferAttribute(...attr[k])); g.setIndex(new THREE.BufferAttribute(look[part], 1)); return g; };
  const look = refineCat(attr, buf(data.index, Uint16Array)); Object.assign(attr, look.attr);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);

  const skin = new THREE.SkinnedMesh(geometry(new THREE.BufferGeometry()), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  const fg = geometry(new THREE.InstancedBufferGeometry(), 'long'); fg.instanceCount = shells;
  fg.setAttribute('shell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: shells }, (_, i) => i / (shells - 1)), 1));
  fg.setAttribute('soft', new THREE.InstancedBufferAttribute(fg.attributes.shell.array.map((v) => v ** 0.75), 1));
  const fur = new THREE.SkinnedMesh(fg, furMaterial());
  skin.material.onBeforeCompile = (s) => press(s, '.01');
  // Кожу видно только в тени: её рисует нулевой слой шерсти.
  skin.material.colorWrite = false; skin.material.depthWrite = false;
  skin.castShadow = true; fur.receiveShadow = true;
  // короткая шерсть морды и лап: те же вершины, слоёв втрое меньше
  const sg = geometry(new THREE.InstancedBufferGeometry(), 'short'), layers = shortShells(shells); sg.instanceCount = layers;
  sg.setAttribute('shell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: layers }, (_, i) => i / (layers - 1)), 1)); sg.setAttribute('soft', sg.attributes.shell);
  const nap = new THREE.SkinnedMesh(sg, fur.material); nap.receiveShadow = true;
  for (const o of [skin, fur, nap]) { o.frustumCulled = false; (o === nap ? fur : root).add(o); o.bind(skeleton, new THREE.Matrix4()); }

  // ---- глаза и усы
  const head = B(4), hp = rest.get(head), { m: eyeM, pupil, lidTop } = eyeMaterial();
  const { lids, shape } = makeLids({ look, head, hp, furMat: furMaterial(true), shells, eyeMat: eyeM });
  let shown = -1;
  const setLids = (open) => {
    if (Math.abs(open - shown) < 0.004) return; shown = open;
    shape(open); lidTop.value = -0.37 + 1.11 * open;
  };
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 110; i++) rnd(); // прежние усы брали столько чисел: порядок случайных взглядов не меняем
  makeMuzzle({ look, head, hp });

  // ---- лапы: [верхний сустав, колено, пятка, лапа], порядок шага ЛЗ ЛП ПЗ ПП
  const legs = [[23, 24, 25, 26, 0], [19, 20, 21, 22, 0.25], [11, 12, 13, 14, 0.5], [15, 16, 17, 18, 0.75]].map(([a, b, c, d, phase], i) => {
    const J = [a, b, c, d].map(B), R = J.map((j) => rest.get(j));
    return { J, phase, back: i % 2 === 0, seg: [0, 1, 2].map((k) => R[k + 1].clone().sub(R[k])), home: R[3].clone(), foot: R[3].clone(), from: V(), swing: false, lift: 0, ang: 0, born: 0, room: 0, vel: V(), was: V(), vl: 0, lw: 0 };
  });
  const pq = new THREE.Quaternion(), rq = new THREE.Quaternion(), Z1 = V(0, 0, 1), X1 = V(1, 0, 0);
  const inv = new THREE.Matrix4(), local = (o) => V().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv);
  const setAbs = (joint, q) => { // поворот задан в осях корня
    joint.parent.getWorldQuaternion(pq); pq.premultiply(rq); joint.quaternion.copy(pq.invert().multiply(q)); joint.updateWorldMatrix(false, true);
  };
  const quat = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
  const ang = (y, z) => Math.atan2(z, -y); // 0 вниз, плюс вперёд
  for (const l of legs) { l.z0 = l.J[0].position.z; l.y0 = l.J[0].position.y; l.len = l.seg.map((v) => Math.hypot(v.y, v.z)); l.a0 = l.seg.map((v) => ang(v.y, v.z)); l.off = [0, 1].map((i) => l.seg.slice(i).reduce((a, v) => a + v.x, 0)); }
  // Лапа гнётся только в своей плоскости: отведение вбок плюс сгибание. Скрутиться ей нечем.
  // floor: высота стола в осях корня, локоть, колено и пятка ниже не опускаются.
  function solveLeg(leg, target, { walk = 0, blade = 0, met = 0, floor = -99, give = 0.09 }) {
    const [a, b, c, d] = leg.J, back = leg.back, flex = (j, phi, al, i) => setAbs(j, quat(Z1, phi).multiply(quat(X1, leg.a0[i] - al)));
    const spread = (o, k) => { const x = target.x - o.x, y = Math.max(0.6, o.y - target.y); return clamp(Math.atan2(x, y) - Math.asin(clamp(leg.off[k] / Math.hypot(x, y), -1, 1)), -0.42, 0.42); }; // off: кости ноги сами сходятся внутрь
    let j0, j1, i0, o;
    if (back) { j0 = a; j1 = b; i0 = 0; o = local(a); }
    else {
      const p = local(a), rest0 = ang(leg.home.y - rest.get(a).y, leg.home.z - rest.get(a).z), f = clamp(ang(target.y - p.y, target.z - p.z) - rest0, -1, 1.2);
      // На тесном повороте лопатка следует за лапой и вбок.
      const lateral = smoothstep(walk, 0, 0.3) * smoothstep(Math.abs(target.x - p.x), 0.6, 1);
      flex(a, spread(p, 0) * (0.6 + 0.32 * lateral), leg.a0[0] + 0.42 * f - blade, 0);
      j0 = b; j1 = c; i0 = 1; o = local(b);
      if (walk > 0) {
        // Лопатка скользит вниз настолько, чтобы пальцы оставались на столе.
        const arm = (leg.len[1] + leg.len[2]) * 0.983, dz = o.z - target.z, dx = o.x - target.x;
        const excess = o.y - target.y - Math.sqrt(Math.max(0.25, arm * arm - dz * dz - dx * dx));
        const sag = 0.5 * (excess + Math.hypot(excess, 0.055)) * smoothstep(walk, 0, 0.5);
        a.position.y -= sag; a.updateWorldMatrix(false, true); o.setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv);
      }
    }
    const phi = spread(o, i0), l0 = leg.len[i0], l1 = leg.len[i0 + 1], fl = floor - o.y;
    const dx = target.x - o.x, dy = target.y - o.y, ty = -dx * Math.sin(phi) + dy * Math.cos(phi), tz = target.z - o.z;
    let gy = ty, gz = tz;
    if (back) { const m = leg.a0[2] - met; gy = ty + Math.cos(m) * leg.len[2]; gz = tz - Math.sin(m) * leg.len[2]; const w = Math.max(0, 1 - Math.hypot(gy, gz) / 0.9); gz -= w * 0.6; gy -= w * 0.2; } // пятка у самого бедра: колено остаётся впереди, а не перекидывается через верх
    const L = l0 + l1, soft = give * L, D0 = Math.hypot(gy, gz) || 0.01; // мягкий предел: нога не щёлкает, выпрямляясь
    const D = Math.max(Math.abs(l0 - l1) + 0.05, D0 > L - soft ? L - soft * Math.exp(-(D0 - L + soft) / soft) : D0), uy = gy / D0, uz = gz / D0, s = back ? 1 : -1;
    const ca = clamp((l0 * l0 + D * D - l1 * l1) / (2 * l0 * D), -1, 1), h = l0 * Math.sqrt(1 - ca * ca);
    let ky = uy * l0 * ca + s * uz * h, kz = uz * l0 * ca - s * uy * h, ey = uy * D, ez = uz * D;
    const rk = back ? 0.3 : 0.2, rh = 0.2; leg.room = -fl - rk - l0;
    if (ky < fl + rk) { // сустав ложится на стол с той стороны, где был: перекинуть его разом на другую значит дёрнуть лапу
      const m = Math.sqrt(Math.max(0.01, l0 * l0 - Math.min(fl + rk, 0) ** 2)); kz = m * Math.tanh((3 * kz) / m + s * (back ? 1.5 : 0.4)) / 0.9975; kz = clamp(kz, -m, m); ky = fl + rk > 0 ? Math.min(fl + rk, l0 * 0.98) : -Math.sqrt(Math.max(0, l0 * l0 - kz * kz)); const n = Math.hypot(ey - ky, ez - kz) || 1; ey = ky + ((ey - ky) / n) * l1; ez = kz + ((ez - kz) / n) * l1; }
    if (back && ey < fl + rh) { ey = fl + rh; const w = Math.sqrt(Math.max(0.01, l1 * l1 - (ey - ky) ** 2)); ez = kz + (ez < kz ? -w : w); }
    { // бедро и плечо не проворачиваются быстрее настоящих: иначе у самого стола колено щёлкает с одной стороны на другую
      const heel = (a) => { // при заданном бедре: голень и плюсна достают до лапы, пятка сзади
        const y0 = -Math.cos(a) * l0, z0 = Math.sin(a) * l0, l2 = leg.len[2], y = ty - y0, z = tz - z0, d = Math.hypot(y, z) || 0.01, e = clamp(d, Math.abs(l1 - l2) + 0.03, l1 + l2 - 0.03), m = (l1 * l1 + e * e - l2 * l2) / (2 * e), h = Math.sqrt(Math.max(0, l1 * l1 - m * m));
        return [y0, z0, y0 + (y * m - z * h) / d, z0 + (z * m + y * h) / d];
      };
      const turn = (y, z) => { const q = ang(y, z); return back && q < -1.6 ? q + 2 * Math.PI : q; }, fold = back ? 1 - smoothstep(-ty, 1, 1.9) : 0, // таз низко: пятка почти у бедра, и угол бедра по двум костям скачет от любой мелочи. Там бедро просто лежит, а лапу ставят голень и плюсна
        easy = lerp(turn(ky, kz), Math.acos(clamp(-(fl + 0.8) / l0, -0.3, 0.6)), fold);
      let raw = easy; if (fold && easy < 1.9 && heel(easy)[2] < fl + rh) { let lo = 0, hi = 1; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (heel(lerp(easy, 1.9, m))[2] < fl + rh) lo = m; else hi = m; } raw = lerp(easy, 1.9, hi); } // пятка упёрлась в стол: колено поднимается, лапа с места не сдвигается
      const limit = (WHIRL[+back] - (back ? 0 : 1.15 * walk)) * S.dt, top = back ? 2.2 : 9, a = Math.min(top, leg.th === undefined || S.snap ? raw : clamp(raw, leg.th - limit, leg.th + limit)); // колено не поднимается над спиной
      leg.th = a; if (fold) {
        [ky, kz, ey, ez] = heel(a); if (ey < fl + rh) { ey = fl + rh; ez = kz - Math.sqrt(Math.max(0.01, l1 * l1 - (ey - ky) ** 2)); }
      } else if (a !== raw) { ky = -Math.cos(a) * l0; kz = Math.sin(a) * l0; const n = Math.hypot(ey - ky, ez - kz) || 1; ey = ky + ((ey - ky) / n) * l1; ez = kz + ((ez - kz) / n) * l1; const lo = fl + (back ? rh : 0.27); if (ey < lo) { ey = lo; ez = kz + Math.sign(ez - kz || 1) * Math.sqrt(Math.max(0.01, l1 * l1 - (ey - ky) ** 2)); } }
    }
    let p0 = phi, p1 = phi;
    if (back) { // бедро поднято: наклон, который разводит лапы, колено заваливает внутрь тела. Тогда бедро отводится наружу, а голень возвращает лапу на место
      const up = 1 - clamp(-ky / (0.6 * l0), -1, 1), x0 = leg.seg[0].x; p0 = phi * (1 - up);
      const x = dx - (x0 * Math.cos(p0) - ky * Math.sin(p0)), y = Math.max(0.6, ky - ty); p1 = lerp(phi, clamp(Math.atan2(x, y) - Math.asin(clamp(leg.off[1] / Math.hypot(x, y), -1, 1)), -0.42, 0.42), up / 2);
    }
    flex(j0, p0, ang(ky, kz), i0); flex(j1, p1, ang(ey - ky, ez - kz), i0 + 1);
    if (back) flex(c, p1, ang(ty - ey, tz - ez), 2);
    setAbs(d, quat(X1, leg.ang));
  }
  // Хвост: направление каждого звена в осях корня, на столе он лежит, а не проходит насквозь.
  const tail = [5, 6, 7, 8, 9, 10].map((n, i, all) => { const j = B(n), h = rest.get(j), e = i < 5 ? rest.get(B(all[i + 1])) : h.clone().add(V(0, -0.14, -0.4)), v = e.clone().sub(h); return { j, len: v.length(), up: Math.atan2(v.y, -v.z) }; });
  function solveTail(bends, yaw, wave, floor) {
    let up = 0, turn = 0; const poses = [], dirs = [];
    tail.forEach((t, i) => {
      up += bends[i]; turn += yaw + wave(i);
      const y = local(t.j).y, u = (floor + 0.55 - i * 0.03 - y) / t.len, lim = Math.asin((0.93 * u) / (1 + u ** 4) ** 0.25), raw = t.up + up, gap = raw - lim, a = lim + (gap + Math.hypot(gap, 0.16)) / 2; up = a - t.up;
      poses.push(quat(UP, turn).multiply(quat(X1, a - t.up))); dirs.push(V(0, Math.sin(a), -Math.cos(a)).applyAxisAngle(UP, turn));
      setAbs(t.j, poses[i]);
    });
    if (api.solid) swing(dirs, poses);
  }
  // Физика хвоста, когда заданы api.solid = { top: высота стола, slab: поле на нём, boxes: вещи }:
  // точки звеньев тянутся к позе пружиной, ложатся на стол и поле, обходят вещи. Пока кот на столе, дальний край для
  // хвоста — стенка: свесившийся хвост стол закрывает от камеры, и это выглядит как «сквозь стол».
  const FLUFF = 1.2; // мех вокруг оси хвоста, в единицах сцены
  const WALL = edge + 1, onTable = (base) => base.y > api.solid.top && base.z > edge;
  let sim = null;
  function keepOut(p, i, wall) {
    const { top, slab, boxes } = api.solid, r = (0.55 - i * 0.03) * root.scale.x;
    for (const b of boxes) {
      const a = p.x - b.x0 + FLUFF, c = b.x1 + FLUFF - p.x, d = p.z - b.z0 + FLUFF, e = b.z1 + FLUFF - p.z, h = b.top + FLUFF - p.y, m = Math.min(a, c, d, e, h);
      if (m <= 0) continue;
      if (m === h) p.y += h; else if (m === a) p.x -= a; else if (m === c) p.x += c; else if (m === d) p.z -= d; else p.z += e;
    }
    if (wall) p.z = Math.max(p.z, WALL);
    const on = p.x > slab.x0 - FLUFF && p.x < slab.x1 + FLUFF && p.z > slab.z0 - FLUFF && p.z < slab.z1 + FLUFF, dy = (on ? slab.top : top) + r - p.y;
    if (dy > 0 && (wall || p.z > edge)) p.y += dy;
  }
  function swing(dirs, poses) {
    const k = root.scale.x, base = world(local(tail[0].j)), goal = [base], wall = onTable(base);
    let side = -1; // поза заворачивает хвост в эту сторону
    tail.forEach((t, i) => {
      const d = dirs[i].clone().applyAxisAngle(UP, S.yaw), len = t.len * k, g = goal[i].clone().addScaledVector(d, len);
      if (Math.abs(d.x) > 0.3) side = Math.sign(d.x);
      if (wall && g.z < WALL) { // упёрся в край: остаток звена идёт вдоль него
        const flat = len * Math.hypot(d.x, d.z), dz = clamp(WALL - goal[i].z, -flat, flat);
        g.set(goal[i].x + side * Math.sqrt(flat * flat - dz * dz), g.y, goal[i].z + dz);
      }
      goal.push(g);
    });
    const fresh = !sim || S.snap || sim.p[0].distanceTo(base) > 2 * k;
    if (fresh) sim = { p: goal.map((g) => g.clone()), v: goal.map(() => V()) };
    const move = base.clone().sub(sim.p[0]), was = sim.p.map((p) => p.clone()), dt = S.dt;
    sim.p[0].copy(base);
    if (!fresh) for (let i = 1; i < sim.p.length; i++) {
      const p = sim.p[i], v = sim.v[i], w = 17 - i * 1.3; // кончик мягче корня
      v.addScaledVector(goal[i].clone().sub(p), w * w * dt).divideScalar(1 + 1.8 * w * dt);
      p.addScaledVector(move, 0.7).addScaledVector(v, dt);
    }
    for (let n = fresh ? 10 : 3; n > 0; n--) for (let i = 1; i < sim.p.length; i++) {
      const p = sim.p[i], q = sim.p[i - 1], mid = p.clone().add(q).multiplyScalar(0.5), from = mid.clone();
      keepOut(mid, i - 0.5, wall); if (i > 1) p.addScaledVector(mid.sub(from), 2); // середина звена тоже не входит в вещи
      p.sub(q).setLength(tail[i - 1].len * k).add(q);
      keepOut(p, i, wall); // выталкивание последним: лучше звено чуть длиннее, чем точка внутри вещи
    }
    if (!fresh) for (let i = 1; i < sim.p.length; i++) sim.v[i].copy(sim.p[i]).sub(was[i]).addScaledVector(move, -0.7).divideScalar(dt).clampLength(0, 40);
    tail.forEach((t, i) => {
      const d = sim.p[i + 1].clone().sub(sim.p[i]).normalize().applyAxisAngle(UP, -S.yaw);
      setAbs(t.j, new THREE.Quaternion().setFromUnitVectors(dirs[i], d).multiply(poses[i]));
    });
  }

  // ---- позы: сдвиг таза и углы хребта
  const POSES = {
    stand: { y: -0.16, z: 0, pitch: 0, spine: 0, neck: 0, head: 0, tail: [-0.1, 0.12, 0.12, 0.1, 0.1, 0.1], curl: 0, tuck: 0, met: 0, front: 0, back: 0 },
    sit: { y: -2.42, z: 0.5, pitch: -0.72, spine: 0.04, neck: 0.16, head: 0.46, tail: [-0.3, 0, 0, 0, 0, 0], curl: 0.42, tuck: 0, wide: 0.2, drop: 0.27, met: -1.35, front: -0.5, back: 2.38 },
    lie: { y: -2.365, z: 0.1, pitch: -0.25, spine: 0.03, neck: -0.2, head: 0.2, tail: [-0.3, 0, 0, 0, 0, 0], curl: 0.45, tuck: -0.4, slide: 0.2, wide: 0.2, met: -1.35, front: 2.35, back: 1.7 },
    stretch: { y: -0.35, z: -0.5, pitch: 0.3, spine: 0.08, neck: -0.3, head: -0.2, tail: [0.5, 0.25, 0.2, 0.1, 0.1, 0], curl: 0, tuck: -0.2, met: 0, front: 1.8, back: -0.25 },
    crouch: { y: -0.72, z: -0.1, pitch: 0, spine: 0.04, neck: -0.16, head: -0.1, tail: [0, 0.1, 0.1, 0, 0, 0], curl: 0, tuck: 0, met: -0.35, front: 0, back: 0.25 },
  };
  const now = { ...structuredClone(POSES.stand), slide: 0, drop: 0, wide: 0 };
  const spr = {}, PREP = 0.42, PUSH = 0.18, LAND = 0.62, SOFT = 9.5; // прыжок: присед, толчок, приземление, мягкость посадки
  life.ear.value = new THREE.Vector2();
  const S = { pos: V(), y: 0, yaw: 0, push: 0, speed: 0, phase: 0, mode: 'stand', path: null, jump: null, pet: 0, blink: 0, nextBlink: 2, look: null, yawL: 0, pitchL: 0, paw: null, t: 0, turn: 0 };
  const world = (h) => h.clone().applyAxisAngle(UP, S.yaw).multiplyScalar(root.scale.x).add(S.pos);
  const plantAll = () => legs.forEach((l) => { l.foot.copy(world(l.home)); l.was.copy(l.foot); l.swing = l.wait = l.skip = false; l.step = null; l.lift = l.ang = l.born = l.vl = l.lw = 0; l.vel.set(0, 0, 0); });

  // ---- край стола: сколько места (в ростах кота) нужно лапам от корня до края при таком повороте
  const REACH = { stand: [2.9, 1.9, 0.5], sit: [2.3, 0.9, 0.35], lie: [5.15, 1.8, 0.35] }, SAFE = 0.25; // [вперёд, назад, вбок] и запас
  const need = (yaw, pose) => { const c = Math.cos(yaw), [f, b, w] = REACH[pose]; return SAFE + w * Math.abs(Math.sin(yaw)) + (c < 0 ? -c * f : c * b); };
  const roomBack = (z) => (z - edge) / root.scale.x;
  const yawMax = (z, pose) => Math.acos(clamp((SAFE + REACH[pose][2] - roomBack(z)) / REACH[pose][0], -1, 1)); // дальше этого угла от зрителя передние лапы повиснут
  /** Насколько глубоко к краю можно уйти по дороге к точке, не свесив лапы: туда кот идёт наискось. */
  function deepest(x, z) {
    const p = S.jump ? S.jump.to : S.pos, ok = (q) => roomBack(q) >= need(Math.atan2(x - p.x, q - p.z), 'lie');
    if (z >= p.z || ok(z)) return z;
    let bad = z, good = p.z; for (let i = 0; i < 14; i++) { const m = (bad + good) / 2; if (ok(m)) good = m; else bad = m; }
    return good;
  }

  const drop = (key, v = false) => { const a = S[key]; S[key] = null; a?.done(v); };
  const api = {
    root, shade, skin, fur, state: S, face: { setLids }, solid: null,
    place(x, y, z, yaw = 0) { drop('path'); drop('jump'); drop('paw'); S.speed = S.turn = S.push = S.twist = S.lag = 0; for (const q of ['speed', 'turn', 'push', 'wait', 'hold', 'walk']) delete spr[q]; S.was = false; S.pos.set(x, y, z); S.yaw = yaw; S.rest = 0; plantAll(); S.snap = true; step(1e-4); S.snap = false; return api; },
    pose(name) { drop('path'); S.mode = name; return api; },
    walkTo(x, z) { return new Promise((done) => { drop('path'); S.mode = 'stand'; const p = S.jump ? S.jump.to : S.pos, away = 1.5 * root.scale.x;
      if (deepest(x, z) !== z && Math.abs(x - p.x) < away) x = p.x + away * (Math.sign(x - p.x) || (Math.sin(S.yaw) < 0 ? -1 : 1)); // у края прямо за спину не шагнуть: отойти вбок
      S.path = { to: V(x, S.pos.y, z), z, done }; }); },
    jumpTo(x, y, z, arc = 0.75) { return new Promise((done) => { drop('path'); drop('jump'); S.mode = 'stand'; S.jump = { from: S.pos.clone(), to: V(x, y, z), t: 0, yaw: null, arc, done }; }); },
    tap(point) { return new Promise((done) => { if (S.paw || S.jump) return done(false); const leg = legs[root.worldToLocal(point.clone()).x > 0 ? 1 : 3]; S.paw = { at: point.clone(), t: 0, done, hit: null, leg, side: Math.sign(leg.home.x) }; }); },
    /** Без аргументов: одно поглаживание, повтор его продлевает. { level: 0…1 }: рука лежит на коте, пока не придёт level 0. side: −1…1, с какой стороны рука. */
    pet({ level, side = 0 } = {}) { S.petSide = side; if (level === undefined) { S.pet = 1.9; S.petLevel = 1; } else { S.petHold = clamp(level, 0, 1); if (S.petHold) S.petLevel = S.petHold; } return api; },
    /** Мгновенно доводит путь, прыжок, удар лапой и смену позы до конца. */
    finish() {
      const { path, jump, paw } = S;
      if (jump) { const d = jump.to.clone().sub(S.pos).setY(0); S.yaw = jump.yaw ?? (d.length() > 0.5 * root.scale.x ? Math.atan2(d.x, d.z) : S.yaw); S.pos.copy(jump.to); }
      if (path) { path.to.z = deepest(path.to.x, path.z); const d = path.to.clone().sub(S.pos).setY(0); const far = d.length(), rest = Math.min(far, 0.11 * root.scale.x); if (far > 0.3 * root.scale.x) S.yaw = Math.atan2(d.x, d.z); { const m = yawMax(path.to.z, 'lie'); S.yaw = clamp(wrap(S.yaw), -m, m); } S.pos.copy(path.to).addScaledVector(d, far ? rest / far : 0); } // пешком кот тоже чуть проходит цель
      S.path = S.jump = S.paw = null; S.speed = S.turn = 0; S.was = false; if (S.shown !== S.mode) { S.shown = S.mode; S.since = 0; }
      S.snap = true; step(1e-4); S.snap = false; for (const a of [path, jump, paw]) a?.done(true); return api;
    },
    /** Рука на шерсти: pads из шести { p, n, r } в осях сцены, on 0…1. */
    palm(pads, on) { touch.on.value = on; if (on) { const k = root.scale.x; root.updateWorldMatrix(true, false); inv.copy(root.matrixWorld).invert(); pads.forEach((o, i) => { const v = o.p.clone().applyMatrix4(inv); touch.at.value[i].set(v.x, v.y, v.z, o.r / k); touch.n.value[i].copy(o.n).transformDirection(inv); }); } },
    get breath() { return life.breath.value; },
    lookAt(p) { S.look = p; S.lookAge = 0; },
    update(dt) { if (!(dt > 0)) return; step(Math.min(dt, 1 / 20)); },
  };

  // Пружина без перелёта: цель сглаживается, поэтому и скорость, и ускорение меняются без скачка. Не зависит от частоты кадров.
  function spring(key, goal, T, dt, max = Infinity) {
    const q = (spr[key] ??= { x: goal, v: 0, g: goal }); if (S.snap) { q.x = q.g = goal; q.v = 0; return goal; }
    const w = 2.8 / T, a = Math.exp(-w * dt); q.g += (goal - q.g) * (1 - a);
    const d = clamp(q.x - q.g, -max * T, max * T), g = q.x - d, t = (q.v + w * d) * dt; q.v = (q.v - w * t) * a; q.x = g + (d + t) * a; return q.x;
  }
  const drift = (t, a) => (Math.sin(t * 0.61 + a) + Math.sin(t * 0.97 + a * 2.3) * 0.6 + Math.sin(t * 1.73 + a * 4.1) * 0.3) / 1.9; // медленный неровный шум
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const FAST = 3.5, DUTY = 0.63, TURN = 1.2, WHIRL = [7.95, 11];
  // Тихий тап подушечки: громкость от вертикальной скорости лапы
  const pawSound = (l, landing = false) => { const hit = clamp(-(l.vl ?? 0) / 6, 0, 1); sfx.play('R19', { gain: landing ? 0.42 + 0.06 * hit : 0.26 + 0.1 * hit, rate: l.back ? 0.93 : 1.02 }); };

  function step(dt) {
    if (!(dt > 0)) return;
    S.t += dt; S.dt = dt; const k = root.scale.x, sp = (key, goal, T, max) => spring(key, goal, T, dt, max);
    let mode = S.mode, want = 0, wantTurn = 0;
    const upright = smoothstep(now.y, -1.1, -0.45) * smoothstep(now.pitch, -0.36, -0.14); // поворачивает и идёт только из стойки
    const turnTo = (a) => { // у края стола поворот идёт только через зрителя, иначе передние лапы пронесёт над пустотой
      if (roomBack(S.pos.z) > REACH.stand[0] + SAFE + REACH.stand[2]) return wrap(a - S.yaw); const m = yawMax(S.pos.z, 'stand'); return clamp(wrap(a), -m, m) - wrap(S.yaw);
    };
    // лечь или сесть можно, только если вытянутые лапы окажутся на столе: иначе сначала довернуть
    const over = !S.path && !S.jump && REACH[mode] ? Math.abs(wrap(S.yaw)) - yawMax(S.pos.z, mode) : 0, blocked = mode !== 'stand' && S.shown !== mode && over > 0.03;
    if (blocked) wantTurn = -Math.sign(wrap(S.yaw)) * clamp(over * 1.9 + 0.2, 0, TURN) * upright;
    // путь: сначала встать и посмотреть, потом пойти, на подходе сбавить шаг
    if (S.path) {
      S.path.to.z = deepest(S.path.to.x, S.path.z);
      const d = S.path.to.clone().sub(S.pos).setY(0), far = d.length() / k;
      if (far < 0.3 || (S.push > 0.1 * k && Math.abs(d.x) < 0.3 * k)) { const p = S.path; S.path = null; p.done(true); }
      else {
        S.path.t = (S.path.t ?? 0) + dt;
        const da = turnTo(Math.atan2(d.x, d.z)), ready = upright * smoothstep(S.path.t, 0.12, 0.4);
        wantTurn = clamp(da * 1.9, -TURN, TURN) * ready * Math.max(smoothstep(far, 0.3, 1.3), smoothstep(Math.abs(da), 0.5, 1)); // у самой цели уже не доворачивает
        want = Math.min(FAST, far * 2 + 0.35, (far * 0.4) / Math.max(0.05, Math.sin(Math.min(Math.abs(da), Math.PI / 2)))) * ready * clamp(1.2 - Math.abs(da) * 0.5, 0.1, 1) * (1 - 0.3 * Math.min(1, Math.abs(S.turn) / TURN)) * (legs.some((l) => l.step) ? 0.25 : 1); // пока лапы переставляются, кот с места не идёт
      }
    }
    const jump = S.jump, jto = jump && jump.to.clone().sub(jump.off ? jump.from : S.pos).setY(0);
    if (jump && !jump.off && jto.length() > 0.5 * k) jump.yaw = Math.atan2(jto.x, jto.z);
    const jda = jump ? wrap((jump.yaw ??= S.yaw) - S.yaw) : 0; if (jump) wantTurn = clamp(jda * 3, -1.6, 1.6);
    // корпус ждёт лапы: если опорная ушла далеко вбок или назад, поворот и ход притормаживают, пока она не переступит
    const wait = sp('wait', S.jump ? 0 : Math.min(1, S.twist ?? 0), 0.12), hold = sp('hold', S.jump ? 0 : Math.min(1, S.lag ?? 0), 0.12);
    S.turn = sp('turn', wantTurn * (legs.some((l) => l.step) ? 0.5 : 1), 0.33) * (1 - 0.85 * wait); S.speed = Math.max(0, sp('speed', want, 0.42 - 0.16 * (want <= (spr.speed?.x ?? 0)))) * k * (1 - 0.85 * hold); S.twist = S.lag = 0; S.yaw += S.turn * dt;
    const lack = S.jump || S.shown !== 'stand' ? 0 : edge + k * need(S.yaw + S.turn * 0.35, 'stand') - S.pos.z; S.push = sp('push', clamp(lack * 2.2, 0, 1.1 * k), 0.25); // отойти от края, пока поворачивается
    if (!S.jump?.off) S.pos.z += S.push * dt;
    if (!S.jump?.off) { S.pos.x += Math.sin(S.yaw) * S.speed * dt; S.pos.z += Math.cos(S.yaw) * S.speed * dt; }
    // прыжок: повернуться, присесть, разогнаться задними лапами, лететь по дуге, принять вес передними
    let airGoal = 0;
    if (jump) {
      const j = jump; if (j.off || j.t > 0 || (Math.abs(jda) < 0.4 && S.speed < 0.6 * k)) j.t += dt; mode = !j.off && j.t > 0 ? 'crouch' : 'stand';
      if (!j.off && j.t >= PREP) {
        j.off = true; j.t -= PREP; j.from.copy(S.pos); j.dir = j.to.clone().sub(S.pos).setY(0); const far = j.dir.length(), dy = j.to.y - S.pos.y; if (far > 1e-3) j.dir.divideScalar(far);
        j.g = 38 * k; j.h = 0.5 * k; const top = Math.max(dy + j.h, 0) + j.arc * k + 0.07 * far; // вершина дуги над точкой толчка
        j.v = j.g * (Math.sqrt((PUSH * PUSH) / 4 + (2 * top) / j.g) - PUSH / 2); j.fly = j.v / j.g + Math.sqrt((2 * (top - dy - j.h)) / j.g); j.u = far / (PUSH / 2 + j.fly + 1 / SOFT);
        for (const l of legs) { l.from.copy(l.foot); l.a1 = l.ang; l.l1 = l.lift; l.step = null; l.swing = false; l.land = false; }
        if (!S.snap) sfx.play('R19', { gain: 0.3, rate: 0.98 });
      }
      if (j.off) {
        const t1 = Math.min(j.t, PUSH) / PUSH, t2 = clamp(j.t - PUSH, 0, j.fly), t3 = j.t - PUSH - j.fly, go = PUSH * (t1 ** 3 - t1 ** 4 / 2);
        if (t3 < 0) {
          S.pos.copy(j.from).addScaledVector(j.dir, j.u * (go + t2)); S.pos.y += j.v * (go + t2) - (j.g * t2 * t2) / 2;
          const vy = j.v * (3 * t1 * t1 - 2 * t1 ** 3) - j.g * t2; airGoal = clamp(-Math.atan2(vy, j.u + 7 * k) * 0.72, -0.75, 0.42);
        } else {
          j.landed = true; const v = j.v - j.g * j.fly, z = 0.62, wd = SOFT * Math.sqrt(1 - z * z), hold = 1 - smoothstep(t3, 0.36, LAND);
          let e = Math.exp(-z * SOFT * t3) * (j.h * Math.cos(wd * t3) + ((v + z * SOFT * j.h) / wd) * Math.sin(wd * t3)); if (e < 0) e = -1.25 * k * (1 - Math.exp(e / (1.25 * k))); // лапы пружинят, но живот стола не касается
          S.pos.copy(j.to).addScaledVector(j.dir, (-j.u / SOFT) * Math.exp(-SOFT * t3) * hold); S.pos.y += e * hold;
          if (t3 >= LAND) { S.pos.copy(j.to); S.jump = null; j.done(true); }
        }
      }
    }
    const airPitch = sp('air', airGoal, 0.16);
    const moving = !S.jump?.off && (S.speed > 0.3 * k || Math.abs(S.turn) > 0.12 || S.push > 0.12 * k);
    // Позы сменяются как у кошки: ложится через «сел», после долгого отдыха потягивается.
    S.since += dt; const go = (m) => { if (S.shown !== m) { S.from = S.shown; S.shown = m; S.since = 0; } };
    if (S.jump) { go(mode); S.rest = 0; }
    else if (S.path || moving || mode === 'stand' || blocked) { if (S.shown === 'stretch' ? S.since > 1.6 || moving : true) go(S.rest > 7 && !moving && S.shown !== 'stretch' ? 'stretch' : 'stand'); if (S.shown === 'stretch' || S.shown === 'stand') S.rest = 0; }
    else if (mode === 'lie') { if (S.shown === 'sit' ? S.since > 0.75 && now.y < -1.7 : S.shown === 'lie') go('lie'); else go('sit'); }
    else go(mode);
    if (S.shown === 'sit' || S.shown === 'lie') S.rest += dt;
    if (S.path && S.shown === 'stretch') S.path.t = 0;
    const P = POSES[S.shown], T = S.jump ? 0.26 : 0.42, LATE = { met: S.shown === 'sit' && S.from === 'stand' ? 1 : 1, pitch: 1.12, neck: 1.35, head: 1.5, spine: 1.2, back: 0.75, front: 0.8, drop: 1.3 }; // таз ведёт, голова догоняет
    const ahead = (l) => ((l.foot.x - S.pos.x) * Math.sin(S.yaw) + (l.foot.z - S.pos.z) * Math.cos(S.yaw)) / k; // где лапа вдоль кота
    const rest01 = S.shown === 'sit' || S.shown === 'lie', F = POSES[S.from] ?? P, planted = rest01 && !moving; // садясь, кот сразу ставит задние лапы на место, потом опускает на них таз
    // вставая, кот не распрямляется, пока вытянутые вперёд лапы не подобраны под грудь: иначе корпус оторвёт их от стола
    const rise = S.shown === 'stand' && !S.jump && !S.snap && F.front > 1 ? Math.min(...legs.filter((l) => !l.back).map((l) => clamp(1.2 - (ahead(l) - l.home.z) / 3, 0.35, 1))) : 1;
    const under = (rest01 || S.shown === 'stretch') && !S.snap ? Math.min(...legs.filter((l) => (l.back ? rest01 : S.shown !== 'sit')).map((l) => clamp(1.2 - (l.home.z + (l.back ? POSES[mode === 'lie' ? 'lie' : S.shown].back : P.front - 0.2) - ahead(l)) / (l.back ? 1.1 : 2.4), l.back ? 0.25 : 0.2, 1))) : rise, late = { met: S.shown === 'sit' && S.from === 'stand' ? 1 : undefined, front: 1, back: 1, curl: 1, wide: 1, neck: 1, head: 1 };
    const hind = S.shown === 'stretch' && !S.snap ? Math.min(...legs.filter((l) => l.back).map((l) => clamp(1.25 - (ahead(l) - l.home.z - P.back) / 1.6, 0, 1))) : 1;
    for (const q of ['y', 'z', 'pitch', 'spine', 'neck', 'head', 'tuck', 'slide', 'drop', 'wide', 'met', 'front', 'back', 'curl']) now[q] = sp('p' + q, lerp(F[q] ?? 0, P[q] ?? 0, late[q] ?? (q === 'pitch' ? Math.min(under, 0.35 + 0.65 * hind) : q === 'y' ? Math.min(under, 0.55 + 0.45 * hind) : under)), T * (S.jump ? 1 : LATE[q] ?? 1));
    P.tail.forEach((v, i) => { now.tail[i] = sp('t' + i, v, 0.5 + i * 0.09); });

    // ---- шаг
    const pace01 = clamp(S.speed / (FAST * k), 0, 1), stride = lerp(2.4, 5.1, Math.sqrt(pace01));
    // Лапа целится по направлению поворота, даже когда корпус ждёт другую лапу.
    const steer = lerp(S.turn, spr.turn.x, 0.45), forward = S.speed + 0.55 * Math.max(0, want * k - S.speed);
    const pace = Math.min(1.05, Math.max(S.speed / (stride * k), Math.min(0.66, want * 0.25)) + Math.abs(steer) * 0.86 + S.push / k * 0.5);
    if (!moving) S.held = false; else if (!S.was && (spr.walk?.x ?? 0) < 0.08) S.held = true; if (S.held) { S.held = legs.some((l) => l.step); S.phase = wantTurn > 0 ? (DUTY + 0.5) % 1 : DUTY; if (Math.abs(wantTurn) < 0.12) { const back = (l) => (l.foot.x - S.pos.x) * Math.sin(S.yaw) + (l.foot.z - S.pos.z) * Math.cos(S.yaw) - l.home.z * k, first = legs.reduce((a, l) => (back(l) < back(a) - 0.05 * k ? l : a)); S.phase = (first.phase + DUTY) % 1; } for (const l of legs) l.wait = false; } // первой шагает задняя лапа, на повороте та, под которую поворачивается корпус
    S.was = moving; if (moving && !S.held) { const e = clamp(S.shift ?? 0, -0.25 * pace * dt, 0.45 * pace * dt); S.shift = (S.shift ?? 0) - e; S.phase = (S.phase + pace * (1 + 0.6 * hold) * dt + e) % 1; } // походка подстраивается под лапы, шагнувшие не по счёту
    const cyc = 1 / Math.max(pace, 0.35), heading = V(Math.sin(S.yaw), 0, Math.cos(S.yaw));
    const at = (h, t) => h.clone().applyAxisAngle(UP, S.yaw + steer * t).multiplyScalar(k).add(S.pos).addScaledVector(heading, forward * t).add(V(0, 0, S.push * t));
    const ease5 = (g) => g * g * g * (g * (g * 6 - 15) + 10);
    const carry = (g) => smoothstep(g, 0.08, 0.88), raise = (g) => ease5(clamp(g / 0.42, 0, 1)) * (1 - ease5(clamp((g - 0.62) / 0.38, 0, 1)));
    const spin = sp('spin', Math.min(1, Math.abs(steer) * 1.3), 0.25), gather = spin * (1 - pace01), bent = Math.sin(spr.bend?.x ?? 0) * (2 * legs[1].home.z - rest.get(B(1)).z - rest.get(B(2)).z);
    // На прямой задняя лапа подходит к следу передней за три четверти цикла.
    const track = pace01 * (1 - spin), reach = track * (stride * DUTY / 2 - 1);
    const brink = S.pos.z > edge ? edge + 0.18 * k : -Infinity; // за край стола лапа не ступает, даже если корпус ещё не отошёл
    const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), across = (q, o, c = cy, s = sy) => ((q.x - o.x) * c - (q.z - o.z) * s) / k; // смещение вбок в осях кота
    for (const [li, l] of legs.entries()) {
      const p = (S.phase + 2 - l.phase - (l.back ? 0 : 0.12 * gather)) % 1, home = l.home.clone(), y0 = S.pos.y + l.home.y * k; home.z += l.back ? (planted ? POSES[mode === 'lie' ? 'lie' : S.shown].back : moving || S.jump ? now.back : P.back) : S.shown === 'lie' ? lerp(now.front, P.front, 0.3) : now.front; home.x += Math.sign(home.x) * now.wide * (l.back ? 1 : 0.3);
      home.x *= 1 - 0.3 * pace01; // на ходу кошка ставит лапы почти в одну линию
      const side = Math.sign(home.x), mid = l.back ? 0 : bent; home.x += side * (l.back ? 0.25 : 0.22) * spin + mid; home.z += (l.back ? 0.35 : -0.35) * gather;
      if (moving && !S.jump) home.z += (l.back ? 0.65 : -0.20) * track;
      if (S.jump?.off) {
        const j = S.jump, all = PUSH + j.fly, f = clamp(j.t / all, 0, 1), late = home.x > 0 ? 0 : 0.03; // правая лапа чуть позади левой
        const tuck = home.clone().add(V(0, l.back ? 0.8 : 1.35, l.back ? lerp(-1.1, 0.7, smoothstep(f, 0.15, 0.9)) : lerp(0.75, 0.9, f)));
        const out = ease5(clamp((j.t - late - (l.back ? PUSH * 0.6 : 0)) / (l.back ? 0.26 : 0.24), 0, 1)), from = PUSH + j.fly * (l.back ? 0.56 : 0.45), till = all + (l.back ? 0.08 : 0.01), down = ease5(clamp((j.t - late - from) / (till - from), 0, 1));
        const land = home.clone().applyAxisAngle(UP, j.yaw).multiplyScalar(k).add(j.to); land.y = j.to.y + l.home.y * k;
        l.foot.lerpVectors(l.from, world(tuck), out).lerp(land, down); l.lift = l.l1 * (1 - out); l.ang = lerp(l.a1, 0.5, out) * (1 - down); l.born = 0; l.wait = false; if (down >= 1 && !l.land) { l.land = true; if (!S.snap) pawSound(l, true); } if (S.snap) l.foot.copy(land); continue;
      }
      const base = world(home); base.y = y0; base.z = Math.max(base.z, brink);
      const short = !l.back && !moving && !S.snap && l.reach < home.z; if (short) { base.x -= heading.x * (home.z - l.reach) * k; base.z -= heading.z * (home.z - l.reach) * k; } // лапа встаёт только туда, куда плечо дотянется: ложась, кот переступает вперёд вслед за грудью
      if (S.snap) { l.foot.copy(base); l.lift = l.ang = 0; l.step = null; l.swing = false; l.born = 0; continue; }
      if ((moving || l.swing) && !l.step) {
        const off = l.foot.distanceTo(base), pair = legs[(li + 2) % 4], lag = (base.x - l.foot.x) * heading.x + (base.z - l.foot.z) * heading.z; if (p < DUTY) l.wait = false; if (p < l.pp) l.skip = false; l.pp = p; // шаг раньше срока заменяет ближайший плановый
        // взмах идёт по своим часам: начатый шаг всегда доводится до стола, даже если темп сменился
        const out = side * (across(l.foot, S.pos) - mid), busy = legs.filter((q) => q.swing || q.step).length, planned = p >= DUTY && !l.wait && !(l.skip && lag < 0.2 * k) && p < 1 - 0.2 * (1 - DUTY);
        // шаг по порядку или раньше срока, если лапа отстала, ушла под другую или слишком далеко вбок; две лапы всегда на столе
        l.late = lag / k; if (l.swing || lag < 0.2 * k) l.due = false; else if (planned && (busy > 1 || pair.swing || pair.step)) l.due = true; // свой черёд пришёл, а соседняя лапа ещё в воздухе: шагнёт, как только та встанет
        if (!l.swing && planned && !l.due && !pair.swing && !pair.step && moving && pair.late > l.late + 0.15 && pair.late > 0.2) pair.due = true;
        if (!l.swing && moving && busy < 2 && !pair.swing && !pair.step && !(pair.due && !l.due)) {
          const hindFirst = legs.some((q) => q !== l && q.back && !q.swing && !q.step && q.late > 0.6 + 0.68 * track && q.late > l.late + 0.2);
          const trailing = !busy && lag > (0.7 + 1.05 * track) * k && legs.every((q) => (q.late ?? 0) <= l.late + 0.05);
          const far = lag > (1.4 + (l.back ? 0.24 : 0.36) * pace01) * k || off > (1.6 + 0.3 * pace01) * k || out < 0.06 - 0.35 * pace01 || out > 0.72;
          if (!hindFirst && (planned || l.due || trailing || far)) {
            l.swing = true; l.early = l.skip = !planned; l.to = null; l.g = 0; l.p0 = p;
            if (!planned) {
              const e = wrap(2 * Math.PI * (DUTY - p)) / (2 * Math.PI);
              S.shift = (S.shift ?? 0) + e * (e > 0 ? 0.8 : 0.2);
            }
            l.from.copy(l.foot); l.a1 = l.ang; l.l1 = l.lift;
            l.dur = clamp((p >= DUTY ? 1 - p : 0.3) * cyc, lerp(0.37 + 0.16 * track, 0.31, gather), lerp(0.56, 0.42, gather));
          }
        }
        if (!l.swing) { // В конце опоры вес переходит на пальцы.
          S.twist = Math.max(S.twist, (out - 0.62) / 0.3, (0.18 - out) / 0.3); S.lag = Math.max(S.lag, (lag / k - ((l.back ? 0.98 : 1.18) + reach)) / (l.back ? 0.45 : 0.5));
          const roll = l.wait ? 0 : smoothstep(l.late, 0.88, 1.55) * Math.min(1, pace01 * 1.6);
          l.ang = roll * (l.back ? 0.34 : 0.28); l.lift = l.back ? roll * 0.15 * k : 0; continue;
        }
        const g0 = l.g ?? 0, g = (l.g = Math.min(1, l.g + dt / l.dur)), left = (1 - g) * l.dur, pl = l.early ? 0 : clamp((p < DUTY ? p : p - 1) + left / cyc, 0, 0.04), to = at(home, left + cyc * (DUTY / 2 - pl)); to.y = y0;
        { const a = S.yaw + steer * left, c = Math.cos(a), s = Math.sin(a), o = V(heading.x * S.speed * left + S.pos.x, 0, heading.z * S.speed * left + S.push * left + S.pos.z), wide = side * (across(to, o, c, s) - mid), miss = Math.max(0.12 - wide, 0.2 - side * across(to, pair.swing && pair.to ? pair.to : pair.foot, c, s), Math.min(0, 0.6 - wide)); if (miss) { to.x += side * miss * k * c; to.z -= side * miss * k * s; } to.z = Math.max(to.z, brink); } // левая лапа не встаёт правее правой и далеко вбок
        // К концу маха точка касания уже неподвижна.
        if (!l.to) l.to = to;
        else if (moving && g < 0.7) l.to.lerp(to, (1 - Math.exp(-dt * 22)) * (1 - smoothstep(g, 0.45, 0.7)));
        l.foot.lerpVectors(l.from, l.to, smoothstep(g, 0.08, 0.86));
        const big = 0.45 + 0.55 * pace01, keep = 1 - ease5(g);
        // Кисть подворачивается на отрыве и раскрывается перед касанием.
        const arc = Math.sin(Math.PI * g) ** 2, fold = smoothstep(g, 0, 0.35) * (1 - smoothstep(g, 0.4, 0.81));
        l.lift = l.l1 * keep + (arc * (l.back ? 0.4 : 0.49) + fold * (l.back ? 0.09 : 0.24)) * big * k;
        const open = l.back ? 0 : smoothstep(g, 0.58, 0.81) * (1 - smoothstep(g, 0.81, 1));
        l.ang = l.a1 * (1 - smoothstep(g, 0, 0.35)) + (fold * (l.back ? 0.85 : 1.47) - open * 0.16) * big;
        if (g >= 1) { if (g0 < 1) pawSound(l); l.swing = false; l.lift = l.ang = 0; l.born = p < DUTY ? p : 0; l.wait = p >= DUTY; }
        continue;
      }
      // стоя: переступить, если тело ушло. Лапа из воздуха всегда доводится до стола.
      l.born = 0; if (l.step?.to && l.step.t < 0.6 && l.step.to.distanceTo(base) > 0.4 * k) { l.step = null; l.swing = true; } // поза сменилась посреди шага: место касания новое, лапа летит туда с той же скоростью, а не прыгает
      const off = (l.away = l.foot.distanceTo(base)), air = l.swing;
      if (!l.step && (air || (!moving && off > (short ? 0.6 : 0.2) * k && !(legs[(li + 2) % 4].gap > 0.05) && !(S.shown === 'stretch' && !l.back && now.y > -1.7 && legs.some((q) => q.back && !q.step && q.away > 0.2 * k)) && (l.back ? rest01 || now.y > (S.shown === 'stretch' ? -1.67 : -1.5) : rest01 || l.room > (S.shown === 'stand' ? 0.02 : S.from === 'sit' ? 0.15 : -9)) && !legs[(li + 2) % 4].step && !legs[(li + 2) % 4].swing && legs.filter((q) => q.step || q.swing).length < 2))) l.step = { t: 0, T: (S.shown === 'lie' ? 0.32 : 0.36) + (S.shown === 'stretch' ? (l.back ? 0.05 : 0.08) : S.shown === 'lie' ? 0.03 : 0.05) * Math.min(3, off / k), from: l.foot.clone(), a: l.ang, l: l.lift, v: l.vel.clone(), vl: l.vl };
      l.swing = false;
      if (l.step) {
        const q = l.step, q0 = q.t; q.t += dt / q.T; const g = Math.min(1, q.t), keep = 1 - ease5(g), up = raise(g);
        if (g < 0.6 || !q.to) q.to = base; const run = q.t * q.T * keep * keep; // лапа в воздухе сохраняет скорость, с которой её застала остановка
        l.foot.lerpVectors(q.from, q.to, carry(g)).addScaledVector(q.v, run); l.lift = Math.max(0, q.l * keep + q.vl * run) + up * Math.min(planted && l.back ? 0.16 : l.back ? lerp(0.12, 0.34, smoothstep(now.y, -1.4, -0.6)) : 0.44, (l.back ? 0.06 : 0.16) + (q.from.distanceTo(q.to) / k) * 0.16) * k; l.ang = q.a * keep + up * 0.35; if (g >= 1) { if (q0 < 1) pawSound(l); l.step = null; l.lift = l.ang = 0; l.born = p < DUTY ? p : 0; l.wait = p >= DUTY; }
      } else { const e = Math.exp(-14 * dt); l.lift *= e; l.ang *= e; }
    }
    for (const l of legs) { const inv = 1 / dt; l.vel.copy(l.foot).sub(l.was).multiplyScalar(inv); l.vl = (l.lift - l.lw) * inv; l.was.copy(l.foot); l.lw = l.lift; if (S.snap) { l.vel.set(0, 0, 0); l.vl = 0; } }

    // ---- корпус
    root.position.copy(S.pos); root.rotation.y = S.yaw;
    const walk = sp('walk', moving ? 0.25 + 0.75 * pace01 : 0, 0.3), w = 2 * Math.PI * S.phase, wave = (at) => Math.cos(w - 2 * Math.PI * at), still = 1 - walk;
    const load = Math.cos(2 * w - 3.6) * walk, ripple = Math.sin(2 * w - 3.6) * walk;
    S.pet = Math.max(S.petHold ? 0.2 : 0, S.pet - dt); const pet = sp('pet', S.pet > 0 ? S.petLevel : 0, S.pet > 0 ? 0.5 : 0.75), hand = sp('hand', S.pet > 0 ? S.petSide : 0, 0.6);
    const rate = lerp(1.75, 2.5, walk); S.br = (S.br ?? 0) + rate * dt; const br = Math.sin(S.br - 0.35 * Math.sin(S.br)); life.breath.value = (0.5 + 0.5 * br) * lerp(0.055, 0.03, walk);
    const pelvis = B(0), hr = rest.get(pelvis), low = sp('low', S.shown === 'lie' ? 0.15 : S.shown === 'sit' ? 0.35 : 0.7, 0.6), lean = sp('lean', S.paw ? S.paw.side : 0, 0.3); // перед ударом вес уходит на другую лапу
    pelvis.position.set(-lean * 0.1 + drift(S.t * 0.7, 1) * 0.07 * low * still + wave(0.29) * 0.105 * walk, hr.y + now.y + br * 0.012 + 0.06 * walk + 0.11 * load, hr.z + now.z + drift(S.t * 0.6, 4) * 0.05 * low * still + ripple * 0.035);
    const hipY = -wave(0.05) * 0.155 * walk, chestY = -wave(0.29) * 0.105 * walk, hipR = wave(0.26) * 0.12 * walk, chestR = wave(0.54) * 0.095 * walk;
    pelvis.rotation.set(now.pitch + airPitch + load * 0.04 - ripple * 0.035, hipY + drift(S.t * 0.5, 7) * 0.03 * low * still, hipR + drift(S.t * 0.7, 1.4) * 0.02 * low * still);
    { const m = legs.filter((l) => l.back).reduce((a, l) => a + across(l.foot, S.pos), 0) / 2; pelvis.position.x += sp('sway', clamp(m * 0.75, -0.25, 0.25) * spin, 0.2); } // на повороте таз переносит вес на лапу, которая стоит в стороне
    const bend = sp('bend', clamp(steer * 0.22, -0.22, 0.22), 0.22);
    // Волна идёт от таза к груди. Шея гасит качку головы.
    const waist = -0.65 * hipY - 0.55 * chestY, twist = wave(0.4) * 0.055 * walk;
    B(1).rotation.set(now.spine + br * 0.008 - airPitch * 0.25 - pet * 0.05 + load * 0.044 + ripple * 0.07, -lean * 0.05 + bend + waist - hipY, twist - hipR + lean * 0.05);
    B(2).rotation.set(now.spine - pet * 0.03 - load * 0.056 - ripple * 0.035, bend + chestY - waist, chestR - twist);

    // ---- взгляд: голова поворачивается короткими движениями и замирает, глаза чуть опережают
    S.lookAge += dt; let ly = S.aim.y, lp = S.aim.p; const see = (q) => { const t = q.clone().sub(S.pos).applyAxisAngle(UP, -S.yaw).divideScalar(k).sub(V(0, 4 + now.y * 0.35, 3.2)); return [Math.atan2(t.x, t.z), -Math.atan2(t.y, Math.hypot(t.x, t.z))]; };
    if (S.paw) { const [y, q] = see(S.paw.at); ly = clamp(y, -0.9, 0.9); lp = clamp(q, -0.3, 0.5); }
    else if (S.path) { const [y, q] = see(S.path.to.clone().setY(S.pos.y + 2.4 * k)); ly = clamp(y, -0.85, 0.85); lp = clamp(q * 0.4, -0.1, 0.25); }
    else if (S.look && S.lookAge < 3 && !S.jump) { const [y, q] = see(S.look); if (Math.abs(y) < 2.3 && (Math.abs(y - S.aim.y) > 0.14 || Math.abs(q - S.aim.p) > 0.12)) { ly = clamp(y, -1, 1); lp = clamp(q, -0.45, 0.6); } S.glance.at = 1.5; }
    else if (!S.jump) { S.glance.at -= dt; if (S.glance.at < 0) { const far = rnd() < 0.45; S.glance = { y: (rnd() - 0.5) * (far ? 1.7 : 0.7), p: (rnd() - 0.45) * (far ? 0.6 : 0.3), r: (rnd() - 0.5) * 0.22, at: 1.1 + rnd() * 3.6 }; ly = S.glance.y; lp = S.glance.p; if (rnd() < 0.4) S.blink ||= 1e-3; } }
    S.aim.y = ly; S.aim.p = lp;
    const calmT = S.shown === 'lie' ? 0.5 : 0.34; S.yawL = sp('ly', ly * (1 - 0.8 * (S.pet > 0)), calmT, 3.2); S.pitchL = sp('lp', lp * (1 - (S.pet > 0)), calmT, 2.4); const tilt = sp('lr', S.path || S.pet > 0 ? 0 : S.glance.r, 0.5);
    S.rub += dt * lerp(1.2, 2.5, pet); const rub = Math.sin(S.rub) * pet, push = Math.sin(S.rub * 2 - 0.8) * pet; // голова сама медленно подаётся под руку
    B(3).rotation.set(now.neck - load * 0.11 - ripple * 0.05 - airPitch * 0.4 + S.pitchL * 0.4 - pet * 0.12 - push * 0.03, S.yawL * 0.45 + bend * 0.8 - chestY * 0.5 + rub * 0.1, rub * 0.07 - chestR * 0.6);
    head.rotation.set(now.head - airPitch * 0.3 + S.pitchL * 0.6 - pet * 0.1 - push * 0.05 + load * 0.082 + ripple * 0.05 + drift(S.t * 0.8, 9) * 0.02 * still, S.yawL * 0.5 - chestY * 0.5 + rub * 0.08, tilt + rub * 0.17 + hand * pet * 0.14 - chestR * 0.4);

    // ---- лапа тянется к предмету
    root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert(); root.getWorldQuaternion(rq).invert();
    let active = null, wind = 0, hitK = 0, back = 0;
    if (S.paw) { // поднять и отвести, быстро ударить, спокойно вернуть
      const q = S.paw; q.t += dt; q.local = q.at.clone().applyMatrix4(inv); active = q.leg;
      wind = ease5(clamp(q.t / 0.36, 0, 1)); hitK = ease5(clamp((q.t - 0.28) / 0.26, 0, 1)); back = ease5(clamp((q.t - 0.64) / 0.56, 0, 1));
      if (q.t > 0.47 && !q.hit) { q.hit = true; q.done(true); }
      if (q.t >= 1.2) S.paw = null;
    }
    const j0 = S.jump, floor = j0?.off ? ((j0.t < PUSH + j0.v / j0.g ? j0.from.y : j0.to.y) - S.pos.y) / k : 0; ground.value = floor;

    // ---- хвост: на ходу качается в такт шагам, в покое лежит. Раз в 15–40 секунд одно медленное движение кончиком
    S.flick -= dt; if (S.flick < 0) { S.flick = 15 + rnd() * 25; S.flickT = 0; S.flickA = (rnd() < 0.5 ? -1 : 1) * (0.7 + rnd() * 0.5); }
    S.flickT = (S.flickT ?? 99) + dt; const up = pet * sp('up', S.shown === 'stand' ? 0.32 : 0, 0.5) + 0.1 * pace01;
    const sweep = (i) => S.flickA * ease5(clamp((S.flickT - i * 0.16) / 1.5, 0, 1)) * (1 - ease5(clamp((S.flickT - 1.7 - i * 0.16) / 2.2, 0, 1))) * (0.03 + 0.075 * i); // волна идёт от корня к кончику
    const yaws = tail.map((_, i) => sp('ty' + i, now.curl * 0.8 - S.turn * (0.1 + i * 0.03) - (i ? 0 : hipY), 0.16 + i * 0.1) + Math.sin(w - 0.6 - i * 0.7) * (0.03 + 0.03 * i) * walk + (S.flickA ? sweep(i) : 0));
    let n = 0; solveTail(now.tail.map((v, i) => v + (i < 2 ? up : -up * 0.25) + Math.sin(2 * w - i * 0.8) * 0.012 * i * walk), 0, () => yaws[n++], floor);

    const give = sp('give', j0 && !(j0.off && j0.t > PUSH + j0.fly + 0.12) ? 0.3 : 0.09, 0.26); // в прыжке нога не распрямляется до конца, поэтому сгибается ровно
    legs.forEach((l, li) => {
      const t = l.foot.clone(); t.y += l.lift + (l.back ? 0.32 * k * Math.sin(Math.max(0, l.ang)) : 0); t.applyMatrix4(inv); const plain = l.ang;
      if (l === active) { const home = t.clone(); t.y += 0.95 * wind; t.z += 0.3 * wind; if (S.paw) t.lerp(S.paw.local, hitK * 0.98); t.lerp(home, back); t.y += raise(back) * 0.25; l.ang += (0.7 * wind * (1 - hitK) - 0.15 * hitK) * (1 - back); }
      const behind = clamp((l.home.z - t.z) / (l.back ? 1.3 : 1.68), -1, 1) * walk;
      if (!l.back) {
        // При касании плечо подаётся вниз, затем лопатка поднимается над опорной лапой.
        const support = wave(l.phase + 0.3), sink = smoothstep(wave(l.phase + 0.11), 0.55, 1);
        l.J[0].position.z = l.z0 + now.slide - behind * 0.31;
        l.J[0].position.y = l.y0 - now.drop + walk * (support * 0.22 - 0.03 - sink * 0.1 + 0.05 * l.lift / k) - (l.sag ?? 0);
        l.J[0].updateWorldMatrix(false, true);
      }
      solveLeg(l, t, { walk, give: give * (1 - (l.back ? 0.52 : 0.84) * walk), blade: now.tuck, met: now.met + behind * 0.54 - 0.23 * walk, floor });
      if (!l.back) l.sag = sp('sag' + li, j0?.off || l === active || S.shown === 'lie' ? 0 : clamp((l.sag ?? 0) + local(l.J[3]).y - t.y, 0, S.shown === 'stretch' ? 0.2 : 0.4), 0.16); // не дотянулась до стола: опустить лопатку
      l.ang = plain; if (!l.back) { const o = local(l.J[1]), arm = (l.len[1] + l.len[2]) * 0.95; l.reach = o.z + Math.sqrt(Math.max(0.01, arm * arm - (o.y - floor - l.home.y) ** 2)); l.gap = local(l.J[3]).y - t.y; }
    });

    // ---- уши, веки, зрачок
    S.earAt.forEach((t, i) => { S.earAt[i] = t - dt; if (S.earAt[i] < -0.32) S.earAt[i] = 1.2 + rnd() * 5; const a = S.earAt[i]; life.ear.value.setComponent(i, (a < 0 ? Math.sin((-a / 0.32) * Math.PI) ** 2 : 0) + pet * 0.9 + airPitch * airPitch); });
    S.nextBlink -= dt; if (S.nextBlink < 0) { S.blink = 1e-3; S.slow = rnd() < 0.3 && S.shown !== 'stand'; S.nextBlink = 2.2 + rnd() * 4.5; }
    if (S.blink > 0) { S.blink += dt / (S.slow ? 0.95 : 0.24); if (S.blink >= 1) S.blink = 0; }
    const sleepy = { lie: S.rest > 9 && S.lookAge > 4 ? 0.2 : 0.46, sit: 0.6 }[S.shown] ?? 0.68;
    S.open = sp('open', sleepy, 0.6); setLids(clamp(S.open * (1 - smoothstep(pet, 0.1, 0.95)) * (1 - Math.sin(Math.PI * S.blink) ** 2), 0, 1));
    shadeStep();
    pupil.value = sp('pupil', S.paw ? 1.25 : 1.9, 0.3);
    for (const l of lids) l.ball.rotation.set(clamp((lp - S.pitchL) * 0.4, -0.12, 0.12), sp('eye', clamp((ly - S.yawL) * 0.6, -0.22, 0.22), 0.08), 0);
  }
  // мягкие тени касания: под каждой лапой и под телом
  const c2 = document.createElement('canvas'); c2.width = c2.height = 64; const g2 = c2.getContext('2d'), rg2 = g2.createRadialGradient(32, 32, 2, 32, 32, 32);
  rg2.addColorStop(0, 'rgba(8,4,2,.85)'); rg2.addColorStop(0.45, 'rgba(8,4,2,.42)'); rg2.addColorStop(1, 'rgba(8,4,2,0)'); g2.fillStyle = rg2; g2.fillRect(0, 0, 64, 64);
  const spot = new THREE.CanvasTexture(c2), blobs = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false })); shade.add(m); return m; });
  function shadeStep() {
    const k = root.scale.x, up = S.jump ? Math.max(0, S.pos.y - S.floor) / k : 0; S.floor = S.jump?.off ? Math.max(S.jump.from.y, S.jump.to.y) : S.pos.y;
    shade.visible = S.jump?.landed || S.pos.y > S.floor - 0.05;
    legs.forEach((l, i) => { const b = blobs[i], h = l.lift / k + up; b.position.set(l.foot.x, S.floor + 0.012 + i * 0.001, l.foot.z); b.position.add(V(Math.sin(S.yaw), 0, Math.cos(S.yaw)).multiplyScalar(0.12 * k)); b.scale.setScalar((1.05 + h) * k); b.material.opacity = 1 / (1 + h * 4); });
    const b = blobs[4]; b.position.set(S.pos.x, S.floor + 0.008, S.pos.z).add(V(Math.sin(S.yaw), 0, Math.cos(S.yaw)).multiplyScalar(-0.2 * k)); b.rotation.y = S.yaw; b.scale.set(2.8 * k, 1, 5.4 * k); b.material.opacity = clamp(0.35 - now.y * 0.28, 0, 0.95) / (1 + up * 2);
  }
  S.shown = 'stand'; S.since = S.rest = 0; S.lookAge = 9; S.glance = { y: 0, p: 0, r: 0, at: 1 }; S.aim = { y: 0, p: 0 }; S.earAt = [1.5, 3]; S.flick = 12; S.rub = S.petHold = S.petSide = 0; S.petLevel = 1; setLids(0.6); plantAll();
  return api;
}
