// Проба кубиков: четыре броска на столе. ?debug останавливает время, кадры двигает film.mjs.
import * as THREE from 'three';
import { makeStage, runPart } from './stage.js';
import { makeDice } from './dice.js';

const stage = makeStage(document.querySelector('canvas')), px = stage.phone;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q = (x, y, z, w) => new THREE.Quaternion(x, y, z, w).normalize();

// Базовые планы бросков: рука отпускает кубики справа-сверху, скорость вправо-назад-вниз.
// Кубики в руке не пересекаются (потому второй чуть дальше по x). Если базовый бросок лёг неудачно,
// подготовка сама подберёт небольшой вариант скоростей и вращения.
const plans = {
  throw: {
    pos: [V(15, 7, 13), V(17.4, 8.1, 12.0)],
    quat: [Q(0.391, 0.279, -0.355, 0.802), Q(0.763, 0.53, 0.371, -0.014)],
    vel: [V(9.26, -1.09, -8.59), V(11.3, -1.97, -10.34)],
    spin: [V(-19.7, -2.3, -11.7), V(-0.9, -7.1, 11.4)],
  },
  again: {
    pos: [V(14.8, 7.2, 13.1), V(16.9, 8.1, 12.1)],
    quat: [Q(-0.615, -0.432, -0.256, 0.607), Q(-0.553, -0.362, -0.172, -0.73)],
    vel: [V(8.1, -0.96, -8.7), V(10.93, -1.27, -8.64)],
    spin: [V(-22.7, -2.7, 10.5), V(2.2, -8, -21.5)],
  },
};

async function main() {
  const dice = await makeDice({ phone: px, seed: 1 });
  stage.scene.add(dice.root);
  dice.rest([3, 5]);
  await dice.load(); // физика догружается до того, как страница объявит себя готовой

  const scenes = {};
  const roll = (name, values, planName) => {
    const s = { dur: 2, got: null, acc: null, start() {
      const acc = dice.prepare(values, plans[planName]);
      // Кубики выпущены из той же позы, с которой начата запись.
      dice.hold(0, acc.pos[0], acc.quat[0]); dice.hold(1, acc.pos[1], acc.quat[1]);
      s.acc = acc; s.got = null; s.dur = acc.dur + 0.35;
      dice.release().then((v) => { s.got = v; });
    } };
    scenes[name] = s;
  };
  roll('throw', [4, 3], 'throw');
  roll('throw66', [6, 6], 'throw');
  roll('throw11', [1, 1], 'throw');
  roll('again', [2, 5], 'again');

  runPart(stage, {
    update: (dt) => dice.update(dt),
    probes: () => dice.probes(),
    scenes,
  });
  // Камера ближе к правому краю поля, где кубики ложатся на стол.
  stage.look([8, 20, 34], [19.5, 0.6, 5.5], 36);
  // check-dice берёт новые экземпляры через part.makeDice и сразу бросает, поэтому отдаём их уже с физикой.
  const makeLoaded = async (opts) => { const d = await makeDice(opts); await d.load(); return d; };
  Object.assign(window.part, { dice, plans, makeDice: makeLoaded, THREE });
}
main();
