// Эталонные кадры и следы движения игры.
// Съёмка: node tools/game/shots.mjs shoot <html|url> <outdir> [--sizes 1440x900,768x1024,390x844] [--only box,board,prepka] [--lang en|ru]
// Сравнение: node tools/game/shots.mjs compare <dirA> <dirB>
// Время ненастоящее: 120 шагов в секунду; Math.random, Date.now и new Date закреплены до запуска скриптов страницы.
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs';

const WORLDS = ['prepka', 'remotable', 'nasluh', 'stack', 'night', 'bishkek', 'chore', 'finish'];
const SCENES = ['box', 'open', 'board', 'roll', ...WORLDS];
const STEP = 1 / 120, YIELDS = 10, SEED = 20251225, MAX_STEPS = 120 * 60;
const FIXED_TIME = 1768480496000; // 15.01.2026 12:34:56 UTC: часы Бишкека не идут от настоящего времени
const STILL_THRESHOLD = 6, TRACE_THRESHOLD = 0.01, DIFF_DIR = '.work/shots/diff';
const CHROME_ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];

// Закрепляем случайность и время до первых скриптов страницы.
function initScript({ fixed, seed }) {
  const RealDate = Date;
  function FixedDate(...a) { const d = a.length ? new RealDate(...a) : new RealDate(fixed); return new.target ? d : d.toString(); }
  FixedDate.prototype = RealDate.prototype;
  FixedDate.now = () => fixed; FixedDate.parse = RealDate.parse; FixedDate.UTC = RealDate.UTC;
  window.Date = FixedDate;
  let s = seed >>> 0;
  Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.__reseed = (v) => { s = v >>> 0; };
}

// Пошаговый двигатель сцены внутри страницы. Возвращает только новые кадры и строки следа.
function installDriver() {
  const D = 1 / 120, Y = 10, S = window.__S = { step: 0, rows: [] };
  const still = () => { part.render(); return part.stage.renderer.domElement.toDataURL('image/png').slice(22); };
  async function tick() {
    part.step(D);
    for (let i = 0; i < Y; i++) await null;
    S.step++; S.rows.push(part.probes());
  }
  window.__run = async (cfg) => {
    const row0 = cfg.cont ? S.rows.length : 0;
    if (!cfg.cont) { S.step = 0; S.rows = []; window.__reseed(cfg.seed); }
    const shots = [], mode = cfg.mode, id = cfg.id, max = 120 * 60;
    const guard = (from) => { if (S.step - from > max) throw new Error('сцена не кончилась за 60 с: ' + mode + ' ' + (id || '')); };
    const push = () => shots.push([S.step, still()]);
    if (mode === 'box') {
      for (let i = 0; i < 120; i++) await tick();
      push();
    } else if (mode === 'open') {
      game.start();
      for (;;) { await tick(); if (S.step % 60 === 0) push(); if (game.at === 'board' && !game.busy) break; guard(0); }
    } else if (mode === 'board') {
      game.start();
      for (;;) { await tick(); if (game.at === 'board' && !game.busy) break; guard(0); }
      for (let i = 0; i < 300; i++) await tick();
      push();
    } else if (mode === 'roll') {
      part.scenes.roll.start();
      const total = Math.round(part.scenes.roll.dur * 120);
      for (let i = 0; i < total; i++) { await tick(); if (S.step % 60 === 0) push(); }
    } else if (mode === 'enter') {
      game.start();
      for (;;) { await tick(); if (game.at === 'board' && !game.busy) break; guard(0); }
      game.play.place(0);
      if (typeof game.need === 'function') await game.need(id);
      const from = S.step; game.go(id);
      for (;;) { await tick(); if ((S.step - from) % 30 === 0) push(); if (game.at === 'inside' && !game.busy) break; guard(from); }
      return { stills: shots, rows: S.rows.slice(row0), steps: S.step, inside: S.step };
    } else if (mode === 'inside') {
      const inside = cfg.inside, end = inside + 480;
      while (S.step < end) { await tick(); const d = S.step - inside; if (d === 120 || d === 300 || d === 480) push(); }
    } else if (mode === 'leave') {
      const from = S.step; game.leave();
      for (;;) { await tick(); if ((S.step - from) % 30 === 0) push(); if (!game.busy) break; guard(from); }
    } else throw new Error('неизвестная сцена: ' + mode);
    return { stills: shots, rows: S.rows.slice(row0), steps: S.step };
  };
}

function makeUrl(src, lang) {
  const isHttp = /^https?:\/\//i.test(src), u = isHttp ? new URL(src) : pathToFileURL(path.resolve(src));
  u.search = (u.search ? u.search + '&' : '?') + 'debug&lang=' + encodeURIComponent(lang);
  return u.href;
}

