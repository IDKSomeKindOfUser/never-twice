// Наведение настоящей мышью на каждый остров: поднимаются только его фигурки, ёлки стоят. node tools/game/check-hover.mjs
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs';
import { islands } from '../../mockups/game/cells.js';
const dir = '.work/game/hover'; fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ok = (v, t) => { console.log(v ? 'ок  ' : 'НЕТ ', t); if (!v) process.exitCode = 1; };
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); p.on('pageerror', (e) => ok(false, 'ошибка страницы: ' + e.message));
await p.goto(pathToFileURL(path.resolve('mockups/parts/game.html')).href + '?debug'); await p.waitForSelector('.ready', { state: 'attached', timeout: 60000 });
const run = (s) => p.evaluate(async (n) => { for (let i = 0; i < n; i++) { part.step(1 / 60); for (let k = 0; k < 6; k++) await null; } part.render?.(); }, Math.round(s * 60));
await p.evaluate(() => { game.start(); game.skip(); }); await run(3);
const lifts = () => p.evaluate(() => Object.fromEntries(Object.entries(game.board.props).map(([n, h]) => [n, +h.children[0].position.y.toFixed(3)])));
const spot = (id) => p.evaluate((v) => { const c = part.stage.camera; c.updateMatrixWorld(); const q = c.position.clone(); game.board.props.rules.getWorldPosition(q); q.x = v.x; q.z = v.z; q.project(c); return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight]; }, islands[id]);
for (const id of Object.keys(islands)) {
  await p.mouse.move(720, 5); await run(1); await p.screenshot({ path: `${dir}/${id}-0.jpg`, type: 'jpeg', quality: 80 });
  const at = await spot(id);
  await p.mouse.move(...at); await run(1); const l = await lifts(); await p.screenshot({ path: `${dir}/${id}-1.jpg`, type: 'jpeg', quality: 80 });
  const up = Object.keys(l).filter((n) => l[n] > 0.01);
  ok(up.length > 0 && !up.some((n) => /^tree/.test(n)), `${id}: поднялись ${up.join(', ') || 'никто'}, ёлки стоят`);
}
await b.close();
