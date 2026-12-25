// Проверка звука, полного экрана, угловых кнопок, карточек островов и подписей: node tools/game/check-sound.mjs
// Открывает mockups/parts/ui.html (после node tools/game/build.mjs ui) в Chrome через playwright-core.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'url';
import path from 'path';
import { TRACKS, BOARD_JAZZ } from '../../mockups/game/music.js';

const url = pathToFileURL(path.resolve('mockups/parts/ui.html')).href;
const SIZES = [[1440, 900], [768, 1024], [375, 812]];
let checks = 0; const fails = [];
const expect = (cond, msg) => { checks++; if (!cond) { fails.push(msg); console.log('  FAIL', msg); } };

const spy = () => {
  window.__audios = []; window.__plays = 0;
  const Orig = window.Audio;
  window.Audio = function (...a) { const el = new Orig(...a); window.__audios.push(el); return el; };
  const op = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { window.__plays++; return op.apply(this, arguments); };
};
const state = () => ({
  on: window.part.music.on,
  audio: window.__audios.map((a) => ({ src: a.src.split('/').pop().split('?')[0], paused: a.paused, volume: a.volume, loop: a.loop })),
  plays: window.__plays,
  sound: { pressed: document.querySelector('.nt-sound').getAttribute('aria-pressed'), label: document.querySelector('.nt-sound').getAttribute('aria-label') },
  full: { pressed: document.querySelector('.nt-full').getAttribute('aria-pressed'), label: document.querySelector('.nt-full').getAttribute('aria-label') },
  store: (() => { try { return localStorage.getItem('nt-music'); } catch { return null; } })(),
  events: window.part.events.filter((e) => e.type === 'sound'),
});
const playing = (st) => st.audio.filter((a) => !a.paused);

const parseRgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contrast = (a, b) => { const [x, y] = [lum(parseRgb(a)), lum(parseRgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const audit = () => {
  const root = window.part.ui.root;
  const vis = (el) => {
    if (el.closest('[inert]') || el.hidden) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || !el.getClientRects().length) return false;
    let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= +getComputedStyle(n).opacity;
    return o > 0.9;
  };
  const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const corner = [...document.querySelectorAll('.nt-corner .nt-cbtn')].filter((b) => !b.hidden).map((b) => ({
    cls: b.className, vis: vis(b), pressed: b.getAttribute('aria-pressed'), label: b.getAttribute('aria-label') || '', ...box(b),
    outline: (() => { const cs = getComputedStyle(b); return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) || 0 }; })(),
  }));
  const ctrls = [...root.querySelectorAll('button, a[href], summary')].filter(vis).map((el) => ({ text: (el.textContent || '').trim().slice(0, 28) || el.className, ...box(el) }));
  const title = root.querySelector('.nt-sheet-head h1').getBoundingClientRect();
  return { corner, ctrls, title: { l: title.left, t: title.top, r: title.right, b: title.bottom }, vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth };
};
const hit = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;

const browser = await chromium.launch({ channel: 'chrome' });
const errsOf = (page) => { const e = []; page.on('pageerror', (x) => e.push('pageerror: ' + x.message)); page.on('console', (m) => { if (m.type() === 'error') e.push('console: ' + m.text()); }); return e; };

