// Проход по мирам в настоящей игре: node trip.mjs <страница> <ширина> <высота> <id…>: кадры, ошибки, время загрузки, самые долгие кадры.
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'url'; import fs from 'fs';
const [pg, w, h, ...ids] = process.argv.slice(2), out = '.work/feedback/trip'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, hasTouch: +w < 600, isMobile: +w < 600 }); const err = [];
p.on('pageerror', (e) => err.push(e.message.slice(0, 200))); p.on('console', (m) => m.type() === 'error' && err.push(m.text().slice(0, 200)));
const t0 = Date.now(); await p.goto(pathToFileURL(pg).href); await p.waitForSelector('body.ready', { timeout: 55000 }).catch(() => err.push('нет ready')); console.log('загрузка', ((Date.now() - t0) / 1000).toFixed(1), 'с');
await p.evaluate(() => { window.fr = []; let l = performance.now(); const f = (t) => { fr.push(t - l); l = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
await p.evaluate(() => { game.start(); game.skip(); }); await p.waitForFunction(() => game.at === 'board' && !game.busy, null, { timeout: 15000 }).catch(() => err.push('не дошли до поля'));
for (const id of ids) {
  await p.evaluate((i) => { fr.length = 0; game.go(i); }, id); await p.waitForFunction(() => game.at === 'inside' && !game.busy, null, { timeout: 25000 }).catch(() => err.push(id + ': не вошли'));
  await p.waitForTimeout(1500); const s = await p.evaluate(() => { const a = [...fr].sort((x, y) => y - x); return { кадров: a.length, долгие: a.slice(0, 4).map(Math.round), середина: +a[a.length >> 1].toFixed(1), at: game.at }; }); console.log(id, JSON.stringify(s));
  await p.screenshot({ path: `${out}/${id}-${w}.png` }); await p.evaluate(() => game.leave()); await p.waitForFunction(() => game.at === 'board' && !game.busy, null, { timeout: 15000 }).catch(() => err.push(id + ': не вышли'));
}
await p.waitForTimeout(600); await p.screenshot({ path: `${out}/board-${w}.png` }); console.log('ошибки', err.length, err.slice(0, 6)); await b.close();
