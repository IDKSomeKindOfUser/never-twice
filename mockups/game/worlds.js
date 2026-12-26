// Миры игры. Каждый скачивается и собирается отдельно, кусками между кадрами: игра в это время идёт дальше.
import * as THREE from 'three';
import { breath, pace } from './breath.js';

const MAKE = {
  prepka: async () => (await import('./prepka.js')).makePrepka, remotable: async () => (await import('./remotable.js')).makeRemotable,
  nasluh: async () => (await import('./nasluh.js')).makeNasluh, stack: async () => (await import('./stack.js')).makeStack,
  night: async () => (await import('./night.js')).makeNight, bishkek: async () => (await import('./bishkek.js')).makeBishkek,
  chore: async () => (await import('./kitchen.js')).makeKitchen, finish: async () => (await import('./post.js')).makePost,
};
export const NAMES = Object.keys(MAKE);

const ASIS = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
/** Умеет ли браузер разжимать картинку в стороне от игры и сразу переворачивать: старые Safari молча отдают её неперевёрнутой. */
const flips = (async () => {
  try {
    const b = await createImageBitmap(new ImageData(new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255]), 1, 2), { ...ASIS, imageOrientation: 'flipY' }), c = document.createElement('canvas'); c.width = 1; c.height = 2;
    const g = c.getContext('2d'); g.drawImage(b, 0, 0); return g.getImageData(0, 0, 1, 1).data[2] === 255;
  } catch { return false; }
})();
/** Разжимает картинку текстуры вне главного потока. Возвращает функцию, которая после отправки в видеокарту вернёт исходную. */
async function unpack(t) {
  const img = t.image; if (!(img instanceof HTMLImageElement) || !await flips) return null;
  try { const b = await createImageBitmap(img, { ...ASIS, imageOrientation: t.flipY ? 'flipY' : 'from-image' }); t.source.data = b; return () => { t.source.data = img; b.close(); }; } catch { return null; }
}
const paints = (o) => [o.material, o.customDepthMaterial].flat().filter(Boolean), solid = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite;
const HEAT = 31; // слой, который видит только прогрев
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const slow = new Set(); // чего игрок уже один раз не дождался
/** Ждёт не дольше 30 с, а если это уже подводило, то 3 с: зависшая загрузка не должна останавливать игру. Сама работа продолжается, поздний результат пригодится. */
export const within = (p, what, asked = true) => { let timer; return Promise.race([p, new Promise((_, no) => { timer = setTimeout(() => { if (asked) slow.add(what); no(new Error(`не дождались: ${what}`)); }, asked && slow.has(what) ? 3000 : 30000); })]).finally(() => clearTimeout(timer)); };
/** Ждёт, пока драйвер соберёт шейдеры в стороне. Если открыто несколько вкладок с 3D, Chrome порой никогда не говорит «готово»: после 3 с ожидания одного шейдера остальные не ждём. */
export async function compiled(programs) {
  for (const p of programs) for (const from = performance.now(); p && !p.isReady(); await pause(8)) if (performance.now() - from > 3000) return;
}

