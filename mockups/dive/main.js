// Прокрутка ведёт камеру внутрь: мир за миром, один день от бардака до чистого утра.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import catUrl from '../shared/cat.glb';
import modelsUrl from '../shared/models.glb';
import naSluh from '../shared/na-sluh.jpg';
import prepka from '../shared/prepka.jpg';
import remotable from '../shared/remotable.jpg';
import { clamp, portalUniforms, range, TAN, track, V } from './lib.js';
import { mirrors, studio } from './light.js';
import { makeWorlds } from './worlds.js';

const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HOLD = 0.4; // место в мире, где камера стоит и виден текст
const sections = [...document.querySelectorAll('main section')];
const N = sections.length;

async function boot() {
  const canvas = document.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const phone = innerWidth < 760;
  const [gltf, catFile] = await Promise.all([new GLTFLoader().loadAsync(modelsUrl), new GLTFLoader().loadAsync(catUrl), document.fonts.load('800 100px Figtree').catch(() => {})]);
  const models = {};
  for (const o of [...gltf.scene.children, ...catFile.scene.children]) { o.removeFromParent(); o.position.set(0, 0, 0); models[o.name] = o; }
  const env = studio(renderer);
  const worlds = await makeWorlds({ env, models, phone, shots: { prepka, remotable, naSluh } });

  for (const w of worlds) if (w.door) w.scene.userData.hide.push(w.door);
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: phone ? 2 : 4 });
  // Снимок следующего мира сразу с тональной коррекцией, как прямой вывод: тогда цвет на стыке не прыгает.
  target.isXRRenderTarget = true;
  target.texture.colorSpace = THREE.LinearSRGBColorSpace;
  portalUniforms.map.value = target.texture;
  const cams = worlds.map(() => new THREE.PerspectiveCamera(28, 1, 0.05, 200));

  // Последний отрезок пути: камера подходит к окну вплотную, пока оно не закроет весь кадр.
  const paths = [];
  const layout = () => {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 1.75));
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(portalUniforms.res.value);
    target.setSize(portalUniforms.res.value.x, portalUniforms.res.value.y);
    for (const m of mirrors) m.getRenderTarget().setSize(target.width >> 1, target.height >> 1);
    worlds.forEach((world, i) => {
      cams[i].aspect = w / h;
      cams[i].updateProjectionMatrix();
      if (!world.door) { paths[i] = track(world.keys); return; }
      world.pose?.();
      world.scene.updateMatrixWorld(true);
      const d = world.door;
      const g = d.geometry.parameters;
      const s = d.getWorldScale(V());
      const c = d.getWorldPosition(V());
      const n = world.normal ? world.normal.clone().normalize() : V(0, 0, 1).transformDirection(d.matrixWorld);
      const dist = g.radius
        ? (g.radius * Math.min(s.x, s.y) * 0.86) / (TAN * Math.hypot(1, w / h))
        : 0.88 * Math.min((g.width * s.x) / 2 / (TAN * (w / h)), (g.height * s.y) / 2 / TAN);
      const e = c.clone().addScaledVector(n, Math.max(0.09, dist));
      paths[i] = track([...world.keys, [1, e.x, e.y, e.z, c.x, c.y, c.z]]);
    });
  };
  addEventListener('resize', layout);
  layout();

  const pointer = { x: 0, y: 0, on: false };
  const look = { x: 0, y: 0, on: false };
  addEventListener('pointermove', (e) => { pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = (e.clientY / innerHeight) * 2 - 1; pointer.on = e.pointerType === 'mouse'; });
  document.addEventListener('pointerleave', () => { pointer.on = false; });

  const pins = sections.map((s) => s.querySelector('.pin'));
  // Место пути: номер раздела плюс доля. Последний раздел кончается вместе со страницей.
  const goal = () => {
    let i = N - 1;
    while (i > 0 && scrollY < sections[i].offsetTop) i--;
    const s = sections[i];
    return Math.min(i + clamp((scrollY - s.offsetTop) / (s.offsetHeight - (i === N - 1 ? innerHeight : 0))), N - 0.0001);
  };
  let p = goal();
  let last = performance.now();
  let peeking = -1;
  let shown = -1;
  const place = (i, u) => {
    const [x, y, z, ax, ay, az] = paths[i](u);
    const near = 1 - range(u, 0.55, 0.9);
    cams[i].position.set(x + look.x * 0.22 * near, y - look.y * 0.12 * near, z);
    cams[i].lookAt(ax, ay, az);
    cams[i].updateMatrixWorld();
  };
  const ray = new THREE.Raycaster();
  const over = (e) => {
    const i = Math.floor(p);
    if (!worlds[i].tab || p - i < 0.1 || p - i > 0.62) return null;
    ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, cams[i]);
    return ray.intersectObject(worlds[i].tab, true).length ? worlds[i] : null;
  };
  const onPage = (e) => e.target.closest?.('a, button, [popover]');

  // Нажатие на снимок проекта: камера влетает в него, и открывается сам проект.
  let fly = null;
  const zoom = (world) => {
    if (fly) return;
    if (still) { location.href = world.url; return; }
    fly = { world, t: 0, left: false };
    root.classList.add('zoom');
  };
  // Вернулись кнопкой «назад»: страница из кэша, камера снова на месте.
  addEventListener('pageshow', () => { fly = null; dash = null; root.classList.remove('zoom'); });

  // Вещи на последней сцене: ссылки лежат поверх предметов, камера ныряет в выбранный.
  let dash = null;
  const items = worlds[N - 1].items;
  const shelf = document.querySelector('.shelf');
  for (const it of items) {
    it.a = shelf.querySelector(`a[href="${it.hash}"]`);
    const set = (v) => () => { it.hover = v; };
    for (const e of ['pointerenter', 'focus']) it.a.addEventListener(e, set(true));
    for (const e of ['pointerleave', 'blur']) it.a.addEventListener(e, set(false));
  }
  const spot = V();
  const place2d = () => {
    const cam = cams[N - 1];
    for (const it of items) {
      const k = it.g.scale.x;
      spot.copy(it.home).setX(it.g.position.x).project(cam);
      const px = innerHeight / (2 * TAN * cam.position.distanceTo(it.home));
      const [w, h] = [Math.max(it.w * k * px, 44), it.h * k * px];
      it.a.style.cssText = `left:${((spot.x + 1) / 2) * innerWidth}px;top:${((1 - spot.y) / 2) * innerHeight - h}px;width:${w}px;padding-top:${h}px`;
    }
  };

  let hot = null;
  addEventListener('pointermove', (e) => { hot = e.pointerType === 'mouse' && !onPage(e) ? over(e) : null; root.classList.toggle('hot', !!hot); });

  // Дальний переход: не пролистываем миры, а мягко гаснем и появляемся в нужном.
  let jump = false;
  const go = (hash) => {
    const el = document.querySelector(hash);
    if (!el) return;
    root.classList.add('jump');
    setTimeout(() => {
      scrollTo({ top: el.id === 'top' ? 0 : el.getBoundingClientRect().top + scrollY, behavior: 'instant' });
      jump = true;
      dash = null;
      root.classList.remove('jump');
    }, still ? 0 : 200);
  };
  addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (a) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      if (a.hash && a.getAttribute('href').startsWith('#')) {
        e.preventDefault();
        document.querySelector('#projects').hidePopover?.();
        history.pushState(null, '', a.hash);
        const it = a.parentElement === shelf && !still && items.find((x) => x.a === a);
        if (it) { it.hover = false; dash = { it, t: 0, left: false }; } else go(a.hash);
      } else if ('zoom' in a.dataset) {
        const w = worlds.find((x) => x.url === a.getAttribute('href'));
        if (w && w === worlds[Math.floor(p)]) { e.preventDefault(); zoom(w); }
      }
      return;
    }
    if (onPage(e) || fly) return;
    const tab = over(e);
    if (tab) { zoom(tab); return; }
    const i = Math.floor(p);
    worlds[i].poke?.(cams[i], { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1 });
  });
  addEventListener('land', () => { jump = true; }); // для снимков: сразу встать на место
  addEventListener('popstate', () => go(location.hash || '#top'));

  // Жуки: счёт в подписи, кнопка ловит за тебя (это же путь с клавиатуры).
  const game = worlds.find((w) => w.catch);
  const say = document.querySelector('p.game');
  const btn = document.querySelector('#bug');
  let bugsLeft = 1;
  addEventListener('bugs', ({ detail: { left, total } }) => {
    bugsLeft = left;
    say.textContent = left === total ? 'Click a bug.' : left ? `${left} ${left === 1 ? 'bug' : 'bugs'} left.` : 'No bugs left. Ship it.';
    btn.textContent = left ? 'Catch one for me' : 'Release the bugs';
  });
  btn.addEventListener('click', () => (bugsLeft ? game.catch() : game.release()));

  const [qa, qb] = [new THREE.Quaternion(), V()];
  const frame = (ms) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    const time = still ? 1.3 : ms / 1000;
    const g = goal();
    if (still) { p = Math.min(N - 1, Math.floor(g)); if (p > 0) p += HOLD; }
    else {
      p += (g - p) * (1 - Math.exp(-dt * 7));
      if (jump) p = g;
    }
    jump = false;
    look.x += (pointer.x - look.x) * Math.min(1, dt * 6);
    look.y += (pointer.y - look.y) * Math.min(1, dt * 6);
    look.on = pointer.on;
    portalUniforms.time.value = time;

    const i = Math.min(N - 1, Math.floor(p));
    const u = p - i;
    const w = worlds[i];
    const next = i + 1;
    const open = still || !w.door || fly ? 0 : range(u, w.from, w.from + 0.2);
    for (const x of worlds) if (x.door) x.door.visible = false;
    place(i, u);
    w.scene.userData.light(u, look, dt);
    w.tick({ u, time, dt: still ? 0 : dt, pointer: look, camera: cams[i], still });
    if (w.tab) {
      const k = w.tab.scale.x + ((hot === w && !fly ? 1.05 : 1) - w.tab.scale.x) * Math.min(1, dt * 12);
      w.tab.scale.setScalar(k);
    }
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / 1.15);
      const t = fly.t < 0.5 ? 4 * fly.t ** 3 : 1 - (-2 * fly.t + 2) ** 3 / 2;
      const { tab } = fly.world;
      const { w: tw, h: th } = tab.userData;
      const cam = cams[i];
      tab.updateWorldMatrix(true, false);
      const dist = 0.97 * Math.min(th / 2 / TAN, tw / 2 / (TAN * cam.aspect));
      cam.position.lerp(tab.localToWorld(qb.set(0, 0, 0.047 + dist)), t);
      cam.quaternion.slerp(tab.getWorldQuaternion(qa), t);
      cam.updateMatrixWorld();
      if (fly.t === 1 && !fly.left) { fly.left = true; location.href = fly.world.url; }
    }
    if (dash) {
      dash.t = Math.min(1, dash.t + dt / 0.8);
      const t = dash.t ** 3;
      const cam = cams[i];
      const { g: obj, h } = dash.it;
      qb.copy(obj.position).setY(obj.position.y + h * 0.5);
      qa.copy(cam.quaternion);
      cam.position.lerp(spot.copy(qb).add(V(0, 0.25, 1.1)), t);
      cam.lookAt(qb); cam.quaternion.slerp(qa, 1 - t);
      cam.updateMatrixWorld();
      if (dash.t > 0.7 && !dash.left) { dash.left = true; go(dash.it.hash); }
    }
    if (open > 0) {
      const v = u - 1;
      if (peeking !== next) { peeking = next; worlds[next].enter?.(); }
      place(next, v);
      worlds[next].scene.userData.light(v, { x: 0, y: 0, on: false }, dt);
      worlds[next].tick({ u: v, time, dt, pointer: { x: 0, y: 0, on: false }, camera: cams[next], still });
      renderer.setRenderTarget(target);
      renderer.render(worlds[next].scene, cams[next]);
      renderer.setRenderTarget(null);
      w.door.visible = true;
      w.door.material.uniforms.open.value = open;
    } else peeking = -1;
    renderer.render(w.scene, cams[i]);

    // Цвет текста меняется, когда новый мир уже занял верх экрана.
    const seen = open > 0 && !still && u > (w.swap ?? 0.9) ? next : i;
    if (shown !== seen) {
      shown = seen;
      root.style.setProperty('--fg', worlds[seen].tone);
      root.style.setProperty('--bg', worlds[seen].bg);
    }
    pins.forEach((el, k) => {
      const a = k !== i ? 0 : still ? 1 : (k === 0 ? 1 : range(u, 0.16, 0.26)) * (k === N - 1 ? 1 : 1 - range(u, k === 0 ? 0.16 : 0.52, k === 0 ? 0.26 : 0.6));
      el.style.opacity = a;
      el.style.visibility = a < 0.02 ? 'hidden' : 'visible';
    });
    const end = pins[N - 1].style;
    shelf.style.opacity = dash ? 0 : end.opacity;
    shelf.style.visibility = end.visibility;
    if (i === N - 1 && !dash) place2d();
  };
  if (still) worlds[0].settle();
  root.classList.add('ready');
  requestAnimationFrame(frame);
}

boot().catch((e) => { console.error(e); root.classList.add('no-3d'); });
