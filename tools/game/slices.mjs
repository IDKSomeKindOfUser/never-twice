// Куски подготовки мира: node tools/game/slices.mjs <мир> [--cpu 1] [--size 1440x900] [--print файл.json] [--same файл.json] [--top 12]
// Показывает самые длинные отрезки между breath() (в них браузер не рисует) и отпечаток сцены:
// --print сохраняет отпечаток, --same сверяет с сохранённым. Часы на странице стоят: небо в «Бишкеке» зависит от времени суток. Старые синхронные миры тоже понимает.
import { build } from 'esbuild'; import fs from 'fs'; import path from 'path'; import { chromium } from 'playwright-core';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const id = process.argv[2], [w, h] = arg('size', '1440x900').split('x').map(Number), cpu = +arg('cpu', 1), top = +arg('top', 12), root = process.cwd().replace(/\\/g, '/');
const MAKE = { prepka: ['prepka', 'makePrepka'], remotable: ['remotable', 'makeRemotable'], nasluh: ['nasluh', 'makeNasluh'], stack: ['stack', 'makeStack'], night: ['night', 'makeNight'], bishkek: ['bishkek', 'makeBishkek'], chore: ['kitchen', 'makeKitchen'], finish: ['post', 'makePost'] };
if (!MAKE[id]) { console.error('миры: ' + Object.keys(MAKE).join(', ')); process.exit(2); }
const [file, make] = MAKE[id];
const entry = `
import * as THREE from 'three'; import { makeStage } from '${root}/mockups/game/stage.js'; import { makeHero } from '${root}/mockups/game/hero.js'; import { ${make} as make } from '${root}/mockups/game/${file}.js'; import { cells, islands } from '${root}/mockups/game/cells.js';
(async () => {
  const stage = makeStage(document.querySelector('canvas')), { scene, phone } = stage, hero = makeHero({ phone }), home = cells[islands['${id}'].cell]; hero.root.scale.setScalar(1.2); hero.root.position.set(home.x ?? 0, 0, home.z ?? 0); scene.add(hero.root); await hero.ready;
  const L = window.LOG = [], bound = (n) => { const t = performance.now(); L.push([t - window.LAST, n]); }; window.MARK = bound; await new Promise((r) => setTimeout(r, 300));
  window.LAST = performance.now(); const p = make({ stage, phone, hero }); if (!(p instanceof Promise)) bound('== всё создание одним куском'); const world = await p; if (p instanceof Promise) bound('== конец создания');
  await world.ready; world.scene.updateMatrixWorld(true);
  const enc = new TextEncoder(), hash = (a) => { const b = typeof a === 'string' ? enc.encode(a) : new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let x = 2166136261; for (let i = 0; i < b.length; i++) x = Math.imul(x ^ b[i], 16777619); return (x >>> 0).toString(36); };
  const img = (t) => { const i = t.image; if (!i) return 'нет'; if (i.getContext) return i.width + 'x' + i.height + ':' + hash(i.toDataURL()); if (i.data?.buffer) return i.width + 'x' + i.height + ':' + hash(i.data); return (i.width ?? '?') + 'x' + (i.height ?? '?'); };
  const num = (v) => (typeof v === 'number' ? +v.toFixed(5) : v), texs = new Map(), mat = (m) => { const o = { type: m.type }; for (const k of Object.keys(m).sort()) { const v = m[k]; if (['uuid', 'id', 'version', '_listeners', 'userData', 'name'].includes(k) || typeof v === 'function') continue; if (v?.isTexture) { if (!texs.has(v)) texs.set(v, [img(v), v.wrapS, v.wrapT, v.repeat.toArray(), v.offset.toArray(), v.colorSpace, v.anisotropy, v.flipY].join('|')); o[k] = texs.get(v); } else if (v?.isColor) o[k] = v.toArray().map(num); else if (v?.toArray) o[k] = v.toArray().map(num); else if (v === null || typeof v !== 'object') o[k] = num(v); } return hash(JSON.stringify(o)); };
  const out = []; let n = 0; (function walk(o, at) {
    if (o === hero.root) return; const e = [at + '/' + o.type + (o.name ? ':' + o.name : ''), o.visible, o.castShadow, o.receiveShadow, o.renderOrder, o.matrixWorld.elements.map((x) => +x.toFixed(3) + 0).join()];
    if (o.geometry) { const g = o.geometry; e.push(Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].count + hash(g.attributes[k].array)).join() + (g.index ? '#' + hash(g.index.array) : '') + JSON.stringify(g.drawRange)); } if (o.instanceMatrix) e.push(o.count + hash(o.instanceMatrix.array)); if (o.material) e.push([].concat(o.material).map(mat).join()); if (o.isLight) e.push(o.color.getHexString() + o.intensity);
    out.push(e.map(String)); n++; o.children.forEach((c, i) => walk(c, at + '/' + i));
  })(world.scene, '');
  await new Promise((r) => setTimeout(r, 300)); window.LAST = performance.now(); const wp = world.warm(); await wp; bound('== warm целиком');
  window.RESULT = { log: L, print: out };
})().catch((e) => { window.RESULT = { error: e.stack }; });`;
const dir = path.join('.work', 'slices-' + id + '-' + process.pid); fs.mkdirSync(dir, { recursive: true });
try {
  await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, outfile: `${dir}/p.js`, bundle: true, format: 'iife', loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.webp': 'dataurl', '.glb': 'binary', '.bin': 'binary', '.woff2': 'dataurl', '.mp3': 'binary' }, logLevel: 'warning',
    plugins: [{ name: 'breath', setup(b) { b.onLoad({ filter: /[\\/]breath\.js$/ }, () => ({ contents: `export const pace = { budget: 0 }; export const breath = () => { const w = (new Error().stack.split('\\n')[2] || '').match(/p\\.js:(\\d+)/); window.MARK?.(w ? +w[1] : 0); return new Promise((r) => setTimeout(() => { window.LAST = performance.now(); r(); }, 0)); };`, loader: 'js' })); } }] });
  fs.writeFileSync(`${dir}/p.html`, '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%}canvas{display:block;width:100%;height:100%}</style><canvas></canvas><script>{ const D = Date, at = 1766750400000; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } }; }</script><script src="p.js"></script>');
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] }), phone = w < 760, c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone }), p = await c.newPage(); p.on('pageerror', (e) => console.log('ОШИБКА', e.message));
  if (cpu > 1) await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await p.goto('file:///' + path.resolve(dir, 'p.html').replace(/\\/g, '/')); await p.waitForFunction(() => window.RESULT, null, { timeout: 180000 }); const R = await p.evaluate(() => window.RESULT); await b.close();
  if (R.error) { console.log(R.error); process.exitCode = 1; } else {
    const src = fs.readFileSync(`${dir}/p.js`, 'utf8').split('\n'), warm = R.log.at(-1)[0], cut = R.log.slice(0, -1), sum = cut.reduce((s, x) => s + x[0], 0);
    console.log(`${id}: создание ${sum.toFixed(0)} мс, кусков ${cut.length}, самый длинный ${Math.max(...cut.map((x) => x[0])).toFixed(1)} мс, warm ${warm.toFixed(0)} мс, вещей ${R.print.length}`);
    for (const [t, l] of [...cut].sort((a, b) => b[0] - a[0]).slice(0, top)) console.log(t.toFixed(1).padStart(7), 'до', typeof l === 'number' ? src.slice(Math.max(0, l - 3), l - 1).map((x) => x.trim().slice(0, 70)).join(' ⏎ ') : l);
    if (arg('print')) { fs.mkdirSync(path.dirname(arg('print')), { recursive: true }); fs.writeFileSync(arg('print'), JSON.stringify(R.print)); }
    if (arg('same')) { const was = JSON.parse(fs.readFileSync(arg('same'))), bad = []; for (let i = 0; i < Math.max(was.length, R.print.length); i++) if (JSON.stringify(was[i]) !== JSON.stringify(R.print[i])) bad.push(i); console.log(bad.length ? `СЦЕНА ДРУГАЯ: ${bad.length} из ${was.length}, первая ${JSON.stringify(was[bad[0]])?.slice(0, 260)} → ${JSON.stringify(R.print[bad[0]])?.slice(0, 260)}` : `сцена та же, ${was.length} вещей`); if (bad.length) process.exitCode = 1; }
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
