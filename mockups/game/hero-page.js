// Проверка фигурки отдельно от поля и мира проекта.
import { makeStage, runPart, TOP } from './stage.js';
import { makeHero } from './hero.js';
const stage = makeStage(document.querySelector('canvas')), h = makeHero({ phone: stage.phone }); h.root.position.set(0, TOP, 6); h.root.scale.setScalar(6); stage.scene.add(h.root);
const small = makeHero({ phone: stage.phone }); small.root.scale.setScalar(1.2); small.root.position.set(-10, TOP, 8); stage.scene.add(small.root);
let t = 0, on = false;
runPart(stage, { update: (dt) => { t += dt; if (on) { h.squash(t < 0.8 ? 0.22 * Math.sin(t / 0.8 * Math.PI) : 0); if (t > 0.9 && t < 0.92) h.look(0.5, 0.2); if (t > 2) h.look(0, 0); } h.update(dt); small.update(dt); }, probes: () => h.probes(), scenes: { all: { dur: 3.4, start: () => { t = 0; on = true; h.arms.show(0.7); h.hat.drop(); } } } });
window.part.ready = h.ready;