// ---- 1. Звук: молчит до нажатия, переключается, кроссфейд 1,8 с равной мощности, память выбора, сбой файла.
{
  console.log('\n== sound ==');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(spy);
  const errs = []; const pageErr = [];
  page.on('pageerror', (e) => pageErr.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  let musicReqs = 0; page.on('request', (r) => { if (/\/music\/|\.mp3/i.test(r.url())) musicReqs++; });
  await page.goto(url); await page.waitForSelector('body.ready'); await page.waitForTimeout(200);
  let st = await page.evaluate(state);
  expect(st.on === false && st.audio.length === 0 && st.plays === 0, `silent before press: on=${st.on}, audios=${st.audio.length}, plays=${st.plays}`);
  expect(musicReqs === 0, `no music requested before press (${musicReqs})`);
  expect(await page.evaluate(() => document.querySelectorAll('audio').length === 0), 'no audio elements in DOM before press');
  expect(st.sound.pressed === 'false' && st.sound.label === 'Turn sound on', `sound button off state (${st.sound.pressed}, ${st.sound.label})`);

  // setSound only paints, does not emit or play.
  await page.evaluate(() => window.part.ui.setSound(true));
  st = await page.evaluate(state);
  expect(st.sound.pressed === 'true' && st.sound.label === 'Turn sound off' && st.on === false && st.audio.length === 0 && st.events.length === 0, 'ui.setSound(true) paints only');
  await page.evaluate(() => window.part.ui.setSound(false));

  await page.click('.nt-sound'); await page.waitForTimeout(350);
  st = await page.evaluate(state);
  expect(st.on === true && st.sound.pressed === 'true' && st.sound.label === 'Turn sound off', `toggle on state (${JSON.stringify(st.sound)})`);
  expect(st.events.length === 1 && st.events[0].on === true, 'sound event emitted with new state');
  expect(playing(st).length === 1 && playing(st)[0].src === 'cool-vibes.mp3', `first press plays board jazz (${JSON.stringify(playing(st))})`);
  expect(st.audio.length === 2, `two voices created lazily (${st.audio.length})`);
  expect(st.store === 'on', `localStorage stores on (${st.store})`);

  await page.waitForTimeout(1750);
  st = await page.evaluate(state);
  expect(playing(st).length === 1 && playing(st)[0].volume > 0.98 && playing(st)[0].loop === false, `fade-in ends at full volume (${JSON.stringify(playing(st))})`);
  expect(st.audio.filter((a) => a.src).length === 1, 'other voice has no source after fade-in');

  // Cross-fade to prepka: equal power in the middle, one voice at the end.
  await page.evaluate(() => window.part.music.scene('prepka')); await page.waitForTimeout(900);
  st = await page.evaluate(state);
  let pl = playing(st);
  expect(pl.length === 2, `mid cross-fade both voices play (${pl.length})`);
  if (pl.length === 2) {
    const [a, b] = pl.map((v) => v.volume);
    expect(a > 0.5 && a < 0.85 && b > 0.5 && b < 0.85, `equal-power mid volumes (${a.toFixed(3)}, ${b.toFixed(3)})`);
    expect(Math.abs(a * a + b * b - 1) < 0.03, `power sum ~1 (${(a * a + b * b).toFixed(3)})`);
  }
  await page.waitForTimeout(1250);
  st = await page.evaluate(state); pl = playing(st);
  expect(pl.length === 1 && pl[0].src === 'lobby-time.mp3' && pl[0].loop === true && pl[0].volume > 0.98, `prepka track loops after cross-fade (${JSON.stringify(pl)})`);
  expect(st.audio.filter((a) => a.paused).length === 1, 'exactly one voice left playing after cross-fade');

  // Each island has its own looping track, chosen by mood.
  for (const [scene, file] of [['remotable', 'ocean.mp3'], ['na-sluh', 'relaxing-lounge-jazz.mp3'], ['stack', 'fragile.mp3'], ['night', 'soft-stillness.mp3'], ['bishkek', 'in-the-forest.mp3']]) {
    await page.evaluate((s) => window.part.music.scene(s), scene); await page.waitForTimeout(2100);
    st = await page.evaluate(state); pl = playing(st);
    expect(pl.length === 1 && pl[0].src === file && pl[0].loop === true && pl[0].volume > 0.98, `scene ${scene} -> ${file} looped (${JSON.stringify(pl)})`);
  }

  // Back to board: calm jazz playlist, next track after ended.
  await page.evaluate(() => window.part.music.scene('board')); await page.waitForTimeout(2100);
  st = await page.evaluate(state); pl = playing(st);
  expect(pl.length === 1 && BOARD_JAZZ.map((k) => TRACKS[k].file).includes(pl[0].src) && pl[0].loop === false, `board plays jazz without loop (${JSON.stringify(pl)})`);
  const firstIdx = BOARD_JAZZ.findIndex((k) => TRACKS[k].file === pl[0].src);
  await page.evaluate(() => window.__audios.find((a) => !a.paused).dispatchEvent(new Event('ended')));
  await page.waitForTimeout(2100);
  st = await page.evaluate(state); pl = playing(st);
  const nextFile = TRACKS[BOARD_JAZZ[(firstIdx + 1) % BOARD_JAZZ.length]].file;
  expect(pl.length === 1 && pl[0].src === nextFile, `ended track advances playlist to ${nextFile} (${JSON.stringify(pl)})`);

  // Hidden tab pauses, visible tab resumes.
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(200);
  st = await page.evaluate(state);
  expect(playing(st).length === 0, `hidden tab pauses all voices (${playing(st).length})`);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
  await page.waitForTimeout(500);
  st = await page.evaluate(state);
  expect(playing(st).length === 1, `visible tab resumes (${playing(st).length})`);

  // Failed file is skipped without uncaught errors: break the active island track.
  await page.evaluate(() => window.part.music.scene('night')); await page.waitForTimeout(2100);
  st = await page.evaluate(state);
  expect(playing(st).length === 1 && playing(st)[0].src === 'soft-stillness.mp3', 'night track before failure');
  await page.evaluate(() => { window.__audios.find((a) => !a.paused).src = '../music/no-such-track.mp3'; });
  await page.waitForTimeout(2400);
  st = await page.evaluate(state); pl = playing(st);
  expect(pl.length === 1 && pl[0].src === 'cool-vibes.mp3' && pl[0].volume > 0.95, `failed track skipped to fallback (${JSON.stringify(pl)})`);
  expect(pageErr.length === 0, `no uncaught errors on failed file (${pageErr.join(' ; ')})`);

  // Toggle off: silence and memory.
  await page.click('.nt-sound'); await page.waitForTimeout(250);
  st = await page.evaluate(state);
  expect(st.on === false && st.sound.pressed === 'false' && st.sound.label === 'Turn sound on', 'toggle off state');
  expect(playing(st).length === 0, `toggle off pauses everything (${playing(st).length})`);
  expect(st.store === 'off', `localStorage stores off (${st.store})`);
  expect(st.events.length === 2 && st.events[1].on === false, 'sound off event emitted');

  // Reload: silent before press even if stored choice was on; press plays.
  await page.evaluate(() => { try { localStorage.setItem('nt-music', 'on'); } catch {} });
  await page.reload(); await page.waitForSelector('body.ready'); await page.waitForTimeout(200);
  st = await page.evaluate(state);
  expect(st.audio.length === 0 && st.plays === 0 && st.on === false, 'after reload still silent before first press');
  await page.click('.nt-sound'); await page.waitForTimeout(400);
  st = await page.evaluate(state);
  expect(st.on === true && playing(st).length === 1 && st.store === 'on', 'after reload first press plays and stores choice');
  expect(errs.every((m) => /Failed to load resource|ERR_FILE_NOT_FOUND/.test(m)), `no script console errors in sound test (${errs.join(' ; ')})`);
  await page.close();
}

// ---- 2. Полный экран: кнопка, событие fullscreenchange (выход как по Escape), скрытие без API.
{
  console.log('\n== fullscreen ==');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = errsOf(page);
  await page.goto(url); await page.waitForSelector('body.ready'); await page.waitForTimeout(200);
  const fs = () => page.evaluate(() => {
    const b = document.querySelector('.nt-full');
    return { el: !!document.fullscreenElement, pressed: b.getAttribute('aria-pressed'), label: b.getAttribute('aria-label'), enter: getComputedStyle(b.querySelector('.nt-fs-enter')).display, exit: getComputedStyle(b.querySelector('.nt-fs-exit')).display };
  });
  let f = await fs();
  expect(f.el === false && f.pressed === 'false' && f.label === 'Enter full screen' && f.enter !== 'none' && f.exit === 'none', `fullscreen button initial (${JSON.stringify(f)})`);
  await page.click('.nt-full'); await page.waitForTimeout(300);
  f = await fs();
  expect(f.el === true && f.pressed === 'true' && f.label === 'Exit full screen' && f.enter === 'none' && f.exit !== 'none', `fullscreen in (${JSON.stringify(f)})`);
  await page.click('.nt-full'); await page.waitForTimeout(300);
  f = await fs();
  expect(f.el === false && f.pressed === 'false' && f.label === 'Enter full screen', `fullscreen out by button (${JSON.stringify(f)})`);
  await page.click('.nt-full'); await page.waitForTimeout(300);
  await page.evaluate(() => document.exitFullscreen()); await page.waitForTimeout(300);
  f = await fs();
  expect(f.el === false && f.pressed === 'false' && f.label === 'Enter full screen', `fullscreenchange from browser exit (Esc) syncs button (${JSON.stringify(f)})`);
  expect(errs.length === 0, `no console errors in fullscreen test (${errs.join(' ; ')})`);
  await page.close();

  const p2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p2.addInitScript(() => { try { Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined, configurable: true }); } catch {} });
  await p2.goto(url); await p2.waitForSelector('body.ready'); await p2.waitForTimeout(200);
  const noApi = await p2.evaluate(() => {
    const b = document.querySelector('.nt-full'); const s = document.querySelector('.nt-sound');
    return { supported: typeof document.documentElement.requestFullscreen, hidden: b.hidden, disp: getComputedStyle(b).display, right: s.getBoundingClientRect().right, soundVis: getComputedStyle(s).display !== 'none' };
  });
  expect(noApi.supported === 'undefined' || noApi.supported === 'undefined', `requestFullscreen missing in probe (${noApi.supported})`);
  expect(noApi.hidden === true && noApi.disp === 'none', `fullscreen button hidden without API (${JSON.stringify(noApi)})`);
  expect(noApi.soundVis === true, 'sound button still visible without fullscreen API');
  await p2.close();
}

