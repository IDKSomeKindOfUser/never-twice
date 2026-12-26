// Мир Chore: две деревянные полки с зелёной доской, рукодельные вещи на них, бирка с текстом и герой с лейкой.
// Сборка идёт на общем наборе миров (makeWorld), вид и вещи взяты из одобренного натюрморта chore-b.
import * as THREE from 'three';
import { breath } from './breath.js';
import { makeWorld } from './world.js';
import { sfx } from './sound.js';
import { Glide, Soft, seeded } from './hero.js';
import { Spring, clamp, lerp, ss, uprightTablet, tabletFrame } from './motion.js';
import { islands } from './cells.js';
import { lang, t as tr } from './lang.js';
import { ruFelt } from './ru-title.js';
import { mat, felt, oak, walnut, ivory, group, box, ball, cyl, disk, ring, lathe, cord, cut, shade, sew, put, mesh } from '../islands/common.js';
import { title, sock, hem } from '../islands/chore-a.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
const SX = 5.285, SY = 0.545; // место сцены в кадре натюрморта
const HERO = { x: 3.376, z: 1.28, s: 1.428 }; // герой стоит справа на столе
const CAN = { x: 2.329, z: 2.533, yaw: -0.96 };
// Тексты бирки и карточки. Порядок и слова должны совпадать с заданием.
const TEXT = {
  bag: 'An app that knows which bag you need. You still keep all the others.',
  sock: 'One photo of a sock. It finds the match, or tells you to let go.',
  trash: "It remembers who took it out last time. It doesn't take sides.",
  plant: 'The plant texts you first. Politely, then less politely.',
  can: 'The plant texts you first. Politely, then less politely.',
  present: 'All year it writes down what she liked. In March you just open the list.',
  router: 'Guests scan the fridge magnet. Nobody reads out capital letters again.',
  tag: 'What do you do twice a week and hate?',
};
// Куда смотрит герой: [поворот, наклон].
const GAZE = { viewer: [0, 0.05], bag: [-0.62, 0.3], sock: [-0.36, 0.46], router: [0.1, 0.32], present: [-0.72, -0.14], bin: [-0.85, -0.06], plant: [-0.5, 0.02], tag: [-0.45, -0.2], can: [-0.42, 0.14], pot: [-0.26, -0.12], leaves: [-0.28, 0.02] };
const LOOKS = ['bag', 'sock', 'router', 'present', 'bin', 'plant', 'can', 'tag', 'viewer'];
const geoCache = new WeakMap(), noShadow = new Set();

