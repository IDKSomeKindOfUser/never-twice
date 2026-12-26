// Проверка мира Bishkek: вместо поля плоская заглушка с островом и клетками.
import * as THREE from 'three';
import { makeStage, runPart, TOP } from './stage.js';
import { cells, islands } from './cells.js';
import { makeHero } from './hero.js';
import { makeBishkek } from './bishkek.js';
import feltCol from './assets/prepka-felt.jpg';
import feltNor from './assets/prepka-felt-n.jpg';

const stage = makeStage(document.querySelector('canvas')), { scene, phone } = stage, hero = makeHero({ phone });
const tex = (u, s) => { const t = new THREE.TextureLoader().load(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.25, 0.25); if (s) t.colorSpace = THREE.SRGBColorSpace; return t; }, map = tex(feltCol, true), normalMap = tex(feltNor);
const slab = (shape, y, h, color, x = 0, z = 0) => { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 48 }).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, map, normalMap, roughness: 1 })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
const rect = (w, d) => { const s = new THREE.Shape(); s.moveTo(-w / 2, -d / 2); s.lineTo(w / 2, -d / 2); s.lineTo(w / 2, d / 2); s.lineTo(-w / 2, d / 2); return s; }, oval = (a, b) => { const s = new THREE.Shape(); s.absellipse(0, 0, a, b, 0, Math.PI * 2); return s; };
slab(rect(30.4, 22.2), TOP, 0.37, '#5f9455').position.z = -2.1;
for (const c of cells) { const m = slab(rect(1.9, 1.9), 0, 0.12, c.island ? islands[c.island].color : '#f1e2c4'); m.position.set(c.pos.x, c.island ? 0.04 : 0, c.pos.z); m.rotation.y = -Math.atan2(c.dir.z, c.dir.x); }
for (const v of Object.values(islands)) slab(oval(v.rx, v.rz), 0, 0.16, v.color, v.x, v.z);
const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.15, 1.25, 48), new THREE.MeshStandardMaterial({ color: '#efe2cb', roughness: 0.2 })); pot.position.set(-10.3, 0.82, 3.2); pot.castShadow = true; scene.add(pot);
hero.root.scale.setScalar(1.2); scene.add(hero.root);

/** Фигурка встаёт на клетку острова, как в игре перед влётом. */
const home = (id = 'bishkek') => { const p = cells[islands[id].cell].pos; if (hero.root.parent !== scene) scene.add(hero.root); hero.root.position.set(p.x, 0.22, p.z); hero.root.quaternion.identity(); hero.root.scale.setScalar(1.2); hero.still(); };

(async () => {
const w = await makeBishkek({ stage, phone, hero });
stage.render = () => w.render();

let clock = 0, plan = [];
const run = (dur, ...steps) => ({ dur, start: () => { clock = 0; plan = steps.map((s) => [...s]); } });
const pass = (sec) => { for (let i = 0; i < Math.round(sec * 120); i++) w.update(1 / 120); };
const update = (dt) => { while (plan.length && clock >= plan[0][0]) plan.shift()[1](); clock += dt; w.update(dt); };
const inside = () => { home(); w.enter(); w.finish(); pass(1.4); };
const scenes = {
  enter: run(4.6, [0, () => { home(); w.enter(); }]),
  idle: run(12, [0, () => { home(); w.enter(); w.finish(); pass(2.0); }]),
  exit: run(2.6, [0, () => { home(); w.enter(); w.finish(); pass(3); w.exit(); }]),
  again: run(16.6,
    [0, () => { home(); w.enter(); }],
    [0.9, () => w.exit()],
    [2.6, () => { home(); w.enter(); }],
    [4.1, () => w.exit()],
    [6.9, () => { home(); w.enter(); }],
    [9, () => w.exit()],
    [9.4, () => w.enter()],
    [11, () => w.exit()],
    [12.15, () => w.enter()],
    [14.5, () => w.exit()]),
  // Рано прервали вход, вернулись и вышли уже изнутри; затем вернулись посреди выхода.
  cutEarly: run(8.8,
    [0, () => { home(); w.enter(); }],
    [0.7, () => w.exit()],
    [1.45, () => { home(); w.enter(); }],
    [3.65, () => w.exit()],
    [4.45, () => { home(); w.enter(); }],
    [5.3, () => w.exit()],
    [6.0, () => { home(); w.enter(); }],
    [7.6, () => w.exit()]),
};
// Нажатия: по сцене на цель, второй щелчок проверяет, что движения складываются.
for (const [id, name] of [['Clock', 'clock'], ['Yurt', 'yurt'], ['Mountain0', 'mountain0'], ['Mountain1', 'mountain1'], ['Mountain2', 'mountain2'], ['Cloud', 'cloud'], ['Hero', 'hero']]) {
  scenes['poke' + id] = run(3.8, [0, inside], [0.45, () => w.poke(name, 0.4)], [0.78, () => w.poke(name, -0.35)]);
}
runPart(stage, { update, probes: () => w.probes(), scenes });
addEventListener('resize', () => { stage.size(); w.resize(); });
stage.renderer.domElement.addEventListener('pointerdown', (e) => { const x = e.clientX / innerWidth * 2 - 1; w.poke(w.pick(x, 1 - e.clientY / innerHeight * 2), x); });
const nav = document.querySelector('nav'); if (!new URLSearchParams(location.search).has('debug')) { nav.replaceChildren(); for (const [n, f] of [['Войти', () => { home(); w.enter(); }], ['Выйти', () => w.exit()]]) { const b = document.createElement('button'); b.textContent = n; b.onclick = f; nav.append(b); } }
Object.assign(window.part, { world: w, hero, THREE, home, cells, islands });
window.part.ready = w.warm();
})();
