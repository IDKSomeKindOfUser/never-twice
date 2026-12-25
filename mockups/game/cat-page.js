// Проба кота в браузере: стол, вечерний свет, кубики. Нажатие на стол, кота и кубик.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeCat } from './cat.js';
import woodCol from './tex/wood_col.jpg';
import woodRough from './tex/wood_rough.jpg';
import woodNor from './tex/wood_nor.jpg';
import room from './tex/room.jpg';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.querySelector('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#17100c'); scene.fog = new THREE.Fog('#17100c', 32, 70);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.05).texture; scene.environmentIntensity = 0.16;
const cam = new THREE.PerspectiveCamera(30, 1, 0.5, 120);

const lamp = new THREE.SpotLight('#ffe0bd', 2300, 0, 0.62, 0.8); lamp.position.set(-13, 21, 11); lamp.target.position.set(0, 0, -1);
lamp.castShadow = true; lamp.shadow.mapSize.setScalar(phone ? 1024 : 2048); lamp.shadow.radius = 5; lamp.shadow.bias = -0.0002; lamp.shadow.normalBias = 0.02; lamp.shadow.camera.near = 8; lamp.shadow.camera.far = 50;
const moon = new THREE.DirectionalLight('#8fb0ff', 1.5); moon.position.set(-14, 11, -7);
const fill = new THREE.DirectionalLight('#ffe9d2', 0.55); fill.position.set(10, 8, 14);
scene.add(lamp, lamp.target, moon, fill);

const load = (url, srgb) => { const t = new THREE.TextureLoader().load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.5, 0.9); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const TABLE = { w: 34, d: 18 };
const table = new THREE.Mesh(new THREE.BoxGeometry(TABLE.w, 1.2, TABLE.d), new THREE.MeshStandardMaterial({ map: load(woodCol, true), roughnessMap: load(woodRough), normalMap: load(woodNor), normalScale: new THREE.Vector2(0.2, 0.2), color: new THREE.Color('#ffe2c0').multiplyScalar(1.15), roughness: 1 }));
table.position.set(0, -0.6, 0); table.receiveShadow = true; scene.add(table);

// комната позади: кадр из Blender с размытием
const back = new THREE.Mesh(new THREE.PlaneGeometry(96, 60), new THREE.MeshBasicMaterial({ map: Object.assign(new THREE.TextureLoader().load(room), { colorSpace: THREE.SRGBColorSpace }), fog: false, toneMapped: false })); back.position.set(0, 6, -44); scene.add(back);

// кубики с точками
const die = (x, z, turn) => {
  const g = new THREE.Group(), s = 1.1, box = new THREE.Mesh(new RoundedBoxGeometry(s, s, s, 4, 0.14), new THREE.MeshStandardMaterial({ color: '#f0dcb8', roughness: 0.5 })); box.castShadow = box.receiveShadow = true; g.add(box);
  const pip = new THREE.MeshStandardMaterial({ color: '#c5301a', roughness: 0.5 }), c = 0.27, P = { 1: [[0, 0]], 2: [[-c, -c], [c, c]], 3: [[-c, -c], [0, 0], [c, c]], 4: [[-c, -c], [c, c], [-c, c], [c, -c]] };
  P[5] = [...P[4], [0, 0]]; P[6] = [...P[4], [-c, 0], [c, 0]];
  for (const [n, k] of [[V(0, 1, 0), 5], [V(0, -1, 0), 2], [V(1, 0, 0), 3], [V(-1, 0, 0), 4], [V(0, 0, 1), 1], [V(0, 0, -1), 6]]) for (const [a, b] of P[k]) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.115, 20), pip), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n); m.quaternion.copy(q); m.position.set(a, b, 0).applyQuaternion(q).addScaledVector(n, s / 2 + 0.004); g.add(m);
  }
  g.position.set(x, s / 2, z); g.rotation.y = turn; g.userData = { v: V(0, 0, 0), spin: V(0, 0, 0), half: s / 2, home: V(x, s / 2, z) }; scene.add(g); return g;
};
const narrow = innerWidth / innerHeight < 0.8, dice = narrow ? [die(2.9, 5.2, 0.5), die(1, 6.2, -0.3)] : [die(5.2, 3.6, 0.5), die(7.1, 2.2, -0.3)];

const cat = makeCat({ shells: phone ? 18 : 34 }); scene.add(cat.root, cat.shade);

