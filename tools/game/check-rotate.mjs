// Stack после поворота телефона: node tools/game/check-rotate.mjs
// Верёвки в Stack стоят по-разному боком и стоя. Мир, собранный в одном положении, после поворота
// должен показывать раскладку нового: и при следующем заходе, и если повернуть, пока ты внутри.
// Код возврата 1 при ошибке.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'url';
import path from 'path';

const LAND = { width: 861, height: 294 }, PORT = { width: 412, height: 742 };
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(ok ? 'ок' : 'ОШИБКА', what); };

for (const [from, to] of [[LAND, PORT], [PORT, LAND]]) {
  const name = from === LAND ? 'боком → стоя' : 'стоя → боком';
  const p = await b.newPage({ viewport: from, hasTouch: true, isMobile: true });
  p.on('pageerror', (e) => check(false, `ошибка страницы: ${e.message}`));
  await p.goto(pathToFileURL(path.resolve('mockups/never-twice.html')).href + '?debug');
  await p.waitForSelector('.ready', { state: 'attached', timeout: 90000 });
  const run = async (secs) => {
    for (let left = secs * 30; left > 0; left -= 15) {
      await p.evaluate(async () => { for (let i = 0; i < 15; i++) { window.part.step(1 / 30); await null; } });
      await p.waitForTimeout(30);
    }
  };
  // масштаб стиральной машины: 1 в широкой раскладке, 0.78 в узкой
  const state = () => p.evaluate(() => ({ at: window.game.at, scale: window.game.worlds.stack?.debug.washer.base.scale.x ?? null, parts: window.game.worlds.stack?.scene.children.length ?? 0 }));
  const want = (size) => (size.width > size.height ? 1 : 0.78);
  const turn = async (size) => { await p.setViewportSize(size); await run(6); };
  const enter = async () => { await p.evaluate(() => { window.game.go('stack'); }); await run(14); };
  const leave = async () => { await p.evaluate(() => { window.game.leave(); }); await run(6); };

  await p.evaluate(() => { window.game.start(); }); await run(10);
  await enter(); let s = await state();
  check(s.at === 'inside' && s.scale === want(from), `${name}: первый заход, масштаб ${s.scale}`);
  const parts = s.parts;
  await leave(); await turn(to); await enter(); s = await state();
  check(s.at === 'inside' && s.scale === want(to), `${name}: повернули на поле и зашли, масштаб ${s.scale}, нужен ${want(to)}`);
  await turn(from); s = await state();
  check(s.at === 'inside' && s.scale === want(from), `${name}: повернули внутри, масштаб ${s.scale}, нужен ${want(from)}`);
  await turn(to); await turn(from); s = await state();
  check(s.parts <= parts, `${name}: после поворотов объектов в сцене не прибавилось (${parts} → ${s.parts})`);
  await leave(); s = await state();
  check(s.at === 'board', `${name}: выход на поле после поворотов, сейчас ${s.at}`);
  await p.close();
}
await b.close();
process.exit(bad ? 1 : 0);
