// Русские войлочные слова миров: контуры Dela из assets/ru-words.json в той же сборке,
// что общее word() и лёгкое lword() из Bishkek: те же материал, фаска, строчка и рамка.
import * as THREE from 'three';
import { group, mesh, sew } from '../islands/common.js';
import WORDS from './assets/ru-words.json';

const V2 = (x, y) => new THREE.Vector2(x, y);
const area = (r) => THREE.ShapeUtils.area(r);
const inside = (p, r) => {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
};

/** Контуры русского слова по английскому названию: Stack, Night, Bishkek, Chore, Finish, Na sluh, You. */
export const ruWord = (name) => {
  const w = WORDS[name]; if (!w) throw new Error('нет русского слова: ' + name);
  return w;
};

function build(p, name, m, x, y, z, width, maxHeight, thread, bevelSegments, stitch) {
  const data = ruWord(name), g = group(p, x, y, z); g.name = 'ru-title';
  const pts = data.letters.flatMap((L) => [...L.solid, ...L.holes]);
  const ys = pts.flat().map((a) => a[1]), h = Math.max(...ys) - Math.min(...ys), mid = Math.min(...ys) + h / 2;
  const k = Math.min(width / data.width, maxHeight / h), depth = thread ? 0.14 : 0.017, bevel = thread ? 0.025 : 0.003;
  for (const L of data.letters) {
    if (!L.solid.length) continue; // пробел: только сдвиг
    const at = (q) => V2((L.x - data.width / 2 + q[0]) * k, (q[1] - mid) * k);
    const solids = L.solid.map((r) => r.map(at)), holes = L.holes.map((r) => r.map(at)), sa = solids.map(area);
    const shapes = solids.map((r) => new THREE.Shape(r));
    for (const r of holes) { // дырка крепится к своему контуру, а не всегда к первому
      let to = -1;
      for (let i = 0; i < solids.length; i++) if (inside(r[0], solids[i]) && (to < 0 || Math.abs(sa[i]) < Math.abs(sa[to]))) to = i;
      if (to < 0) to = sa.reduce((b, a, i) => (Math.abs(a) > Math.abs(sa[b]) ? i : b), 0);
      shapes[to].holes.push(new THREE.Path(r));
    }
    if (thread) {
      const rings = [...solids, ...holes];
      const big = rings.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a));
      const sign = area(big) > 0 ? 1 : -1;
      for (const r of rings) sew(g, thread, r.map((a) => [a.x, a.y, depth + bevel]), stitch[0], stitch[1], true, sign * stitch[2]);
    }
    mesh(g, new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments }), m);
  }
  return g;
}

/** Русское слово как общее felt/word(): фаска в 3 сегмента, строчка 0.016 с шагом 0.19. */
export const ruFelt = (p, name, m, x, y, z, width, maxHeight, thread) =>
  build(p, name, m, x, y, z, width, maxHeight, thread, 3, [0.016, 0.19, 0.09]);

/** Русское слово как lword() из Bishkek: фаска в 1 сегмент, строчка 0.015 с шагом 0.235. */
export const ruLword = (p, name, m, x, y, z, width, maxHeight, thread) =>
  build(p, name, m, x, y, z, width, maxHeight, thread, 1, [0.015, 0.235, 0.085]);
