// Мир Prepka: красный войлок без углов, кастрюля, фигурка мешает суп. Здесь же влёт с поля и выход обратно.
// Мир стоит в отдельной сцене, но в координатах поля: красный войлок острова и пол мира лежат в одной плоскости.
// Камера проходит весь путь одной кривой, а сцена меняется в тот миг, когда весь кадр закрыт красным войлоком.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Glide, Soft, seeded } from './hero.js';
import { Spring, clamp, lerp, ss, uprightTablet, tabletFrame } from './motion.js';
import { cells, islands } from './cells.js';
import { sfx } from './sound.js';
import { breath } from './breath.js';
import feltCol from './assets/prepka-felt.jpg';
import feltNor from './assets/prepka-felt-n.jpg';
import WORD from './assets/prepka-word.json';
import shot from './assets/prepka-screen.webp';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, RED = '#cf2f17';
const WHOOSH = 0.52; // громкая середина «вжуха» приходится на стык
const sound = (id, gain, o = {}) => { const g = clamp(gain, 0, 1.2); if (g > 0.05) sfx.play(id, { ...o, gain: g }); };
const FELT_Y = 0.2, POT = 1.95, INNER = 1.86, RIM_Y = 2.05, SOUP_Y = 1.7, HERO = { y: 1.42, z: -2.72, s: 1.2 }, GRIP = 2.45;

/* ---------- путь камеры ---------- */
/** Кривая через ключи { t, p: [семь чисел] }: откуда, куда, угол. Начинается с текущей скорости и ускорения, скорость и ускорение непрерывны. */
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

