// Проверка слоя интерфейса: node tools/game/check-ui.mjs
// Открывает mockups/parts/ui.html в Chrome на 1440x900, 768x1024 и 375x812: вёрстка, фокус, клавиатура, события.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';

const dir = '.work/parts/ui'; fs.mkdirSync(dir, { recursive: true });
const url = pathToFileURL(path.resolve('mockups/parts/ui.html')).href;
const SIZES = [[1440, 900], [768, 1024], [375, 812]];
const RULES_HEADS = ['How to play', '1. Roll', '2. Land', '3. Mind the cat', 'In the box', 'How to win'];
const RULES_TEXT = [
  'A game about chores you do only once.',
  '1 player, 5 minutes',
  'Throw both dice and move your figure along the path. In a hurry? Tap any island and go straight to it.',
  'Stop on an island and look inside. Three of them are finished projects:',
  'The cat may lie down on any field. Do not argue. Pet the cat, and it will leave when it is ready.',
  '1 figure with button eyes',
  '1 cat (not included, came by itself)',
  'Reach Finish, close the box and write to Alisher.',
];
const PROJECT = {
  prepka: {
    name: 'Prepka', lead: 'Plan meals for the week.',
    what: 'A weekly menu, a shopping list and a cooking plan around your calories and budget.',
    label: 'Open Prepka', url: 'https://meal-prep-orpin-one.vercel.app',
  },
  remotable: {
    name: 'Remotable', lead: 'Find a remote job.',
    what: 'Tech jobs from ten sources in one list, checked against your stack.',
    label: 'Open Remotable', url: 'https://remotable-beta.vercel.app',
  },
  'na-sluh': {
    name: 'Na sluh', lead: 'Pick a podcast.',
    what: 'Four questions, three things to listen to while your hands are busy. In Russian.',
    label: 'Open Na sluh', url: 'https://na-sluh.vercel.app',
  },
};

let checks = 0; const fails = [];
function expect(cond, msg) { checks++; if (!cond) { fails.push(msg); console.log('  FAIL', msg); } }