// ---- 3. Угловые кнопки: не перекрывают элементы управления на 1440/768/375, размер 44+, подписи, фокус.
for (const [W, H] of SIZES) {
  const tag = `${W}x${H}`; console.log(`\n== corner ${tag} ==`);
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errs = errsOf(page);
  await page.goto(url); await page.waitForSelector('body.ready'); await page.waitForTimeout(200);
  const settle = () => page.waitForTimeout(360);
  const reset = () => page.evaluate(() => { const u = window.part.ui; u.setHolding(false); u.setBusy(false); u.closeRules(); });
  const states = [
    ['box', async () => { await reset(); await page.evaluate(() => { const u = window.part.ui; if (u.root.dataset.screen === 'inside') u.closeProject(); u.setScreen('box'); }); }],
    ['board', async () => { await reset(); await page.evaluate(() => { const u = window.part.ui; if (u.root.dataset.screen === 'inside') u.closeProject(); u.setScreen('board'); }); }],
    ['board-busy', async () => { await reset(); await page.evaluate(() => { const u = window.part.ui; u.setScreen('board'); u.setBusy(true); }); }],
    ['board-menu', async () => { await reset(); await page.evaluate(() => { const u = window.part.ui; u.setScreen('board'); document.querySelector('button[data-act="projects"]').click(); }); }],
    ['holding', async () => { await reset(); await page.evaluate(() => { const u = window.part.ui; u.setScreen('board'); u.setHolding(true); }); }],
    ['inside', async () => { await reset(); await page.evaluate(() => { window.part.ui.openProject('remotable'); }); }],
    ['inside-busy', async () => { await reset(); await page.evaluate(() => { const u = window.part.ui; u.openProject('remotable'); u.setBusy(true); }); }],
    ['stack', async () => { await reset(); await page.evaluate(() => { window.part.ui.openProject('stack'); }); }],
    ['rules', async () => { await reset(); await page.evaluate(() => { const u = window.part.ui; u.openProject('remotable'); u.closeProject(); u.openRules(); }); }],
    ['rules-credits', async () => { await page.evaluate(() => { const d = document.querySelector('.nt-credits'); d.open = true; document.querySelector('.nt-sheet-body').scrollTop = 9999; }); }],
  ];
  for (const [name, go] of states) {
    await go(); await settle();
    const a = await page.evaluate(audit);
    expect(a.corner.length === 2, `${tag} ${name}: both corner buttons present (${a.corner.length})`);
    for (const b of a.corner) {
      expect(b.vis, `${tag} ${name}: ${b.cls} visible`);
      expect(b.w >= 44 && b.h >= 44, `${tag} ${name}: ${b.cls} touch target ${b.w}x${b.h}`);
      expect(b.l >= -0.5 && b.t >= -0.5 && b.r <= a.vw + 0.5 && b.b <= a.vh + 0.5, `${tag} ${name}: ${b.cls} inside viewport`);
      expect(/^(true|false)$/.test(b.pressed || ''), `${tag} ${name}: ${b.cls} aria-pressed`);
      expect(/^[A-Za-z ]+$/.test(b.label) && b.label.length > 3, `${tag} ${name}: ${b.cls} English aria-label (${b.label})`);
    }
    if (a.corner.length === 2) expect(!hit(a.corner[0], a.corner[1]), `${tag} ${name}: corner buttons do not overlap each other`);
    for (const c of a.corner) {
      for (const ctl of a.ctrls) expect(!hit(c, ctl), `${tag} ${name}: corner ${c.cls} overlaps control "${ctl.text}"`);
      if (name.startsWith('rules')) expect(!hit(c, a.title), `${tag} ${name}: corner ${c.cls} overlaps rules title`);
    }
    expect(a.sw <= a.vw, `${tag} ${name}: no horizontal overflow (${a.sw} > ${a.vw})`);
  }
  expect(errs.length === 0, `${tag}: no console errors (${errs.join(' ; ')})`);
  await page.close();
}