export async function makePrepka({ stage, phone = stage.phone, hero }) {
  await breath();
  const rnd = seeded(77), scene = new THREE.Scene(), root = new THREE.Group(), waits = [hero.ready]; scene.add(root);
  const tex = (url, srgb, rx = 1, ry = rx) => { let ok; waits.push(new Promise((r) => { ok = r; })); const t = new THREE.TextureLoader().load(url, ok, undefined, ok); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  await breath();
  const felt = { map: tex(feltCol, true), normalMap: tex(feltNor) }, std = (o) => new THREE.MeshStandardMaterial(o), feltMat = (color, k = 0.7, more) => std({ color, ...felt, normalScale: new THREE.Vector2(k, k), roughness: 1, ...more });
  const mesh = (geo, mat, parent = root, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  const { wood, thread, red } = hero.materials;

  await breath();
  /* ---------- место мира относительно поля ---------- */
  const home = cells[islands.prepka.cell].pos, J = [-6.95, FELT_Y + 1.0, 3.55]; // J: где камера ныряет в войлок острова, свободное место между кастрюлей и словом
  const wide = () => stage.camera.aspect > 0.9;
  const finalRel = () => { const a = stage.camera.aspect; if (a > 0.9) { const k = Math.max(1, 1.5 / a); return { at: [3.75, 5.2, 14.8 * k], to: [3.75, 2.95, 0], fov: 34 }; } if (uprightTablet()) return tabletFrame({ at: [0.1, 8.15, 24.3], to: [0.1, -0.75, 0], fov: 38 }, [30, 60, 345, 495], innerHeight - 356); return { at: [0.1, 8.15, 24.3 * Math.max(1, 0.46 / a)], to: [0.1, -0.75, 0], fov: 38 }; };
  const O = V(J[0] - (wide() ? 1.4 : -0.6), FELT_Y, J[2] - 5.5 - finalRel().at[2]); root.position.copy(O);
  const finalView = () => { const f = finalRel(); return { at: f.at.map((x, i) => x + O.getComponent(i)), to: f.to.map((x, i) => x + O.getComponent(i)), fov: f.fov }; };

  await breath();
  /* ---------- свет: столько же ламп, сколько у поля, поэтому шейдеры общие ---------- */
  scene.background = new THREE.Color(RED); scene.environment = stage.scene.environment; scene.environmentIntensity = 0.3;
  const lamp = new THREE.SpotLight('#ffe9d2', 4300, 0, phone ? 0.98 : 0.88, 0.75); lamp.position.set(-11, 21, phone ? 20 : 15).add(O); lamp.target.position.set(0.6, 1, phone ? 8 : 2.5).add(O); lamp.castShadow = true; lamp.shadow.mapSize.setScalar(phone ? 1024 : 2048); lamp.shadow.radius = phone ? 2.5 : 4.5; lamp.shadow.bias = -0.0002; lamp.shadow.normalBias = 0.03; lamp.shadow.camera.near = 8; lamp.shadow.camera.far = 60;
  const back = new THREE.DirectionalLight('#ffb9a0', 0.7); back.position.set(14, 9, -8).add(O); back.target.position.copy(O); const fill = new THREE.DirectionalLight('#fff0e4', 0.42); fill.position.set(9, 10, 22).add(O); fill.target.position.copy(O);
  scene.add(lamp, lamp.target, back, back.target, fill, fill.target);

  await breath();
  // Фон: пол плавно переходит в стену, углов нет.
  { const prof = [[60, 0], [30, 0], [12, 0], [2, 0]]; for (let i = 0; i <= 16; i++) { const a = i / 16 * PI / 2; prof.push([-2.2 - 5 * Math.sin(a), 5 - 5 * Math.cos(a)]); } prof.push([-7.2, 14], [-7.2, 40]);
    const g = new THREE.PlaneGeometry(1, 1, 1, prof.length - 1), P = g.attributes.position, U = g.attributes.uv; let s = 0; for (let i = 0; i < prof.length; i++) { if (i) s += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); for (let j = 0; j < 2; j++) { P.setXYZ(i * 2 + j, j ? 70 : -70, prof[i][1], prof[i][0]); U.setXY(i * 2 + j, (j ? 70 : -70) * 0.22, s * 0.22); } } g.computeVertexNormals(); mesh(g, feltMat('#d62d14', 0.45, { side: THREE.DoubleSide }), root, false); }

  await breath();
  /* ---------- слово из войлочных букв ---------- */
  const word = new THREE.Group(), letters = [], creamFelt = feltMat('#fff3df', 0.5); root.add(word);
  { const size = 3.1, dash = new THREE.CapsuleGeometry(0.026, 0.13, 4, 8).rotateZ(PI / 2);
    for (const L of WORD.letters) {
      await breath();
      const g = new THREE.Group(), ring = (r) => r.map(([x, y]) => new THREE.Vector2(x * size, y * size)), shapes = L.solid.map((r) => { const s = new THREE.Shape(ring(r)); s.holes = L.holes.map((h) => new THREE.Path(ring(h))); return s; });
      const geo = new THREE.ExtrudeGeometry(shapes, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.045, bevelOffset: -0.03, bevelSegments: 4 }), u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.5, u.getY(i) * 0.5); mesh(geo, creamFelt, g);
      await breath();
      const spots = [], area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p.x * q.y - q.x * p.y; }, 0);
      for (const [r, hole] of [...L.solid.map((r) => [ring(r), false]), ...L.holes.map((r) => [ring(r), true])]) { // строчка на равном отступе внутрь войлока
        await breath();
        const sign = (area(r) > 0) !== hole ? 1 : -1, len = r.map((p, i) => p.distanceTo(r[(i + 1) % r.length])), all = len.reduce((a, b) => a + b, 0), n = Math.max(6, Math.round(all / 0.3)); let i = 0, acc = 0;
        for (let k = 0; k < n; k++) { const s = (k + 0.5) / n * all; while (acc + len[i] < s) acc += len[i++]; const p = r[i], q = r[(i + 1) % r.length], d = q.clone().sub(p).normalize(), m = p.clone().addScaledVector(d, s - acc), x = m.x - d.y * 0.15 * sign, y = m.y + d.x * 0.15 * sign, near = r.some((c, j) => { const e = r[(j + 1) % r.length], w = e.clone().sub(c), f = clamp(((x - c.x) * w.x + (y - c.y) * w.y) / w.lengthSq(), 0, 1); return Math.hypot(c.x + w.x * f - x, c.y + w.y * f - y) < 0.12; }) || spots.some((q) => Math.hypot(q[0] - x, q[1] - y) < 0.17); if (!near) spots.push([x, y, Math.atan2(d.y, d.x)]); }
      }
      await breath();
      const st = new THREE.InstancedMesh(dash, red, spots.length), m = new THREE.Matrix4(); spots.forEach(([x, y, a], i) => st.setMatrixAt(i, m.makeRotationZ(a).setPosition(x, y, 0.272))); g.add(st);
      g.position.set((L.x - WORD.width / 2) * size, 0, 0); g.userData = { x: g.position.x, hop: new Soft(0, 0.42, 0.28), tilt: new Soft(0, 0.5, 0.25) }; word.add(g); letters.push(g);
    } }
  const layout = () => { const d = wide(); word.position.set(d ? 0.55 : 0, d ? 5.15 : 5.0, d ? -5.4 : -4.6); word.scale.setScalar(d ? 0.86 : 0.52); screen.home.set(d ? 4.1 : 1.6, 0, d ? 1.5 : 3.3); screen.root.scale.setScalar(d ? 1 : 0.69); screen.root.position.copy(screen.home); screen.yaw = d ? -0.36 : -0.3; if (!d) standLow(); };
  /** Узкий кадр: стенд стоит внизу, на свободном месте под кастрюлей. На телефоне он встаёт над карточкой проекта, на планшете слева от неё. */
  function standLow() {
    const W = innerWidth, H = innerHeight, f = finalRel(), tab = uprightTablet(), sheet = !tab && W <= 760, feet = tab ? H - 348 : sheet ? H - Math.min(302, 0.46 * H) - 12 : 0.9 * H, high = feet - (sheet ? 0.385 : 0.56) * H, w = tab ? Math.min(W * 0.37, H * 0.242) : Math.min(W * (sheet ? 0.74 : 0.56), high * 1.32), x = W * (tab || sheet ? 0.5 : 0.35);
    const at = V(...f.at), fwd = V(...f.to).sub(at).normalize(), side = V(1, 0, 0), up = side.clone().cross(fwd), k = Math.tan(THREE.MathUtils.degToRad(f.fov / 2)) / (H / 2), ray = fwd.clone().addScaledVector(side, (x - W / 2) * k).addScaledVector(up, (H / 2 - feet) * k);
    const depth = -at.y / ray.y; screen.home.copy(at).addScaledVector(ray, depth).setY(0); screen.root.position.copy(screen.home); screen.root.scale.setScalar(w * k * depth / 3.9); screen.yaw = tab ? -0.06 : sheet ? -0.08 : 0.12;
  }

  await breath();
  /* ---------- кастрюля ---------- */
  const pot = new THREE.Group(); root.add(pot);
  const spots = (() => { const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#f0e4ce'; x.fillRect(0, 0, 2048, 512); for (let i = 0; i < 620; i++) { const r = 1.4 + 5.2 * rnd() ** 3, a = rnd() * 2048, b = rnd() * 512; x.fillStyle = `rgba(38,30,34,${0.65 + 0.3 * rnd()})`; for (const w of [0, 2048, -2048]) { x.beginPath(); x.ellipse(a + w, b, r, r * (0.7 + 0.5 * rnd()), rnd() * 3, 0, 7); x.fill(); } } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; })();
  const gloss = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12, envMap: stage.scene.environment, envMapIntensity: 0.85, ...o }), blue = gloss({ color: '#17206a' }), lathe = (p, seg = 96) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  await breath();
  { const side = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * PI / 2; side.push([POT - 0.42 + 0.36 * Math.sin(a), 0.4 - 0.38 * Math.cos(a)]); } side.push([POT - 0.035, 0.9], [POT, 1.4], [POT, 2.0]); const g = lathe([[0, 0.02], ...side]), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setY(i, P.getY(i) / 2.05); mesh(g, gloss({ map: spots }), pot);
    await breath();
    mesh(lathe([[INNER + 0.02, 2.02], [INNER, 1.6], [INNER - 0.04, 0.9]]), gloss({ color: '#f0e4ce', side: THREE.DoubleSide }), pot, false);
    await breath();
    mesh(new THREE.TorusGeometry(POT - 0.03, 0.095, 20, 128).rotateX(PI / 2).translate(0, RIM_Y, 0), blue, pot);
    for (const s of [1, -1]) { await breath(); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.86, -0.5], [2.14, -0.47], [2.4, -0.28], [2.46, 0], [2.4, 0.28], [2.14, 0.47], [1.86, 0.5]].map(([x, z]) => V(x * s, 1.74 + (x - 1.86) * 0.06, z))), 48, 0.095, 16), blue, pot); for (const z of [-0.5, 0.5]) mesh(new THREE.SphereGeometry(0.16, 20, 14).scale(0.45, 1, 1).translate(1.92 * s * 0.985, 1.74, z), blue, pot); } }

  await breath();
  /* ---------- суп ---------- */
  const uni = { uT: { value: 0 }, uTurn: { value: 0 }, uPow: { value: 0 }, uSpoon: { value: new THREE.Vector4(0, 0, 0, 0) }, uSlosh: { value: new THREE.Vector2() }, uRings: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 9, 0)) } };
  const SURF = `uniform float uT, uPow; uniform vec4 uSpoon; uniform vec2 uSlosh; uniform vec4 uRings[4];
  float surf(vec2 p) { float r = length(p) / ${INNER.toFixed(2)}, h = uPow * .15 * (r * r - .55) + dot(p, uSlosh) + .008 * sin(p.x * 5. + uT * 1.7) * cos(p.y * 4.3 - uT * 1.3); vec2 d = p - uSpoon.xy, w = uSpoon.zw; float sp = min(1., length(w)); vec2 n = w / max(1e-3, length(w)); float al = dot(d, n), ac = dot(d, vec2(-n.y, n.x));
    h += sp * (.085 * exp(-(pow(al - .2, 2.) * 26. + ac * ac * 14.)) - .1 * exp(-(pow(al + .26, 2.) * 9. + ac * ac * 20.)));
    for (int i = 0; i < 4; i++) { float t = uRings[i].z, q = length(p - uRings[i].xy) - t * 1.5; h += uRings[i].w * .1 * exp(-q * q * 22.) * cos(q * 11.) * exp(-t * 2.6) * smoothstep(0., .12, t); } return h; }`;
  const soupMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.24, clearcoat: 0.55, clearcoatRoughness: 0.18 });
  soupMat.onBeforeCompile = (s) => { Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; ' + SURF).replace('#include <beginnormal_vertex>', 'float e = .03, h0 = surf(position.xz); vec3 objectNormal = normalize(vec3(h0 - surf(position.xz + vec2(e, 0.)), e, h0 - surf(position.xz + vec2(0., e))));').replace('#include <begin_vertex>', 'vec3 transformed = position + vec3(0., h0, 0.); vP = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vP; uniform float uTurn, uT; float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
float swirl(vec2 p, float turn) { float r = length(p), a = turn * (1.5 - r * .62) + r * 1.7, c = cos(a), s = sin(a); p = mat2(c, -s, s, c) * p; return ns(p * 2.1 + 7.) * .6 + ns(p * 4.7 + 3.) * .4; }`).replace('#include <color_fragment>', `float ph = uTurn / 5.; float k1 = fract(ph), k2 = fract(ph + .5), w = abs(k1 * 2. - 1.); float n = mix(swirl(vP, (k1 - .5) * 5.), swirl(vP + 11. * floor(0.) , (k2 - .5) * 5.), w);
diffuseColor.rgb = mix(vec3(.72, .115, .012), vec3(.93, .27, .04), smoothstep(.25, .7, n)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.98, .52, .2), smoothstep(.6, .82, n) * .75); diffuseColor.rgb *= 1. - .35 * smoothstep(1.5, 1.86, length(vP));`); };
  const soupGeo = (() => { const g = new THREE.RingGeometry(0.001, INNER - 0.005, phone ? 64 : 112, phone ? 22 : 44).rotateX(-PI / 2); return g; })(); const soup = mesh(soupGeo, soupMat, pot, false); soup.position.y = SOUP_Y;
  /** Та же высота поверхности для плавающих вещей, без мелкой ряби. */
  const level = (x, z) => { const r2 = (x * x + z * z) / (INNER * INNER); return SOUP_Y + uni.uPow.value * 0.15 * (r2 - 0.55) + x * uni.uSlosh.value.x + z * uni.uSlosh.value.y; };
  let ringN = 0; const ripple = (x, z, k) => { uni.uRings.value[ringN++ % 4].set(x, z, 0, k); };
  const spinAt = (r) => swirlV.x * (1.05 - 0.36 * r); // угловая скорость супа на расстоянии r от середины

  await breath();
  /* ---------- ложка ---------- */
  const spoon = new THREE.Group(); root.add(spoon);
  { const stick = lathe([[0, 0.1], [0.07, 0.12], [0.062, 0.5], [0.06, 1.5], [0.075, 2.3], [0.085, 2.62], [0.065, 2.72], [0, 2.75]], 24), bowl = new THREE.SphereGeometry(0.3, 32, 20).scale(0.86, 1.15, 0.34), P = bowl.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i); if (z > 0) P.setZ(i, z - 0.13 * Math.max(0, 1 - (P.getX(i) / 0.24) ** 2 - (P.getY(i) / 0.32) ** 2)); } bowl.computeVertexNormals(); mesh(stick, wood, spoon); mesh(bowl, wood, spoon); }

  await breath();
  /* ---------- пенёк под фигуркой ---------- */
  const stool = mesh(lathe([[0, 0], [0.98, 0], [1.02, 0.05], [0.98, 0.5], [0.96, HERO.y - 0.06], [0.9, HERO.y], [0, HERO.y]], 48), wood); stool.position.z = HERO.z;

  await breath();
  /* ---------- экран приложения ---------- */
  const screen = { root: new THREE.Group(), tilt: new THREE.Group(), home: V(), yaw: 0, spin: new Soft(0, 0.75, 0.28), rock: new Soft(0, 0.5, 0.25), hop: new Soft(0, 0.4, 0.3) }; root.add(screen.root); screen.root.add(screen.tilt);
  { const w = 3.7, h = 2.42; mesh(new RoundedBoxGeometry(w + 0.2, h + 0.2, 0.17, 5, 0.08).translate(0, h / 2 + 0.24, 0), gloss({ color: '#fbf5e8', roughness: 0.5, clearcoat: 0.25 }), screen.tilt);
    await breath();
    const t = tex(shot, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 16; const r = 0.07, s = new THREE.Shape(); s.moveTo(-w / 2 + r, 0); s.lineTo(w / 2 - r, 0); s.quadraticCurveTo(w / 2, 0, w / 2, r); s.lineTo(w / 2, h - r); s.quadraticCurveTo(w / 2, h, w / 2 - r, h); s.lineTo(-w / 2 + r, h); s.quadraticCurveTo(-w / 2, h, -w / 2, h - r); s.lineTo(-w / 2, r); s.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0);
    const g = new THREE.ShapeGeometry(s, 6), u = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, P.getX(i) / w + 0.5, P.getY(i) / h); mesh(g.translate(0, 0.24, 0.088), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), screen.tilt, false);
    for (const x of [-1.2, 1.2]) { await breath(); mesh(new RoundedBoxGeometry(0.3, 0.2, 0.62, 4, 0.06).translate(x, 0.1, 0), wood, screen.tilt); } }

  await breath();
  /* ---------- овощи из войлока ---------- */
  const paint = (geo, color, uv = 1.4) => { const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0, j = 0; i < n; i++, j += 3) { a[j] = c.r; a[j + 1] = c.g; a[j + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); const u = g.attributes.uv; for (let i = 0; i < n; i++) u.setXY(i, u.getX(i) * uv, u.getY(i) * uv * 0.6); return g; };
  const leaf = (len, w, bend = 0.3) => { const g = new THREE.SphereGeometry(1, 14, 10).scale(w, len / 2, 0.028).translate(0, len / 2, 0), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) + bend * (P.getY(i) / len) ** 2 * len); g.computeVertexNormals(); return g; };
  const stitch = (n, r, y, k = 1) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI; return paint(new THREE.CapsuleGeometry(0.011, 0.05, 3, 6).rotateX(PI / 2 * k).translate(0, 0, r).rotateY(a).translate(0, y, 0), '#fff0d6'); });
  const GREEN = '#2f8a3f', make = {
    carrot: () => [paint(lathe([[0, -0.62], [0.05, -0.58], [0.1, -0.4], [0.115, -0.38], [0.15, -0.16], [0.17, -0.14], [0.195, 0.08], [0.215, 0.1], [0.225, 0.26], [0.19, 0.35], [0.08, 0.38], [0, 0.375]], 28), '#f07a1a'), ...[0, 1, 2, 3, 4].map((i) => paint(leaf(0.42, 0.07, 0.5).rotateY(i * 1.257).translate(0, 0.35, 0), GREEN))],
    tomato: () => { const g = new THREE.SphereGeometry(0.33, 36, 24), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x), k = 1 + 0.05 * Math.cos(a * 5) * Math.min(1, Math.hypot(x, z) * 5); P.setXYZ(i, x * k, y * 0.82 - 0.06 * Math.max(0, 1 - Math.hypot(x, z) * 6) * Math.sign(y), z * k); } g.computeVertexNormals(); return [paint(g, '#e02a1c'), ...[0, 1, 2, 3, 4].map((i) => paint(leaf(0.22, 0.05, -0.4).rotateX(1.25).rotateY(i * 1.257).translate(0, 0.25, 0), GREEN)), paint(new THREE.CapsuleGeometry(0.03, 0.1, 4, 8).translate(0, 0.3, 0), GREEN)]; },
    broccoli: () => [paint(lathe([[0, -0.34], [0.1, -0.33], [0.115, -0.2], [0.1, 0], [0.17, 0.12], [0, 0.14]], 18), '#a9cf6b'), ...[[0, 0.3, 0, 0.2], [0.2, 0.2, 0, 0.17], [-0.19, 0.19, 0.05, 0.17], [0.05, 0.19, 0.2, 0.17], [-0.04, 0.2, -0.2, 0.17], [0.15, 0.3, 0.12, 0.13], [-0.13, 0.31, -0.1, 0.13]].map(([x, y, z, r]) => { const g = new THREE.IcosahedronGeometry(r, 4), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 + 0.06 * Math.sin(P.getX(i) * 47) * Math.sin(P.getY(i) * 43) * Math.sin(P.getZ(i) * 45); P.setXYZ(i, P.getX(i) * k + x, P.getY(i) * k + y, P.getZ(i) * k + z); } return paint(g, '#23803a'); })],
    mushroom: () => [paint(lathe([[0, -0.3], [0.13, -0.29], [0.14, -0.2], [0.1, -0.05], [0.11, 0.06], [0, 0.06]], 24), '#fff1d8'), paint(lathe([[0.1, 0.05], [0.27, 0.0], [0.335, 0.03], [0.325, 0.12], [0.24, 0.25], [0.11, 0.32], [0, 0.335]], 32), '#e3b98a'), ...stitch(12, 0.337, 0.055, 0)],
    onion: () => [paint(lathe([[0, -0.27], [0.12, -0.26], [0.27, -0.12], [0.3, 0.02], [0.24, 0.16], [0.1, 0.26], [0.05, 0.36], [0.06, 0.44], [0, 0.44]], 32), '#8f2f63'), ...stitch(10, 0.301, 0.02, 0)],
    pea: () => { const s = new THREE.Shape(); s.moveTo(-0.45, 0); s.quadraticCurveTo(0, -0.3, 0.45, 0); s.quadraticCurveTo(0, 0.09, -0.45, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3, curveSegments: 16 }).translate(0, 0.02, -0.025); return [paint(g, '#3f9a3c'), ...[-0.22, -0.075, 0.075, 0.22].map((x, i) => paint(new THREE.SphereGeometry([0.075, 0.09, 0.09, 0.075][i], 16, 12).translate(x, -0.02, 0.05), '#8fcf55'))]; },
  };
  const vegMat = feltMat('#ffffff', 0.6, { vertexColors: true }), kinds = phone ? ['carrot', 'tomato', 'broccoli', 'mushroom'] : ['carrot', 'tomato', 'broccoli', 'mushroom', 'onion', 'pea'];
  const vegs = [];
  for (const [i, k] of kinds.entries()) {
    await breath();
    const parts = make[k]().map((g) => { for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(n)) g.deleteAttribute(n); return g; });
    await breath();
    const m = mesh(mergeGeometries(parts), vegMat), a = i / kinds.length * 2 * PI + 0.4; m.scale.setScalar(1.08); m.name = 'veg' + i;
    vegs.push({ m, kind: k, p: V(Math.cos(a) * 1.15, SOUP_Y, Math.sin(a) * 1.05), v: V(), w: V(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 0.6, rnd() * 6, k === 'carrot' ? 1.2 : 0.3)), r: 0.3, mode: 'float', t: 1.2 + i * (phone ? 1.7 : 1.15), aim: V(), up: 0, wet: true, side: i % 2 ? 1 : -1, lie: new THREE.Quaternion().setFromEuler(new THREE.Euler(k === 'pea' ? -1.2 : 0.25, 0, k === 'carrot' ? 1.35 : 0.2)), push: 0 });
  }

  await breath();
  // Зелень и капли жира просто плывут по кругу вместе с супом.
  const bitsN = phone ? 16 : 30, herbs = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 7).rotateX(-PI / 2).scale(0.055, 1, 0.03), std({ color: '#3f8f35', roughness: 0.7, side: THREE.DoubleSide }), bitsN), bits = Array.from({ length: bitsN }, () => ({ r: 0.25 + 1.42 * Math.sqrt(rnd()), a: rnd() * 6.28, s: 0.7 + rnd() * 0.8, y: rnd() * 6 })); herbs.receiveShadow = true; herbs.frustumCulled = false; pot.add(herbs);
  const dropN = phone ? 24 : 48, drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 10, 8), gloss({ color: '#ea6a1c' }), dropN), drop = Array.from({ length: dropN }, () => ({ p: V(0, -9, 0), v: V(), s: 0 })); drops.castShadow = true; drops.frustumCulled = false; root.add(drops); let dropI = 0;
  const splash = (x, z, k, g = 0.3 + 0.55 * k) => { ripple(x, z, k); sound('R22', g, { rate: 1.05, pan: clamp(x * 0.25, -0.4, 0.4) }); const n = Math.round((phone ? 4 : 8) * Math.min(1.3, 0.5 + k)); for (let i = 0; i < n; i++) { const d = drop[dropI++ % dropN], a = (i + rnd()) / n * 2 * PI, f = 0.5 + 0.7 * rnd(), toMid = -0.35 * Math.hypot(x, z); d.p.set(x + Math.cos(a) * 0.24, SOUP_Y + 0.02, z + Math.sin(a) * 0.24); d.v.set(Math.cos(a) * f + x * toMid, (1.7 + 1.7 * rnd()) * (0.6 + 0.5 * k), Math.sin(a) * f + z * toMid); d.s = 0.6 + rnd(); } };

  /* ---------- красная пелена на стыке ---------- */
  const veilMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uC: { value: new THREE.Vector3(0.95, 0.27, 0.19) }, uK: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy * 2., 0., 1.); }', fragmentShader: 'uniform vec3 uC; uniform float uK; void main() { gl_FragColor = vec4(uC, uK); }' });
  const veils = [scene, stage.scene].map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), veilMat); m.frustumCulled = false; m.renderOrder = 999; m.visible = false; s.add(m); return m; });

  /* ---------- состояние ---------- */
  const cam = still(flat(stage.view('board'))), saved = { parent: null, p: V(), q: new THREE.Quaternion(), s: V(1, 1, 1) };
  const swirlV = new Spring(0, 1.7, 1), omega = new Glide(0), reachR = new Glide(0), reachL = new Glide(0), jig = { x: new Soft(0, 0.45, 0.22), z: new Soft(0, 0.45, 0.22), y: new Soft(0, 0.3, 0.25) }, slosh = { x: new Soft(0, 0.62, 0.12), z: new Soft(0, 0.62, 0.12) }, sway = new Spring(0, 0.5, 1);
  let mode = 'board', path = null, pt = 0, joint = -1, done = null, T = 0, a = -2.25, visits = 0, events = [], clock = 0, gaze = 'spoon', gazeT = 4, veil = 0, hum = [], stir = null, warming = false;
  const bowl = V(), grip = V(), dir = V(), was = V(), t1 = V(), t2 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), up = V(0, 1, 0), m4 = new THREE.Matrix4(), eu = new THREE.Euler();

  /** Черпак идёт по овалу, рука ведёт верх ложки в ту же сторону по кругу поменьше; хват всегда на одном месте ложки. */
  const spoonAt = (ang) => { const wob = 1 + 0.06 * Math.sin(T * 0.37) + 0.04 * Math.sin(T * 0.83 + 1); bowl.set(0.72 * wob * Math.cos(ang) + 0.05, SOUP_Y - 0.2, 0.1 + 0.52 * wob * Math.sin(ang)); t1.set(-1 + 0.15 * Math.cos(ang), 2.5, -1.75 + 0.12 * Math.sin(ang)); dir.subVectors(t1, bowl).normalize(); grip.copy(bowl).addScaledVector(dir, GRIP); };
  spoonAt(a); was.copy(bowl);

  /* ---------- вход, выход ---------- */
  const settle = (ok) => { const d = done; done = null; d?.(ok); };
  const swap = (inside) => { // меняет сцену: кадр в этот миг целиком красный
    if (inside === api.active) return; api.active = inside;
    if (inside) { saved.parent = hero.root.parent; saved.p.copy(hero.root.position); saved.q.copy(hero.root.quaternion); saved.s.copy(hero.root.scale); root.add(hero.root); hero.root.position.set(0, HERO.y, HERO.z); hero.root.quaternion.identity(); hero.root.scale.setScalar(HERO.s); hero.look(0, -0.1, 0); } else { events = []; for (const g of [omega, reachR, reachL]) g.set(0); hero.arms.grow.set(0); hero.hat.off(0.01); hero.hat.finish(); hero.squash(0); (saved.parent ?? stage.scene).add(hero.root); hero.root.position.copy(saved.p); hero.root.quaternion.copy(saved.q); hero.root.scale.copy(saved.s); }
    hero.root.updateMatrixWorld(true); hero.still();
    for (const l of hum.splice(0)) l.stop(0.4);
    if (stir) { stir.stop(0.4); stir = null; }
    if (inside && !warming) hum = [sfx.loop('R20', { gain: 0.22 })];
  };
  const go = (keys, jt) => { path = new Path({ p: [...cam.p], v: [...cam.v], a: [...cam.a] }, keys); pt = 0; joint = jt; return new Promise((r) => { done = r; }); };
  const intro = (from, k = 1) => { events = [[0.1, () => hero.look(0, 0.12, 0.5)], [0.3, () => hero.arms.show(0.62 * k)], [0.5, () => reachR.to(1, 0.72 * k)], [0.62, () => reachL.to(1, 0.7 * k)], [0.5, () => hero.hat.drop(2.3)], [0.95, () => hero.look(-0.18, -0.3, 0.5)], [1.32 * k, () => omega.to(1.85, 1.1)], [1.75 * k, () => hero.look(0.05, 0.02, 0.45)], [3.0 * k, () => { gaze = 'spoon'; gazeT = 3.5; }]].map(([t, f]) => [t * (k < 1 ? 0.85 : 1) + from, f]); clock = 0; gaze = 'free'; };
  const boardHero = () => hero.root.parent === root ? saved : { p: hero.root.position };
  function enter({ from } = {}) {
    if (mode === 'in' || mode === 'enter') return Promise.resolve(mode === 'in'); settle(false); if (mode === 'board') { Object.assign(cam, still(flat(from ?? stage.view('board')))); }
    const fresh = mode === 'board', quick = visits > 0; mode = 'enter'; const f = finalView();
    if (api.active) { if (hero.hat.mode === 'off') hero.hat.drop(); intro(0.05, 0.85); return go([{ t: 1.25, p: flat(f) }], -1); }
    const h = boardHero().p, k = quick || !fresh ? 0.74 : phone ? 1.04 : 1, s = hero.root.scale.x; visits++;
    hero.look(0.34, 0.5, 0.8);
    intro(0.12, quick ? 0.8 : 1);
    // Вернули с полпути, камера ещё низко: отдельный подход, без отлёта назад.
    if (!fresh && cam.p[2] < h.z + 11) return go([{ t: 0.85, p: [h.x + 2.35, 4.8, h.z + 3.1, h.x + 0.6, 0.9, h.z - 1.6, 36] }, { t: 1.25, p: [...J, J[0] - 0.15, FELT_Y, J[2] - 1.15, 36] }, { t: 2.2, p: flat(f) }], 1.25);
    return go([ // дуга справа: над плечом фигурки, над макушкой, в войлок острова
      { t: 1.05 * k, p: [h.x + 3.6, 9.2, h.z + 9.6, h.x + 0.1, 0.2 + 1.15 * s, h.z, 36] },
      { t: 1.34 * k, p: [h.x + 2.35, 4.8, h.z + 3.1, h.x + 0.6, 0.9, h.z - 1.6, 36] },
      { t: 1.73 * k, p: [...J, J[0] - 0.15, FELT_Y, J[2] - 1.15, 36] },
      { t: 2.68 * k, p: flat(f) }], 1.73 * k);
  }
  function exit({ to } = {}) {
    if (mode === 'board' || mode === 'exit') return Promise.resolve(mode === 'board'); settle(false); const q = mode === 'enter' ? 1.28 : 1; mode = 'exit'; events = []; const b = flat(to ?? stage.view('board')), h = boardHero().p;
    if (!api.active) { hero.look(0, 0, 0.6); return go([{ t: 1.25, p: b }], -1); }
    omega.to(0, 0.55); reachR.to(0, 0.55); reachL.to(0, 0.72); hero.look(0.2, 0.25, 1); if (hero.hat.mode !== 'none') hero.hat.off(0.62, 3.4); events = [[0.1, () => hero.arms.hide(0.72)]]; clock = 0;
    const c = cam.p;
    return go([ // камера ныряет к полу слева от кастрюли, проходит войлок и поднимается уже над полем
      { t: (q > 1 ? 0.57 : 0.5) * q, p: [lerp(c[0], J[0], 0.42) - 0.9, lerp(c[1], J[1], 0.4), lerp(c[2], J[2], 0.34), lerp(c[3], J[0], 0.4) - 0.5, FELT_Y + 0.4, lerp(c[5], J[2], 0.52), 35] },
      { t: 0.86 * q, p: [J[0] - 0.1, J[1] + 0.05, J[2] + 0.1, J[0] - 0.05, FELT_Y, J[2] - 1.0, 36] },
      { t: 1.2 * q, p: [h.x + 3.9, 5.6, h.z + 5.4, h.x + 0.5, 1.2, h.z - 0.6, 37] },
      { t: 1.95 * q, p: b }], 0.86 * q);
  }
  const arrive = () => { path = null; const ok = mode === 'enter' ? 'in' : 'board'; mode = ok; if (ok === 'board') { hero.look(0, 0, 0.6); } settle(true); };
  const move = (dt) => {
    if (path) { const before = pt; pt = Math.min(path.end, pt + dt); path.at(pt, cam); if (joint >= 0 && before < joint - WHOOSH && pt >= joint - WHOOSH) sfx.play('R03'); if (joint >= 0 && before < joint && pt >= joint) { swap(mode === 'enter'); if (mode === 'exit') { hero.look(0.8, 0.35, 0); hero.look(0.3, 0.3, 0.8); hero.kick(1.6); } } veil = joint < 0 ? 0 : pt < joint ? ss(pt, joint - 0.15, joint - 0.01) : 1 - ss(pt, joint + 0.01, joint + 0.19); if (pt >= path.end) { const e = path.K.at(-1).p; Object.assign(cam, still(e)); arrive(); } } else if (veil) veil = 0;
    veilMat.uniforms.uK.value = veil; for (const v of veils) v.visible = veil > 0.001;
  };

  /* ---------- овощи: силы вместо готовых кривых, поэтому скорость нигде не прыгает ---------- */
  const leap = (o, k = 1) => { o.mode = 'dive'; o.t = 0; o.side = -o.side; const x = o.side * (0.72 + 0.45 * rnd()); o.aim.set(x, 0, Math.sqrt(Math.max(0, 1.3 ** 2 - x * x)) * (0.35 + 0.65 * rnd())); o.up = (4.9 + 1.5 * rnd()) * k; const c = finalRel().at, z = (o.aim.z - HERO.z) / (c[2] - HERO.z); if (Math.abs(x + (x - c[0]) * z / (1 - z)) < 1.45) o.up *= 0.6; };
  /** Крайние точки овоща по 26 направлениям: ими он касается стенки и дна. */
  const tips = (o) => { const pts = [], out = []; o.m.updateWorldMatrix(true, true); const inv = o.m.matrixWorld.clone().invert(); o.m.traverse((c) => { const g = c.geometry?.attributes.position; if (g) { m4.multiplyMatrices(inv, c.matrixWorld); for (let i = 0; i < g.count; i++) pts.push(V().fromBufferAttribute(g, i).applyMatrix4(m4).multiply(o.m.scale)); } }); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) out.push(pts.reduce((b, q) => (q.x * x + q.y * y + q.z * z > b.x * x + b.y * y + b.z * z ? q : b))); return [...new Set(out)]; };
  const touch = (o, dt) => { // мягкий упор: отталкивает и разворачивает вдоль стенки
    let fx = 0, fz = 0, fy = 0, most = 0; for (const q of o.tips ??= tips(o)) { t1.copy(q).applyQuaternion(o.q); const y = o.p.y + t1.y; if (y > RIM_Y) continue; const x = o.p.x + t1.x, z = o.p.z + t1.z, r = Math.hypot(x, z) || 1e-3, d = Math.min(0.5, r - 1.64), b = Math.min(0.5, 0.42 - y); if (d > 0) { const nx = -x / r, nz = -z / r; if (d > most) { most = d; fx = nx * d; fz = nz * d; } o.w.x += t1.y * nz * d * 45 * dt; o.w.y += (t1.z * nx - t1.x * nz) * d * 45 * dt; o.w.z -= t1.y * nx * d * 45 * dt; } if (b > 0) fy = Math.max(fy, b); }
    if (most) { const out = Math.max(0, -(o.v.x * fx + o.v.z * fz) / most); o.v.x += (fx * 170 + fx / most * out * 10 * Math.min(1, most * 10)) * dt; o.v.z += (fz * 170 + fz / most * out * 10 * Math.min(1, most * 10)) * dt; } if (fy) o.v.y += (fy * 220 + Math.max(0, -o.v.y) * 10 * Math.min(1, fy * 10)) * dt;
  };
  const vegStep = (o, dt) => {
    const p = o.p, v = o.v, lev = level(p.x, p.z), deep = clamp((lev + 0.12 - p.y) / 0.42, 0, 1), r = Math.hypot(p.x, p.z) || 1e-3; o.t -= dt; if (o.lift > 1e-4) { const d = o.lift * (1 - Math.exp(-dt * 14)); o.lift -= d; v.y += d; } let fy = -8.2 * (1 - deep), spin = spinAt(r) * deep;
    if (o.mode === 'float') { fy += (lev - 0.02 - p.y) * 30 * deep - v.y * 5.5 * deep; if (o.t <= 0 && mode === 'in' && omega.x > 1.2) { const busy = vegs.some((x) => x !== o && x.mode !== 'float'); if (busy) o.t = 0.35; else { leap(o); sound('R07', 0.25, { rate: 1.08, pan: clamp(o.p.x * 0.25, -0.4, 0.4) }); } } }
    else if (o.mode === 'dive') { fy += (SOUP_Y - 1.12 - p.y) * 26 * deep - v.y * 7 * deep; if (p.y < SOUP_Y - 0.9 && Math.hypot(o.aim.x - p.x, o.aim.z - p.z) < 0.3) { o.mode = 'rise'; o.push = 0; } }
    else if (o.mode === 'rise') { o.push = Math.min(1, o.push + dt * 6); fy = deep > 0.02 ? (o.up - v.y) * 9.5 * o.push : fy; if (deep < 0.05) { o.mode = 'air'; o.w.set((rnd() - 0.5) * 5, (rnd() - 0.5) * 4, -o.side * (2 + 2 * rnd())); splash(p.x, p.z, 0.55, clamp(0.25 + 0.08 * Math.abs(v.y), 0.35, 0.9)); } }
    else { fy -= v.y * 5.6 * deep * (v.y < 0 ? 1 : 0.4); if (v.y < 0 && deep > 0.3 && !o.wet) { splash(p.x, p.z, clamp(-v.y / 5, 0.3, 1.2)); jig.y.kick(clamp(-v.y * 0.05, 0, 0.3)); o.wet = true; } if (deep > 0.95 && v.y > -0.5) { o.mode = 'float'; o.t = (phone ? 5 : 6.5) + 3 * rnd(); } }
    if (deep < 0.05) o.wet = false;
    // Горизонтально: течение, стенка, ложка, соседи.
    if (o.mode === 'dive' || (o.mode === 'rise' && deep > 0)) { v.x += ((o.aim.x - p.x) * 34 - v.x * 9) * dt; v.z += ((o.aim.z - p.z) * 34 - v.z * 9) * dt; }
    else if (deep > 0) { const ux = -p.z * spin, uz = p.x * spin, k = 2.2 * deep; let ax = (ux - v.x) * k, az = (uz - v.z) * k; const wall = Math.max(0, r - 1.38) * 40; ax -= p.x / r * wall + p.x * spin * spin; az -= p.z / r * wall + p.z * spin * spin; if (o.mode === 'float') { for (const b of vegs) if (b !== o && b.mode !== 'dive') { const ex = p.x - b.p.x, ez = p.z - b.p.z, ey = Math.abs(p.y - b.p.y), e = Math.hypot(ex, ez) || 1e-3, g = Math.max(0, 0.68 - e) * (ey < 0.6 ? 34 : 0); ax += ex / e * g; az += ez / e * g; } } v.x += ax * dt; v.z += az * dt; }
    { t2.subVectors(grip, bowl); const s = clamp((p.y + 0.15 - bowl.y) / t2.y, 0, 1.12), dx = p.x - bowl.x - t2.x * s, dz = p.z - bowl.z - t2.z * s, d = Math.hypot(dx, dz) || 1e-3, hi = clamp((bowl.y + t2.y * 1.12 + 0.75 - p.y) / 0.5, 0, 1), f = Math.max(0, (o.mode === 'float' ? 0.62 : 0.78) - d) * 60 * hi * dt; v.x += dx / d * f; v.z += dz / d * f; } // ложка и кисть
    v.y += fy * dt; if (p.y < 3) touch(o, dt); p.addScaledVector(v, dt);
    // Поворот: в воздухе крутится, в супе ложится набок и плывёт по течению.
    if (deep > 0) { o.w.multiplyScalar(Math.exp(-dt * 3.5 * deep)); o.w.y += spin * dt * 3; if (o.mode === 'float') { q1.setFromAxisAngle(up, Math.atan2(2 * (o.q.w * o.q.y + o.q.x * o.q.z), 1 - 2 * (o.q.y * o.q.y + o.q.x * o.q.x))).multiply(o.lie); q2.copy(o.q).invert().premultiply(q1); if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); o.w.addScaledVector(t2.set(q2.x, q2.y, q2.z), 16 * dt * deep); } }
    const w = o.w.length(); if (w > 1e-4) o.q.premultiply(q2.setFromAxisAngle(t2.copy(o.w).divideScalar(w), w * dt)).normalize();
    o.m.position.copy(p); o.m.quaternion.copy(o.q);
  };

  // В матрицах зелени и капель часть элементов всегда постоянна (0 и 1), сравниваем только изменяемые.
  const HERBS_E = [0, 2, 5, 8, 10, 12, 13, 14], DROPS_E = [0, 5, 10, 12, 13, 14];
  const putInstance = (mesh, prev, i, matrix, idx) => {
    const e = matrix.elements, o = i * idx.length;
    let changed = false;
    for (let k = 0; k < idx.length; k++) { const v = e[idx[k]]; if (prev[o + k] !== v) { prev[o + k] = v; changed = true; } }
    if (changed) { mesh.setMatrixAt(i, matrix); return true; }
    return false;
  };
  const herbsPrev = new Float64Array(bitsN * HERBS_E.length).fill(NaN), dropsPrev = new Float64Array(dropN * DROPS_E.length).fill(NaN);

  const live = (dt) => { // жизнь мира
    T += dt; clock += dt; while (events.length && clock >= events[0][0]) events.shift()[1]();
    // Мешает не как мотор: на дальней стороне круга тянет чуть медленнее.
    const w = omega.update(dt) * (1 + 0.13 * Math.sin(a + 0.8) + 0.05 * Math.sin(T * 0.61)); if (!warming) { const sg = clamp(0.08 + 0.115 * omega.x, 0.15, 0.5); if (omega.x > 0.12) { if (stir) stir.set(sg); else stir = sfx.loop('R21', { gain: sg }); } else if (stir) { stir.stop(0.15); stir = null; } } a += w * dt; swirlV.to(w * 0.62); const pow = Math.max(0, swirlV.update(dt)); uni.uTurn.value += pow * dt; uni.uPow.value = pow; uni.uT.value = T;
    was.copy(bowl); spoonAt(a); if (dt > 0) uni.uSpoon.value.set(bowl.x, bowl.z, (bowl.x - was.x) / dt * 0.7, (bowl.z - was.z) / dt * 0.7);
    for (const s of Object.values(jig)) s.update(dt); slosh.x.update(dt); slosh.z.update(dt); uni.uSlosh.value.set(slosh.x.x + 0.012 * pow * Math.cos(a), slosh.z.x + 0.012 * pow * Math.sin(a)); for (const r of uni.uRings.value) r.z += dt;
    const jy = clamp(jig.y.x, -0.12, 0.12); pot.rotation.set(jig.x.x, 0, jig.z.x + 0.004 * Math.sin(a) * pow); pot.scale.set(1 + jy * 0.5, 1 - jy, 1 + jy * 0.5); pot.position.y = Math.abs(jig.x.x) * 0.9 + Math.abs(jig.z.x) * 0.9;
    spoon.position.copy(bowl); spoon.quaternion.setFromUnitVectors(up, dir); q1.setFromAxisAngle(up, -a * 0.25 + 0.6); spoon.quaternion.multiply(q1);
    // Корпус тянется за рукой с небольшим запаздыванием, голова отстаёт ещё чуть.
    const s = Math.min(1, omega.x / 1.85), r = hero.root; r.position.set(0.075 * s * Math.cos(a - 0.35), HERO.y, HERO.z + 0.05 * s * Math.sin(a - 0.35)); r.rotation.set(0.035 * s * Math.sin(a - 0.3), -0.06 * s * Math.cos(a - 0.2), -0.05 * s * Math.cos(a - 0.45)); hero.squash(s * 0.018 * Math.sin(2 * a - 0.5) + 0.008 * Math.sin(T * 1.9));
    if (mode !== 'exit') { if ((gazeT -= dt) <= 0) { if (gaze === 'spoon') { gaze = 'you'; gazeT = 1.5 + rnd(); hero.look((stage.camera.aspect > 0.9 ? 0.1 : 0) + 0.06 * rnd(), 0.08, 1); } else if (gaze !== 'free') { gaze = 'spoon'; gazeT = 4 + 3.5 * rnd(); } else gazeT = 1; } if (gaze === 'spoon') hero.look(bowl.x * 0.3 - 0.03, -0.24 - 0.05 * Math.sin(a), 0.95); }
    hero.update(dt); hero.root.updateMatrixWorld(true);
    const { left, right } = hero.arms, g = hero.arms.grow.x, kr = reachR.update(dt), kl = reachL.update(dt);
    right.sag = lerp(0.16, 0.05, kr); left.sag = lerp(0.16, 0.05, kl); right.aim(t1.copy(grip).add(O)); right.target.lerpVectors(right.rest, t2.copy(right.target), kr); right.target.y += 0.3 * Math.sin(PI * kr) * (1 - kr * 0.4); right.target.z += 0.12 * Math.sin(PI * kr); right.place(g);
    left.aim(t1.set(1.06, RIM_Y + 0.3 + 0.015 * Math.sin(a * 2), -1.6).add(O)); left.target.lerpVectors(left.rest, t2.copy(left.target), kl); left.target.y += 0.28 * Math.sin(PI * kl); left.place(g);
    right.hand.quaternion.slerpQuaternions(q1.identity(), q2.setFromUnitVectors(up, dir), kr);
    const n = Math.max(1, Math.ceil(dt * 120 - 0.01)); for (let i = 0; i < n; i++) for (const o of vegs) vegStep(o, dt / n);
    let herbsDirty = false;
    bits.forEach((b, i) => { b.a += spinAt(b.r) * dt; let x = Math.cos(b.a) * b.r, z = Math.sin(b.a) * b.r; const dx = x - bowl.x, dz = z - bowl.z, d = Math.hypot(dx, dz) || 1e-3, f = 0.2 * Math.exp(-d * d * 9) / d; x += dx * f; z += dz * f; m4.makeRotationFromEuler(eu.set(0, b.y - b.a, 0)).scale(t1.setScalar(b.s)).setPosition(x, level(x, z) + 0.022 + 0.02 * Math.exp(-d * d * 12), z); if (putInstance(herbs, herbsPrev, i, m4, HERBS_E)) herbsDirty = true; }); if (herbsDirty) herbs.instanceMatrix.needsUpdate = true;
    let dropsDirty = false;
    drop.forEach((d, i) => { if (d.s > 0) { d.v.y -= 8.2 * dt; d.p.addScaledVector(d.v, dt); if (d.p.y < SOUP_Y - 0.08 && d.v.y < 0) { d.s = 0; d.p.y = -9; } } m4.makeScale(d.s, d.s * (1 + 0.12 * Math.min(4, Math.abs(d.v.y))), d.s).setPosition(d.p); if (putInstance(drops, dropsPrev, i, m4, DROPS_E)) dropsDirty = true; }); if (dropsDirty) drops.instanceMatrix.needsUpdate = true;
    for (const l of letters) { const u = l.userData; l.position.set(u.x, u.hop.update(dt), 0); l.rotation.z = u.tilt.update(dt); }
    screen.root.rotation.y = screen.yaw + screen.spin.update(dt); screen.tilt.rotation.x = -0.09 + screen.rock.update(dt); screen.root.position.y = screen.home.y + Math.max(0, screen.hop.update(dt));
  };

  /** Живой ответ на нажатие. Повторные нажатия складываются. Имена: pot, soup, hat, hero, screen, veg0…, letter0…, word. */
  const poke = (name, x = rnd() - 0.5) => {
    if (!api.active || !name) return false; const n = +(/\d+$/.exec(name)?.[0] ?? -1), kind = name.replace(/\d+$/, ''), k = Math.sign(x || 1);
    if (kind === 'pot') { jig.z.kick(-k * 0.5); jig.x.kick(0.22); jig.y.kick(0.9); slosh.x.kick(k * 0.55); slosh.z.kick(0.35); ripple(0, 0, 0.9); hero.kick(0.7); vegs.forEach((o) => { if (o.mode === 'float') { o.lift = Math.min(3, (o.lift ?? 0) + 1.6 + rnd() * 1.1); o.w.x += (rnd() - 0.5) * 3; } }); gaze = 'you'; gazeT = 1.6; hero.look(0.1, 0.05, 0.7); sound('R08', 0.85, { rate: 0.92, pan: clamp(x * 0.7, -0.4, 0.4) }); }
    else if (kind === 'soup') { const fast = omega.x >= 1; omega.x < 1 ? 0 : omega.to(Math.min(3.6, omega.x + 0.8), 0.35).then((ok) => ok && mode === 'in' && omega.to(1.85, 2.4)); ripple(x * 1.2, 0.6, 0.8); sound('R22', fast ? 0.55 : 0.4, { rate: 1.05, pan: clamp(x * 0.6, -0.4, 0.4) }); }
    else if (kind === 'hat') { hero.hat.toss(3.4); sfx.play('R07', { gain: 0.6, rate: 1.2 }); }
    else if (kind === 'veg') { const o = vegs[n < 0 ? Math.floor(rnd() * vegs.length) : n % vegs.length], pan = clamp(o.p.x * 0.25, -0.4, 0.4); if (o.mode === 'float') { leap(o, 1.12); sound('R07', 0.5, { rate: 1.08, pan }); } else if (o.mode === 'air') { o.lift = Math.min(3, (o.lift ?? 0) + 3); o.w.multiplyScalar(1.4).x += 3; sound('R07', 0.4, { rate: 1.08, pan }); } else sound('R07', 0.4, { rate: 1.08, pan }); }
    else if (kind === 'screen') { screen.spin.kick(k * 2.2); screen.rock.kick(-1.1); screen.hop.kick(2.4); sfx.play('R09', { m: 'M5', gain: 0.9 }); }
    else if (kind === 'letter' || kind === 'word') { sfx.play('R07', { gain: 0.8, rate: n < 0 ? 0.9 : 1.1 }); letters.forEach((l, i) => { const near = n < 0 ? 1 : Math.exp(-Math.abs(i - n) * 1.1); l.userData.hop.kick(3.2 * near); l.userData.tilt.kick((i % 2 ? 1 : -1) * 1.3 * near); }); }
    else if (kind === 'hero') { hero.kick(2.6); gaze = 'you'; gazeT = 1.8; hero.look(0.1, 0.1, 0.7); sfx.play('R07', { gain: 0.9, rate: 0.85 }); }
    else return false; return true;
  };
  const ray = new THREE.Raycaster(), ball = new THREE.Sphere(), box = new THREE.Box3(), hitP = V();
  /** Что под указателем: x, y от −1 до 1, y вверх. Возвращает имя для poke или null. */
  const pick = (x, y) => {
    if (!api.active) return null; stage.camera.updateMatrixWorld(); ray.setFromCamera({ x, y }, stage.camera); let best = null, near = 1e9; const test = (name, c, r) => { ball.set(c, r); if (ray.ray.intersectSphere(ball, hitP)) { const d = hitP.distanceTo(ray.ray.origin); if (d < near) { near = d; best = name; } } }, boxed = (name, o) => { box.setFromObject(o); if (ray.ray.intersectBox(box, hitP)) { const d = hitP.distanceTo(ray.ray.origin); if (d < near) { near = d; best = name; } } };
    vegs.forEach((o, i) => { if (o.p.y > SOUP_Y - 0.25) test('veg' + i, t1.copy(o.p).add(O), 0.44); }); if (hero.hat.mode !== 'none') test('hat', hero.hat.group.localToWorld(t1.set(0, 0.42, 0)), 0.62); test('hero', hero.head.localToWorld(t1.set(0, 0.7, 0)), 0.98); boxed('screen', screen.tilt); boxed('pot', pot); letters.forEach((l, i) => boxed('letter' + i, l)); return best;
  };

  const view = { at: [0, 0, 0], to: [0, 0, 0], fov: 38 }, tmp = still(cam.p), pack = (p) => { for (let i = 0; i < 3; i++) { view.at[i] = p[i]; view.to[i] = p[i + 3]; } view.fov = p[6]; return view; };
  const api = {
    scene, root, active: false, ready: null, enter, exit, poke, pick, layout,
    get mode() { return mode; },
    /** Без времени: где камера сейчас. Со временем: точка текущего пути, секунды от его начала. */
    camera(t) { return pack(t === undefined || !path ? cam.p : path.at(t, tmp).p); },
    /** Мгновенно доводит вход или выход до конца. */
    finish() { if (path) { if (joint >= 0 && pt < joint) swap(mode === 'enter'); pt = path.end; Object.assign(cam, still(path.K.at(-1).p)); veil = 0; const inside = mode === 'enter'; arrive(); if (inside) { for (const e of events.splice(0)) e[1](); for (const g of [omega, reachR, reachL]) g.finish(); } hero.finish(); move(0); } },
    /** Пересчёт раскладки после смены размера окна. */
    resize() { layout(); if (mode === 'in') Object.assign(cam, still(flat(finalView()))); },
    update(dt) { move(dt); if (api.active) live(dt); else hero.update(dt); },
    render() { const c = api.camera(); stage.look(c.at, c.to, c.fov); stage.renderer.render(api.active ? scene : stage.scene, stage.camera); },
    /** Собирает шейдеры заранее, чтобы на стыке не было задержки. */
    async warm() { await api.ready; warming = true; swap(true); const c = finalView(); stage.look(c.at, c.to, c.fov); live(0); for (let i = 0; i < 360; i++) for (const o of vegs) vegStep(o, 1 / 120); stage.renderer.render(scene, stage.camera); swap(false); warming = false; hero.update(0); },
    probes() {
      const c = cam.p, o = { камера: c.slice(0, 3), 'точка взгляда': c.slice(3, 6), ...(hero.root.parent === root ? hero.probes() : {}) }; if (!api.active) return o;
      const w = (p) => [p.x + O.x, p.y + O.y, p.z + O.z]; o.черпак = w(bowl); o.хват = w(grip); vegs.forEach((x) => { o[x.kind] = w(x.p); }); o.экран = screen.tilt.getWorldQuaternion(new THREE.Quaternion()).toArray(); return o;
    },
    debug: { O, J, vegs, pot, spoon, grip, bowl, letters, screen, omega, final: finalView, get veil() { return veil; }, uni, veilMat },
  };
  api.ready = Promise.all(waits); layout(); return api;
}
