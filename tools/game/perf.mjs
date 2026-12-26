// Замер загрузки и кадров игры: node tools/game/perf.mjs <папка> [--page never-twice.html] [--runs 5] [--net none|cable|4g] [--cpu 1] [--size 1440x900] [--touch] [--out file.json]
// Свой сервер как Vercel (brotli q9, ETag, 304, /a/ immutable), свежий контекст на прогон: холодная и тёплая загрузка, затем ход и три мира.
import http from 'http'; import fs from 'fs'; import fsp from 'fs/promises'; import path from 'path'; import zlib from 'zlib'; import crypto from 'crypto'; import { chromium } from 'playwright-core';

const T = 180000; // таймаут каждого ожидания, мс
const NET = { none: null, cable: { latency: 20, down: 40e6, up: 10e6 }, '4g': { latency: 85, down: 9e6, up: 1.5e6 } };
const WORLDS = ['prepka', 'night', 'bishkek'];
const PHASES = ['open', 'turn', ...WORLDS.flatMap((w) => [w + 'In', w + 'Inside', w + 'Out'])];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.bin': 'application/octet-stream', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const COMPRESS = new Set(['.html', '.js', '.css', '.json', '.bin', '.svg', '.wasm', '.glb']); // сжимаем как Vercel, медиа не трогаем
const BR_DIR = path.resolve('.work/perf/br');

// ключи командной строки
const opt = { page: 'never-twice.html', runs: 5, net: 'none', cpu: 1, size: '1440x900', touch: false, out: '' };
const argv = process.argv.slice(2);
let folder = '';
for (let i = 0; i < argv.length; i++) {
  const a = argv[i], m = a.match(/^--([a-z]+)(?:=(.*))?$/);
  if (!m) { if (folder) usage('лишний аргумент ' + a); folder = a; continue; }
  const val = () => { const v = m[2] !== undefined ? m[2] : argv[++i]; if (v === undefined) usage('нет значения --' + m[1]); return v; };
  if (m[1] === 'touch') opt.touch = m[2] === undefined ? true : !/^(0|false|no)$/i.test(m[2]);
  else if (m[1] === 'page') opt.page = val();
  else if (m[1] === 'runs') opt.runs = +val();
  else if (m[1] === 'net') opt.net = val();
  else if (m[1] === 'cpu') opt.cpu = +val();
  else if (m[1] === 'size') opt.size = val();
  else if (m[1] === 'out') opt.out = val();
  else usage('неизвестный ключ --' + m[1]);
}
function usage(msg) { if (msg) console.error(msg); console.error('node tools/game/perf.mjs <folder> [--page never-twice.html] [--runs 5] [--net none|cable|4g] [--cpu 1] [--size 1440x900] [--touch] [--out file.json]'); process.exit(1); }
if (!folder) usage('не указана папка сайта');
const ROOT = path.resolve(folder);
if (!fs.existsSync(ROOT) || !fs.statSync(ROOT).isDirectory()) usage('нет папки ' + folder);
if (!(opt.net in NET)) usage('--net: none, cable или 4g');
if (!Number.isInteger(opt.runs) || opt.runs < 1) usage('--runs: целое >= 1');
if (!Number.isFinite(opt.cpu) || opt.cpu < 1) usage('--cpu: число >= 1');
const sm = opt.size.match(/^(\d+)x(\d+)$/);
if (!sm) usage('--size: ШИРИНАxВЫСОТА, например 1440x900');
const [W, H] = [+sm[1], +sm[2]], CPU = opt.cpu, TOUCH = opt.touch;
if (!opt.out) opt.out = `.work/perf/${path.basename(ROOT)}-${opt.net}-cpu${CPU}-${W}x${H}.json`;
const outPath = path.resolve(opt.out);
const r1 = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 10) / 10 : null);

// 180 с на одно ожидание
function withTimeout(p, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('таймаут 180 с: ' + label)), T);
    p.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
}