export async function makeKitchen({ stage, phone = stage.phone, hero }) {
  await breath();
  const rnd = seeded(41);
  const teal = mat('#166875', 0.32), moss = felt('#75ad53'), leafM = felt('#2d8061');
  const saffron = felt('#ffbd34'), scarlet = felt('#d94429'), twine = mat('#59332a');
  const blue = felt('#327fa1'), canvas = felt('#f8dfaa'), enamel = mat('#ffca54', 0.34);
  const brass = new THREE.MeshStandardMaterial({ color: '#ffc56a', roughness: 0.35, metalness: 1 });
  noShadow.add(brass); noShadow.add(twine); noShadow.add(enamel);

/* ---------- облегчение геометрии и склейка статичных деталей ---------- */
// Детали из набора натюрморта дробные: много сегментов и по вызову на нить. Здесь они дешевеют и склеиваются по материалу.
function fixGeo(g) {
  if (geoCache.has(g)) return geoCache.get(g);
  const p = g.parameters || {}; let n = g;
  try {
    if (g.type === 'SphereGeometry') n = new THREE.SphereGeometry(p.radius, 16, 10, p.phiStart, p.phiLength, p.thetaStart, p.thetaLength);
    else if (g.type === 'TorusGeometry') n = new THREE.TorusGeometry(p.radius, p.tube, 8, 40, p.arc);
    else if (g.type === 'CylinderGeometry') n = new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, Math.min(28, p.radialSegments), 1, p.openEnded, p.thetaStart, p.thetaLength);
    else if (g.type === 'CapsuleGeometry') n = new THREE.CapsuleGeometry(p.radius, p.height, 2, 5);
    else if (g.type === 'TubeGeometry') n = new THREE.TubeGeometry(p.path, Math.max(10, Math.round(p.tubularSegments * 0.55)), p.radius, 5, p.closed);
    else if (g.type === 'LatheGeometry') n = new THREE.LatheGeometry(p.points, Math.min(64, p.segments));
    else if (g.type === 'RoundedBoxGeometry') {
      n = new RoundedBoxGeometry(p.width, p.height, p.depth, 2, p.radius);
      const { position: a, normal: nr, uv } = n.attributes;
      for (let i = 0; i < a.count; i++) uv.setXY(i, (Math.abs(nr.getX(i)) > 0.7 ? a.getZ(i) : a.getX(i)) * 0.6, (Math.abs(nr.getY(i)) > 0.7 ? a.getZ(i) : a.getY(i)) * 0.6);
    }
  } catch (e) { n = g; }
  let out = n;
  if (n !== g) { if (n.index) out = n.toNonIndexed(); out.userData.own = true; } else if (g.index) out = g.toNonIndexed();
  geoCache.set(g, out); return out;
}
async function bake(scope, stop = []) {
  await breath();
  const stopSet = new Set(stop), buckets = new Map(), dead = [], mi = new THREE.Matrix4(), mm = new THREE.Matrix4();
  const put = (material, g) => { const key = material.uuid + '|' + Object.keys(g.attributes).sort().join(','); let b = buckets.get(key); if (!b) { b = { mat: material, list: [] }; buckets.set(key, b); } b.list.push(g); };
  const walk = async (o, mat) => {
    for (const c of o.children) {
      if (stopSet.has(c)) continue;
      c.updateMatrix(); const m = mm.clone().multiplyMatrices(mat, c.matrix);
      if (c.isInstancedMesh) { const g0 = fixGeo(c.geometry); for (let i = 0; i < c.count; i++) { if (i % 8 === 7) await breath(); c.getMatrixAt(i, mi); const g = g0.clone(); g.applyMatrix4(m.clone().multiply(mi)); put(c.material, g); } dead.push(c); continue; }
      if (c.isMesh && c.geometry && c.material && !Array.isArray(c.material)) {
        const g = fixGeo(c.geometry).clone(); g.applyMatrix4(m); put(c.material, g); dead.push(c); if (!c.children.length) { await breath(); continue; }
      }
      if (c.children.length) await walk(c, m);
      await breath();
    }
  };
  await walk(scope, new THREE.Matrix4());
  for (const c of dead) c.parent?.remove(c);
  for (const b of buckets.values()) {
    await breath();
    const merged = b.list.length === 1 ? b.list[0] : mergeGeometries(b.list, false);
    const tris = (merged.index ? merged.index.count : merged.attributes.position.count) / 3;
    const mesh = new THREE.Mesh(merged, b.mat); mesh.castShadow = !b.mat.transparent && !noShadow.has(b.mat) && tris >= 700; mesh.receiveShadow = !b.mat.transparent; scope.add(mesh);
  }
}

  /* ---------- сцена мира ---------- */
  const view = (a) => { if (a > 0.9) return { at: [7.95, 7.079, 15.931], to: [7.95, 3.85, 0], fov: 34 }; const D = 11.1 / (2 * Math.tan(19 * PI / 180) * a); const v = { at: [5.415, -0.26 + D * Math.sin(0.12), D * Math.cos(0.12)], to: [5.415, -0.26, 0], fov: 38 }; if (uprightTablet()) { const Dp = 11.1 / (2 * Math.tan(19 * PI / 180) * 0.4618); return tabletFrame({ at: [5.415, -0.26 + Dp * Math.sin(0.12), Dp * Math.cos(0.12)], to: [5.415, -0.26, 0], fov: 38 }, [10, 97, 370, 436], innerHeight - 390); } return v; };

  let stageG, shelf, titlePatch, built, screenHidden = false;
  let rig = null, pickSets = [];

  /* ---------- бирка: холст с переносом текста ---------- */
  const CW = 1024, CH = 400, cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
  const ctx = cv.getContext('2d'), tagTex = new THREE.CanvasTexture(cv); tagTex.colorSpace = THREE.SRGBColorSpace; tagTex.anisotropy = 8;
  const fontAt = (e) => `bold ${e}px "Trebuchet MS", Arial, sans-serif`;
  const wrap = (text, em, maxW) => { ctx.font = fontAt(em); const out = []; let line = ''; for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (line && ctx.measureText(t).width > maxW) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; };
  let tagText = '', tagWanted = '', tagFlipping = false;
  const drawTag = (text) => {
    const maxW = CW * (phone ? 0.96 : 0.95), room = CH * (phone ? 0.84 : 0.98), gap = phone ? 0.98 : 1.12; let em = phone ? 98 : 66, lines = wrap(tr(text), em, maxW);
    while (lines.length * em * gap > room && em > 40) { em -= 2; lines = wrap(tr(text), em, maxW); } // длинный русский текст мельче, но целиком на бирке
    const lh = em * gap, block = lines.length * lh, top = phone ? (CH - ((lines.length - 1) * lh + em)) / 2 + em * 0.76 + 24 : (CH - block) / 2 + em * 0.86;
    ctx.clearRect(0, 0, CW, CH); ctx.font = fontAt(em); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#2b1830';
    lines.forEach((l, i) => ctx.fillText(l, CW / 2, top + i * lh, maxW)); tagTex.needsUpdate = true;
  };
  // На телефоне бирка стоит в свободной полосе пола под полками, не закрывая вещи; текст остаётся не ниже 14 px.
  function placePhoneTag(rig) {
    const a = stage.camera.aspect, v = view(a), W = innerWidth, H = innerHeight, tan = Math.tan(v.fov * PI / 360);
    const from = V(...v.at), to = V(...v.to), dir = to.clone().sub(from).normalize(), right = dir.clone().cross(V(0, 1, 0)).normalize(), up = right.clone().cross(dir).normalize();
    const cy = H * 0.62, ny = 1 - 2 * cy / H, yc = 1.15, t = (yc - from.y) / (dir.y + up.y * tan * ny);
    const p = from.clone().addScaledVector(dir, t).addScaledVector(up, tan * ny * t), depth = t;
    const hpx = clamp(0.09 * H, 76, 86), s = hpx * 2 * depth * tan / (1.24 * H * Math.max(0.5, -dir.z));
    rig.tagRoot.scale.setScalar(s);
    rig.tagRoot.position.set(p.x - SX + 0.238, p.y - SY + 0.678 * s, p.z - 0.356 - 0.05 * s);
  }

  // Толчок пружины с потолком размаха: частые нажатия копят энергию, но не раскачивают без предела.
  function push(s, dv, lim) {
    s.kick(dv);
    const w = 2 * Math.PI / s.time * 0.75, cap = w * Math.sqrt(Math.max(0, lim * lim - (s.x - s.goal) ** 2));
    if (Math.abs(s.v) >= cap) { s.v = clamp(s.v, -cap, cap); if (s.pend !== undefined) s.pend = 0; }
    else if (s.pend !== undefined) s.pend = clamp(s.pend, -cap - s.v, cap - s.v);
  }

  const hooks = {
    async build({ root, rnd: r }) {
      await breath();
      stageG = new THREE.Group(); root.add(stageG); stageG.position.set(SX, SY, 0);
      const before = root.children.length; if (lang === 'ru') ruFelt(root, 'Chore', felt('#fff5d9'), 5.3, 7.13, -3.62, 7.44, 1.62, scarlet); else title(root, false, 'Chore', scarlet); titlePatch = root.children[before]; built = new Set(root.children);
      await breath();

      // Стол и полки.
      box(stageG, walnut, 0, -0.32, 0.488, 10.31, 0.44, 5.324, 0.13);
      box(stageG, oak, 0, -0.094, 0.488, 10.35, 0.188, 5.364, 0.084);
      await breath();
      for (const x of [-1, 1]) { box(stageG, brass, x * (10.31 / 2 - 0.47), -0.315, 0.488 + 2.662, 0.35, 0.32, 0.047); disk(stageG, walnut, x * (10.31 / 2 - 0.47), -0.31, 0.488 + 2.662 + 0.026, 0.052, 0.02); }
      await breath();
      shelf = group(stageG, 0, 3.084, -1.152);
      box(shelf, walnut, 0, 0.68, -0.898, 9.816, 3.819, 0.269, 0.124);
      box(shelf, felt('#23595b'), 0, 0.794, -0.742, 9.528, 3.294, 0.076);
      box(shelf, oak, 0, -0.133, 0, 10.077, 0.266, 1.872, 0.082);
      await breath();
      for (const s of [-1, 1]) { box(stageG, oak, s * 4.786, 1.46, -1.383, 0.273, 2.92, 1.367, 0.082); for (const x of [3.983, 4.641]) disk(shelf, brass, x * s, -0.132, 0.94, 0.063, 0.036); }

      await breath();
      /* мешок с мешками */
      const bagG = group(shelf, -3.39, 0, 0);
      shade(bagG, 0, 0, 2.52, 1.52);
      const tote = group(bagG);
      box(tote, canvas, 0, 0.699, 0, 1.73, 1.398, 1.064, 0.232);
      const inners = [blue, scarlet, moss, saffron].map((m, i) => {
        const bag = group(tote, -0.588 + i * 0.388, 1.276, i % 2 ? 0.206 : -0.114); bag.rotation.z = 0.531 - 0.321 * i;
        box(bag, m, 0, 0.108, 0, 0.524, 0.638 + (i % 2) * 0.178, 0.423, 0.173);
        for (const z of [-0.093, 0.096]) cord(bag, m, [[-0.148, 0.31, z], [-0.161, 0.618, z], [0, 0.725 + (i % 2) * 0.163, z], [0.163, 0.581, z], [0.124, 0.345, z]], 0.049);
        return { bag, y: new Soft(0, 0.42, 0.26), rz: new Soft(0, 0.5, 0.3), ry: new Soft(0, 0.5, 0.3), hx: -0.588 + i * 0.388, hy: 1.276, hz: i % 2 ? 0.206 : -0.114, base: 0.531 - 0.321 * i };
      });
      box(tote, canvas, 0, 1.351, 0.479, 1.729, 0.222, 0.202, 0.097);
      for (const x of [-0.395, 0.395]) { ball(tote, brass, x, 1.34, 0.598, 0.072); sew(tote, twine, [[x, 1.214, 0.54], [x, 0.222, 0.54]], 0.013, 0.093); }
      cord(tote, twine, [[-0.395, 1.34, 0.61], [-0.357, 0.79, 0.674], [0, 0.633, 0.673], [0.36, 0.808, 0.682], [0.395, 1.34, 0.61]], 0.055);

      await breath();
      /* роутер с запиской */
      const rtr = group(shelf, 3.126, 0, 0);
      shade(rtr, 0, 0, 3.48, 1.83);
      const rbody = group(rtr), ants = [-1, 1].map((s) => {
        const a = group(rbody, 0.902 * s, 0.394, -0.345); a.rotation.z = -s * 0.18;
        cyl(a, teal, 0, 0.719, 0, 0.079, 1.438); ball(a, teal, 0, 1.438, 0, 0.079); cyl(a, brass, 0, 0.284, 0, 0.098, 0.166);
        box(rbody, walnut, 0.861 * s, 0.095, 0, 0.29, 0.19, 0.83);
        return { a, s, base: -s * 0.18, z: new Soft(0, 0.65, 0.26), x: new Soft(0, 0.8, 0.32) };
      });
      box(rbody, ivory, 0, 0.418, 0, 2.505, 0.578, 1.152, 0.152);
      box(rbody, teal, 0, 0.363, 0.556, 2.268, 0.262, 0.071);
      const lampM = [], lamps = [];
      for (let i = 0; i < 5; i++) {
        const red = i === 0, m = new THREE.MeshStandardMaterial({ color: red ? '#d94429' : '#ffca54', emissive: red ? '#ff3a1a' : '#ffae1c', emissiveIntensity: 0.2, roughness: 0.5 });
        lampM.push(m); noShadow.add(m); lamps.push(disk(rbody, m, -0.902 + i * 0.218, 0.36, 0.601, 0.058, 0.023));
      }
      const note = group(rbody, 0.186, 1.088, 0.387); note.rotation.z = -0.102;
      box(note, mat('#ffdf8d'), 0, 0, 0, 1.077, 0.874, 0.026);
      for (const rr of [0.202, 0.343]) { const arc = Array.from({ length: 11 }, (_, i) => [Math.sin(i * 0.182 - 0.91) * rr, Math.cos(i * 0.182 - 0.91) * rr - 0.18, 0.028]); cord(note, teal, arc, 0.035); }
      disk(note, teal, 0, -0.179, 0.023, 0.064, 0.024);
      box(note, canvas, 0, 0.397, 0.034, 0.376, 0.149, 0.027).rotation.z = 0.174;

      await breath();
      /* носок на колышке */
      disk(shelf, oak, 0, 2.253, -0.387, 0.139, 0.674);
      const sp = group(shelf, 0, 2.24, -0.12); // ось качелей носка проходит через колышек
      const sk = sock(sp, 0, 1.269 - 2.24, -0.25 + 0.12, 1.061); sk.rotation.z = -0.209;
      disk(shelf, brass, 0, 2.253, 0.043, 0.166, 0.14);

      await breath();
      /* мусорка с педалью */
      const binG = group(stageG, -4.137, 0, 0.281);
      shade(binG, 0, 0, 2.136, 1.873);
      lathe(binG, teal, 0, 0, 0, [[0, 0], [0.587, 0], [0.718, 1.597], [0.661, 1.597]]);
      const lining = mat('#16474b', 0.86);
      lathe(binG, lining, 0, 0, 0, [[0.661, 1.597], [0.544, 0.16], [0, 0.16]]);
      for (const x of [-0.21, 0.18]) {
        const paper = mesh(binG, new THREE.DodecahedronGeometry(0.19, 0), ivory, x, 0.33, x * 0.6);
        paper.rotation.set(x * 3, x, 0.4); paper.scale.set(1, 0.92, 1.14);
      }
      for (let i = -3; i <= 3; i++) { const rib = group(binG); rib.rotation.y = 0.389 * i; cord(rib, teal, [[0, 0.239, 0.602], [0, 1.408, 0.701]], 0.031); }
      lathe(binG, brass, 0, 1.532, 0, [[0.713, 0], [0.753, 0], [0.753, 0.098], [0.661, 0.098], [0.661, 0.065]]);
      const pedal = group(binG, 0, 0.175, 0.5); box(pedal, brass, 0, -0.059, 0.186, 0.351, 0.119, 0.33);
      const lid = group(binG, 0, 1.8, -0.7), lidMesh = group(lid, 0, -0.089, 0.7);
      lathe(lidMesh, teal, 0, 0, 0, [[0, -0.081], [0.792, -0.081], [0.792, -0.023], [0.664, 0.061], [0.43, 0.087], [0, 0.098]]);
      cord(lidMesh, brass, [[-0.21, -0.009, 0], [-0.169, 0.19, 0], [0.169, 0.19, 0], [0.21, -0.009, 0]], 0.055);

      await breath();
      /* подарок с бантом */
      const presG = group(stageG, -2.654, 0, 0.944); presG.scale.setScalar(0.879); presG.rotation.y = 0.156;
      shade(presG, 0, 0, 2.046, 1.944);
      box(presG, blue, 0, 0.042, 0, 1.33, 0.084, 1.215, 0.022);
      const plid = group(presG, 0, 1.126, 0);
      box(plid, blue, 0, 0.06, 0, 1.46, 0.08, 1.345, 0.028);
      await breath();
      for (const s of [-1, 1]) {
        box(presG, blue, 0, 0.605, s * 0.5775, 1.33, 1.042, 0.06, 0.021);
        box(presG, blue, s * 0.635, 0.605, 0, 0.06, 1.042, 1.095, 0.021);
        box(presG, saffron, 0, 0.563, s * 0.6135, 0.219, 1.126, 0.012, 0.005);
        box(presG, saffron, s * 0.671, 0.563, 0, 0.012, 1.126, 0.213, 0.005);
        box(plid, blue, 0, -0.07, s * 0.66, 1.46, 0.18, 0.025, 0.01);
        box(plid, blue, s * 0.7175, -0.07, 0, 0.025, 0.18, 1.295, 0.01);
        box(plid, saffron, 0, -0.07, s * 0.68, 0.219, 0.18, 0.015, 0.006);
        box(plid, saffron, s * 0.7375, -0.07, 0, 0.015, 0.18, 0.213, 0.006);
        box(plid, saffron, s * 0.424, 0.11, 0, 0.629, 0.02, 0.213, 0.007);
        await breath();
      }
      box(plid, saffron, 0, 0.11, 0, 0.219, 0.02, 1.375, 0.007);
      await breath();
      const bow = group(plid, 0, 0.218, 0);
      for (const s of [-1, 1]) cord(bow, saffron, [[0, 0, 0], [0.326 * s, 0.331, 0.05], [0.512 * s, 0.165, 0.021], [0.298 * s, 0.026, 0], [0, 0, 0]], 0.064);
      ball(bow, scarlet, 0, 0.029, 0, 0.123);

      await breath();
      /* растение в горшке */
      const plantG = group(stageG, -0.238, 0, 0.356);
      shade(plantG, 0, 0, 2.74, 2.32);
      for (const s of [-1, 1]) for (const z of [-0.431, 0.431]) cyl(plantG, walnut, s * 0.54, 0.226, z, 0.109, 0.452, 0.093);
      cyl(plantG, oak, 0, 0.5, 0, 0.937, 0.19);
      cyl(plantG, brass, 0, 0.616, 0, 0.751, 0.052);
      lathe(plantG, enamel, 0, 0.642, 0, [[0, 0], [0.53, 0], [0.597, 0.077], [0.748, 1.022], [0.699, 1.076], [0.654, 0.924]]);
      ring(plantG, enamel, 0, 1.656, 0, 0.735, 0.091, true);
      cyl(plantG, twine, 0, 1.61, 0, 0.674, 0.098);
      const leaves = [[-1.079, 2.431, -0.373], [0.894, 2.61, -0.244], [-0.693, 2.888, -0.115], [0.483, 2.373, 0.014], [-0.271, 2.661, 0.143], [1.08, 2.2, 0.272]].map(([x, h, z], i) => {
        const pv = group(plantG, 0, 1.614, 0), sg = Math.sign(x);
        cord(pv, leafM, [[0, 0, 0], [x * 0.292, h - 0.211 - 1.614, z / 2], [x * 0.755, h - 1.614, z], [x, h - 0.166 - 1.614, z]], 0.032);
        const blade = group(pv, x, h - 0.151 - 1.614, z); blade.rotation.z = sg * (0.474 + (i % 3) * 0.145);
        ball(blade, i % 2 ? moss : leafM, 0, -0.291, 0, 0.191, 0.391, 0.078);
        cord(blade, i % 2 ? leafM : moss, [[0, 0, 0.044], [0, -0.32, 0.081], [0, -0.591, 0.038]], 0.014);
        return { pv, sg, s: new Spring(0, 0.62, 0.36), drift: new Glide(0), up: 0.44 + 0.03 * (i % 3), down: -(0.26 + 0.03 * (i % 3)) };
      });
      cord(plantG, twine, [[0, 1.56, 0.65], [0.023, 1.779, 0.779], [0, 1.635, 0.965], [0, 1.306, 1.022]], 0.023);
      await breath();
      const tagRoot = group(plantG, 0, 0.795 + 0.678, 0.975), tagBody = group(tagRoot, 0, -0.678, 0);
      tagBody.scale.x = 0.929; tagBody.rotation.x = -0.097;
      box(tagBody, ivory, 0, 0, 0, 3.637, 1.356, 0.073);
      ring(tagBody, brass, 0, 0.55, 0.055, 0.071, 0.026);
      hem(tagBody, scarlet, 3.481, 1.203, 0.04, 0.01, 0.085);
      const tagMat = new THREE.MeshBasicMaterial({ map: tagTex, transparent: true, depthWrite: false, toneMapped: false });
      const tagPlane = mesh(tagBody, new THREE.PlaneGeometry(3.3, 1.24), tagMat, 0, 0, 0.05); tagPlane.castShadow = tagPlane.receiveShadow = false;
      await breath();
      drawTag(TEXT.plant); tagText = tagWanted = TEXT.plant;

      await breath();
      /* лейка */
      const canG = group(stageG, CAN.x, 0, CAN.z);
      canG.rotation.y = CAN.yaw;
      shade(canG, 0, 0, 1.936, 1.765);
      cyl(canG, teal, 0, 0.479, 0, 0.605, 0.958, 0.524);
      for (const y of [0.081, 0.916]) ring(canG, brass, 0, y, 0, 0.603 - 0.081 * y, 0.032, true);
      cyl(canG, twine, 0, 0.961, 0, 0.464, 0.013);
      cord(canG, teal, [[-0.474, 0.859, 0], [-0.381, 1.447, 0], [0, 1.568, 0], [0.381, 1.447, 0], [0.476, 0.859, 0]], 0.074);
      cord(canG, teal, [[-0.429, 0.316, 0], [-0.624, 0.598, 0], [-0.751, 1.412, 0], [-1.174, 1.919, 0]], 0.093);
      const spout = group(canG, -1.234, 1.989, 0); spout.rotation.z = 0.573;
      cyl(spout, brass, 0, 0, 0, 0.094, 0.273, 0.228);

      await breath();
      /* капли воды */
      const dropMat = new THREE.MeshStandardMaterial({ color: '#63c2e0', roughness: 0.22, metalness: 0 });
      const dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), dropMat, 30); dropMesh.frustumCulled = false; dropMesh.castShadow = false; stageG.add(dropMesh);
      const drops = Array.from({ length: 30 }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0 }));
      const pM = new THREE.Matrix4();

      await breath();
      rig = {
        // мешок
        bagG, tote, inners, toteRock: new Soft(0, 0.5, 0.3), toteHop: new Soft(0, 0.4, 0.3), toteSq: new Soft(0, 0.42, 0.3),
        // роутер
        rtr, rbody, ants, lampM, energy: lamps.map(() => new Spring(0, 0.34, 0.5)), rHop: new Soft(0, 0.4, 0.3), rRock: new Soft(0, 0.5, 0.3),
        // носок
        sp, swing: new Soft(0, 1.0, 0.22),
        // мусорка
        binG, pedal, lid, binPedal: new Glide(0), binLid: new Spring(0, 0.42, 0.36), binJig: new Soft(0, 0.45, 0.3),
        // подарок
        presG, plid, bow, pLid: new Soft(0, 0.42, 0.28), pLidR: new Soft(0, 0.55, 0.3), bowR: new Soft(0, 0.42, 0.24), bowX: new Soft(0, 0.42, 0.24),
        // растение и бирка
        plantG, leaves, potJig: new Soft(0, 0.5, 0.3), tagRoot, tagBody, tagPlane, tagSwing: new Soft(0, 0.95, 0.22), flip: new Glide(0),
        // лейка
        canG, cx: new Glide(CAN.x), cy: new Glide(0), cz: new Glide(CAN.z), yaw: new Glide(CAN.yaw), crz: new Glide(0), rockZ: new Glide(0), rockX: new Glide(0), sqV: new Glide(0),
        drops, dropMesh, pM,
        // герой
        hx: new Glide(0), hz: new Glide(0), hyaw: new Glide(0),
      };
      await hooks.bakeAll();
    },
    // Склейка: статичные детали каждого узла собираются по материалам, анимируемые узлы остаются группами.
    async bakeAll() {
      await breath();
      const d = rig.dropMesh, tagPlane = rig.tagPlane;
      await bake(stageG, [shelf, rig.binG, rig.presG, rig.plantG, rig.canG, d]);
      await bake(shelf, [rig.bagG, rig.rtr, rig.sp]);
      await bake(rig.bagG, [rig.tote]); await bake(rig.tote, rig.inners.map((b) => b.bag)); for (const b of rig.inners) { await bake(b.bag); rig.bagG.add(b.bag); }
      await bake(rig.rtr, rig.ants.map((a) => a.a)); for (const a of rig.ants) await bake(a.a);
      await bake(rig.sp); await bake(rig.binG, [rig.pedal, rig.lid]); await bake(rig.pedal); await bake(rig.lid);
      await bake(rig.presG, [rig.plid]); await bake(rig.plid, [rig.bow]); await bake(rig.bow);
      await bake(rig.plantG, [...rig.leaves.map((l) => l.pv), rig.tagRoot]); for (const l of rig.leaves) await bake(l.pv); await bake(rig.tagRoot, [tagPlane]);
      await bake(rig.canG); await bake(titlePatch);
      pickSets = [];
      const solid = (m) => m.isMesh && !(m.material.transparent && m.material.vertexColors);
      const gather = (name, root, skip) => { const set = new Set([].concat(skip || []).filter(Boolean)), list = []; const walk = (o) => { if (set.has(o) || !o.visible) return; if (solid(o)) list.push(o); for (const c of o.children) walk(c); }; walk(root); pickSets.push([name, list]); };
      gather('bag', rig.bagG); gather('router', rig.rtr); gather('sock', rig.sp);
      gather('trash', rig.binG); gather('present', rig.presG); gather('plant', rig.plantG, rig.tagRoot);
      gather('tag', rig.tagRoot); gather('can', rig.canG);
      gather('hero', hero.root, [hero.arms.left.group, hero.arms.right.group, hero.hat.group]); // руки гнутся в шейдере, их сетка не совпадает с видимой формой
    },

    layout(d) {
      if (!screenHidden) { for (const c of stageG.parent.children) if (!built.has(c) && c !== hero.root && c.isGroup) c.visible = false; screenHidden = true; }
      if (titlePatch) { if (d) { titlePatch.position.set(5.3, 7.13, -3.62); titlePatch.scale.setScalar(1); } else { titlePatch.position.set(5.415, 7.95, -2.4); titlePatch.scale.setScalar(1.18); } }
      if (rig) {
        if (d) { rig.tagRoot.scale.setScalar(1); rig.tagRoot.position.set(0, 1.473, 0.975); }
        else placePhoneTag(rig);
        if (tagText) drawTag(tagText);
      }
    },

    // Герой вернулся на поле или вошёл в мир. Вход меняет сцену под пеленой.
    swapped(inside) {
      if (!inside) { abort(); return; }
      hardReset(); enterTimeline();
    },

    // Мир закрывается: всё мягко возвращается на место.
    outro() { windDown(); return []; },

    // Мгновенно довести мир до спокойного состояния после входа.
    finish() { finishInside(); },

    live(dt, T) { step(dt, T); },

    poke(name, x) {
      if (!rig || !world.active) return false;
      const k = Math.sign(x || 1);
      if (name === 'bag') {
        push(rig.toteRock, k * 1.4, 0.12); push(rig.toteHop, 2.2, 0.16); push(rig.toteSq, 1.7, 0.14);
        sfx.play('R12', { gain: 0.55, rate: 1.0, pan: -0.15 });
        rig.inners.forEach((b, i) => at(0.05 + i * 0.075, () => { push(b.y, 4.8, 0.44); push(b.rz, -k * (1.0 + 0.2 * i), 0.16); push(b.ry, k * 0.6, 0.10); sfx.play('R07', { gain: 0.22 + 0.03 * i, rate: 0.95 + 0.05 * i, pan: -0.15 }); sfx.play('R29', { gain: 0.12, rate: 1.15, pan: -0.15 }); }));
      } else if (name === 'sock') { push(rig.swing, k * 2.15, 0.35); sfx.play('R12', { gain: 0.48, rate: 1.15 }); sfx.play('R09', { m: 'M1', gain: 0.18, rate: 1.2 }); }
      else if (name === 'trash') {
        const tok = ++binTok;
        rig.binPedal.to(0.32, 0.15); rig.binLid.to(-0.95, 0.5); rig.binJig.kick(0.5);
        sfx.play('R08', { gain: 0.42, rate: 0.92, pan: -0.22 });
        sfx.play('R11', { gain: 0.5, rate: 1.0, pan: -0.22 });
        at(0.1, () => { if (tok === binTok) sfx.play('R37', { gain: 0.42, rate: 0.9, pan: -0.22 }); });
        at(0.72, () => { if (tok !== binTok) return; rig.binPedal.to(0, 0.22); rig.binLid.to(0, 0.3); sfx.play('R11', { gain: 0.34, rate: 1.08, pan: -0.22 }); at(0.2, () => { if (tok === binTok) { rig.binJig.kick(0.7); sfx.play('R37', { gain: 0.48, rate: 0.86, pan: -0.22 }); } }); });
      } else if (name === 'plant') {
        rig.potJig.kick(k * 0.25);
        sfx.play('R07', { gain: 0.3, rate: 1.05 });
        rig.leaves.forEach((l, i) => at(0.02 * i, () => { l.s.kick(2.2 + 0.5 * (i % 3)); sfx.play('R12', { gain: 0.18 + 0.02 * (i % 3), rate: 0.95 + 0.05 * (i % 3) }); }));
      } else if (name === 'present') {
        rig.pLid.kick(2.6); rig.pLidR.kick(k * 0.9); rig.bowR.kick(k * 2.4); rig.bowX.kick(1.6);
        sfx.play('R07', { gain: 0.52, rate: 0.95, pan: -0.15 });
        sfx.play('R09', { m: 'M6', gain: 0.38, rate: 1.12, pan: -0.15 });
        sfx.play('R12', { gain: 0.42, rate: 1.06, pan: -0.15 });
      } else if (name === 'router') {
        push(rig.ants[0].z, -3.2, 0.38); push(rig.ants[1].z, 3.2, 0.38); rig.ants.forEach((a) => push(a.x, 0.9, 0.16)); push(rig.rHop, 2.0, 0.16); push(rig.rRock, k * 0.45, 0.055);
        sfx.play('R09', { m: 'M2', gain: 0.58, rate: 1.05, pan: 0.2 });
        for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 5; i++) {
          at(0.02 + pass * 0.36 + 0.065 * i, () => { push(rig.energy[i], 7, 0.5); if (!pass) sfx.play('R36', { gain: 0.17, rate: 1.0, pan: 0.2 }); });
          if (pass) at(0.50 + 0.065 * i, () => rig.energy[i].to(0.55));
        }
      } else if (name === 'can') {
        rockCan(k); spawnDrop(true); sfx.play('R08', { gain: 0.5, rate: 0.98, pan: 0.15 });
      } else if (name === 'tag') { rig.tagSwing.kick(k * 2.4); sfx.play('R14', { gain: 0.45, rate: 1.12 }); sfx.play('R34', { gain: 0.14, rate: 1.2 }); }
      else return false;
      return true;
    },

    probes(getW, api) {
      if (!rig) return {};
      const o = {}, a = rig.canG.position, b = rig.tagRoot;
      o['лейка'] = getW(V(SX + a.x, SY + a.y, a.z));
      o['бирка'] = b.getWorldQuaternion(new THREE.Quaternion()).toArray();
      o['лист0'] = rig.leaves[0].pv.getWorldQuaternion(new THREE.Quaternion()).toArray();
      o['лист5'] = rig.leaves[5].pv.getWorldQuaternion(new THREE.Quaternion()).toArray();
      return o;
    },
  };

  const joint = { at: [islands.chore.x, 1.2, islands.chore.z + 2.2], to: [islands.chore.x - 0.1, 0.2, islands.chore.z + 1.6] };
  await breath();
  const world = await makeWorld({
    stage, phone, hero, island: 'chore', felt: '#a8492f', wallFelt: '#a8492f', veil: [0.659, 0.286, 0.184],
    view, joint, heroPlace: { pos: [SX + HERO.x, SY, HERO.z], s: HERO.s }, hooks,
    shot: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', // заглушка: стенд в этом мире скрыт
  });

  /* ---------- время, очередь и прерывание ---------- */
  let lt = 0, queue = [], timers = [], wgen = 0, watering = false, wateringDone = false, pouring = false, pourAcc = 0, gazeT = 1.5, droopToken = 0, binTok = 0, dropIdx = 0, lastLook = '', sqGen = 0, rockGen = 0, pourLoop = null, pourDrops = 0;
  const heroHome = V(SX + HERO.x, SY, HERO.z), tA = V(), tB = V(), tC = V();
  const at = (delay, f) => queue.push({ t: lt + Math.max(0, delay), f });
  const wait = (sec) => new Promise((r) => timers.push({ t: sec, r }));
  const stopPour = () => { if (pourLoop) { pourLoop.stop(0.15); pourLoop = null; } };
  const abort = () => { wgen++; queue.length = 0; for (const w of timers.splice(0)) w.r(false); watering = false; pouring = false; stopPour(); };

  async function bump(amp) { const g = ++sqGen; if (!rig) return; let ok = await rig.sqV.to(amp, 0.5); if (!ok || g !== sqGen) return; ok = await rig.sqV.to(-amp * 0.2, 0.46); if (!ok || g !== sqGen) return; await rig.sqV.to(0, 0.46); }
  async function rockCan(k) { const g = ++rockGen; let ok = await rig.rockZ.to(0.17 * k, 0.48); if (!ok || g !== rockGen) return; ok = await rig.rockZ.to(-0.06 * k, 0.44); if (!ok || g !== rockGen) return; await rig.rockZ.to(0, 0.46); }
  function lookAt(name, time = 0.7) { const g = GAZE[name] ?? GAZE.viewer; lastLook = name; hero.look(g[0], g[1], time); }

  function startDroop(dur) {
    const tok = ++droopToken;
    for (const l of rig.leaves) { const total = l.s.x + l.drift.x; l.s.set(0); l.drift.set(total); l.drift.to(l.down, dur); }
    at(dur * 0.8, () => { if (tok !== droopToken || watering || !wateringDone || !world.active) return; thirst(); });
  }
  function thirst() {
    lookAt('plant', 0.65);
    at(0.9, () => { if (wateringDone && !watering && world.active) waterSeq(); });
  }
  function settleAll(quick) {
    const d = quick ? 0.72 : 1;
    rig.toteRock.kick(0.9 * d); rig.toteHop.kick(0.5 * d);
    rig.inners.forEach((b, i) => at(0.22 + 0.05 * i, () => { b.y.kick(1.7 * d); b.rz.kick(-0.35 * d); }));
    const sw = rig.swing; at(0.24, () => sw.kick(1.2 * d));
    at(0.32, () => { rig.ants[0].z.kick(-1.5 * d); rig.ants[1].z.kick(1.5 * d); rig.rHop.kick(0.45 * d); });
    at(0.44, () => { rig.binLid.kick(0.9 * d); rig.binJig.kick(0.4 * d); });
    at(0.38, () => { rig.pLid.kick(1.1 * d); rig.bowR.kick(1.5 * d); rig.bowX.kick(0.8 * d); });
    at(0.5, () => rig.leaves.forEach((l, i) => at(0.03 * i, () => l.s.kick(0.9 * d))));
    at(0.3, () => rockCan(0.55 * d));
    at(0.22, () => rig.tagSwing.kick(0.9 * d));
    at(0.16, () => bump(0.11 * d));
  }
  function enterTimeline() {
    hero.arms.show(0.55);
    settleAll(false);
    at(0.12, () => lookAt('can', 0.6));
    at(1.3, () => { if (!watering) waterSeq(); });
  }

  async function waterSeq() {
    const g = ++wgen, ok = () => g === wgen && world.active;
    watering = true; wateringDone = false; pourAcc = 0.06; lookAt('can', 0.45);
    sfx.play('R12', { gain: 0.22, rate: 0.95, pan: 0.15 });
    let ps = [rig.cx.to(2.24, 0.85), rig.cy.to(0.62, 0.85), rig.cz.to(2.1, 0.85), rig.yaw.to(0, 0.85), rig.hx.to(-0.04, 0.78), rig.hz.to(-0.04, 0.78), rig.hyaw.to(-0.05, 0.78)];
    await Promise.all(ps); if (!ok()) return;
    ps = [rig.cx.to(2.33, 0.7), rig.cy.to(0.88, 0.7), rig.cz.to(0.78, 0.7), rig.hx.to(-0.18, 1.0), rig.hz.to(-0.28, 1.0), rig.hyaw.to(-0.28, 1.0)];
    at(0.25, () => { if (ok()) lookAt('pot', 0.6); });
    await Promise.all(ps); if (!ok()) return;
    ps = [rig.cx.to(1.91, 0.7), rig.cy.to(0.95, 0.7), rig.cz.to(0.86, 0.7), rig.crz.to(0.43, 0.7)];
    await Promise.all(ps); if (!ok()) return;
    pouring = true; stopPour(); pourLoop = sfx.loop('R23', { gain: 0.32 });
    sfx.play('R12', { gain: 0.18, rate: 1.05, pan: 0.15 });
    rig.leaves.forEach((l, i) => at(0.15 + 0.12 * i, () => { if (ok()) l.s.to(l.up, 0.62); }));
    at(0.95, () => { if (ok()) lookAt('leaves', 0.7); });
    await wait(2.0); if (!ok()) return;
    pouring = false; stopPour();
    sfx.play('R12', { gain: 0.18, rate: 0.92, pan: 0.15 });
    ps = [rig.crz.to(0, 0.7), rig.cx.to(2.33, 0.7), rig.cy.to(0.88, 0.7)];
    await Promise.all(ps); if (!ok()) return;
    at(0.1, () => { if (ok()) lookAt('can', 0.5); });
    ps = [rig.cx.to(2.24, 0.9), rig.cy.to(0.62, 0.9), rig.cz.to(2.1, 0.9), rig.hx.to(0, 0.9), rig.hz.to(0, 0.9), rig.hyaw.to(0, 0.9)];
    await Promise.all(ps); if (!ok()) return;
    ps = [rig.cx.to(CAN.x, 0.5), rig.cy.to(0, 0.5), rig.cz.to(CAN.z, 0.5), rig.yaw.to(CAN.yaw, 0.5)];
    await Promise.all(ps); if (!ok()) return;
    watering = false; wateringDone = true; lookAt('viewer', 0.65); bump(0.08); gazeT = 2.6;
    sfx.play('R07', { gain: 0.25, rate: 1.1, pan: 0.15 });
    startDroop(40 + rnd() * 4);
  }

  function windDown() {
    abort(); droopToken++;
    const t = 0.8;
    rig.cx.to(CAN.x, t); rig.cy.to(0, t); rig.cz.to(CAN.z, t); rig.yaw.to(CAN.yaw, t); rig.crz.to(0, t);
    rig.hx.to(0, t * 0.9); rig.hz.to(0, t * 0.9); rig.hyaw.to(0, t * 0.9); rockGen++; rig.rockZ.to(0, 0.5); rig.rockX.to(0, 0.5);
    for (const l of rig.leaves) l.s.to(0, 0.7);
    for (const d of rig.drops) d.on = false;
    flipGen++; rig.flip.set(0); rig.tagRoot.rotation.y = 0; if (tagText !== tagWanted) { tagText = tagWanted; drawTag(tagText); } tagFlipping = false;
    lookAt('viewer', 0.7);
  }

  function hardReset() {
    abort(); droopToken++; binTok++;
    lt = 0; queue.length = 0; gazeT = 2.0; lastLook = '';
    rig.cx.set(CAN.x); rig.cy.set(0); rig.cz.set(CAN.z); rig.yaw.set(CAN.yaw); rig.crz.set(0); rig.rockZ.set(0); rig.rockX.set(0); rig.sqV.set(0); sqGen++; hero.squash(0);
    rig.hx.set(0); rig.hz.set(0); rig.hyaw.set(0);
    for (const l of rig.leaves) { l.s.set(0); l.drift.set(0); }
    rig.toteRock.set(0); rig.toteHop.set(0); rig.toteSq.set(0); rig.inners.forEach((b) => { b.y.set(0); b.rz.set(0); b.ry.set(0); });
    rig.swing.set(0); rig.ants.forEach((a) => { a.z.set(0); a.x.set(0); }); rig.rHop.set(0); rig.rRock.set(0); rig.energy.forEach((e) => e.set(0));
    rig.binPedal.set(0); rig.binLid.set(0); rig.binJig.set(0); rig.pLid.set(0); rig.pLidR.set(0); rig.bowR.set(0); rig.bowX.set(0);
    rig.potJig.set(0); rig.tagSwing.set(0); rig.flip.set(0); rig.tagRoot.rotation.y = 0;
    for (const d of rig.drops) d.on = false;
    wgen++; watering = false; wateringDone = false; pouring = false; flipGen++; tagFlipping = false; tagWanted = tagText = TEXT.plant; drawTag(tagText);
    hero.root.position.copy(heroHome); hero.root.rotation.set(0, 0, 0); hero.root.scale.setScalar(HERO.s);
    rig.cx.update(0); rig.cy.update(0); rig.cz.update(0); rig.crz.update(0); rig.hx.update(0); rig.hz.update(0); rig.hyaw.update(0);
    for (const l of rig.leaves) { l.drift.update(0); l.s.update(0); }
  }

  function finishInside() {
    if (!world.active) return;
    abort(); droopToken++;
    lt = 0; gazeT = 2.2; wateringDone = true; watering = false;
    rig.cx.set(CAN.x); rig.cy.set(0); rig.cz.set(CAN.z); rig.yaw.set(CAN.yaw); rig.crz.set(0); rig.hx.set(0); rig.hz.set(0); rig.hyaw.set(0); rig.rockZ.set(0); rig.rockX.set(0); rig.sqV.set(0); sqGen++; hero.squash(0);
    rig.cx.finish(); rig.cy.finish(); rig.cz.finish(); rig.crz.finish(); rig.hx.finish(); rig.hz.finish(); rig.hyaw.finish();
    for (const l of rig.leaves) { l.s.set(0); l.drift.set(l.up); l.drift.finish(); }
    flipGen++; rig.flip.set(0); rig.tagRoot.rotation.y = 0; if (tagText !== tagWanted) { tagText = tagWanted; drawTag(tagText); }
    tagFlipping = false; hero.root.position.copy(heroHome); hero.root.rotation.set(0, 0, 0);
    lookAt('viewer', 0.5);
    hero.arms.show(0.01); hero.arms.finish();
    startDroop(40);
  }

  /* ---------- бирка: переворот ребром, подмена текста не видна ---------- */
  let flipGen = 0;
  async function runFlip() {
    const g = ++flipGen; tagFlipping = true;
    while (tagText !== tagWanted && g === flipGen) {
      sfx.play('R13', { gain: 0.3, rate: 1.02 });
      await rig.flip.to(PI / 2, 0.17);
      if (g !== flipGen) return; // переворот прервали
      sfx.play('R13', { gain: 0.22, rate: 1.14 });
      tagText = tagWanted; drawTag(tagText);
      await rig.flip.to(0, 0.2);
      if (g !== flipGen) return;
      sfx.play('R14', { gain: 0.28, rate: 1.06 });
    }
    if (g === flipGen) tagFlipping = false;
  }
  function setTagText(text) {
    if (text === tagWanted && !tagFlipping) return;
    tagWanted = text;
    if (!tagFlipping) runFlip();
  }

  /* ---------- капли ---------- */
  function spawnDrop(idle) {
    const tip = tC.set(-1.308, 2.103, 0).applyMatrix4(rig.canG.matrix);
    const d = rig.drops[dropIdx++ % rig.drops.length];
    d.on = true; d.s = idle ? 1.15 : 1; d.pour = !idle;
    d.x = tip.x; d.y = tip.y; d.z = tip.z;
    d.vx = idle ? 0.05 : -0.2 - 0.08 * rnd(); d.vy = idle ? 0 : -0.35; d.vz = idle ? 0 : 0.05 * (rnd() - 0.5);
  }
  // R24: капля коснулась стола или земли горшка; у струи слышна каждая четвёртая.
  function dropHit(d, soil) {
    if (d.pour) { if (++pourDrops % 4) return; sfx.play('R24', { gain: soil ? 0.16 : 0.18, rate: 0.94 + 0.03 * (pourDrops % 3), pan: 0.12 }); }
    else sfx.play('R24', { gain: soil ? 0.2 : 0.27, rate: 0.97, pan: 0.12 });
  }

  /* ---------- каждый кадр ---------- */
  const DROP_E = [0, 5, 10, 12, 13, 14]; // остальные элементы матрицы капли постоянны (0 и 1)
  const dropPrev = new Float64Array(rig.dropMesh.count * DROP_E.length).fill(NaN);
  const putDrop = (i, matrix) => {
    const e = matrix.elements, o = i * DROP_E.length;
    let changed = false;
    for (let k = 0; k < DROP_E.length; k++) { const v = e[DROP_E[k]]; if (dropPrev[o + k] !== v) { dropPrev[o + k] = v; changed = true; } }
    if (changed) { rig.dropMesh.setMatrixAt(i, matrix); return true; }
    return false;
  };
  function step(dt, T) {
    if (!rig) return;
    lt += dt;
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].t <= lt) { const f = queue[i].f; queue.splice(i, 1); f(); }
    for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const r = timers[i].r; timers.splice(i, 1); r(true); } }

    // герой едет вместе с каналами, руки держат ручку лейки.
    hero.root.position.set(heroHome.x + rig.hx.update(dt), heroHome.y, heroHome.z + rig.hz.update(dt));
    hero.root.rotation.set(0, rig.hyaw.update(dt), 0);

    // лейка
    const cx = rig.cx.update(dt), cy = rig.cy.update(dt), cz = rig.cz.update(dt), crz = rig.crz.update(dt);
    rig.canG.position.set(cx, cy, cz);
    rig.canG.rotation.set(0.8 * rig.rockZ.update(dt), rig.yaw.update(dt), crz + 0.8 * rig.rockX.update(dt), 'YXZ');
    hero.squash(rig.sqV.update(dt));

    // мешок
    const tk = rig.toteRock.update(dt), th = rig.toteHop.update(dt), tq = rig.toteSq.update(dt);
    rig.bagG.rotation.z = tk; rig.bagG.position.y = th;
    rig.tote.scale.set(1 + 0.5 * tq, 1 - tq, 1 + 0.5 * tq);
    for (const b of rig.inners) { b.bag.position.set(b.hx, b.hy + b.y.update(dt), b.hz); b.bag.rotation.z = b.base + b.rz.update(dt); b.bag.rotation.y = b.ry.update(dt); }

    // роутер: антенны, корпус, огоньки
    for (const a of rig.ants) { a.a.rotation.z = a.base + a.z.update(dt); a.a.rotation.x = a.x.update(dt); }
    rig.rtr.position.y = rig.rHop.update(dt); rig.rbody.rotation.z = rig.rRock.update(dt);
    for (let i = 0; i < 5; i++) {
      const w = [1.9, 0.83, 1.37, 2.41, 0.61][i], ph = [0.3, 1.7, 3.1, 4.4, 5.2][i], b = Math.pow(0.5 + 0.5 * Math.sin(T * w + ph), 4);
      rig.lampM[i].emissiveIntensity = 0.12 + 0.55 * b + 2.4 * Math.max(0, rig.energy[i].update(dt));
    }

    // носок
    rig.sp.rotation.z = rig.swing.update(dt);

    // мусорка
    rig.pedal.rotation.x = rig.binPedal.update(dt);
    const la = rig.binLid.update(dt); rig.lid.rotation.x = Math.min(la, 0.035); rig.binG.rotation.z = rig.binJig.update(dt);

    // подарок
    const tilt = rig.pLidR.update(dt);
    rig.plid.position.y = 1.126 + Math.max(rig.pLid.update(dt), 0.72 * Math.abs(tilt)); rig.plid.rotation.z = tilt;
    rig.bow.rotation.z = clamp(rig.bowR.update(dt), -0.07, 0.07); rig.bow.rotation.x = clamp(rig.bowX.update(dt), -0.1, 0.1);
    rig.bow.scale.set(1 + 0.05 * Math.abs(rig.bowR.v) * 0.2, 1 + 0.05 * Math.max(0, rig.bowX.x), 1);

    // растение
    rig.plantG.rotation.z = rig.potJig.update(dt);
    for (const l of rig.leaves) { l.pv.rotation.z = l.sg * (l.s.update(dt) + l.drift.update(dt)); }
    rig.tagRoot.rotation.z = rig.tagSwing.update(dt);
    rig.tagRoot.rotation.y = rig.flip.update(dt);

    // капли
    if (pouring) { pourAcc += dt; while (pourAcc >= 0.055) { pourAcc -= 0.055; spawnDrop(false); } }
    let dropDirty = false;
    for (let i = 0; i < rig.drops.length; i++) {
      const d = rig.drops[i];
      if (d.on) {
        d.vy -= 7.5 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        const dx = d.x + 0.238, dz = d.z - 0.356;
        if (d.y < 1.6 && d.y > 1.45 && dx * dx + dz * dz < 0.44) { d.on = false; dropHit(d, true); } // впитывается в землю горшка
        else if (d.y < 0.03) { d.on = false; dropHit(d, false); }
      }
      const s = d.on ? 0.062 * d.s : 0;
      rig.pM.makeScale(s, s * (d.on ? 1.45 : 1), s).setPosition(d.on ? d.x : 0, d.on ? d.y : -50, d.on ? d.z : 0);
      if (putDrop(i, rig.pM)) dropDirty = true;
    }
    if (dropDirty) rig.dropMesh.instanceMatrix.needsUpdate = true;

    // взгляд по сторонам, пока герой не занят делом
    if (!watering) {
      gazeT -= dt;
      if (gazeT <= 0) {
        let n = LOOKS[Math.floor(rnd() * LOOKS.length)];
        if (n === lastLook) n = LOOKS[(LOOKS.indexOf(n) + 3) % LOOKS.length];
        lookAt(n, 0.8); gazeT = 2.3 + rnd() * 2.6;
      }
    }

    // руки: правая на ручке лейки, левая опущена вдоль корпуса
    rig.canG.updateMatrixWorld(true);
    { const s = clamp(crz / 0.43, 0, 1); rig.canG.localToWorld(tA.set(0.4 * s, 1.545 - 0.19 * s, 0.02)); } // лейка клонится — кисть съезжает по ручке к герою
    hero.arms.right.sag = 0.1; hero.arms.right.aim(tA);
    hero.root.localToWorld(tB.set(0.845, 0.508, 0.377));
    hero.arms.left.sag = 0.16; hero.arms.left.aim(tB);
    hero.update(0);
  }

  /* ---------- общий интерфейс мира + тексты ---------- */
  const basePoke = world.poke, pkRay = new THREE.Raycaster();
  world.poke = (name, x) => {
    if (!world.active || !name) return undefined;
    if (name === 'hero') { gazeT = 2.8; hero.blink(); lookAt('viewer', 0.5); sfx.play('R07', { gain: 0.9, rate: 0.85 }); at(0.62, () => { if (watering) return; lookAt('viewer', 0.45); hero.blink(); }); return undefined; }
    const s = TEXT[name]; if (s === undefined) { basePoke(name, x); return undefined; }
    basePoke(name, x);
    setTagText(s);
    return s;
  };
  world.pick = (x, y) => {
    if (!world.active || !rig) return null;
    stage.camera.updateMatrixWorld(); world.root.updateMatrixWorld(true);
    pkRay.setFromCamera({ x, y }, stage.camera); let best = null, near = 1e9;
    for (const [name, list] of pickSets) { const hit = pkRay.intersectObjects(list, false)[0]; if (hit && hit.distance < near) { near = hit.distance; best = name; } }
    return best;
  };
  world.debug.rig = () => rig;
  return world;
}
