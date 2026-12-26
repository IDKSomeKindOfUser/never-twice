// Звук включён по умолчанию: музыка стартует с первым нажатием, выбор «без звука» помнится.
// Запуск: node tools/game/check-sound-default.mjs (после node tools/game/build.mjs game).
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'url';
import path from 'path';

const url = pathToFileURL(path.resolve('mockups/parts/game.html')).href;
const fails = []; let checks = 0;
const expect = (cond, msg) => { checks++; if (!cond) { fails.push(msg); console.log('  FAIL', msg); } };

// Настоящая политика автозапуска: играть можно только после жеста.
const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=user-gesture-required', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function open(stored, run) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript((v) => {
    if (v) localStorage.setItem('nt-music', v);
    window.__audios = []; const Orig = window.Audio;
    window.Audio = function (...a) { const el = new Orig(...a); window.__audios.push(el); return el; };
  }, stored);
  await page.goto(url); await page.waitForSelector('body.ready', { timeout: 60000 });
  const state = async () => { await page.waitForTimeout(400); return page.evaluate(() => ({
    playing: window.__audios.filter((a) => !a.paused).length,
    pressed: document.querySelector('.nt-sound').getAttribute('aria-pressed'),
    store: localStorage.getItem('nt-music'),
  })); };
  await run(page, state);
  expect(errs.length === 0, 'ошибки страницы: ' + errs.join(' | '));
  await context.close();
}
const json = JSON.stringify;

await open(null, async (page, state) => {
  // Playwright выдаёт странице жест при каждом evaluate, поэтому «жеста ещё не было» подменяем.
  await page.evaluate(() => Object.defineProperty(navigator, 'userActivation', { configurable: true, get: () => ({ hasBeenActive: false }) }));
  await page.keyboard.press('Escape'); let st = await state();
  expect(st.playing === 0 && st.pressed === 'false' && st.store === null, `до жеста тихо, Escape не жест: ${json(st)}`);
  await page.evaluate(() => { delete navigator.userActivation; });
  await page.click('.nt-open'); st = await state();
  expect(st.playing === 1 && st.pressed === 'true', `открытие коробки включает звук: ${json(st)}`);
});

await open(null, async (page, state) => {
  await page.click('.nt-sound'); let st = await state();
  expect(st.playing === 1 && st.pressed === 'true', `первое нажатие по кнопке звука включает, а не выключает: ${json(st)}`);
  await page.click('.nt-sound'); await page.click('.nt-open'); st = await state();
  expect(st.playing === 0 && st.pressed === 'false' && st.store === 'off', `выключенный звук не возвращается: ${json(st)}`);
});

await open('off', async (page, state) => {
  await page.click('.nt-open'); const st = await state();
  expect(st.playing === 0 && st.pressed === 'false' && st.store === 'off', `сохранённое «без звука» действует: ${json(st)}`);
});

await browser.close();
console.log(fails.length ? `FAIL ${fails.length} из ${checks}` : `ok ${checks}`);
process.exit(fails.length ? 1 : 0);