async function shoot(args) {
  const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
  const pos = []; for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) { i++; continue; } pos.push(args[i]); }
  const [src, outdir] = pos; if (!src || !outdir) throw new Error('нужно: shoot <html|url> <outdir>');
  const sizes = [...new Set(opt('sizes', '1440x900,768x1024,390x844').split(',').map((s) => s.trim()).filter(Boolean))];
  for (const s of sizes) if (!/^\d+x\d+$/.test(s)) throw new Error('размер должен быть ШxВ: ' + s);
  const lang = opt('lang', 'en'); if (lang !== 'en' && lang !== 'ru') throw new Error('язык только en или ru: ' + lang);
  const only = opt('only', ''), picked = only ? only.split(',').map((s) => s.trim()).filter(Boolean) : SCENES;
  const bad = picked.filter((s) => !SCENES.includes(s)); if (bad.length) throw new Error('неизвестные сцены: ' + bad.join(', '));
  const scenes = SCENES.filter((s) => picked.includes(s));
  const url = makeUrl(src, lang), t0 = Date.now();
  const b = await chromium.launch({ channel: 'chrome', args: CHROME_ARGS });
  const tasks = []; for (const size of sizes) for (const scene of scenes) tasks.push({ size, scene });
  let next = 0, errors = 0;

  async function one({ size, scene }) {
    const [w, h] = size.split('x').map(Number), mobile = w < 800;
    const dir = path.join(outdir, size); fs.mkdirSync(dir, { recursive: true });
    // старые файлы этой сцены убираем, чужие не трогаем
    for (const f of fs.readdirSync(dir)) if (f === scene + '.json' || f.startsWith(scene + '-')) fs.rmSync(path.join(dir, f));
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => { errors++; console.log('ОШИБКА', size, scene, e.message); });
    page.on('console', (m) => { if (m.type() === 'error') console.log('console', size, scene, m.text()); });
    try {
      await page.addInitScript(initScript, { fixed: FIXED_TIME, seed: SEED });
      await page.goto(url, { waitUntil: 'load', timeout: 120000 });
      await page.waitForSelector('body.ready', { state: 'attached', timeout: 120000 });
      await page.waitForSelector('#load', { state: 'detached', timeout: 20000 }).catch(() => {});
      await page.evaluate(() => document.fonts ? document.fonts.ready.then(() => true) : true);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
      await page.evaluate(installDriver);
      const rows = [], writeShots = (stills) => { for (const [n, b64] of stills) fs.writeFileSync(path.join(dir, `${scene}-${n}.png`), Buffer.from(b64, 'base64')); };
      const uiShot = async () => {
        await page.evaluate(async () => { part.render(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
        await page.screenshot({ path: path.join(dir, `${scene}-ui.png`), animations: 'disabled' });
      };
      let steps = 0, count = 0;
      if (WORLDS.includes(scene)) {
        const r1 = await page.evaluate((c) => window.__run(c), { seed: SEED, mode: 'enter', id: scene });
        writeShots(r1.stills); rows.push(...r1.rows); count += r1.stills.length;
        const r2 = await page.evaluate((c) => window.__run(c), { seed: SEED, cont: true, mode: 'inside', inside: r1.inside });
        writeShots(r2.stills); rows.push(...r2.rows); count += r2.stills.length;
        await uiShot();
        const r3 = await page.evaluate((c) => window.__run(c), { seed: SEED, cont: true, mode: 'leave' });
        writeShots(r3.stills); rows.push(...r3.rows); count += r3.stills.length; steps = r3.steps;
      } else {
        const mode = scene === 'roll' ? 'roll' : scene;
        const r = await page.evaluate((c) => window.__run(c), { seed: SEED, mode });
        writeShots(r.stills); rows.push(...r.rows); count = r.stills.length; steps = r.steps;
        if (scene === 'box' || scene === 'board') await uiShot();
      }
      fs.writeFileSync(path.join(dir, scene + '.json'), JSON.stringify(rows));
      console.log(`${size} ${scene}: шагов ${steps}, кадров ${count}${scene === 'box' || scene === 'board' || WORLDS.includes(scene) ? ', интерфейс' : ''}`);
    } finally { await page.close(); await ctx.close(); }
  }

  try {
    const work = async () => { while (next < tasks.length) await one(tasks[next++]); };
    await Promise.all([work(), work()]);
  } finally { await b.close(); }
  console.log(`готово: ${outdir}, сцен ${tasks.length}, ${((Date.now() - t0) / 1000).toFixed(1)} с`);
  if (errors) process.exitCode = 1;
}

// ---- сравнение
function listFiles(root) {
  const out = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out.push(path.relative(root, p).split(path.sep).join('/')); } };
  walk(root); return out.sort();
}

