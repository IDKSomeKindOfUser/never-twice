// Кот при открытии коробки не переносится скачком: node tools/game/check-cat-jump.mjs
// Считает, на сколько кот смещается за один кадр (1/30 с). Кадр, где появляется стол,
// не в счёт: в этот миг крышка коробки закрывает весь экран. Код возврата 1 при скачке.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'url';
import path from 'path';

const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
for (const [width, height] of [[1440, 900], [844, 390], [740, 360]]) {
  const p = await b.newPage({ viewport: { width, height } });
  p.on('pageerror', (e) => { bad++; console.log('ОШИБКА страницы:', e.message); });
  await p.goto(pathToFileURL(path.resolve('mockups/never-twice.html')).href + '?debug');
  await p.waitForSelector('.ready', { state: 'attached', timeout: 90000 });
  const cat = await p.evaluate(async () => {
    window.part.scenes.open.start();
    const c = window.game.cat.root, was = c.position.clone(); const table = window.game.board.root; let shown = table.visible; let jump = 0; for (let i = 0; i < 10 * 30; i++) { window.part.step(1 / 30); await null; if (table.visible === shown) jump = Math.max(jump, was.distanceTo(c.position)); shown = table.visible; was.copy(c.position); }
    return { jump };
  });
  const ok = cat.jump < 5; // прыжок на компьютере идёт шагами около 1,4
  if (!ok) bad++;
  console.log(ok ? 'ок' : 'ОШИБКА', `${width}x${height}`, 'кот: наибольший скачок за кадр', +cat.jump.toFixed(1));
  await p.close();
}
await b.close();
process.exit(bad ? 1 : 0);
