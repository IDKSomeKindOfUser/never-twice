// Проверка общего набора миров: вместо поля плоская заглушка, два пустых мира (синий и жёлтый) из makeWorld.
import * as THREE from 'three';
import { makeStage, runPart, TOP } from './stage.js';
import { cells, islands } from './cells.js';
import { makeHero } from './hero.js';
import { makeWorld } from './world.js';
import feltCol from './assets/prepka-felt.jpg';
import feltNor from './assets/prepka-felt-n.jpg';
import wordBlue from './assets/remotable-word.json';
import wordYellow from './assets/nasluh-word.json';
import shotBlue from './assets/remotable-screen.webp';
import shotYellow from './assets/nasluh-screen.webp';

const stage = makeStage(document.querySelector('canvas')), { scene, phone } = stage, hero = makeHero({ phone });
const tex = (u, s) => { const t = new THREE.TextureLoader().load(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.25, 0.25); if (s) t.colorSpace = THREE.SRGBColorSpace; return t; }, map = tex(feltCol, true), normalMap = tex(feltNor);
const slab = (shape, y, h, color) => { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 48 }).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, map, normalMap, roughness: 1 })); m.position.y = y; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
const rect = (w, d) => { const s = new THREE.Shape(); s.moveTo(-w / 2, -d / 2); s.lineTo(w / 2, -d / 2); s.lineTo(w / 2, d / 2); s.lineTo(-w / 2, d / 2); return s; }, oval = (a, b) => { const s = new THREE.Shape(); s.absellipse(0, 0, a, b, 0, Math.PI * 2); return s; };
slab(rect(30.4, 22.2), TOP, 0.37, '#5f9455').position.z = -2.1;
for (const c of cells) { const m = slab(rect(1.9, 1.9), 0, 0.12, c.island ? islands[c.island].color : '#f1e2c4'); m.position.set(c.pos.x, c.island ? 0.04 : 0, c.pos.z); m.rotation.y = -Math.atan2(c.dir.z, c.dir.x); }
for (const v of Object.values(islands)) slab(oval(v.rx, v.rz), 0, 0.16, v.color).position.set(v.x, 0, v.z);
const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.15, 1.25, 48), new THREE.MeshStandardMaterial({ color: '#efe2cb', roughness: 0.2 })); pot.position.set(-10.3, 0.82, 3.2); pot.castShadow = true; scene.add(pot);
hero.root.scale.setScalar(1.2); scene.add(hero.root);

/** Фигурка встаёт на клетку острова, как в игре перед влётом. */
const home = (id) => { const p = cells[islands[id].cell].pos; if (hero.root.parent !== scene) scene.add(hero.root); hero.root.position.set(p.x, 0.22, p.z); hero.root.quaternion.identity(); hero.root.scale.setScalar(1.2); hero.still(); };

// Общий ввод героя для пустых миров: руки, взгляд, колпак. Выход героя закрывает сам набор.
const introHooks = () => ({ intro: () => [[0.1, () => hero.look(0, 0.12, 0.5)], [0.3, () => hero.arms.show(0.62)], [0.5, () => hero.hat.drop(2.3)], [0.95, () => hero.look(-0.18, -0.3, 0.5)], [1.75, () => hero.look(0.05, 0.02, 0.45)]] });

