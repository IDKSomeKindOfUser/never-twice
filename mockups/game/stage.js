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
  /** На узком экране камера отъезжает так, чтобы по ширине влезло то же самое (не больше чем в 2.1 раза). */
  const view = (name, zoomOut = true) => { const [at, to, fov] = VIEWS[name], t = new THREE.Vector3(...to), k = zoomOut ? Math.min(2.1, Math.max(1, 1.35 / camera.aspect)) : 1; return { at: new THREE.Vector3(...at).sub(t).multiplyScalar(k).add(t).toArray(), to, fov }; };
  const size = (w = innerWidth, hh = innerHeight) => { renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 1.75)); renderer.setSize(w, hh, false); camera.aspect = w / hh; camera.updateProjectionMatrix(); fitWide(camera.aspect); };
  size();
  return { THREE, renderer, scene, camera, lamp, moon, fill, table, back, phone, look, view, size, render: () => renderer.render(scene, camera) };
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
