// Проверка мира «Night»: вместо поля плоская заглушка с островом и клетками.
import * as THREE from 'three';
import { makeStage, runPart, TOP } from './stage.js';
import { cells, islands } from './cells.js';
import { makeHero } from './hero.js';
import { makeNight } from './night.js';
import feltCol from './assets/prepka-felt.jpg';
import feltNor from './assets/prepka-felt-n.jpg';

const stage = makeStage(document.querySelector('canvas')), { scene, phone } = stage, hero = makeHero({ phone }), home = cells[islands.night.cell];
const tex = (u, s) => { const t = new THREE.TextureLoader().load(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.25, 0.25); if (s) t.colorSpace = THREE.SRGBColorSpace; return t; }, map = tex(feltCol, true), normalMap = tex(feltNor);
const slab = (shape, y, h, color) => { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 48 }).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, map, normalMap, roughness: 1 })); m.position.y = y; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
const rect = (w, d) => { const s = new THREE.Shape(); s.moveTo(-w / 2, -d / 2); s.lineTo(w / 2, -d / 2); s.lineTo(w / 2, d / 2); s.lineTo(-w / 2, d / 2); return s; }, oval = (a, b) => { const s = new THREE.Shape(); s.absellipse(0, 0, a, b, 0, Math.PI * 2); return s; };
slab(rect(30.4, 22.2), TOP, 0.37, '#5f9455').position.z = -2.1;
for (const c of cells) { const m = slab(rect(1.9, 1.9), 0, 0.12, c.island ? islands[c.island].color : '#f1e2c4'); m.position.set(c.pos.x, c.island ? 0.04 : 0, c.pos.z); m.rotation.y = -Math.atan2(c.dir.z, c.dir.x); }
for (const v of Object.values(islands)) slab(oval(v.rx, v.rz), 0, 0.16, v.color).position.set(v.x, 0, v.z);
const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.15, 1.25, 48), new THREE.MeshStandardMaterial({ color: '#efe2cb', roughness: 0.2 })); pot.position.set(-10.3, 0.82, 3.2); pot.castShadow = true; scene.add(pot);
hero.root.scale.setScalar(1.2); hero.root.position.set(home.pos.x, 0.22, home.pos.z); scene.add(hero.root);

(async () => {
  const w = await makeNight({ stage, phone, hero }); stage.render = () => w.render();
  const catches = []; w.oncatch = (n) => { catches.push(n); };
  let clock = 0, plan = []; const run = (dur, ...steps) => ({ dur, start: () => { clock = 0; plan = steps.map((s) => [...s]); } });
  const inside = () => { w.enter(); w.finish(); }, pass = (sec) => { for (let i = 0; i < Math.round(sec * 120); i++) w.update(1 / 120); };
  const update = (dt) => { while (plan.length && clock >= plan[0][0]) plan.shift()[1](); clock += dt; w.update(dt); };
  const scenes = {
    enter: run(4.6, [0, () => w.enter()]),
    idle: run(12, [0, () => { inside(); pass(3); }]),
    exit: run(2.4, [0, () => { inside(); pass(3); w.exit(); }]),
    again: run(3.4, [0, () => { inside(); w.exit(); w.finish(); w.enter(); }]),
    cutEarly: run(2.6, [0, () => w.enter()], [0.9, () => w.exit()]),
    poke: run(12.5, [0, () => { inside(); pass(3.4); }],
      [0.4, () => w.poke('bug0')], [1.5, () => w.poke('bug1')], [2.7, () => w.poke('bug2')],
      [6.2, () => w.poke('jar')], [7.3, () => w.poke('laptop', 1)], [8.5, () => w.poke('lamp', -1)], [9.6, () => w.poke('hero')]),
  };
  runPart(stage, { update, probes: () => w.probes(), scenes }); window.part.catches = catches;
  const onResize = () => { stage.size(); w.resize(); }; addEventListener('resize', onResize);
  const pointAt = (e) => w.point(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  stage.renderer.domElement.addEventListener('pointermove', pointAt);
  stage.renderer.domElement.addEventListener('pointerdown', (e) => { const x = e.clientX / innerWidth * 2 - 1, y = 1 - e.clientY / innerHeight * 2; w.point(x, y); w.poke(w.pick(x, y), x); });
  stage.renderer.domElement.addEventListener('touchstart', (e) => { const t = e.touches[0]; if (t) w.point(t.clientX / innerWidth * 2 - 1, 1 - t.clientY / innerHeight * 2); }, { passive: true });
  stage.renderer.domElement.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) w.point(t.clientX / innerWidth * 2 - 1, 1 - t.clientY / innerHeight * 2); }, { passive: true });
  const nav = document.querySelector('nav'); if (!new URLSearchParams(location.search).has('debug')) { nav.replaceChildren(); for (const [n, f] of [['Войти', () => w.enter()], ['Выйти', () => w.exit()]]) { const b = document.createElement('button'); b.textContent = n; b.onclick = f; nav.append(b); } }
  window.part.world = w; window.part.hero = hero; window.part.THREE = THREE; window.part.ready = w.warm();
})();
