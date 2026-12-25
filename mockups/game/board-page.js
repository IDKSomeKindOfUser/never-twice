// Страница части «поле»: сцены для раскадровки и живая проверка указателем.
import * as THREE from 'three';
import { makeStage, runPart } from './stage.js';
import { makeBoard } from './board.js';

const canvas = document.querySelector('canvas'), stage = makeStage(canvas);
(async () => {
  const board = await makeBoard({ stage });
  stage.scene.add(board.root);
  // очередь действий по времени страницы: таймеров нет, чтобы раскадровка была точной
  let t = 0; const later = [];
  const at = (delay, f) => later.push({ t: t + delay, f });
  const update = (dt) => { t += dt; for (let i = later.length - 1; i >= 0; i--) if (later[i].t <= t) later.splice(i, 1)[0].f(); board.update(dt); };
  const poke = (name, dur) => ({ dur, start: () => board.poke(name) });
  const scenes = {
    still: { dur: 0.2, start: () => {} },
    appear: { dur: 1.7, start: () => board.appear() },
    hover: { dur: 2.4, start: () => { board.hover('prepka'); at(0.9, () => board.hover('remotable')); at(1.7, () => board.hover(null)); } },
    pot: poke('pot', 2.4), door: poke('door1', 2.4), washer: poke('washer', 2.8), yurt: poke('yurt', 2), phones: poke('phones', 2.6), clock: poke('clock', 1.8),
    laptop: poke('laptop', 2), deck: poke('deck', 1.8), tree: poke('tree0', 2.6), mount: poke('mount1', 2), finishbox: poke('finishbox', 2), spool: poke('spool', 2), rules: poke('rules', 1.6),
    double_tree: { dur: 2.6, start: () => { board.poke('tree0'); at(0.45, () => board.poke('tree0')); } },
    double_door: { dur: 2.6, start: () => { board.poke('door1'); at(0.5, () => board.poke('door1')); } },
    finish: { dur: 0.6, start: () => { board.appear(); board.poke('pot'); at(0.3, () => board.finish()); } },
  };
  runPart(stage, { update, scenes, probes: board.probes });
  Object.assign(window.part, { board, ready: true });
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const hit = (e) => { ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); ray.setFromCamera(ptr, stage.camera); return board.hit(ray); };
  canvas.addEventListener('pointermove', (e) => { const h = hit(e); board.hover(h?.island ?? null); canvas.style.cursor = h?.prop ? 'pointer' : 'default'; });
  canvas.addEventListener('pointerdown', (e) => { const h = hit(e); if (h?.prop) board.poke(h.prop); });
})();