const measure = (page) => page.evaluate(() => {
  const root = window.part.ui.root;
  const eff = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; };
  const visible = (el) => {
    if (el.closest('[inert]') || el.hidden) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || el.getClientRects().length === 0) return false;
    return eff(el) > 0.9;
  };
  const round = (r) => ({ x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height });
  const rect = (sel) => { const el = root.querySelector(sel); return el ? round(el.getBoundingClientRect()) : null; };
  const ctrls = [...root.querySelectorAll('button, a[href]')].filter(visible).map((el) => {
    const cs = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(), text: el.textContent.trim(), act: el.dataset.act || '', go: el.dataset.go || '',
      ...round(el.getBoundingClientRect()), radius: cs.borderTopLeftRadius, bg: cs.backgroundColor, shadow: cs.boxShadow,
    };
  });
  const card = root.querySelector('.nt-card');
  const ae = document.activeElement, acs = ae && ae.nodeType === 1 ? getComputedStyle(ae) : null;
  const panel = root.querySelector('.nt-panel');
  return {
    screen: root.dataset.screen, busy: root.dataset.busy,
    rootH: root.getBoundingClientRect().height,
    sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, iw: innerWidth, ih: innerHeight, sy: window.scrollY,
    ctrls, rects: { bar: rect('.nt-bar'), dock: rect('.nt-dock'), card: rect('.nt-card'), sheet: rect('.nt-sheet'), skip: rect('.nt-skip'), menu: rect('.nt-menu') },
    cardScroll: { sw: card.scrollWidth, cw: card.clientWidth, sh: card.scrollHeight, ch: card.clientHeight, oy: getComputedStyle(card).overflowY },
    active: {
      tag: ae ? ae.tagName.toLowerCase() : '', text: ae ? (ae.textContent || '').trim().slice(0, 48) : '',
      act: ae?.dataset?.act || '', go: ae?.dataset?.go || '', cls: typeof ae?.className === 'string' ? ae.className : '',
      inPanel: !!(ae && ae.closest('.nt-panel') && !panel.inert), inRules: !!(ae && ae.closest('.nt-sheet')), inMenu: !!(ae && ae.closest('.nt-menu')),
      outlineStyle: acs ? acs.outlineStyle : '', outlineW: acs ? (parseFloat(acs.outlineWidth) || 0) : 0,
    },
    live: root.querySelector('.nt-live').textContent, liveAttr: root.querySelector('.nt-live').getAttribute('aria-live'),
    dice: root.querySelectorAll('.nt-die').length,
    menuOn: root.querySelector('.nt-menu').classList.contains('is-on'), menuInert: root.querySelector('.nt-menu').inert,
    expanded: root.querySelector('.nt-projects').getAttribute('aria-expanded'),
    rulesOn: root.querySelector('.nt-rules').classList.contains('is-on'), rulesInert: root.querySelector('.nt-rules').inert,
    panelOn: panel.classList.contains('is-on'), panelInert: panel.inert,
    skipOn: root.querySelector('.nt-skip').classList.contains('is-on'), skipInert: root.querySelector('.nt-skip').inert,
    events: window.part.events.slice(), fonts: document.fonts.check('16px Dela'),
    cardText: card.textContent.replace(/\s+/g, ' ').trim(),
    link: (() => { const a = root.querySelector('.nt-open-link'); return { href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel'), text: a.textContent.trim() }; })(),
    rulesText: root.querySelector('.nt-sheet').textContent.replace(/\s+/g, ' ').trim(),
    heads: [...root.querySelectorAll('.nt-sheet h1, .nt-sheet h2')].map((h) => h.textContent.trim()),
  };
});

const browser = await chromium.launch({ channel: 'chrome' });
for (const [W, H] of SIZES) {
  const tag = `${W}x${H}`;
  console.log(`\n== ${tag} ==`);
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForSelector('body.ready');
  await page.waitForFunction(() => !!(window.part && window.part.ui && window.part.ui.root));
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.waitForTimeout(360);
  const shot = (name) => page.screenshot({ path: `${dir}/ui-${W}-${name}.png` });
  const states = [];

  if (tag === '1440x900') {
    const st = await page.evaluate(() => {
      const css = document.getElementById('nt-ui-style').textContent;
      const root = window.part.ui.root;
      return {
        css, grad: /gradient\(/i.test(css), blur: /backdrop-filter/i.test(css), upper: /text-transform\s*:\s*uppercase/i.test(css),
        reduced: /prefers-reduced-motion\s*:\s*reduce/.test(css), dvh: /100dvh/.test(css), safe: /safe-area-inset/.test(css),
        headFont: getComputedStyle(root.querySelector('.nt-name')).fontFamily,
        btnFont: getComputedStyle(root.querySelector('.nt-open')).fontFamily,
        live: root.querySelector('.nt-live').getAttribute('aria-live'),
      };
    });
    expect(!st.grad, 'css: no gradients');
    expect(!st.blur, 'css: no glass blur');
    expect(!st.upper, 'css: no uppercase labels');
    expect(st.reduced, 'css: reduced motion rule present');
    expect(st.dvh && st.safe, 'css: 100dvh and safe-area insets used');
    expect(/^"?Dela"?,/.test(st.headFont), `css: project heading uses Dela (${st.headFont})`);
    expect(/^"?Dela"?,/.test(st.btnFont), `css: token button uses Dela (${st.btnFont})`);
    expect(st.live === 'polite', 'aria-live polite on live region');
  }

  function checkLayout(m, label) {
    expect(m.iw === W && m.ih === H, `${label}: viewport ${m.iw}x${m.ih}`);
    expect(Math.abs(m.rootH - H) <= 1, `${label}: root fills 100dvh (${m.rootH})`);
    expect(m.sw <= W && m.bw <= W, `${label}: no horizontal overflow (doc ${m.sw}, body ${m.bw}, viewport ${W})`);
    expect(m.sy === 0, `${label}: page not scrolled (${m.sy})`);
    for (const c of m.ctrls) {
      const name = `${label}: "${c.text}"`;
      expect(c.h >= 44, `${name} is ${c.h.toFixed(1)}px tall, need >= 44`);
      expect(c.x >= -0.5 && c.y >= -0.5 && c.r <= W + 0.5 && c.b <= H + 0.5,
        `${name} outside viewport (${c.x.toFixed(1)},${c.y.toFixed(1)}..${c.r.toFixed(1)},${c.b.toFixed(1)})`);
    }
  }
  const ring = (m) => m.active.outlineStyle !== 'none' && m.active.outlineW >= 2;

  // Служебные кнопки страницы переключают экраны, затем прячутся ради чистых снимков.
  const dev = await page.evaluate(() => [...document.querySelectorAll('nav.ui-dev button')].map((b) => b.dataset.dev));
  expect(['box', 'board', 'inside'].every((k) => dev.includes(k)), `${tag}: ui-page has screen buttons (${dev.join(',')})`);
  let m;
  await page.click('nav.ui-dev button[data-dev="board"]'); await page.waitForTimeout(300);
  m = await measure(page); expect(m.screen === 'board', `${tag}: dev button opens board (${m.screen})`);
  await page.click('nav.ui-dev button[data-dev="inside"]'); await page.waitForTimeout(300);
  m = await measure(page); expect(m.screen === 'inside' && m.panelOn, `${tag}: dev button opens inside (${m.screen})`);
  await page.click('nav.ui-dev button[data-dev="box"]'); await page.waitForTimeout(300);
  m = await measure(page); expect(m.screen === 'box', `${tag}: dev button opens box (${m.screen})`);
  await page.addStyleTag({ content: 'nav.ui-dev{display:none!important}' });

  // Экран коробки.
  await page.evaluate(() => { const u = window.part.ui; u.setBusy(false); u.setScreen('box'); });
  await page.waitForTimeout(340);
  m = await measure(page);
  checkLayout(m, `${tag} box`); states.push('box');
  expect(m.fonts, `${tag}: Dela font loaded`);
  expect(m.ctrls.length === 1 && m.ctrls[0].text === 'Open the box', `${tag} box: only "Open the box" (${m.ctrls.map((c) => c.text).join(', ')})`);
  if (m.ctrls.length === 1) {
    const b = m.ctrls[0];
    expect(b.bg === 'rgb(207, 47, 23)', `${tag} box: red solid token (${b.bg})`);
    expect(b.radius === '10px', `${tag} box: radius 10px (${b.radius})`);
    expect(/0px 2px 0px/.test(b.shadow), `${tag} box: 2px bottom edge (${b.shadow})`);
  }
  expect(m.rects.dock.y >= H * 0.6, `${tag} box: control in bottom area (top ${m.rects.dock.y.toFixed(1)})`);
  await shot('box');

  // Старт: событие и переход на поле.
  await page.click('button[data-act="start"]');
  await page.mouse.move(4, 4);
  await page.waitForTimeout(360);
  m = await measure(page);
  expect(m.events.some((e) => e.type === 'start'), `${tag}: start event fired`);
  expect(m.screen === 'board', `${tag}: board after start (${m.screen})`);
  expect(m.active.act === 'roll', `${tag}: focus moved to Roll after start (${m.active.act || m.active.text})`);

  // Поле без броска.
  checkLayout(m, `${tag} board`); states.push('board');
  expect(m.ctrls.length === 3 && ['Roll the dice', 'Projects', 'Rules'].every((t) => m.ctrls.some((c) => c.text === t)),
    `${tag} board: Roll, Projects, Rules (${m.ctrls.map((c) => c.text).join(', ')})`);
  for (const c of m.ctrls) {
    expect(c.radius === '10px' && /0px 2px 0px/.test(c.shadow), `${tag} board: "${c.text}" token radius/edge (${c.radius}, ${c.shadow})`);
  }
  expect(m.rects.bar.y >= H * 0.6, `${tag} board: bar in bottom area (top ${m.rects.bar.y.toFixed(1)})`);
  expect(!m.skipOn && m.skipInert && !m.ctrls.some((c) => c.text === 'Skip'), `${tag} board: Skip hidden while not busy`);
  await shot('board');

  // Порядок табуляции и видимое кольцо фокуса.
  await page.evaluate(() => document.querySelector('button[data-act="roll"]').focus());
  await page.keyboard.press('Tab'); m = await measure(page);
  expect(m.active.act === 'projects', `${tag}: Tab Roll -> Projects (${m.active.act || m.active.text})`);
  expect(ring(m), `${tag}: focus ring on Projects (${m.active.outlineStyle} ${m.active.outlineW})`);
  await page.keyboard.press('Tab'); m = await measure(page);
  expect(m.active.act === 'rules', `${tag}: Tab Projects -> Rules (${m.active.act || m.active.text})`);
  expect(ring(m), `${tag}: focus ring on Rules (${m.active.outlineStyle} ${m.active.outlineW})`);
  await page.keyboard.press('Shift+Tab'); m = await measure(page);
  expect(m.active.act === 'projects', `${tag}: Shift+Tab Rules -> Projects (${m.active.act || m.active.text})`);
  await page.keyboard.press('Shift+Tab'); m = await measure(page);
  expect(m.active.act === 'roll', `${tag}: Shift+Tab Projects -> Roll (${m.active.act || m.active.text})`);
  expect(ring(m), `${tag}: focus ring on Roll (${m.active.outlineStyle} ${m.active.outlineW})`);

  // Бросок: событие, кубики, озвучка.
  await page.click('button[data-act="roll"]');
  await page.waitForTimeout(300);
  m = await measure(page);
  expect(m.events.filter((e) => e.type === 'roll').length === 1, `${tag}: roll event fired once`);
  expect(m.dice === 2, `${tag}: two dice shown (${m.dice})`);
  expect(/^Rolled [1-6] and [1-6]\.$/.test(m.live), `${tag}: live region dice text "${m.live}"`);
  expect(m.liveAttr === 'polite', `${tag}: live region aria-live=${m.liveAttr}`);
  checkLayout(m, `${tag} board+dice`); states.push('board+dice');
  expect(m.rects.bar.y >= H * 0.6, `${tag} board+dice: bar still in bottom area (top ${m.rects.bar.y.toFixed(1)})`);
  await shot('board-roll');

  await page.evaluate(() => window.part.ui.say('Moving to Prepka.'));
  await page.waitForTimeout(90);
  m = await measure(page);
  expect(m.live === 'Moving to Prepka.', `${tag}: say() announces move "${m.live}"`);

  // Занятость: кнопка Skip видна только при busy.
  await page.evaluate(() => window.part.ui.setBusy(true));
  await page.waitForTimeout(280);
  m = await measure(page);
  expect(m.skipOn && !m.skipInert && m.ctrls.some((c) => c.text === 'Skip'), `${tag}: Skip visible while busy`);
  checkLayout(m, `${tag} busy`); states.push('busy');
  await shot('busy');
  await page.click('button.nt-skip');
  await page.waitForTimeout(320);
  m = await measure(page);
  expect(m.events.some((e) => e.type === 'skip'), `${tag}: skip event fired`);
  expect(!m.skipOn && m.skipInert && !m.ctrls.some((c) => c.text === 'Skip'), `${tag}: Skip hidden after busy=false`);

  // Лист правил.
  await page.click('button[data-act="rules"]');
  await page.waitForTimeout(380);
  m = await measure(page);
  expect(m.events.filter((e) => e.type === 'rules').length === 1, `${tag}: rules event fired`);
  expect(m.rulesOn && !m.rulesInert, `${tag}: rules sheet open`);
  expect(m.active.inRules, `${tag}: focus inside rules dialog (${m.active.tag} ${m.active.text})`);
  for (const h of RULES_HEADS) expect(m.heads.includes(h), `${tag} rules: heading "${h}" (${m.heads.join(' / ')})`);
  for (const t of RULES_TEXT) expect(m.rulesText.includes(t), `${tag} rules: text "${t.slice(0, 40)}"`);
  expect(m.ctrls.length === 1 && m.ctrls[0].text === 'Close', `${tag} rules: only Close is active (${m.ctrls.map((c) => c.text).join(', ')})`);
  checkLayout(m, `${tag} rules`); states.push('rules');
  await shot('rules');
  await page.keyboard.press('Tab'); m = await measure(page);
  expect(m.active.inRules, `${tag} rules: Tab stays inside dialog (${m.active.tag} ${m.active.text})`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  m = await measure(page);
  expect(!m.rulesOn && m.rulesInert, `${tag}: Escape closes rules`);
  expect(m.active.act === 'rules', `${tag}: focus returned to Rules button (${m.active.act || m.active.text})`);
  expect(m.events.filter((e) => e.type === 'rules').length === 1, `${tag}: rules event not repeated on close`);

  // Меню проектов с клавиатуры.
  await page.evaluate(() => document.querySelector('button[data-act="projects"]').focus());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(260);
  m = await measure(page);
  expect(m.menuOn && !m.menuInert && m.expanded === 'true', `${tag}: menu opens from keyboard`);
  expect(m.active.go === 'prepka', `${tag}: menu focuses first item (${m.active.go || m.active.text})`);
  expect(m.ctrls.length === 6, `${tag} menu: 3 board controls + 3 projects (${m.ctrls.length})`);
  checkLayout(m, `${tag} menu`); states.push('menu');
  await shot('menu');
  await page.keyboard.press('ArrowDown'); m = await measure(page);
  expect(m.active.go === 'remotable', `${tag}: ArrowDown -> Remotable (${m.active.go || m.active.text})`);
  await page.keyboard.press('ArrowDown'); m = await measure(page);
  expect(m.active.go === 'na-sluh', `${tag}: ArrowDown -> Na sluh (${m.active.go || m.active.text})`);
  await page.keyboard.press('ArrowDown'); m = await measure(page);
  expect(m.active.go === 'prepka', `${tag}: ArrowDown wraps to Prepka (${m.active.go || m.active.text})`);
  await page.keyboard.press('ArrowUp'); m = await measure(page);
  expect(m.active.go === 'na-sluh', `${tag}: ArrowUp wraps to Na sluh (${m.active.go || m.active.text})`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(240);
  m = await measure(page);
  expect(!m.menuOn && m.menuInert && m.expanded === 'false', `${tag}: Escape closes menu`);
  expect(m.active.act === 'projects', `${tag}: focus returned to Projects after menu (${m.active.act || m.active.text})`);

  // Выбор проекта из меню: событие go и панель Remotable.
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(220);
  m = await measure(page);
  expect(m.menuOn && m.active.go === 'prepka', `${tag}: ArrowDown on Projects opens menu (${m.menuOn}, ${m.active.go})`);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(380);
  m = await measure(page);
  expect(m.events.filter((e) => e.type === 'go' && e.id === 'remotable').length === 1, `${tag}: go event with island id remotable`);
  expect(!m.menuOn && m.menuInert && m.expanded === 'false', `${tag}: menu closed after choice`);
  expect(m.screen === 'inside' && m.panelOn && !m.panelInert, `${tag}: panel opened after go (${m.screen})`);
  expect(m.active.inPanel, `${tag}: focus moved into panel (${m.active.tag} ${m.active.text})`);

  async function checkPanel(mm, id, label, name) {
    const p = PROJECT[id];
    expect(mm.cardText.includes(p.name), `${label}: name ${p.name}`);
    expect(mm.cardText.includes(p.lead), `${label}: one-line description`);
    expect(mm.cardText.includes(p.what) && mm.cardText.includes('What it does'), `${label}: what it does`);
    expect(mm.cardText.includes('Back to the board'), `${label}: Back to the board`);
    expect(mm.link.href === p.url && mm.link.text === p.label && mm.link.target === '_blank' && /noopener/.test(mm.link.rel || ''),
      `${label}: link ${p.label} -> ${mm.link.href} (${mm.link.text}, ${mm.link.target})`);
    expect(mm.cardScroll.sw <= mm.cardScroll.cw + 1, `${label}: no inner horizontal overflow (${mm.cardScroll.sw} > ${mm.cardScroll.cw})`);
    expect(mm.ctrls.some((c) => c.text === p.label) && mm.ctrls.some((c) => c.text === 'Back to the board'), `${label}: two panel buttons visible`);
    if (W >= 600 && H > W) { // планшет стоймя
      expect(Math.abs(mm.rects.card.x + mm.rects.card.w / 2 - W / 2) <= 1, `${label}: card centred`);
      expect(mm.rects.card.w <= 600.5, `${label}: card max 600px (${mm.rects.card.w.toFixed(1)})`);
      expect(H - mm.rects.card.b >= 15, `${label}: gap below card (${mm.rects.card.b.toFixed(1)} of ${H})`);
      expect(mm.rects.card.h <= H * 0.38 + 1, `${label}: card <= 38dvh (${mm.rects.card.h.toFixed(1)} of ${H})`);
    } else if (W > 760) {
      expect(mm.rects.card.x >= W * 2 / 3 - 1, `${label}: card in right third (left ${mm.rects.card.x.toFixed(1)}, third ${(W * 2 / 3).toFixed(1)})`);
      expect(mm.rects.card.w <= 400.5, `${label}: card max 400px (${mm.rects.card.w.toFixed(1)})`);
    } else {
      expect(Math.abs(mm.rects.card.b - H) <= 1, `${label}: bottom sheet touches bottom (${mm.rects.card.b.toFixed(1)})`);
      expect(mm.rects.card.h <= H * 0.46 + 1, `${label}: sheet <= 46dvh (${mm.rects.card.h.toFixed(1)} of ${H})`);
      expect(['auto', 'scroll'].includes(mm.cardScroll.oy), `${label}: sheet scrolls inside (${mm.cardScroll.oy})`);
    }
    checkLayout(mm, label);
    await shot(name);
  }

  await checkPanel(m, 'remotable', `${tag} inside remotable`, 'inside-remotable'); states.push('inside-remotable');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(340);
  m = await measure(page);
  expect(!m.panelOn && m.panelInert && m.screen === 'board', `${tag}: Escape closes panel (${m.screen}, ${m.panelOn})`);
  expect(m.events.some((e) => e.type === 'exit'), `${tag}: exit event on Escape from panel`);
  expect(m.active.act === 'projects', `${tag}: focus returned to Projects after panel (${m.active.act || m.active.text})`);

  // Остальные проекты: Prepka и Na sluh.
  for (const id of ['prepka', 'na-sluh']) {
    await page.evaluate((pid) => window.part.ui.openProject(pid), id);
    await page.waitForTimeout(380);
    m = await measure(page);
    expect(m.active.inPanel, `${tag} inside ${id}: focus moved into panel (${m.active.tag} ${m.active.text})`);
    await checkPanel(m, id, `${tag} inside ${id}`, `inside-${id}`);
    states.push(`inside-${id}`);
    if (id === 'na-sluh') {
      await page.click('button.nt-back');
      await page.waitForTimeout(360);
      m = await measure(page);
      expect(m.screen === 'board' && !m.panelOn && m.panelInert, `${tag}: Back to the board closes panel (${m.screen})`);
      expect(m.events.some((e) => e.type === 'exit'), `${tag}: exit event on Back to the board`);
      expect(m.active.act === 'projects', `${tag}: focus returned to Projects after Back (${m.active.act || m.active.text})`);
    } else {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(340);
      m = await measure(page);
      expect(m.screen === 'board' && !m.panelOn, `${tag}: Escape closes Prepka panel (${m.screen})`);
    }
  }

  // Пропуск при открытой панели на телефоне не перекрывает лист.
  await page.evaluate(() => { window.part.ui.openProject('prepka'); window.part.ui.setBusy(true); });
  await page.waitForTimeout(380);
  m = await measure(page);
  expect(m.ctrls.some((c) => c.text === 'Skip') && m.panelOn, `${tag} inside+busy: Skip and panel visible together`);
  checkLayout(m, `${tag} inside+busy`); states.push('inside+busy');
  await page.evaluate(() => window.part.ui.setBusy(false));
  await page.waitForTimeout(260);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(340);
  m = await measure(page);
  expect(m.screen === 'board' && !m.panelOn, `${tag}: Escape closes panel after busy (${m.screen})`);

  // Без движения: только прозрачность.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const rm = await page.evaluate(() => {
    const root = window.part.ui.root;
    const get = (sel) => { const s = getComputedStyle(root.querySelector(sel)); return { tp: s.transitionProperty, tr: s.transform }; };
    return { screen: get('.nt-screen'), card: get('.nt-card'), sheet: get('.nt-sheet'), skip: get('.nt-skip'), menu: get('.nt-menu') };
  });
  for (const [k, v] of Object.entries(rm)) {
    expect(v.tp.split(',').every((x) => x.trim() === 'opacity'), `${tag}: reduced motion ${k} transitions opacity only (${v.tp})`);
    expect(v.tr === 'none', `${tag}: reduced motion ${k} has no transform (${v.tr})`);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  if (tag === '375x812') {
    const gone = await page.evaluate(() => {
      const root = window.part.ui.root;
      window.part.ui.destroy();
      return { root: root.isConnected, style: !!document.getElementById('nt-ui-style'), nodes: document.querySelectorAll('.nt-ui').length };
    });
    expect(!gone.root && !gone.style && gone.nodes === 0, `375x812: destroy() removes root and style (${JSON.stringify(gone)})`);
  }

  expect(errs.length === 0, `${tag}: no console errors (${errs.join(' ; ')})`);
  console.log(`  states: ${states.join(', ')}`);
  await page.close();
}
await browser.close();
console.log(`\nПроверок: ${checks}, ошибок: ${fails.length}`);
if (fails.length) { console.log(fails.map((f) => ' - ' + f).join('\n')); process.exit(1); }
console.log('check-ui: ok');
