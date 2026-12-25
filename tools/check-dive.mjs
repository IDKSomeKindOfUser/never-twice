// Проверка варианта f: время кадра, меню, влёт в проект, жуки, конец страницы, режимы без анимации и без 3D.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
const url = pathToFileURL(resolve('mockups/landing-f.html')).href;
const gpu = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
let bad = 0;
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', name, extra); };
async function open(args, opt = {}) {
  const b = await chromium.launch({ channel: 'chrome', args });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, ...opt });
  p.on('pageerror', (e) => ok('ошибка страницы', false, e.message));
  await p.route(/vercel\.app|github\.com|t\.me/, (r) => r.fulfill({ contentType: 'text/html', body: '<title>project</title>' })); // настоящие сайты не трогаем
  await p.goto(url);
  await p.waitForSelector('.ready, .no-3d', { timeout: 30000 });
  await p.waitForTimeout(800);
  return [b, p];
}
const go = async (p, at, wait = 700) => { await p.evaluate((v) => { const l = document.querySelectorAll('main section'); const s = l[Math.floor(v)]; scrollTo({ top: s.offsetTop + (v % 1) * (s.offsetHeight - (s === l[l.length - 1] ? innerHeight : 0)), behavior: 'instant' }); dispatchEvent(new Event('land')); }, at); await p.waitForTimeout(wait); };
const seen = (p, text) => p.getByText(text, { exact: true }).last().isVisible();

// Время кадра меряем первым и в одиночку, иначе цифры врут. Ключ --flows пропускает замер.
const [b, p] = await open(gpu);
if (!process.argv.includes('--flows')) for (const at of [0, 0.75, 1.4, 1.85, 2.4, 3.4, 3.85, 4.4, 4.85, 5.4, 5.85, 6.4, 6.9, 7.4, 7.85, 8.9]) {
  await go(p, at, 500);
  const ms = await p.evaluate(() => new Promise((done) => { const t = []; let l = performance.now(); const f = (n) => { t.push(n - l); l = n; t.length < 45 ? requestAnimationFrame(f) : done(t.slice(5).sort((x, y) => x - y)); }; requestAnimationFrame(f); }));
  ok(`кадр ${at}`, ms[20] < 17, `медиана ${ms[20].toFixed(1)} мс, худшие ${ms[37].toFixed(1)} мс`);
}
await Promise.all([
  (async () => {
    ok('в конце страница стоит', await p.evaluate(async () => { scrollTo(0, 1e7); await new Promise((r) => setTimeout(r, 1500)); return scrollY > 1000; }));
    ok('футер виден', await p.locator('footer').waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false));
    await go(p, 0);
    for (const [name, id] of [['Prepka', 'prepka'], ['Remotable', 'remotable'], ['Na sluh', 'na-sluh']]) {
      await p.click('header button');
      await p.click(`#projects a[href="#${id}"]`);
      await p.waitForTimeout(900);
      ok(`меню ведёт к ${name}`, await seen(p, `Open ${name}`) && !(await p.locator('#projects').isVisible()));
    }
    await p.keyboard.press('Escape');
    await go(p, 7.4);
    await p.click('#bug');
    ok('кнопка ловит жука', /^11 bugs left/.test(await p.locator('p.game').innerText()));
    for (let i = 0; i < 11; i++) await p.click('#bug');
    ok('жуки кончились', (await p.locator('p.game').innerText()).startsWith('No bugs'));
    for (const [at, x, y, host] of [[1.4, 1200, 610, 'meal-prep'], [2.4, 240, 530, 'remotable'], [3.4, 220, 520, 'na-sluh']]) {
      await go(p, at, 900);
      const t = Date.now();
      await p.mouse.click(x, y);
      await p.waitForURL((u) => u.protocol === 'https:' && u.host.includes(host), { timeout: 6000 }).then(() => ok(`снимок открывает ${host}`, true, `${Date.now() - t} мс`), () => ok(`снимок открывает ${host}`, false));
      await p.goBack(); await p.waitForSelector('.ready'); await p.waitForTimeout(500);
      ok('после «назад» страница на месте', !(await p.evaluate(() => document.documentElement.classList.contains('zoom'))));
    }
    await b.close();
  })(),
  ...[['reduced', gpu, { reducedMotion: 'reduce' }], ['no3d', ['--disable-gpu', '--disable-3d-apis'], {}], ['phone', gpu, { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }]].map(async ([tag, args, opt]) => {
    const [b2, q] = await open(args, opt);
    await q.screenshot({ path: `.work/shots/f-${tag}-0.png` });
    await go(q, 2.4);
    ok(`${tag}: кнопка проекта видна`, await seen(q, 'Open Remotable'));
    ok(`${tag}: нет прокрутки вбок`, (await q.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
    await q.click('header button'); await q.waitForTimeout(300);
    ok(`${tag}: меню открылось`, await q.locator('#projects').isVisible());
    await q.screenshot({ path: `.work/shots/f-${tag}-1.png` });
    await b2.close();
  }),
]);
await Promise.all([
  // Вещи финала: настоящее нажатие по предмету, потом виден текст нужного раздела.
  ...[['полка', {}], ['полка на телефоне', { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }]].map(async ([tag, opt]) => {
    const [b3, q] = await open(gpu, opt);
    const text = await q.evaluate(() => document.body.innerText);
    ok(`${tag}: на странице нет времени`, !/\b\d{1,2}:\d{2}\b/.test(text));
    ok(`${tag}: почта ведёт в письмо`, await q.locator('footer a[href^="mailto:"]').count() === 1);
    const links = await q.$$eval('.shelf a', (l) => l.map((a) => a.getAttribute('href')));
    ok(`${tag}: восемь вещей`, links.length === 8);
    for (const hash of links) {
      await go(q, 8.95, 1500);
      const r = await q.locator(`.shelf a[href="${hash}"]`).boundingBox();
      const foot = await q.locator('footer').boundingBox();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      opt.hasTouch ? await q.touchscreen.tap(x, y) : await q.mouse.click(x, y);
      const there = await q.waitForFunction((h) => { const el = document.querySelector(h); const s = h === '#top' ? el.querySelector('section') : el.closest('section'); const c = getComputedStyle(s.querySelector('.pin')); return location.hash === h && c.visibility === 'visible' && +c.opacity > 0.9; }, hash, { timeout: 5000 }).then(() => true, () => false);
      ok(`${tag}: ${hash}`, there && (!opt.hasTouch || r.y + r.height <= foot.y), opt.hasTouch ? `до футера ${Math.round(foot.y - r.y - r.height)} px` : '');
    }
    await b3.close();
  }),
]);
console.log(bad ? `не прошло: ${bad}` : 'всё прошло');
process.exit(bad ? 1 : 0);
