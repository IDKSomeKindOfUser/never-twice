// Страница части «карточки»: колода Chore, полёт карточки к глазам и финальная сцена с коробкой.
import * as THREE from 'three';
import { makeStage, runPart } from './stage.js';
import { cells, COUNT, CELL_Y } from './cells.js';
import { makeBoard } from './board.js';
import { makeHands } from './hands.js';
import { makeHero } from './hero.js';
import { makeChore, makeFinale } from './chore.js';

const stage = makeStage(document.querySelector('canvas'));
(async () => {
  const board = await makeBoard({ stage }), hands = await makeHands({ stage }), hero = makeHero({ phone: stage.phone });
  const chore = makeChore({ stage, phone: stage.phone, hands, board, calm: new URLSearchParams(location.search).has('calm') });
  const finale = makeFinale({ stage, phone: stage.phone, hero, board });
  await chore.ready; await hero.ready;
  const c = cells[COUNT - 1]; hero.root.position.set(c.pos.x, CELL_Y + 0.05, c.pos.z); hero.root.scale.setScalar(1.2); hero.still();
  stage.scene.add(board.root, hands.root, hero.root, chore.root);
  hands.left.hide();
  window.chore = chore; window.finale = finale; window.hands = hands; window.hero = hero; window.board = board;

  let t = 0, mode = 'chore'; const later = [];
  const at = (delay, f) => later.push({ t: t + delay, f, done: false });
  const update = (dt) => {
    t += dt; for (const l of later) if (!l.done && l.t <= t) { l.done = true; l.f(); }
    chore.update(dt); finale.update(dt); hands.update(dt); board.update(dt); hero.update(dt);
    const v = chore.camera(stage.view('board')); stage.look(v.at, v.to, v.fov);
  };
  const probes = () => (mode === 'finale' ? { ...finale.probes() } : chore.probes());
  const scene = (dur, fn) => ({ dur, start: () => { t = 0; later.length = 0; fn(); } });
  runPart(stage, { update, probes, scenes: {
    take: scene(3.2, () => { mode = 'chore'; hands.root.visible = true; chore.take(); }),
    back: scene(2.8, () => { mode = 'chore'; hands.root.visible = true; chore.take(); for (let i = 0; i < 300; i++) { chore.update(1 / 120); hands.update(1 / 120); } chore.back(); }),
    cycle: scene(5.8, () => { mode = 'chore'; hands.root.visible = true; chore.take().then(() => chore.back()).then(() => chore.take()); }),
    interrupt: scene(4.2, () => { mode = 'chore'; hands.root.visible = true; chore.take(); at(0.9, () => chore.back()); }),
    finale: scene(10.2, () => { mode = 'finale'; hands.root.visible = false; finale.play(); }),
  } });
  part.ready = chore.ready;
})();
