// Общая сцена игры: стол, вечерний свет, комната, камера. Оси и масштаб как в .work/game/scene.py:
// x вправо, y вверх, z к зрителю; верх стола y = TOP. Меняет этот файл только ведущий.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import woodCol from './tex/wood_col.jpg';
import woodRough from './tex/wood_rough.jpg';
import woodNor from './tex/wood_nor.jpg';
import room from './tex/room-wide.jpg';

export const TOP = -0.4, DESK = { w: 104, d: 62 };
const FRONT = 70; // стол продлён к зрителю, чтобы на узком экране не был виден его край
export const BOARD = { x0: -15.2, x1: 15.2, z0: -13.2, z1: 9 }; // поле вместе с деревянным краем
export const BOX = { w: 28.4, h: 5.2, d: 19.6, lid: 4.2, wall: 0.28 };
export const VIEWS = { // [откуда, куда, угол]
  box: [[0, 23.5, 45], [0, 5.6, -3], 39], open: [[0, 23, 47], [0, 8.2, -2], 38], board: [[0, 28, 39], [0, 2.5, -6.2], 38],
};
/** Телефон боком: место кота [x, z] справа за кубиками и дальний край зоны кубиков. */
export const SHORT_CAT = [21, -9], SHORT_DICE_FAR = 9;
export function makeStage(canvas, { phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#140d09');
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.05).texture; scene.environmentIntensity = 0.22;
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 500);
  const lamp = new THREE.SpotLight('#ffe0bd', 15000, 0, 0.72, 0.75); lamp.position.set(-26, 44, 16); lamp.target.position.set(0, 0, -3);
  lamp.castShadow = true; lamp.shadow.mapSize.setScalar(phone ? 1024 : 2048); lamp.shadow.radius = 4; lamp.shadow.bias = -0.0002; lamp.shadow.normalBias = 0.04; lamp.shadow.camera.near = 18; lamp.shadow.camera.far = 110;
  const moon = new THREE.DirectionalLight('#8fb0ff', 1.6); moon.position.set(-70, 34, -60);
  const fill = new THREE.DirectionalLight('#fff0dd', 1.5); fill.position.set(40, 40, 50);
  scene.add(lamp, lamp.target, moon, fill);
  const load = (url, srgb) => { const t = new THREE.TextureLoader().load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.2, 1.3 * (DESK.d + FRONT) / DESK.d); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const tableMaps = [load(woodCol, true), load(woodRough), load(woodNor)];
  const table = new THREE.Mesh(new THREE.BoxGeometry(DESK.w, 3, DESK.d + FRONT), new THREE.MeshStandardMaterial({ map: tableMaps[0], roughnessMap: tableMaps[1], normalMap: tableMaps[2], normalScale: new THREE.Vector2(0.2, 0.2), color: '#a87b58', roughness: 0.9 }));
  table.position.set(0, TOP - 1.5, FRONT / 2); table.receiveShadow = true; scene.add(table);
  // комната: кадр из Blender, снят камерой (0,26,40) -> (0,14,-150), угол 44, пропорции 2.4
  const tex = new THREE.TextureLoader().load(room); tex.colorSpace = THREE.SRGBColorSpace;
  const from = new THREE.Vector3(0, 26, 40), dir = new THREE.Vector3(0, 14, -150).sub(from), dist = dir.length(), h = 2 * dist * Math.tan(THREE.MathUtils.degToRad(22));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(h * 2.4, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); back.position.set(0, 14, -150); back.lookAt(from); scene.add(back);
  let tableW = DESK.w, backScale = 1;
  /** На широком экране стол и задник растут вслед за кадром: до 2:1 и 2.4:1 остаются прежними. */
  const fitWide = (aspect) => {
    const w = DESK.w * Math.max(1, aspect / 2);
    if (w !== tableW) {
      tableW = w; table.geometry.dispose(); table.geometry = new THREE.BoxGeometry(tableW, 3, DESK.d + FRONT);
      const k = tableW / DESK.w;
      for (const t of tableMaps) { t.repeat.x = 2.2 * k; t.offset.x = 1.1 * (1 - k); }
    }
    const s = Math.max(1, aspect / 2.4);
    if (s !== backScale) { backScale = s; back.geometry.dispose(); back.geometry = new THREE.PlaneGeometry(h * 2.4 * s, h * s); }
  };
  const look = (at, to, fov) => { camera.position.set(...at); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(...to); };
  // Телефон боком: экран низкий и широкий. Камера поля смотрит под 30°, как на компьютере: видно стол и комнату за ним;
  // в кадр целиком входят поле с вещами, листок правил слева и вся зона кубиков. Кот стоит за краем справа и в подгонку
  // не входит: иначе поле мелкое.
  const FIT = (() => {
    const pts = [], addBox = (x0, x1, y0, y1, z0, z1, top = 60) => { for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) pts.push(Object.assign(new THREE.Vector3(x, y, z), { top })); };
    addBox(BOARD.x0, BOARD.x1, TOP, TOP + 3.4, BOARD.z0, BOARD.z1); // поле с вещами
    addBox(-23.63, -15.76, TOP, TOP + 0.57, -3.28, 6.43); // листок правил слева от поля
    addBox(16.5, 34, TOP, TOP + 1.65, -8.5, SHORT_DICE_FAR); // вся зона покоя кубиков справа от поля
    const [at, to, fov] = VIEWS.board, a = new THREE.Vector3(...at), b = new THREE.Vector3(...to);
    const fwd = b.clone().sub(a), dist = fwd.length(); fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd);
    const el = Math.PI / 6, f45 = new THREE.Vector3(0, -Math.sin(el), -Math.cos(el));
    const r45 = new THREE.Vector3().crossVectors(f45, new THREE.Vector3(0, 1, 0)).normalize();
    const u45 = new THREE.Vector3().crossVectors(r45, f45);
    const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2)), far = 22; // телефон боком: узкий угол отодвигает камеру, рука не лезет в объектив
    return { pts, fov, base: { fwd, right, up, dist, tan }, short: { fwd: f45, right: r45, up: u45, dist, fov: far, tan: Math.tan(THREE.MathUtils.degToRad(far / 2)) } };
  })();
  let fw = 0, fh = 0, fv = null;
  /** Подгоняет камеру поля под точки мира в прямоугольнике экрана: сверху кнопки, снизу край экрана. */
  const fitBoard = (w, hh) => {
    const L = 4, R = w - 4, T = 60, B = hh - 4, { pts, short: { fwd, right, up, dist, fov, tan } } = FIT;
    const xmin = 2 * L / w - 1, xmax = 2 * R / w - 1, ymin = 1 - 2 * B / hh, ymax = 1 - 2 * T / hh;
    const kx = tan * (w / hh), ky = tan;
    const cs = pts.map((p) => [p.dot(right), p.dot(up), p.dot(fwd), 2 * (T - p.top) / hh]); // последнее: насколько точке можно выше кнопок
    let Amax = -Infinity, Amin = Infinity, Bmax = -Infinity, Bmin = Infinity, cMin = Infinity;
    for (const [a, b, c, e] of cs) { Amax = Math.max(Amax, a - xmax * kx * c); Amin = Math.min(Amin, a - xmin * kx * c); Bmax = Math.max(Bmax, b - (ymax + e) * ky * c); Bmin = Math.min(Bmin, b - ymin * ky * c); cMin = Math.min(cMin, c); }
    const t = Math.max((Amax - Amin) / ((xmax - xmin) * kx), (Bmax - Bmin) / ((ymax - ymin) * ky), -cMin + 1);
    let Oa = 0, Ob = 0;
    { let lo = -Infinity, hi = Infinity; for (const [a, b, c] of cs) { lo = Math.max(lo, a - xmax * kx * (c + t)); hi = Math.min(hi, a - xmin * kx * (c + t)); } Oa = (lo + hi) / 2; }
    { let lo = -Infinity, hi = Infinity; for (const [a, b, c, e] of cs) { lo = Math.max(lo, b - (ymax + e) * ky * (c + t)); hi = Math.min(hi, b - ymin * ky * (c + t)); } Ob = (lo + hi) / 2; }
    // Центрируем проекцию в отведённом прямоугольнике, если по одной оси остался запас.
    const cxd = (xmin + xmax) / 2, cyd = (ymin + ymax) / 2;
    for (let n = 0; n < 4; n++) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, sum = 0;
      for (const [a, b, c, e] of cs) { const d = c + t, x = (a - Oa) / (kx * d), y = (b - Ob) / (ky * d) - e; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; sum += d; }
      const dx = (x0 + x1) / 2 - cxd, dy = (y0 + y1) / 2 - cyd; if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) break;
      const d = sum / cs.length; Oa += dx * kx * d; Ob += dy * ky * d;
    }
    const C = new THREE.Vector3().addScaledVector(right, Oa).addScaledVector(up, Ob).addScaledVector(fwd, -t);
    const at = C.toArray(), to = C.addScaledVector(fwd, dist).toArray();
    return { at, to, fov };
  };
  const fitView = (name, zoomOut = true) => {
    const [at, to, fov] = VIEWS[name], t = new THREE.Vector3(...to), k = zoomOut ? Math.min(2.1, Math.max(1, 1.35 / camera.aspect)) : 1; return { at: new THREE.Vector3(...at).sub(t).multiplyScalar(k).add(t).toArray(), to, fov };
  };
  const short = () => fh <= 520 && fw / fh >= 1.6;
  /** На узком экране камера отъезжает так, чтобы по ширине влезло то же самое (не больше чем в 2.1 раза). */
  const view = (name, zoomOut = true) => {
    if (name === 'board' && short()) {
      if (!fv || fv.w !== fw || fv.h !== fh) fv = { w: fw, h: fh, v: fitBoard(fw, fh) };
      return { at: fv.v.at.slice(), to: fv.v.to.slice(), fov: fv.v.fov };
    }
    return fitView(name, zoomOut);
  };
  const size = (w = innerWidth, hh = innerHeight) => { fw = w; fh = hh; renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 1.75)); renderer.setSize(w, hh, false); camera.aspect = w / hh; camera.updateProjectionMatrix(); fitWide(camera.aspect); };
  size();
  return { THREE, renderer, scene, camera, lamp, moon, fill, table, back, phone, look, view, size, short, render: () => renderer.render(scene, camera) };
}

/** Страница части: ?debug останавливает время, кадры двигает tools/game/film.mjs через window.part.step(dt). */
export function runPart(stage, { update, scenes, probes }) {
  const debug = new URLSearchParams(location.search).has('debug'), v = stage.view('board'); stage.look(v.at, v.to, v.fov);
  const step = (dt) => update(dt); addEventListener('resize', () => stage.size());
  window.part = { stage, scenes, probes, step, render: stage.render };
  const bar = document.querySelector('nav'); for (const n of Object.keys(scenes)) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => scenes[n].start(); bar.append(b); }
  if (!debug) { let last = performance.now(); stage.renderer.setAnimationLoop((t) => { const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; step(dt); stage.render(); }); }
  document.body.classList.add('ready');
}
