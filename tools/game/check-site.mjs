// Проверка сборки для хостинга: node tools/game/check-site.mjs [папка dist] [с-по]. Что качается до старта, бросок сразу после открытия, сбои сети.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { chromium } from 'playwright-core';
const ROOT = process.argv[2] ?? 'dist', MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.pdf': 'application/pdf' };
const LATE = /rapier|\.mp3$|\/(prepka|remotable|nasluh|stack|night|bishkek|kitchen|post)-/; // это до старта качаться не должно

/** Свой сервер на каждую проверку: rule(адрес) может вернуть { wait: мс, fail: true }. */
async function serve(rule = () => null) {
  const hits = {}, srv = http.createServer(async (q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; hits[u] = (hits[u] ?? 0) + 1;
    const f = path.join(ROOT, u), x = rule(u, hits[u]) ?? {}; if (x.wait) await new Promise((ok) => setTimeout(ok, x.wait));
    if (u === '/favicon.ico') { r.writeHead(204); return r.end(); }
    if (x.fail || !fs.existsSync(f)) { r.writeHead(x.fail ? 503 : 404); return r.end(); }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream', 'cache-control': u.startsWith('/a/') ? 'public, max-age=31536000, immutable' : 'no-cache' }); r.end(fs.readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); return { hits, url: `http://127.0.0.1:${srv.address().port}/`, close: () => { srv.closeAllConnections(); srv.close(); } };
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), bad = [], lines = [];
async function test(name, { size = [1440, 900], query = '', rule, init, early }, body) {
  const s = await serve(rule), small = size[0] < 800, ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: small, isMobile: small }), page = await ctx.newPage(), errors = [], notes = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') notes.push(m.text()); });
  const ok = (cond, what) => { if (!cond) throw new Error(what); };
  const till = (f, what, arg) => page.waitForFunction(f, arg, { timeout: 45000, polling: 'raf' }).catch(() => { throw new Error('не дождались: ' + what); });
  try {
    if (init) await page.addInitScript(init); await page.goto(s.url + query); await early?.(page); if (!rule?.dead) await till(() => document.body.classList.contains('ready'), 'body.ready');
    const said = await body({ page, hits: { ...s.hits }, now: () => s.hits, errors, notes, ok, till }); ok(!errors.length, 'ошибки: ' + errors.join('; ')); lines.push(`  да  ${name}${said ? ': ' + said : ''}`);
  } catch (e) { bad.push(name); lines.push(`  НЕТ ${name}: ${e.message}`); } finally { await ctx.close(); s.close(); }
}
const open = async ({ page, till }) => { await page.evaluate(() => document.querySelector('.nt-open').click()); await till(() => game.at === 'board' && !game.busy, 'коробка открыта'); };
/** Бросок в том же кадре, в котором игра разрешила ход. */
const roll = (page) => page.evaluate(() => new Promise((ok, no) => {
  const t0 = performance.now(), from = game.play.cell; let thrown = 0, said = ''; document.querySelector('.nt-roll').click();
  (function tick() { if (!thrown && game.dice.busy) thrown = performance.now() - t0; if (!thrown && /sewing/.test(document.body.innerText)) said = 'подпись ожидания'; if (!game.busy) return ok({ thrown: Math.round(thrown), said, all: Math.round(performance.now() - t0), moved: game.play.cell !== from, at: game.at }); if (performance.now() - t0 > 40000) return no(new Error('ход не кончился')); requestAnimationFrame(tick); })();
}));

