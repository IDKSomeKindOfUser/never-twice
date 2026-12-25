// Проба кота: node tools/check-cat.mjs (сначала node tools/build-cat-page.mjs)
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const url = pathToFileURL(resolve('mockups/cat.html')).href;
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok ' : 'НЕТ', n, x); };
async function view(width, height, touch) {
  const cx = await b.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 3 : 1 }), p = await cx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errs.push(m.text().slice(0, 200)));
  await p.goto(url); await p.waitForSelector('.ready');
  const at = (q) => p.evaluate((q) => { const { cat, cam, dice, V } = catPage, s = cat.state, v = (q === 'cat' ? V(s.pos.x, s.pos.y + 2, s.pos.z) : q === 'die' ? dice[0].position.clone() : V(...q)).project(cam); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; }, q);
  const press = async (q) => { const [x, y] = await at(q); if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); };
  const st = () => p.evaluate(() => { const s = catPage.cat.state; return { x: s.pos.x, y: s.pos.y, z: s.pos.z, mode: s.mode, pet: s.pet, path: !!s.path, jump: !!s.jump }; });
  const until = (f, t = 9000) => p.waitForFunction(f, null, { timeout: t }).then(() => true, () => false);
  ok(`${width}: запрыгнул и сел`, await until(() => { const s = catPage.cat.state; return s.mode === 'sit' && !s.path && !s.jump && Math.abs(s.pos.y) < 0.01; }));
  await p.waitForTimeout(1200); await p.screenshot({ path: `.work/shots/cat-live-${width}.png` });
  await press('cat'); ok(`${width}: нажатие на кота, погладили`, (await st()).pet > 0);
  await press([-3, 0, 2]); await p.waitForTimeout(100); const go = await st(); ok(`${width}: нажатие на стол, пошёл`, go.path);
  ok(`${width}: дошёл`, await until(() => !catPage.cat.state.path), JSON.stringify(await st()));
  const d0 = await p.evaluate(() => catPage.dice[0].position.toArray()); await press('die');
  const moved = await p.waitForFunction((d) => catPage.dice[0].position.distanceTo(catPage.V(...d)) > 1, d0, { timeout: 12000 }).then(() => true, () => false); ok(`${width}: толкнул кубик`, moved);
  await p.waitForTimeout(3000); ok(`${width}: кубик лёг ровно`, await p.evaluate(() => { const d = catPage.dice[0], u = catPage.V(0, 1, 0).applyQuaternion(d.quaternion.clone().invert()).toArray().map(Math.abs); return Math.max(...u) > 0.999 && d.position.y > 0.5; }));
  ok(`${width}: без горизонтальной прокрутки`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // лапа на опоре не должна ехать
  const slip = await p.evaluate(() => { const { cat, V } = catPage, sk = cat.skin.skeleton.bones, names = ['Bone.026', 'Bone.022', 'Bone.014', 'Bone.018'], P = names.map(() => null); let worst = 0; cat.place(-8, 0, 0, 1.57); cat.pose('stand'); for (let i = 0; i < 60; i++) cat.update(1 / 60); cat.walkTo(6, 2);
    for (let i = 0; i < 180; i++) { cat.update(1 / 60); if (!cat.state.path) break; cat.root.updateMatrixWorld(true); names.forEach((n, k) => { const q = V(0, 0, 0).setFromMatrixPosition(sk.find((x) => x.name === n).matrixWorld); if (P[k] && q.y < 0.36 && P[k].y < 0.36 && i > 40) worst = Math.max(worst, Math.hypot(q.x - P[k].x, q.z - P[k].z)); P[k] = q; }); } return worst; });
  ok(`${width}: лапа на опоре не скользит`, slip < 0.03, `${slip.toFixed(3)} за кадр, шаг корпуса 0,045`);
  ok(`${width}: без ошибок в консоли`, !errs.length, errs.slice(0, 3).join(' | '));
  return async () => { // замер по очереди: две страницы сразу делят видеокарту
  // настоящая стоимость кадра вместе с видеокартой
  const ms = await p.evaluate(() => { const { frame, renderer } = catPage, gl = renderer.getContext(), px = new Uint8Array(4), t = []; for (let i = 0; i < 60; i++) { const a = performance.now(); frame(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); } return t.sort((x, y) => x - y)[Math.floor(57)]; });
  ok(`${width}: кадр быстрее 16 мс (95 %)`, ms < 16, ms.toFixed(1) + ' мс');
  await cx.close(); };
}
const pages = await Promise.all([view(1440, 900, false), view(375, 812, true)]);
await Promise.all(b.contexts().flatMap((c) => c.pages()).map((p) => p.evaluate(() => catPage.renderer.setAnimationLoop(null))));
for (const measure of pages) await measure();
 await b.close(); process.exit(bad ? 1 : 0);