(async () => {
const blue = await makeWorld({
  stage, phone, hero, island: 'remotable', felt: islands.remotable.color, wallFelt: islands.remotable.color, veil: [0.17, 0.33, 0.86],
  joint: { at: [0, 0.8, 3.95], to: [-0.05, 0.2, 3.7] }, heroPlace: { pos: [0.1, 0, -2.5], s: 1.2 },
  word: wordBlue, wordColor: '#fff3df', stitchColor: '#c5301a', wordPlace: (wide) => wide ? { pos: [1.9, 5.15, -5.4], scale: 0.72 } : { pos: [0.1, 5.2, -4.6], scale: 0.36 },
  shot: shotBlue, hooks: introHooks(),
});
const yellow = await makeWorld({
  stage, phone, hero, island: 'nasluh', felt: islands.nasluh.color, wallFelt: islands.nasluh.color, veil: [0.957, 0.718, 0.23],
  joint: { at: [7.3, 1.2, 4.25], to: [7.15, 0.2, 3.1] }, heroPlace: { pos: [0.1, 0, -2.5], s: 1.2 },
  word: wordYellow, wordColor: '#2a1b10', stitchColor: '#fff0d6', wordPlace: (wide) => wide ? { pos: [1.6, 5.15, -5.4], scale: 0.86 } : { pos: [0.1, 5.2, -4.6], scale: 0.53 },
  shot: shotYellow, hooks: introHooks(),
});

let clock = 0, plan = [], cur = blue;
const run = (dur, ...steps) => ({ dur, start: () => { clock = 0; plan = steps.map((s) => [...s]); } });
const pass = (sec, w) => { for (let i = 0; i < Math.round(sec * 120); i++) w.update(1 / 120); };
const update = (dt) => { while (plan.length && clock >= plan[0][0]) plan.shift()[1](); clock += dt; cur.update(dt); };
const scenes = {
  blueEnter: run(4.6, [0, () => { cur = blue; home('remotable'); blue.enter(); }]),
  blueIn: run(2, [0, () => { cur = blue; home('remotable'); blue.enter(); blue.finish(); }]),
  blueExit: run(2.4, [0, () => { cur = blue; home('remotable'); blue.enter(); blue.finish(); pass(3, blue); blue.exit(); }]),
  // Рано прервали вход, вернулись; поздно прервали вход; вернули посреди выхода и с полпути.
  blueBack: run(16.6,
    [0, () => { cur = blue; home('remotable'); blue.enter(); }],
    [0.9, () => blue.exit()],
    [2.6, () => { home('remotable'); blue.enter(); }],
    [4.1, () => blue.exit()],
    [6.9, () => { home('remotable'); blue.enter(); }],
    [9, () => blue.exit()],
    [9.4, () => blue.enter()],
    [11, () => blue.exit()],
    [12.15, () => blue.enter()],
    [14.5, () => blue.exit()]),
  yellowEnter: run(4.6, [0, () => { cur = yellow; home('nasluh'); yellow.enter(); }]),
  yellowIn: run(2, [0, () => { cur = yellow; home('nasluh'); yellow.enter(); yellow.finish(); }]),
  yellowExit: run(2.4, [0, () => { cur = yellow; home('nasluh'); yellow.enter(); yellow.finish(); pass(3, yellow); yellow.exit(); }]),
};
stage.render = () => cur.render();
runPart(stage, { update, probes: () => cur.probes(), scenes });
addEventListener('resize', () => { stage.size(); blue.resize(); yellow.resize(); });
stage.renderer.domElement.addEventListener('pointerdown', (e) => { const x = e.clientX / innerWidth * 2 - 1; cur.poke(cur.pick(x, 1 - e.clientY / innerHeight * 2), x); });
const nav = document.querySelector('nav'); if (!new URLSearchParams(location.search).has('debug')) { nav.replaceChildren(); for (const [n, f] of [['Синий: войти', () => { cur = blue; home('remotable'); blue.enter(); }], ['Синий: выйти', () => blue.exit()], ['Жёлтый: войти', () => { cur = yellow; home('nasluh'); yellow.enter(); }], ['Жёлтый: выйти', () => yellow.exit()]]) { const b = document.createElement('button'); b.textContent = n; b.onclick = f; nav.append(b); } }
Object.assign(window.part, { blue, yellow, hero, THREE, home, cells, islands }); Object.defineProperty(window.part, 'world', { get: () => cur });
window.part.ready = blue.warm().then(() => yellow.warm());
})();