const first = (o) => async ({ page, hits, notes, ok }) => {
  const list = await page.evaluate(() => [...document.querySelectorAll('link[rel$=preload]')].map((l) => new URL(l.href).pathname));
  const twice = Object.keys(hits).filter((u) => hits[u] > 1), early = Object.keys(hits).filter((u) => LATE.test(u) && list.includes(u)); ok(!twice.length, 'скачано дважды: ' + twice); ok(!early.length, 'рано: ' + early);
  if (!o.ru) { const out = Object.keys(hits).filter((u) => u.startsWith('/a/') && !list.includes(u) && !LATE.test(u) && !/chunk-|prepka-felt|screen/.test(u)); ok(!out.length, 'нужно на старте, но не в списке: ' + out); }
  await page.waitForTimeout(4500); const idle = notes.filter((n) => /preload/.test(n)); ok(!idle.length, 'скачано зря: ' + idle.join('; ').slice(0, 400));
  return `${list.length} файлов, ${(list.reduce((s, u) => s + fs.statSync(ROOT + u).size, 0) / 1e6).toFixed(1)} МБ без сжатия`;
};
const jobs = [
  () => test('первый экран, 1440', {}, first({})),
  () => test('первый экран, 390', { size: [390, 844] }, first({})),
  () => test('первый экран, русский', { query: '?lang=ru' }, first({ ru: true })),
  () => test('бросок сразу после открытия', {}, async (x) => { await open(x); const r = await roll(x.page); x.ok(r.thrown && r.moved, JSON.stringify(r)); return `кости полетели через ${r.thrown} мс`; }),
  () => test('физика идёт 9 с: бросок ждёт её', { rule: (u) => (/rapier.*wasm/.test(u) ? { wait: 9000 } : null) }, async (x) => { await open(x); const r = await roll(x.page); x.ok(r.thrown && r.moved, JSON.stringify(r)); return `через ${r.thrown} мс, ${r.said || 'без подписи'}`; }),
  () => test('физика не скачалась: ход без броска', { rule: (u) => (/rapier.*wasm/.test(u) ? { fail: true } : null) }, async (x) => { await open(x); const r = await roll(x.page); x.ok(!r.thrown && r.moved, JSON.stringify(r)); }),
  () => test('мир не скачался: игра идёт дальше', { rule: (u) => (/\/night-/.test(u) ? { fail: true } : null) }, async (x) => {
    await open(x); await x.page.evaluate(() => { game.go('night'); }); await x.till(() => !game.busy, 'ход кончился'); x.ok(await x.page.evaluate(() => game.at === 'board'), 'не на поле');
    await x.page.evaluate(() => { game.go('prepka'); }); await x.till(() => game.at === 'inside' && !game.busy, 'другой мир открылся');
  }),
  () => test('пропуск всего и все восемь миров', {}, async (x) => {
    await x.page.evaluate(() => { document.querySelector('.nt-open').click(); game.skip(); }); await x.till(() => game.at === 'board' && !game.busy, 'коробка'); const took = [];
    for (const id of ['prepka', 'remotable', 'nasluh', 'stack', 'night', 'bishkek', 'chore', 'finish']) {
      const t = Date.now(); await x.page.evaluate((id) => { game.go(id); game.skip(); }, id); await x.till(() => game.at === 'inside' && !game.busy, 'вход ' + id); took.push(`${id} ${Date.now() - t}`);
      await x.page.evaluate(() => { game.leave(); game.skip(); }); await x.till(() => game.at === 'board' && !game.busy, 'выход ' + id);
    } return took.join(', ') + ' мс';
  }),
  () => test('физика зависла: ход без броска, следующий ждёт недолго', { rule: (u) => (/rapier.*wasm/.test(u) ? { wait: 150000 } : null) }, async (x) => {
    await open(x); const a = await roll(x.page); x.ok(!a.thrown && a.moved && a.all < 40000, JSON.stringify(a)); await x.page.evaluate(() => { if (game.at === 'inside') { game.leave(); game.skip(); } }); await x.till(() => game.at === 'board' && !game.busy, 'поле');
    const b = await roll(x.page); x.ok(!b.thrown && b.moved && b.all < 15000, JSON.stringify(b)); return `первый ход ${a.all} мс, второй ${b.all} мс`;
  }),
  () => test('мир завис: ход кончается, остальные миры открываются', { rule: (u) => (/\/night-/.test(u) ? { wait: 150000 } : null) }, async (x) => {
    await open(x); const t = Date.now(); await x.page.evaluate(() => { game.go('night'); game.skip(); }); await x.till(() => !game.busy, 'ход кончился'); x.ok(await x.page.evaluate(() => game.at === 'board'), 'не на поле'); const took = Date.now() - t;
    await x.page.evaluate(() => { game.go('prepka'); game.skip(); }); await x.till(() => game.at === 'inside' && !game.busy, 'другой мир открылся'); return `ход ${took} мс`;
  }),
  () => test('поворот экрана во время загрузки', { size: [390, 844], rule: (u) => (/hands-.*bin/.test(u) ? { wait: 2500 } : null), early: async (page) => { await page.waitForTimeout(1500); await page.setViewportSize({ width: 844, height: 390 }); } }, async (x) => {
    const v = await x.page.evaluate(() => { const c = document.querySelector('canvas'); return [game.stage.camera.aspect, c.width / c.height, innerWidth / innerHeight]; }); x.ok(Math.abs(v[0] - v[2]) < 0.02 && Math.abs(v[1] - v[2]) < 0.02, v.join(' / '));
  }),
  () => test('драйвер молчит о готовности шейдеров: игра и мир всё равно открываются', { init: () => { const P = WebGL2RenderingContext.prototype, g = P.getProgramParameter; P.getProgramParameter = function (p, k) { return k === 0x91B1 ? false : g.call(this, p, k); }; } }, async (x) => {
    await open(x); await x.page.evaluate(() => { game.go('prepka'); game.skip(); }); await x.till(() => game.at === 'inside' && !game.busy, 'мир открылся');
  }),
  () => test('сборка миров не трогает фигурку и камеру на поле', {}, async (x) => {
    await open(x); const far = await x.page.evaluate(async () => {
      const V = (o) => [...o.position.toArray(), ...o.quaternion.toArray(), o.parent?.uuid], h = game.hero.root, c = game.stage.camera, was = V(h), max = { фигурка: 0, камера: 0 }; let near = c.position.clone(), on = true; const ch = new MessageChannel();
      const look = () => { V(h).forEach((v, i) => { max.фигурка = Math.max(max.фигурка, typeof v === 'number' ? Math.abs(v - was[i]) : +(v !== was[i])); }); max.камера = Math.max(max.камера, c.position.distanceTo(near)); near = c.position.clone(); if (on) ch.port2.postMessage(0); };
      ch.port1.onmessage = look; look(); for (const id of ['stack', 'nasluh', 'bishkek', 'chore', 'finish', 'night', 'remotable', 'prepka']) await game.need(id); on = false; return max;
    }); x.ok(far.фигурка < 1e-6 && far.камера < 1, JSON.stringify(far)); return JSON.stringify(far);
  }),
  () => test('поворот туда и обратно, пока мир собирается', { size: [390, 844] }, async (x) => {
    const said = await x.page.evaluate(async () => {
      const size = [innerWidth, innerHeight], at = (w, h) => { Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => w }); Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => h }); dispatchEvent(new Event('resize')); }, frame = () => new Promise(requestAnimationFrame);
      const keep = game.hero.keep; let back = false; game.hero.keep = (...a) => { if (!back) at(...size); back = true; return keep(...a); }; // прогрев начинается уже после поворота обратно
      const p = game.need('nasluh'); let file; while (!(file = performance.getEntriesByType('resource').find((r) => /nasluh-.*js/.test(r.name)))) await frame(); await import(file.name); await frame(); await frame(); at(844, 390);
      const w = await p, see = () => JSON.stringify([w.debug.screen.home.toArray(), w.debug.screen.root.scale.x]), was = see(); w.resize(); return [back, was, see()];
    }); x.ok(said[0] && said[1] === said[2], said.join(' / '));
  }),
  () => test('два ожидания миров не запирают друг друга', {}, async (x) => {
    const ms = await x.page.evaluate(async () => { const t = performance.now(), a = game.need('finish'), b = game.need('night'); while (!performance.getEntriesByType('resource').some((r) => /post-.*js/.test(r.name))) await new Promise((r) => setTimeout(r, 5)); await new Promise((r) => setTimeout(r, 60)); await Promise.all([a, b, game.need('finish')]); return Math.round(performance.now() - t); }); x.ok(ms < 20000, ms + ' мс'); return ms + ' мс';
  }),
  () => test('поздняя сборка: голова без болтания, колышки не отсекаются', {}, async (x) => {
    const before = await x.page.evaluate(() => game.hero.lag); x.ok(before === 0, 'болтание головы до миров: ' + before);
    const got = await x.page.evaluate(async () => { await game.need('nasluh'); const culled = []; game.worlds.nasluh.scene.traverse((o) => { if (o.isInstancedMesh && o.count > 200) culled.push(o.frustumCulled); }); return { lag: game.hero.lag, culled }; });
    x.ok(got.lag === 0, 'болтание головы после мира: ' + got.lag); x.ok(got.culled.length >= 4 && !got.culled.some(Boolean), 'колышки отсекаются: ' + got.culled);
  }),
  () => test('новый прогноз отменяет старый', {}, async (x) => {
    await x.till(() => game.dice.loaded, 'физика'); await x.page.evaluate(() => { game.atlas.guess(['night', 'finish']); game.atlas.guess(['chore']); }); await x.till(() => game.worlds.chore, 'Chore собран'); await x.page.waitForTimeout(1500); x.ok(!await x.page.evaluate(() => !!game.worlds.finish), 'лишний мир собран');
  }),
  () => test('пока коробка открывается, миры не готовятся', {}, async (x) => {
    const got = await x.page.evaluate(async () => {
      const r = game.stage.renderer; let during = 0, later = 0; const count = () => { if (game.box.busy) during++; else later++; };
      for (const k of ['initTexture', 'compile']) { const real = r[k].bind(r); r[k] = (...a) => { count(); return real(...a); }; }
      game.start(); while (game.at !== 'board' || !later) await new Promise((ok) => setTimeout(ok, 100));
      return { during, later };
    });
    x.ok(got.during === 0, 'подготовка во время открытия: ' + got.during); x.ok(got.later > 0, 'после открытия ничего не готовится');
  }),
  () => test('без WebGL: вместо игры проекты и контакты', { size: [390, 844], rule: Object.assign(() => null, { dead: true }), init: () => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/i.test(kind) ? null : real.call(this, kind, ...a); }; } }, async (x) => {
    await x.till(() => document.querySelector('#load .help'), 'сообщение');
    const links = await x.page.evaluate(() => [...document.querySelectorAll('#load a')].map((a) => ({ href: a.getAttribute('href'), seen: a.getBoundingClientRect().bottom <= innerHeight })));
    for (const want of ['meal-prep', 'remotable', 'na-sluh', 'mailto:', 'resume/', 't.me/', 'github.com/']) x.ok(links.some((l) => l.href.includes(want)), 'нет ссылки ' + want);
    x.ok(links.every((l) => l.seen), 'ссылка ниже края экрана'); x.errors.length = 0;
  }),
  () => test('превью ссылки и иконка вкладки', {}, async (x) => {
    const m = await x.page.evaluate(async () => {
      const v = (s) => document.querySelector(s)?.content ?? '', image = v('meta[property="og:image"]'), img = new Image(); img.src = image ? new URL(image).pathname : '';
      await img.decode().catch(() => {}); const icon = new Image(); icon.src = document.querySelector('link[rel=icon]')?.href ?? ''; await icon.decode().catch(() => {});
      return { title: document.title, about: v('meta[name=description]'), ogTitle: v('meta[property="og:title"]'), ogAbout: v('meta[property="og:description"]'), url: v('meta[property="og:url"]'), image, size: [img.naturalWidth, img.naturalHeight], card: v('meta[name="twitter:card"]'), icon: icon.naturalWidth };
    });
    x.ok(m.title === 'Never Twice' && m.ogTitle === 'Never Twice', 'название: ' + m.title + ' / ' + m.ogTitle); x.ok(m.about.startsWith("Alisher's portfolio") && m.ogAbout === m.about, 'описание: ' + m.about);
    x.ok(m.url === 'https://never-twice-blush.vercel.app/' && m.image === 'https://never-twice-blush.vercel.app/og.jpg', 'адреса: ' + m.url + ' ' + m.image); x.ok(m.size.join('x') === '1200x630', 'картинка: ' + m.size);
    x.ok(m.card === 'summary_large_image', 'карточка: ' + m.card); x.ok(m.icon > 0, 'иконки нет');
  }),
];
const only = process.argv[3], todo = only ? jobs.slice(...only.split('-').map(Number)) : jobs; // 0-8: только эти проверки
let next = 0; const work = async () => { while (next < todo.length) await todo[next++](); }; await Promise.all([work(), work()]); await browser.close();
console.log(lines.join('\n')); console.log(bad.length ? `НЕ ПРОШЛО: ${bad.join('; ')}` : `прошло всё: ${lines.length}`); process.exit(bad.length ? 1 : 0);
