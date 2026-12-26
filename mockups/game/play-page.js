// Страница части «ход»: бросок и проходы фигурки на упрощённом поле.
import * as THREE from 'three';
import { makeStage, runPart, TOP } from './stage.js';
import { cells, islands, CELL_HALF, STEP } from './cells.js';
import { makeDice } from './dice.js';
import { makeHero } from './hero.js';
import { makeHands } from './hands.js';
import { makePlay } from './play.js';
const stage = makeStage(document.querySelector('canvas')), { scene, phone } = stage;
const box = (w, h, d, x, y, z, c, r = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })); m.position.set(x, y, z); m.rotation.y = r; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
box(30.4, 0.46, 22.2, 0, TOP + 0.23, -2.1, '#4f8445'); for (const c of cells) box(STEP - 0.2, 0.12, CELL_HALF * 2, c.pos.x, c.pos.y - 0.06 + (c.island ? 0.05 : 0), c.pos.z, c.island ? islands[c.island].color : '#ead9b8', -Math.atan2(c.dir.z, c.dir.x));
for (const [x, z, w, h, d] of [[-10.3, 3.2, 2.6, 1.6, 2.6], [-2.2, 3.1, 1.6, 2.5, 0.6], [0, 3, 1.6, 2.5, 0.6], [2.2, 3.1, 1.6, 2.5, 0.6], [2.95, -3.3, 2.4, 2, 2.4], [10.9, -3, 2, 2.5, 1.6], [-9.1, -3.1, 2, 1.6, 1.5], [10.4, -10.1, 3.4, 0.8, 2.4]]) box(w, h, d, x, 0.13 + h / 2, z, '#b98a5c');
(async () => {

  const dice = await makeDice({ phone }), hero = makeHero({ phone }), hands = await makeHands({ stage, phone }), play = await makePlay({ stage, phone, hands, dice, hero });
  await dice.load();
  await hero.ready; hands.left.hide(); scene.add(dice.root, hero.root, hands.root, play.root); window.play = play; window.dice = dice; window.hands = hands; window.hero = hero;
  const update = (dt) => { play.update(dt); hands.update(dt); dice.update(dt); hero.update(dt); const c = play.camera(stage.view('board')); stage.look(c.at, c.to, c.fov); };
  const go = (from, to) => () => { play.place(from); play.moveTo(to); };
  const later = []; // действия посреди сцены
  runPart(stage, { update: (dt) => { for (const l of later) if ((l[0] -= dt) <= 0 && !l[2]) { l[2] = 1; l[1](); } update(dt); }, probes: () => ({ ...play.probes(), ...dice.probes() }), scenes: {
    throw: { dur: 6, start: () => play.throwDice([5, 3]) },
    again: { dur: 12.5, start: () => play.throwDice([6, 6]).then(() => play.throwDice([2, 4])) },
    one: { dur: 2.4, start: go(4, 5) }, three: { dur: 3.2, start: go(1, 4) }, eight: { dur: 4, start: go(8, 16) }, twenty: { dur: 4, start: go(2, 22) }, back: { dur: 4, start: go(20, 11) },
    turn: { dur: 6, start: () => { go(3, 9)(); later.push([1.45, () => play.moveTo(5)]); } },
  } });
})();