// сервер: статика из ROOT, brotli q9 с кэшем на диске по sha1, ETag и 304
function startServer(root) {
  const fileInfo = new Map(), pending = new Map();
  const srv = http.createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { allow: 'GET, HEAD' }); return res.end(); }
      let rel;
      try { rel = decodeURIComponent((req.url || '/').split(/[?#]/)[0]); } catch { res.writeHead(400); return res.end(); }
      if (!rel.startsWith('/') || rel.includes('\0') || rel.includes('\\')) { res.writeHead(400); return res.end(); }
      if (rel === '/') rel = '/index.html'; // корень отдаёт index.html
      const abs = path.resolve(root, '.' + rel);
      if (abs !== root && !abs.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
      let st = null;
      try { st = await fsp.stat(abs); } catch {}
      if (!st || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('404'); }
      let info = fileInfo.get(abs);
      if (!info || info.mtimeMs !== st.mtimeMs || info.size !== st.size) {
        const buf = await fsp.readFile(abs);
        info = { mtimeMs: st.mtimeMs, size: st.size, hash: crypto.createHash('sha1').update(buf).digest('hex') };
        fileInfo.set(abs, info);
      }
      const ext = path.extname(abs).toLowerCase();
      const cc = rel.startsWith('/a/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate';
      const canBr = COMPRESS.has(ext) && /\bbr\b/i.test(String(req.headers['accept-encoding'] || ''));
      const etag = canBr ? `"${info.hash}-br"` : `"${info.hash}"`;
      const headers = { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': cc, etag, vary: 'Accept-Encoding' };
      const inm = req.headers['if-none-match'];
      if (inm && String(inm).split(',').some((t) => { t = t.trim().replace(/^W\//, ''); return t === '*' || t === etag; })) {
        if (canBr) headers['content-encoding'] = 'br';
        res.writeHead(304, headers); return res.end();
      }
      let body;
      if (canBr) {
        const cacheFile = path.join(BR_DIR, info.hash + '.br');
        try { body = await fsp.readFile(cacheFile); } catch {
          let job = pending.get(info.hash);
          if (!job) {
            job = (async () => {
              const raw = await fsp.readFile(abs);
              const br = await new Promise((ok, bad) => zlib.brotliCompress(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }, (e, o) => (e ? bad(e) : ok(o))));
              await fsp.mkdir(BR_DIR, { recursive: true });
              const tmp = `${cacheFile}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
              await fsp.writeFile(tmp, br); await fsp.rename(tmp, cacheFile);
              return br;
            })().finally(() => pending.delete(info.hash));
            pending.set(info.hash, job);
          }
          body = await job;
        }
        headers['content-encoding'] = 'br';
      } else body = await fsp.readFile(abs);
      headers['content-length'] = body.length;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') res.end(); else res.end(body);
    } catch {
      try { res.writeHead(500); res.end('500'); } catch {}
    }
  });
  return new Promise((ok, bad) => { srv.once('error', bad); srv.listen(0, '127.0.0.1', () => ok({ srv, port: srv.address().port })); });
}

// ставится до скриптов страницы: копит кадры, longtask и ловит body.ready через MutationObserver
const INIT = () => {
  const nt = (window.__nt = { frames: [], long: [], readyAt: null });
  const loop = (t) => { nt.frames.push(t); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  try {
    const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) nt.long.push([e.startTime, e.duration]); });
    po.observe({ entryTypes: ['longtask'] });
    window.__ntPo = po;
  } catch {}
  const ready = () => {
    if (nt.readyAt != null || !document.body || !document.body.classList.contains('ready')) return;
    nt.readyAt = performance.now();
    if (typeof window.__ntReady === 'function') { try { const p = window.__ntReady(nt.readyAt); if (p && p.catch) p.catch(() => {}); } catch {} }
  };
  new MutationObserver(ready).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  ready();
};

async function emulate(cdp, netName) {
  const p = NET[netName];
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: p ? p.latency : 0, downloadThroughput: p ? p.down / 8 : -1, uploadThroughput: p ? p.up / 8 : -1 });
  if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
}

// одна загрузка страницы: сеть, ready, байты и запросы до ready, longtask загрузки
async function loadPage(ctx, url, readySnaps) {
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String((e && e.message) || e)));
  const stats = { bytes: 0, requests: 0, snapshot: null };
  readySnaps.set(page, stats);
  const cdp = await ctx.newCDPSession(page);
  cdp.on('Network.requestWillBeSent', () => { stats.requests++; });
  cdp.on('Network.loadingFinished', (e) => { stats.bytes += e.encodedDataLength || 0; });
  await cdp.send('Network.enable');
  await emulate(cdp, opt.net);
  await withTimeout(page.goto(url, { waitUntil: 'commit', timeout: T }), 'переход на ' + url);
  await withTimeout(page.waitForFunction(() => window.__nt && window.__nt.readyAt != null, null, { timeout: T, polling: 'raf' }), 'ожидание body.ready');
  if (!stats.snapshot) stats.snapshot = { bytes: stats.bytes, requests: stats.requests };
  const snap = stats.snapshot;
  const head = await withTimeout(page.evaluate(() => {
    const nt = window.__nt;
    if (window.__ntPo) for (const e of window.__ntPo.takeRecords()) nt.long.push([e.startTime, e.duration]);
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    return { readyAt: nt.readyAt, fcp: fcp ? fcp.startTime : null, long: nt.long };
  }), 'замер после ready');
  const loadLong = longStats(head.long, 0, head.readyAt);
  const load = { fcp: r1(head.fcp), ready: r1(head.readyAt), readyBytes: snap.bytes, requests: snap.requests };
  return { page, errors, load, loadLong };
}

async function rendererOf(page) {
  return withTimeout(page.evaluate(() => {
    const r = window.game && window.game.stage && window.game.stage.renderer;
    if (!r || !r.info) return null;
    const mem = r.info.memory || {};
    return { memory: { ...mem }, programs: r.info.programs ? r.info.programs.length : null };
  }), 'renderer info');
}

// холодный прогон: открыть коробку, бросок и ход, три мира по 3 с; всё внутри страницы
async function playCold(loaded) {
  const page = loaded.page, tail = {};
  // открытие коробки
  const openR = await withTimeout(page.evaluate((T) => new Promise((resolve, reject) => {
    const g = window.game, btn = document.querySelector('.nt-open');
    if (!g || !btn) return reject(new Error('нет game или .nt-open'));
    const t0 = performance.now(); btn.click();
    const tick = (ts) => {
      if (g.at === 'board' && !g.busy) return resolve({ t0, t1: ts });
      if (performance.now() - t0 > T) return reject(new Error('open: at=' + g.at + ' busy=' + g.busy));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), T), 'open');
  // бросок костей и ход
  const rollR = await withTimeout(page.evaluate((T) => new Promise((resolve, reject) => {
    const g = window.game, btn = document.querySelector('.nt-roll');
    if (!g || !btn) return reject(new Error('нет game или .nt-roll'));
    const t0 = performance.now(); btn.click();
    let throwAt = null;
    const tick = (ts) => {
      if (throwAt === null && g.dice && g.dice.busy) throwAt = ts;
      if (!g.busy) return throwAt === null ? reject(new Error('ход прошёл без броска костей')) : resolve({ t0, throwAt, end: ts, at: g.at });
      if (performance.now() - t0 > T) return reject(new Error('turn: busy, бросок=' + (throwAt !== null) + ' at=' + g.at));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), T), 'turn');
  if (rollR.at === 'inside') { // ход закончился в мире — выходим до замера миров
    await withTimeout(page.evaluate((T) => new Promise((resolve, reject) => {
      const g = window.game;
      if (g.at !== 'inside') return resolve(null);
      const t0 = performance.now(); g.leave();
      const tick = (ts) => {
        if (g.at === 'board' && !g.busy) return resolve(ts - t0);
        if (performance.now() - t0 > T) return reject(new Error('уход после хода: at=' + g.at + ' busy=' + g.busy));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }), T), 'уход после хода');
  }
  // миры: вход, 3 с внутри, выход
  const worldR = {};
  for (const w of WORLDS) {
    worldR[w] = await withTimeout(page.evaluate(([w, T]) => new Promise((resolve, reject) => {
      const g = window.game;
      g.play.place(0);
      const t0 = performance.now();
      let inAt = null, drawnAt = null, stay = false, leaveAt = 0;
      const fail = (what) => reject(new Error(w + ' ' + what + ': at=' + g.at + ' busy=' + g.busy + ' active=' + !!(g.worlds[w] && g.worlds[w].active)));
      try { g.go(w); } catch (e) { return reject(new Error('go: ' + e.message)); }
      const tick = (ts) => {
        if (!stay) {
          if (inAt === null && g.at === 'inside' && !g.busy) inAt = ts;
          if (drawnAt === null && g.worlds[w] && g.worlds[w].active) drawnAt = ts;
          if (inAt !== null && drawnAt !== null) stay = true;
          else {
            if (performance.now() - t0 > T) return fail('вход');
            return requestAnimationFrame(tick);
          }
        }
        if (performance.now() < inAt + 3000) return requestAnimationFrame(tick);
        leaveAt = performance.now();
        g.leave();
        const tickOut = (t1) => {
          if (g.at === 'board' && !g.busy) return resolve({ t0, inAt, drawnAt, leaveAt, outAt: t1 });
          if (performance.now() - leaveAt > T) return fail('выход');
          requestAnimationFrame(tickOut);
        };
        requestAnimationFrame(tickOut);
      };
      requestAnimationFrame(tick);
    }), [w, T]), w + ' замер');
  }
  tail.all = await withTimeout(page.evaluate(() => {
    const nt = window.__nt;
    if (window.__ntPo) for (const e of window.__ntPo.takeRecords()) nt.long.push([e.startTime, e.duration]);
    return { frames: nt.frames, long: nt.long };
  }), 'кадры и longtask');
  tail.renderer = await rendererOf(page);

  const play = { open: r1(openR.t1 - openR.t0), throwStart: r1(rollR.throwAt - rollR.t0), turn: r1(rollR.end - rollR.t0) };
  for (const w of WORLDS) play[w] = { worldIn: r1(worldR[w].inAt - worldR[w].t0), worldDrawn: r1(worldR[w].drawnAt - worldR[w].t0), worldOut: r1(worldR[w].outAt - worldR[w].leaveAt) };
  const ranges = { open: [openR.t0, openR.t1], turn: [rollR.t0, rollR.end] };
  for (const w of WORLDS) {
    const r = worldR[w];
    ranges[w + 'In'] = [r.t0, r.inAt];
    ranges[w + 'Inside'] = [r.inAt, r.leaveAt];
    ranges[w + 'Out'] = [r.leaveAt, r.outAt];
  }
  const frames = {}, longtasks = { load: loaded.loadLong };
  for (const key of PHASES) {
    frames[key] = frameStats(tail.all.frames, ranges[key][0], ranges[key][1]);
    longtasks[key] = longStats(tail.all.long, ranges[key][0], ranges[key][1]);
  }
  return { ...loaded.load, play, frames, longtasks, renderer: tail.renderer, errors: loaded.errors.slice() };
}

// успел ли кадр: число кадров, интервалы и пропуски
function frameStats(all, a, b) {
  let lo = 0, hi = all.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (all[m] < a) lo = m + 1; else hi = m; }
  const ts = [];
  for (let i = lo; i < all.length && all[i] <= b; i++) ts.push(all[i]);
  const iv = [];
  for (let i = 1; i < ts.length; i++) iv.push(ts[i] - ts[i - 1]);
  if (!iv.length) return { frames: ts.length, median: null, p95: null, p99: null, max: null, dropped: 0 };
  const s = [...iv].sort((x, y) => x - y);
  return {
    frames: ts.length, median: r1(quantile(s, 0.5)), p95: r1(quantile(s, 0.95)), p99: r1(quantile(s, 0.99)), max: r1(s[s.length - 1]),
    dropped: iv.reduce((sum, x) => sum + Math.max(0, Math.round(x / 16.67) - 1), 0),
  };
}
function quantile(s, p) { const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); }
function longStats(list, a, b) {
  const hit = list.filter(([t]) => t >= a && t < b);
  return { count: hit.length, total: r1(hit.reduce((s, [, d]) => s + d, 0)), max: hit.length ? r1(Math.max(...hit.map(([, d]) => d))) : 0 };
}

// медианы по всем числовым полям прогонов, массивы пропускаем
function median(list) { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function deepMedians(list) {
  if (!list.length || list.some((v) => v == null)) return null;
  if (typeof list[0] === 'number') return r1(median(list));
  if (Array.isArray(list[0])) return undefined;
  if (typeof list[0] === 'object') {
    const out = {};
    for (const k of Object.keys(list[0])) { const sub = deepMedians(list.map((v) => v[k])); if (sub !== undefined) out[k] = sub; }
    return out;
  }
  return undefined;
}

function printTable(runs, medians, meta, outPath) {
  const fmtInt = (x) => (x == null ? '—' : String(Math.round(x)));
  const fmt1 = (x) => (x == null ? '—' : (Math.round(x * 10) / 10).toFixed(1));
  const range = (vals, fmt) => {
    const s = vals.filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b);
    if (!s.length) return '—';
    const m = s.length % 2 ? s[s.length >> 1] : (s[(s.length >> 1) - 1] + s[s.length >> 1]) / 2;
    return `${fmt(m)} (${fmt(s[0])}..${fmt(s[s.length - 1])})`;
  };
  const lines = [];
  lines.push(`Never Twice perf  ${path.basename(ROOT)}  net=${opt.net} cpu=${CPU} ${W}x${H}${TOUCH ? ' touch' : ''}  runs=${runs.length}`);
  for (const kind of ['cold', 'warm']) {
    const v = (key) => runs.map((r) => r[kind][key]);
    lines.push(`LOAD ${kind}  fcp ${range(v('fcp'), fmtInt)} ms  ready ${range(v('ready'), fmtInt)} ms  readyBytes ${range(v('readyBytes'), (x) => String(Math.round(x / 1024)))} KB  requests ${range(v('requests'), fmtInt)}`);
  }
  const p = medians.cold.play;
  lines.push(`PLAY open ${fmtInt(p.open)} ms  throwStart ${fmtInt(p.throwStart)} ms  turn ${fmtInt(p.turn)} ms`);
  for (const w of WORLDS) lines.push(`     ${w.padEnd(7)} worldIn ${fmtInt(p[w].worldIn)}  worldDrawn ${fmtInt(p[w].worldDrawn)}  worldOut ${fmtInt(p[w].worldOut)} ms`);
  lines.push('FRAMES  phase            frames   med    p95    p99    max  drop   long n/total/max');
  for (const key of PHASES) {
    const f = medians.cold.frames[key] || {}, l = medians.cold.longtasks[key] || {};
    lines.push(`        ${key.padEnd(16)} ${fmtInt(f.frames).padStart(5)} ${fmt1(f.median).padStart(6)} ${fmt1(f.p95).padStart(6)} ${fmt1(f.p99).padStart(6)} ${fmt1(f.max).padStart(6)} ${fmtInt(f.dropped).padStart(5)}   ${fmt1(l.count)}/${fmt1(l.total)}/${fmt1(l.max)}`);
  }
  const errs = (kind) => runs.reduce((n, r) => n + (r[kind].errors ? r[kind].errors.length : 0), 0);
  const firstErr = runs.flatMap((r) => [...r.cold.errors, ...r.warm.errors])[0];
  const rc = medians.cold.renderer, rw = medians.warm.renderer;
  lines.push(`END  errors cold ${errs('cold')} warm ${errs('warm')}  renderer cold ${JSON.stringify(rc ? rc.memory : null)} programs ${rc ? rc.programs : '—'} | warm ${JSON.stringify(rw ? rw.memory : null)} programs ${rw ? rw.programs : '—'}${firstErr ? '  error: ' + String(firstErr).slice(0, 120) : ''}`);
  lines.push(`JSON ${meta.out}`);
  console.log(lines.join('\n'));
}

let server = null, browser = null, code = 0;
const started = Date.now();
try {
  const s = await startServer(ROOT);
  server = s.srv;
  const url = `http://127.0.0.1:${s.port}/${opt.page.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/')}`;
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const runs = [];
  for (let i = 1; i <= opt.runs; i++) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: TOUCH, isMobile: TOUCH, deviceScaleFactor: TOUCH ? 2 : 1 });
    const readySnaps = new Map();
    try {
      await ctx.exposeBinding('__ntReady', (source) => {
        const st = readySnaps.get(source.page);
        if (st && !st.snapshot) st.snapshot = { bytes: st.bytes, requests: st.requests };
      });
      await ctx.addInitScript(INIT);
      const coldL = await loadPage(ctx, url, readySnaps);
      const cold = await playCold(coldL);
      await coldL.page.close().catch(() => {});
      const warmL = await loadPage(ctx, url, readySnaps);
      const renderer = await rendererOf(warmL.page);
      const warm = { ...warmL.load, longtasks: { load: warmL.loadLong }, renderer, errors: warmL.errors.slice() };
      await warmL.page.close().catch(() => {});
      runs.push({ run: i, cold, warm });
    } catch (e) {
      throw new Error(`прогон ${i}: ${e && e.message ? e.message : e}`);
    } finally {
      await ctx.close().catch(() => {});
    }
  }
  const medians = { cold: deepMedians(runs.map((r) => r.cold)), warm: deepMedians(runs.map((r) => r.warm)) };
  const meta = { folder: ROOT, url, page: opt.page, net: opt.net, cpu: CPU, size: `${W}x${H}`, touch: TOUCH, dpr: TOUCH ? 2 : 1, runs: runs.length, out: path.relative(process.cwd(), outPath).replace(/\\/g, '/'), startedAt: new Date(started).toISOString(), durationMs: Date.now() - started };
  await fsp.mkdir(path.dirname(outPath), { recursive: true });
  await fsp.writeFile(outPath, JSON.stringify({ meta, runs, medians }, null, 2));
  printTable(runs, medians, meta, outPath);
} catch (e) {
  console.error('ОШИБКА:', e && e.stack ? e.stack : e);
  code = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) {
    try { server.closeAllConnections && server.closeAllConnections(); } catch {}
    await new Promise((r) => server.close(() => r()));
  }
}
process.exitCode = code;
