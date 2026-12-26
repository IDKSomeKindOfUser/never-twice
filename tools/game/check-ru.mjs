// Русский интерфейс: node tools/game/check-ru.mjs. Ищет непереведённый текст, вылезшие кнопки и ошибки. Кадры в .work/ru/ui/.
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'url'; import fs from 'fs';
const dir = '.work/ru/ui/'; fs.mkdirSync(dir, { recursive: true }); let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('ОШИБКА', m); } else ok.n = (ok.n || 0) + 1; };
const FREE = /Never Twice|\bIT\b|Prepka|Remotable|Na sluh|TypeScript|React|Next\.js|Node\.js|Python|PostgreSQL|Supabase|Docker|PHP|Telegram|GitHub|JavaScript|three\.js|Fripouille|Guillaume Bolis|\S+@\S+|never twice/gi;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--allow-file-access-from-files'] });
for (const [w, h] of [[1440, 900], [1280, 720], [375, 812], [320, 640]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } }), err = []; p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => m.type() === 'error' && err.push(m.text()));
  await p.goto(pathToFileURL('mockups/parts/ui.html').href + '?lang=ru'); await p.waitForFunction(() => window.part?.ui); await p.evaluate(() => document.fonts.ready);
  const look = async (name) => {
    await p.waitForTimeout(350); const r = await p.evaluate(() => {
      const see = (e) => { const q = e.getBoundingClientRect(), s = getComputedStyle(e); return q.width > 0 && q.height > 0 && s.visibility !== 'hidden' && !e.closest('[inert]') && !e.closest('.nt-credits'); }, all = [...document.querySelectorAll('.nt-ui *, .nt-corner *')].filter(see), txt = [], out = [];
      for (const e of all) { for (const n of e.childNodes) if (n.nodeType === 3 && n.data.trim() && !e.closest('.nt-lang')) txt.push(n.data.trim()); if (e.ariaLabel && !e.matches('.nt-lang')) txt.push(e.ariaLabel); }
      for (const e of all.filter((e) => e.matches('button,a,h1,h2,summary'))) { const q = e.getBoundingClientRect(); if (q.left < -1 || q.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 2 && !/inline/.test(getComputedStyle(e).display)) out.push(e.className + ':' + e.textContent.trim().slice(0, 30)); }
      const k = document.querySelector('.nt-corner'), c = k.getBoundingClientRect(), hit = k.inert ? [] : all.filter((e) => e.matches('.nt-ui button,.nt-ui a,.nt-ui h1,.nt-ui h2')).filter((e) => { const q = e.getBoundingClientRect(); return q.right > c.left && q.left < c.right && q.top < c.bottom && q.bottom > c.top; }).map((e) => e.textContent.trim().slice(0, 30)); return { txt, out, hit }; });
    const en = r.txt.filter((x) => /[A-Za-z]{2,}/.test(x.replace(FREE, ''))); ok(!en.length, `${w} ${name}: не переведено ${JSON.stringify(en)}`); ok(!r.out.length, `${w} ${name}: вылезает ${JSON.stringify(r.out)}`); ok(!r.hit.length, `${w} ${name}: под угловыми кнопками ${JSON.stringify(r.hit)}`); await p.screenshot({ path: `${dir}${name}-${w}.png` });
  };
  await look('box'); await p.evaluate(() => { part.ui.setScreen('board'); part.ui.roll([3, 4]); }); await look('board'); await p.locator('.nt-projects').click(); await look('menu'); await p.keyboard.press('Escape');
  await p.evaluate(() => part.ui.setBusy(true)); await look('skip'); await p.evaluate(() => part.ui.setBusy(false));
  for (const id of ['prepka', 'remotable', 'na-sluh', 'stack', 'night', 'bishkek', 'chore', 'finish']) { await p.evaluate((i) => { part.ui.setScreen('board'); part.ui.openProject(i); }, id); await look(id); }
  await p.evaluate(() => { for (const d of document.querySelectorAll('.nt-faq details')) { d.removeAttribute('name'); d.open = true; } }); await look('faq'); await p.evaluate(() => { part.ui.setScreen('board'); part.ui.openRules(); }); await look('rules');
  const href = await p.locator('.nt-lang').getAttribute('href'); ok(href === '?lang=en', 'кнопка языка ведёт на английский'); ok(!err.length, `${w}: ошибки ${err}`); await p.close();
}
{ const p = await b.newPage(); await p.goto(pathToFileURL('mockups/parts/ui.html').href); await p.locator('.nt-lang').click(); await p.waitForFunction(() => window.part?.ui); ok(await p.locator('.nt-open').textContent() === 'Открыть коробку', 'RU включает русский'); await p.goto(pathToFileURL('mockups/parts/ui.html').href); await p.waitForFunction(() => window.part?.ui); ok(await p.locator('.nt-open').textContent() === 'Открыть коробку', 'выбор запоминается'); }
await b.close(); console.log(`проверок ${ok.n + bad}, ошибок ${bad}`); process.exit(bad ? 1 : 0);