// Считает разницу двух PNG в браузере и при необходимости собирает картинку A | B | разница x8.
function comparePngInPage({ a, b, threshold }) {
  const decode = async (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return createImageBitmap(new Blob([u], { type: 'image/png' })); };
  return Promise.all([decode(a), decode(b)]).then(([A, B]) => {
    if (A.width !== B.width || A.height !== B.height) return { bad: true, wa: A.width, ha: A.height, wb: B.width, hb: B.height };
    const W = A.width, H = A.height, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(A, 0, 0); const da = x.getImageData(0, 0, W, H).data;
    x.clearRect(0, 0, W, H); x.drawImage(B, 0, 0); const db = x.getImageData(0, 0, W, H).data;
    let sum = 0, over = 0; const bw = Math.ceil(W / 8), bh = Math.ceil(H / 8), blocks = new Float64Array(bw * bh * 3), cnt = new Uint32Array(bw * bh);
    for (let y = 0; y < H; y++) {
      for (let xx = 0; xx < W; xx++) {
        const i = (y * W + xx) * 4, bi = (y >> 3) * bw + (xx >> 3); cnt[bi]++; let any = false;
        for (let k = 0; k < 3; k++) { const d = Math.abs(da[i + k] - db[i + k]); sum += d; blocks[bi * 3 + k] += d; if (d > 10) any = true; }
        if (any) over++;
      }
    }
    let block = 0;
    for (let i = 0; i < bw * bh; i++) { const n = cnt[i]; for (let k = 0; k < 3; k++) { const m = blocks[i * 3 + k] / n; if (m > block) block = m; } }
    const res = { w: W, h: H, mean: sum / (W * H * 3), frac: over / (W * H), block };
    if (block > threshold) {
      const d = document.createElement('canvas'); d.width = W * 3; d.height = H; const dx = d.getContext('2d');
      dx.drawImage(A, 0, 0); dx.drawImage(B, W, 0);
      const id = dx.createImageData(W, H), p = id.data;
      for (let i = 0; i < W * H; i++) { const j = i * 4; for (let k = 0; k < 3; k++) p[j + k] = Math.min(255, Math.abs(da[j + k] - db[j + k]) * 8); p[j + 3] = 255; }
      dx.putImageData(id, W * 2, 0);
      res.diff = d.toDataURL('image/png').slice(22);
    }
    return res;
  });
}

function diffVal(a, b) {
  if (typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b)) return [Math.abs(a - b)];
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) { const o = []; for (let i = 0; i < a.length; i++) { const d = diffVal(a[i], b[i]); if (!d) return null; o.push(...d); } return o; }
  return null;
}

function compareTrace(A, B) {
  if (!Array.isArray(A) || !Array.isArray(B)) return { structural: true, max: 0, key: '', step: 1, steps: [0, 0], keys: {} };
  const n = Math.min(A.length, B.length), keys = {}, issues = new Set();
  if (A.length !== B.length) issues.add('шагов ' + A.length + ' и ' + B.length);
  for (let i = 0; i < n; i++) {
    const ra = A[i] || {}, rb = B[i] || {}, all = new Set([...Object.keys(ra), ...Object.keys(rb)]);
    for (const k of all) {
      const rec = (keys[k] ??= { max: -1, step: 1 });
      if (!(k in ra) || !(k in rb)) { rec.issue = true; issues.add(k + ': ключ не на каждом шаге'); continue; }
      const d = diffVal(ra[k], rb[k]);
      if (!d) { rec.issue = true; issues.add(k + ': разная форма'); continue; }
      for (const v of d) if (!Number.isFinite(v)) { rec.issue = true; issues.add(k + ': не число'); } else if (v > rec.max) { rec.max = v; rec.step = i + 1; }
    }
  }
  let max = 0, key = '', step = 1;
  for (const [k, rec] of Object.entries(keys)) {
    if (rec.max < 0) rec.max = 0;
    if (!key || rec.max > max) { max = rec.max; key = k; step = rec.step; }
  }
  return { max, key, step, steps: [A.length, B.length], issues: [...issues], keys };
}

