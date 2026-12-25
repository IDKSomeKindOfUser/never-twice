// Страница части «руки».
import * as THREE from 'three';
import { makeStage, runPart, TOP } from './stage.js';
import { makeHands, aim, POSES } from './hands.js';
import { makeBox } from './box.js';
const stage = makeStage(document.querySelector('canvas')), V = (x, y, z) => new THREE.Vector3(x, y, z);
const scenes = {}; let H = null, B = null;
// вместо поля зелёная доска: видно, что она стоит на месте в миг, когда крышка закрыла кадр
const board = new THREE.Mesh(new THREE.BoxGeometry(30.4, 0.6, 22.2), new THREE.MeshStandardMaterial({ color: '#4f8a4a', roughness: 1 })); board.position.set(0, TOP + 0.3, -2.1); board.receiveShadow = true; board.visible = false; stage.scene.add(board);
const ready = Promise.all([makeHands({ stage }), makeBox({ stage, onCover: (past) => { board.visible = past; } })]).then(([h, b]) => { H = h; B = b; stage.scene.add(h.root, b.root); look(0); });
const look = (t) => { const c = B.camera(t); if (c) stage.look(c.at, c.to, c.fov); };
const say = (n, dur, start) => { scenes[n] = { dur, start }; };
say('open', 4.8, () => { clock = -1; B.root.visible = true; B.open(H); });
say('close', 4.8, () => { clock = -1; B.root.visible = true; if (!B.time) { B.open(H); B.finish(); } B.close(H); });
say('turn', 5, () => { clock = -1; B.open(H); turnAt = 2.2; }); let turnAt = 0;
say('hover', 1.6, () => { B.hover(true); });
const names = Object.keys(POSES);
// позы крупно: правая рука меняет позы по кругу, левая показывает ладонь
say('poses', names.length, () => { B.root.visible = false; const v = stage.view('board'); stage.look(v.at, v.to, v.fov); H.right.show(); H.left.show(); const R = H.right, L = H.left; R.place(V(5, 7, 4), aim(V(-0.15, 0.5, -1), V(-0.3, -1, -0.4))); L.place(V(-5, 7, 4), aim(V(0.1, 1, -0.25), V(0.2, 0.2, 1))); H.finish(); clock = 0; });
let clock = -1, shown = -1;
say('move', 3, () => { B.root.visible = false; H.right.place(V(15, 1, 44)); H.right.pose('rest', 0.01); H.right.move(V(6, 6, 6), aim(V(-0.2, -0.25, -1), V(-0.2, -1, 0.2)), 1.1); H.right.pose('open', 0.7); });
const update = (dt) => { if (!H) return; if (turnAt && B.time > turnAt) { turnAt = 0; B.close(H); } if (clock >= 0) { clock += dt; const i = Math.min(names.length - 1, Math.floor(clock)); if (i !== shown) { shown = i; H.right.pose(names[i], 0.4); H.left.pose(names[i], 0.4); } } const busy = B.busy; B.update(dt); H.update(dt); if (busy) look(B.time); };
runPart(stage, { update, scenes, probes: () => ({ ...H.probes(), ...(B.root.visible ? B.probes() : {}) }) }); window.part.ready = ready; window.part.THREE = THREE; window.part.V = V; window.part.aim = aim; ready.then(() => { window.part.hands = H; window.part.box = B; });