export function makeWorlds({ stage, hero, free = () => true, moving = () => false, made = () => {} }) {
  const { renderer, camera, scene, phone } = stage, done = {}, jobs = {}, replace = {}; let first = null, gate = null, wake = () => {}, turns = 0; // мир, которого ждёт игрок: остальные уступают ему очередь и ждут у ворот
  addEventListener('resize', () => { turns++; });
  // Мир, который никто пока не ждёт, молчит, пока на экране крупное движение: куски подготовки сбивали кадры.
  const turn = async (id) => { while (first ? first !== id : moving()) await (first ? gate : pause(60)); await breath(); };
  const tiny = (f) => { const v = renderer.getViewport(new THREE.Vector4()), s = renderer.getScissor(new THREE.Vector4()), on = renderer.getScissorTest(); renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); try { return f(); } finally { renderer.setViewport(v); renderer.setScissor(s); renderer.setScissorTest(on); } };

  /** Готовит видеокарту: картинки по одной, шейдеры, потом геометрия небольшими порциями в один пиксель экрана. */
  async function heat(id, sc, all, extra = []) {
    const seen = new Set();
    for (const o of all) for (const m of paints(o)) for (const t of [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u) => u?.value)]) {
      if (!t?.isTexture || t.isRenderTargetTexture || seen.has(t)) continue; seen.add(t); await turn(id); const back = await unpack(t); await turn(id); renderer.initTexture(t); back?.();
    }
    const used = new Set(), one = (o, into) => { for (const m of renderer.compile({ traverse: (f) => f(o), traverseVisible() {} }, camera, into)) used.add(renderer.properties.get(m).currentProgram); };
    for (const o of all) { await turn(id); one(o, sc); } hero.root.traverse((o) => { if (solid(o)) one(o, sc); }); for (const o of extra) one(o, scene);
    await compiled(used); // главный поток в это время свободен
    for (const p of used) if (p) { await turn(id); p.getUniforms(); p.getAttributes(); }
    const lights = []; sc.traverse((o) => { if (o.isLight) lights.push(o); });
    for (let i = 0; i < all.length;) {
      const part = []; let size = 0; while (i < all.length && part.length < 16 && (!part.length || size + all[i].geometry.attributes.position.count < 30000)) { size += all[i].geometry.attributes.position.count; part.push(all[i++]); }
      await turn(id); const was = [], mask = camera.layers.mask; sc.traverse((o) => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); for (const o of [...part, ...lights]) o.layers.enable(HEAT); camera.layers.set(HEAT);
      try { tiny(() => renderer.render(sc, camera)); } finally { camera.layers.mask = mask; for (const o of [...part, ...lights]) o.layers.disable(HEAT); for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; } }
    }
  }
  async function build(id) {
    const make = await MAKE[id](); await turn(id); const sized = turns, old = new Set(scene.children), w = await make({ stage, phone, hero }); await w.ready;
    const all = []; w.scene.traverse((o) => { if (solid(o)) all.push(o); }); await heat(id, w.scene, all, scene.children.filter((o) => !old.has(o) && solid(o)));
    do { while (!free()) await pause(100); await turn(id); } while (!free()); // фигурка занята в другом мире; пока ждали очередь, игрок мог войти
    const back = hero.keep(), view = new THREE.PerspectiveCamera().copy(camera, false); try { await w.warm(); } finally { back(); camera.copy(view, false); camera.updateMatrixWorld(); }
    if (sized !== turns) w.resize(); // экран поворачивали, пока мир собирался, даже если вернули обратно
    made(id, w); done[id] = w; return w;
  }
  let wanted = [], guessing = false;
  const start = (id) => (jobs[id] ??= build(id).catch((e) => { delete jobs[id]; throw e; }));
  /** Собирает мир заново, пока старый ещё в строю: новый встанет в done, когда будет готов. */
  async function rebuild(id) {
    if (replace[id]) return replace[id];
    if (!done[id]) return start(id);
    const p = build(id).then((w) => { delete replace[id]; return w; }, (e) => { delete replace[id]; throw e; });
    replace[id] = p; jobs[id] = p; return p;
  }
  return {
    done, has: (id) => id in MAKE, rebuild,
    /** Мир нужен сейчас: остальные ждут, пока он не соберётся. */
    async need(id, waits = true) {
      if (replace[id]) return await (waits ? within(replace[id], id) : replace[id]);
      if (done[id]) return done[id]; wake(); const mine = gate = new Promise((r) => { wake = r; }); first = id;
      try { return await (waits ? within(start(id), id) : start(id)); } finally { if (gate === mine) { first = null; wake(); } }
    },
    /** Собирает вероятные миры по одному, пока игроку ничего не нужно. Новый прогноз отменяет ещё не начатое из старого. */
    async guess(ids) { wanted = ids.slice(); if (guessing) return; guessing = true; for (let id; (id = wanted.shift());) if (!done[id] && !replace[id]) await within(start(id), id, false).catch(() => {}); guessing = false; },
    /** Главный поток занят подготовкой прямо сейчас. */
    get busy() { return Object.keys(replace).length > 0 || Object.keys(jobs).some((id) => !done[id]); }, pace,
  };
}