// Focus ring on corner buttons via keyboard.
{
  console.log('\n== corner focus ==');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(url); await page.waitForSelector('body.ready'); await page.waitForTimeout(200);
  const seen = [];
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => { const ae = document.activeElement; const cs = getComputedStyle(ae); return { cls: String(ae.className || ae.dataset.act || ae.tagName), style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) || 0 }; });
    seen.push(r);
    if (r.cls.includes('nt-sound') && r.cls.includes('nt-full')) break;
  }
  for (const cls of ['nt-sound', 'nt-full']) {
    const r = seen.find((s) => String(s.cls).includes(cls));
    expect(!!r && r.style !== 'none' && r.width >= 2, `keyboard focus ring visible on ${cls} (${JSON.stringify(r)})`);
  }
  await page.close();
}

// ---- 4. Карточки stack, night, bishkek: тексты, цвет острова, контраст, строка setNote без прыжка.
const CARD = {
  stack: { title: 'Stack', lead: 'What I work with.', text: 'TypeScript, React, Next.js, Node.js, Python, PostgreSQL, Supabase, Docker. Touch a thing on the line.', more: '', note: 'React', accent: 'rgb(11, 107, 74)' },
  night: { title: 'Up late since 2018', lead: '', text: 'In 2018 I saw how real programmers work, and I wanted to do that too. So I started staying up at night, chasing bugs in my first projects.', more: 'There are three on this screen. Grab the flashlight.', note: '2 of 3', accent: 'rgb(38, 42, 94)' },
  bishkek: { title: 'Bishkek', lead: '', text: "I'm Alisher, 23, a full-stack developer from Bishkek, Kyrgyzstan. The clock shows my time.", more: '', note: '', accent: 'rgb(242, 164, 143)' },
};
for (const [W, H] of [[1440, 900], [375, 812]]) {
  const tag = `cards ${W}x${H}`; console.log(`\n== ${tag} ==`);
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errs = errsOf(page);
  await page.goto(url); await page.waitForSelector('body.ready'); await page.waitForTimeout(200);
  for (const id of Object.keys(CARD)) {
    const exp = CARD[id];
    await page.evaluate((pid) => window.part.ui.openProject(pid), id); await page.waitForTimeout(380);
    const read = () => page.evaluate(() => {
      const u = window.part.ui.root, card = u.querySelector('.nt-card');
      const box = (el) => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height, l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      const name = u.querySelector('.nt-name'), note = u.querySelector('.nt-note'), back = u.querySelector('.nt-back'), link = u.querySelector('.nt-open-link');
      const cs = (el) => getComputedStyle(el);
      return {
        screen: u.dataset.screen, panelOn: u.querySelector('.nt-panel').classList.contains('is-on'), panelInert: u.querySelector('.nt-panel').inert,
        title: name.textContent, titleColor: cs(name).color, bg: cs(card).backgroundColor, borderTop: cs(card).borderTopColor,
        lead: u.querySelector('.nt-lead').hidden ? '' : u.querySelector('.nt-lead').textContent,
        text: u.querySelector('.nt-what-text').textContent, more: u.querySelector('.nt-text2').hidden ? '' : u.querySelector('.nt-text2').textContent,
        note: note.hidden ? null : note.textContent, noteH: note.hidden ? 0 : note.getBoundingClientRect().height,
        linkHidden: link.hidden || link.getClientRects().length === 0,
        backBg: cs(back).backgroundColor, backColor: cs(back).color, bodyColor: cs(u.querySelector('.nt-what-text')).color, moreColor: cs(u.querySelector('.nt-text2')).color,
        card: box(card), back: box(back), buttons: [...card.querySelectorAll('button, a[href]')].filter((el) => !el.hidden && el.getClientRects().length).map((el) => el.textContent.trim()),
        focusInCard: card.contains(document.activeElement), sw: document.documentElement.scrollWidth, cardSW: card.scrollWidth, cardCW: card.clientWidth, cardOY: cs(card).overflowY,
      };
    });
    let c = await read();
    expect(c.screen === 'inside' && c.panelOn && !c.panelInert, `${tag} ${id}: opens same panel`);
    expect(c.title === exp.title, `${tag} ${id}: title "${c.title}"`);
    expect(c.lead === exp.lead, `${tag} ${id}: lead "${c.lead}"`);
    expect(c.text === exp.text, `${tag} ${id}: text`);
    expect(c.more === exp.more, `${tag} ${id}: second paragraph "${c.more}"`);
    expect(c.note === '', `${tag} ${id}: note empty by default (${JSON.stringify(c.note)})`);
    expect(c.linkHidden === true, `${tag} ${id}: no project link`);
    expect(c.borderTop === exp.accent, `${tag} ${id}: card uses island colour (${c.borderTop})`);
    expect(c.backBg === exp.accent, `${tag} ${id}: island button uses island colour (${c.backBg})`);
    expect(contrast(c.titleColor, c.bg) >= 4.5, `${tag} ${id}: title contrast ${contrast(c.titleColor, c.bg).toFixed(2)}`);
    expect(contrast(c.bodyColor, c.bg) >= 4.5, `${tag} ${id}: body contrast ${contrast(c.bodyColor, c.bg).toFixed(2)}`);
    if (exp.more) expect(contrast(c.moreColor, c.bg) >= 4.5, `${tag} ${id}: second paragraph contrast`);
    expect(contrast(c.backColor, c.backBg) >= 4.5, `${tag} ${id}: island button contrast ${contrast(c.backColor, c.backBg).toFixed(2)}`);
    expect(c.buttons.length === 1 && c.buttons[0] === 'Back to the board', `${tag} ${id}: only Back button (${c.buttons.join(', ')})`);
    expect(!c.buttons.some((t) => /telegram/i.test(t)), `${tag} ${id}: no Telegram button without the link in ui.js`);
    const h0 = c.card.h, nh0 = c.noteH;
    await page.evaluate((t) => window.part.ui.setNote(t), exp.note); await page.waitForTimeout(80);
    c = await read();
    expect(c.note === exp.note, `${tag} ${id}: setNote shows "${c.note}"`);
    expect(Math.abs(c.card.h - h0) <= 0.6 && Math.abs(c.noteH - nh0) <= 0.6, `${tag} ${id}: no layout jump on setNote (${h0} -> ${c.card.h})`);
    if (W === 375) {
      expect(Math.abs(c.card.b - H) <= 1, `${tag} ${id}: bottom sheet touches bottom (${c.card.b})`);
      expect(c.card.h <= H * 0.46 + 1, `${tag} ${id}: sheet <= 46dvh (${c.card.h})`);
      expect(['auto', 'scroll'].includes(c.cardOY), `${tag} ${id}: sheet scrolls inside`);
    }
    expect(c.sw <= W && c.cardSW <= c.cardCW + 1, `${tag} ${id}: no horizontal overflow`);
    expect(c.card.l >= -0.5 && c.card.r <= W + 0.5 && c.card.t >= -0.5, `${tag} ${id}: card inside viewport`);
    expect(c.focusInCard, `${tag} ${id}: focus in card`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(340);
    const closed = await page.evaluate(() => ({ screen: window.part.ui.root.dataset.screen, panelOn: window.part.ui.root.querySelector('.nt-panel').classList.contains('is-on') }));
    expect(closed.screen === 'board' && !closed.panelOn, `${tag} ${id}: Escape closes panel`);
  }
  const bad = await page.evaluate(() => window.part.ui.openProject('nowhere'));
  expect(bad === false, `${tag}: unknown id rejected`);
  expect(errs.length === 0, `${tag}: no console errors (${errs.join(' ; ')})`);
  await page.close();
}

// ---- 5. Подписи в правилах: Credits, ссылки, фокус внутри листа.
{
  console.log('\n== credits ==');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = errsOf(page);
  await page.goto(url); await page.waitForSelector('body.ready'); await page.waitForTimeout(200);
  await page.evaluate(() => { const u = window.part.ui; u.setScreen('board'); u.openRules(); }); await page.waitForTimeout(380);
  let cr = await page.evaluate(() => {
    const u = window.part.ui.root, d = u.querySelector('.nt-credits');
    return { exists: !!d, inSheet: !!d.closest('.nt-sheet'), open: d.open, visLinks: [...d.querySelectorAll('a')].filter((a) => a.getClientRects().length && getComputedStyle(a).display !== 'none').length, summary: d.querySelector('summary').textContent, afterWin: !!(u.querySelector('.nt-win').compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING) };
  });
  expect(cr.exists && cr.inSheet && cr.open === false && cr.visLinks === 0 && cr.summary === 'Credits' && cr.afterWin, `credits block at end of rules, collapsed (${JSON.stringify(cr)})`);
  await page.click('.nt-credits summary'); await page.waitForTimeout(200);
  cr = await page.evaluate(async () => {
    const d = document.querySelector('.nt-credits');
    return {
      open: d.open, text: d.textContent.replace(/\s+/g, ' ').trim(),
      links: [...d.querySelectorAll('a')].map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') })),
    };
  });
  expect(cr.open === true, 'credits opens');
  const hasLink = (part) => cr.links.some((l) => l.href.includes(part));
  expect(hasLink('sketchfab.com/3d-models/0ab14bf98e754f8d90fe1bf1c84ca66c') && /3d modelling my cat: Fripouille/.test(cr.text) && /guillaume\.bolis/.test(cr.text), 'cat credit link and author');
  expect(hasLink('sketchfab.com/3d-models/first-person-hands-rigged-547a45535f0c4fe787948f7a7a6a88db') && /First Person hands rigged/.test(cr.text) && /davidfischer/.test(cr.text), 'hands credit link and author');
  expect(hasLink('polyhaven.com') && /Poly Haven/.test(cr.text) && /CC0/.test(cr.text), 'Poly Haven CC0 credit');
  expect(cr.links.some((l) => l.href === 'https://creativecommons.org/licenses/by/4.0/') && /CC BY 4\.0/.test(cr.text) && /modified/i.test(cr.text), 'CC BY 4.0 license link and modified note');
  for (const [id, t] of Object.entries(TRACKS)) {
    expect(cr.text.includes(t.title) && cr.text.includes(t.author), `track credit ${t.title} — ${t.author}`);
    expect(cr.links.some((l) => l.href === t.url), `track link ${t.title} -> ${t.url}`);
  }
  expect(cr.links.every((l) => l.target === '_blank' && /noopener/.test(l.rel || '')), 'credit links open safely in new tab');
  // Focus trap includes summary and links when open, stays inside sheet.
  await page.evaluate(() => document.querySelector('.nt-close').focus());
  await page.keyboard.press('Tab');
  let act = await page.evaluate(() => ({ tag: document.activeElement.tagName, text: document.activeElement.textContent.trim().slice(0, 30), inSheet: !!document.activeElement.closest('.nt-sheet') }));
  expect(act.inSheet && act.tag === 'SUMMARY', `Tab from Close reaches Credits summary (${JSON.stringify(act)})`);
  await page.keyboard.press('Tab');
  act = await page.evaluate(() => ({ tag: document.activeElement.tagName, href: document.activeElement.getAttribute('href'), inSheet: !!document.activeElement.closest('.nt-sheet') }));
  expect(act.inSheet && act.tag === 'A' && !!act.href, `Tab from summary reaches first credits link (${JSON.stringify(act)})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(320);
  expect(await page.evaluate(() => !document.querySelector('.nt-rules').classList.contains('is-on') && document.activeElement.dataset.act === 'rules'), 'Escape closes rules from credits and returns focus');
  expect(errs.length === 0, `no console errors in credits test (${errs.join(' ; ')})`);
  await page.close();
}

await browser.close();
console.log(`\nПроверок: ${checks}, ошибок: ${fails.length}`);
if (fails.length) { console.log(fails.map((f) => ' - ' + f).join('\n')); process.exit(1); }
console.log('check-sound: ok');