async function compare(args) {
  const [dirA, dirB] = args; if (!dirA || !dirB) throw new Error('нужно: compare <dirA> <dirB>');
  for (const d of [dirA, dirB]) if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) throw new Error('нет папки: ' + d);
  const filesA = listFiles(dirA), filesB = listFiles(dirB), setA = new Set(filesA), setB = new Set(filesB);
  const missing = [...filesA.filter((f) => !setB.has(f)).map((f) => [f, 'нет в B']), ...filesB.filter((f) => !setA.has(f)).map((f) => [f, 'нет в A'])];
  const pngs = filesA.filter((f) => f.endsWith('.png') && setB.has(f));
  const traces = filesA.filter((f) => f.endsWith('.json') && setB.has(f));
  fs.rmSync(DIFF_DIR, { recursive: true, force: true }); fs.mkdirSync(DIFF_DIR, { recursive: true });

  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const pages = await Promise.all([0, 1].map(async () => { const p = await b.newPage(); await p.setContent('<!doctype html><meta charset="utf-8"><title>compare</title>'); return p; }));
  const stills = []; let q = 0;
  try {
    const work = async (page) => {
      while (q < pngs.length) {
        const rel = pngs[q++], a = fs.readFileSync(path.join(dirA, rel)).toString('base64'), bb = fs.readFileSync(path.join(dirB, rel)).toString('base64');
        const r = await page.evaluate(comparePngInPage, { a, b: bb, threshold: STILL_THRESHOLD });
        if (r.diff) { const out = path.join(DIFF_DIR, rel); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(r.diff, 'base64')); }
        delete r.diff; stills.push({ rel, ...r });
      }
    };
    await Promise.all(pages.map((p) => work(p)));
  } finally { await b.close(); }

  const traceRes = [];
  for (const rel of traces) {
    const A = JSON.parse(fs.readFileSync(path.join(dirA, rel), 'utf8')), B = JSON.parse(fs.readFileSync(path.join(dirB, rel), 'utf8'));
    const r = compareTrace(A, B); traceRes.push({ rel, ...r });
  }
  fs.writeFileSync(path.join(DIFF_DIR, 'traces.json'), JSON.stringify(Object.fromEntries(traceRes.map((t) => [t.rel, { steps: t.steps, max: t.max, key: t.key, step: t.step, issues: t.issues, keys: t.keys }])), null, 1));

  const stillBad = (r) => r.bad || r.block > STILL_THRESHOLD;
  const traceBad = (t) => t.structural || (t.issues && t.issues.length > 0) || t.max > TRACE_THRESHOLD;
  const failStill = stills.filter(stillBad).length, failTrace = traceRes.filter(traceBad).length;
  const worstStill = stills.reduce((m, r) => r.bad ? Infinity : Math.max(m, r.block), 0);
  const worstTrace = traceRes.reduce((m, t) => Math.max(m, t.max), 0);
  const fail = stills.length + traces.length === 0 || missing.length > 0 || failStill > 0 || failTrace > 0;

  const lines = [];
  lines.push(`Итог: кадров ${stills.length} (плохих ${failStill}), следов ${traces.length} (плохих ${failTrace}), пропусков ${missing.length}; худший кадр блок8=${Number.isFinite(worstStill) ? worstStill.toFixed(3) : 'размер'} (порог ${STILL_THRESHOLD}), худший след=${worstTrace.toFixed(4)} (порог ${TRACE_THRESHOLD}); diff: ${DIFF_DIR}, следы по ключам: ${DIFF_DIR}/traces.json`);
  const ws = [...stills].sort((x, y) => (y.bad ? Infinity : y.block) - (x.bad ? Infinity : x.block)).slice(0, 15);
  for (const r of ws) lines.push(r.bad ? `кадр ${r.rel}: разный размер ${r.wa}x${r.ha} и ${r.wb}x${r.hb}` : `кадр ${r.rel}: среднее=${r.mean.toFixed(3)} >10=${(r.frac * 100).toFixed(3)}% блок8=${r.block.toFixed(3)}`);
  const wt = [...traceRes].sort((x, y) => y.max - x.max).slice(0, 10);
  for (const t of wt) lines.push(`след ${t.rel}: макс=${t.max.toFixed(4)} ключ=${t.key || '-'} шаг=${t.step}${t.issues?.length ? ' беда=' + t.issues.join('; ') : ''}`);
  const slots = Math.max(0, 40 - lines.length);
  if (missing.length <= slots) for (const [f, side] of missing) lines.push(`пропуск ${f} (${side})`);
  else if (slots > 0) { for (const [f, side] of missing.slice(0, slots - 1)) lines.push(`пропуск ${f} (${side})`); lines.push(`… ещё ${missing.length - (slots - 1)} пропусков`); }
  console.log(lines.slice(0, 40).join('\n'));
  if (fail) process.exitCode = 1;
}

const [, , cmd, ...rest] = process.argv;
try {
  if (cmd === 'shoot') await shoot(rest);
  else if (cmd === 'compare') await compare(rest);
  else { console.log('shoot <html|url> <outdir> [--sizes ...] [--only ...] [--lang en|ru]\ncompare <dirA> <dirB>'); process.exitCode = 2; }
} catch (e) { console.error('ОШИБКА', e.message); process.exitCode = 1; }
