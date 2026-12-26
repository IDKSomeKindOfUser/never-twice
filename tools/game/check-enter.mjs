// Кот после открытия коробки: node tools/game/check-enter.mjs
// На компьютере и на телефоне боком открывает коробку и проверяет, что прыжок кончился на столе:
// положение кота — числа и его середина в кадре. Код возврата 1 при ошибке.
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
    for (let i = 0; i < 10 * 30; i++) { window.part.step(1 / 30); await null; }
    window.part.render();
    const { stage } = window.part, o = window.game.cat.root, at = o.getWorldPosition(new stage.THREE.Vector3()), s = at.clone();
    s.y += o.scale.y; s.project(stage.camera);
    return { at: at.toArray(), screen: [s.x, s.y] };
  });
  const ok = cat.at.every(Number.isFinite) && cat.screen.every((v) => Math.abs(v) < 1);
  if (!ok) bad++;
  console.log(ok ? 'ок' : 'ОШИБКА', `${width}x${height}`, 'кот', cat.at.map((v) => +v.toFixed(1)).join(' '), 'в кадре', cat.screen.map((v) => +v.toFixed(2)).join(' '));
  await p.close();
}
await b.close();
process.exit(bad ? 1 : 0);