// ---- что делает кот
let busy = 0, idle = 0;
const act = async (f) => { const id = ++busy; idle = 0; await f(() => id === busy); if (id === busy) idle = 0; };
const front = (p, r) => { const d = V(cat.state.pos.x - p.x, 0, cat.state.pos.z - p.z).normalize(); return p.clone().addScaledVector(d, r); };
const enter = () => act(async (ok) => { if (calm) { cat.place(0.3, 0, -0.2, 0.35); cat.pose('sit'); return; } await cat.jumpTo(-1.6, 0, -5.2); if (!ok()) return; await cat.walkTo(0.3, -0.2); if (ok()) cat.pose('sit'); });
const goTo = (p) => act(async (ok) => { const x = THREE.MathUtils.clamp(p.x, -11, 11), z = THREE.MathUtils.clamp(p.z, -5.5, 4.5); if (await cat.walkTo(x, z) && ok()) cat.pose(Math.random() < 0.5 ? 'sit' : 'lie'); });
const knock = (d) => act(async (ok) => {
  await cat.walkTo(...(({ x, z }) => [x, z])(front(d.position, 4.1))); if (!ok()) return;
  const dir = d.position.clone().sub(cat.state.pos).setY(0).normalize(); if (!(await cat.tap(d.position.clone().setY(1)))) return;
  d.userData.v.set(dir.x * 9, 4.5, dir.z * 9); d.userData.spin.set(dir.z * 11, 2, -dir.x * 11); setTimeout(() => ok() && cat.pose('sit'), 900);
});
const pet = () => { cat.pet(); idle = 0; };

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), hitBox = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8));
const aimRay = (e) => { ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); ray.setFromCamera(ptr, cam); };
const overCat = () => { const s = cat.state, y = s.mode === 'lie' ? 1.7 : 2.6; hitBox.position.set(s.pos.x + Math.sin(s.yaw) * 0.6, s.pos.y + y, s.pos.z + Math.cos(s.yaw) * 0.6); hitBox.scale.set(2.3, y, 2.3); hitBox.updateMatrixWorld(); return ray.intersectObject(hitBox).length > 0; };
canvas.addEventListener('pointermove', (e) => { aimRay(e); if (e.buttons && overCat()) pet(); const h = ray.intersectObject(table)[0]; cat.lookAt(h ? h.point.setY(h.point.y + 0.6) : ray.ray.at(24, V(0, 0, 0))); canvas.style.cursor = overCat() || ray.intersectObjects(dice).length || h ? 'pointer' : 'default'; });
canvas.addEventListener('click', (e) => { aimRay(e); const d = ray.intersectObjects(dice, true)[0]; if (d) return knock(dice.find((g) => g === d.object.parent)); if (overCat()) return pet(); const h = ray.intersectObject(table)[0]; if (h) goTo(h.point); });
const run = { pet, sit: () => act(async () => cat.pose('sit')), lie: () => act(async () => cat.pose('lie')), dice: () => knock(dice[0]), jump: () => { cat.place(-4, -9, -14, 0.2); enter(); } };
for (const b of document.querySelectorAll('button')) b.addEventListener('click', () => run[b.dataset.do]());

function rollDice(dt) {
  for (const d of dice) {
    const { v, spin, half, home } = d.userData; if (v.lengthSq() < 1e-4 && d.position.y <= half + 0.001) continue;
    v.y -= 32 * dt; d.position.addScaledVector(v, dt);
    const w = spin.length(); if (w > 0.01) d.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(spin.clone().normalize(), w * dt));
    const on = Math.abs(d.position.x) < TABLE.w / 2 && Math.abs(d.position.z) < TABLE.d / 2;
    if (on && d.position.y < half) {
      d.position.y = half; v.y = Math.abs(v.y) > 1.5 ? -v.y * 0.35 : 0; v.x *= 0.8; v.z *= 0.8; spin.multiplyScalar(0.72);
      if (v.length() < 0.9) { v.set(0, 0, 0); spin.set(0, 0, 0); } // лёг: выровнять на ближайшую грань
    }
    if (!v.lengthSq()) {
      const n = [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1)].map((a) => a.applyQuaternion(d.quaternion)).sort((a, b) => b.y - a.y)[0];
      d.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(n, V(0, 1, 0)));
    }
    if (d.position.y < -20) { d.position.copy(home).setY(7); v.set(0, 0, 0); spin.set(2, 1, 3); } // упал со стола: вернуть сверху
  }
}

function size() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h;
  const far = cam.aspect < 0.8 ? 1.55 : 1; cam.position.set(1.5, 8.6 * far, 21 * far); cam.fov = 30; cam.lookAt(0.6, 1.7, -0.5); cam.updateProjectionMatrix();
}
addEventListener('resize', size); size();
function frame(dt) {
  idle += dt; if (idle > 14 && !calm && !cat.state.path && !cat.state.jump) { idle = 0; if (Math.random() < 0.6) goTo(V((Math.random() - 0.5) * 14, 0, Math.random() * 6 - 4)); else cat.pose(cat.state.mode === 'lie' ? 'sit' : 'lie'); }
  cat.update(dt); rollDice(dt); renderer.render(scene, cam);
}
const debug = new URLSearchParams(location.search).has('debug');
window.catPage = { scene, cat, cam, dice, run, goTo, frame, renderer, V };
cat.place(-4, -9, -14, 0.2);
if (!debug) {
  let last = performance.now(); enter();
  renderer.setAnimationLoop((t) => { const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; frame(dt); });
}
document.body.classList.add('ready');
