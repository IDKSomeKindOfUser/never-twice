// Проверка вёрстки на всех экранах, размерах и языках: node tools/game/check-layout.mjs
// Открывает mockups/never-twice.html в Chrome на 2560x1080, 1440x900, 768x1024, 390x844, 360x640, 844x390
// (узкие размеры — с сенсором) на английском и русском. Смотрит старт, поле, «Пропуск», список проектов,
// правила с авторами, карточки всех восьми островов (включая контакты, резюме и раскрытый вопрос Finish).
// Текст и кнопки должны быть в экране или в прокручиваемом блоке, который до них докручивает;
// текст не обрезан hidden/ellipsis, тексты не перекрываются, страница не листается вбок, кнопки не меньше 24x24.
// Кадры ошибок — в .work/lab/visual/fail/. Код возврата 1 при любой ошибке.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';

const DIR = '.work/lab/visual/fail';
fs.mkdirSync(DIR, { recursive: true });
const URL_BASE = pathToFileURL(path.resolve('mockups/never-twice.html')).href;
const SIZES = [[2560, 1080], [1440, 900], [768, 1024], [390, 844], [360, 640], [844, 390]];
const LANGS = ['en', 'ru'];
const WORLDS = ['prepka', 'remotable', 'na-sluh', 'stack', 'night', 'bishkek', 'chore', 'finish'];
const CHROME_ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'];
let checks = 0;
const fails = [];
function fail(size, lang, state, msg, extra) {
  const line = `${size} ${lang} ${state}: ${msg}`;
  fails.push({ size, lang, state, msg: line });
  console.log('  ОШИБКА', line, extra ? JSON.stringify(extra) : '');
}

// Считается внутри страницы: возвращает только нарушения и счётчики.
function inspectPage(state) {
  const root = document.querySelector('.nt-ui'), corner = document.querySelector('.nt-corner');
  if (!root) return { error: 'нет .nt-ui', failures: [], checks: 0, stats: {} };
  const hosts = [root, corner].filter(Boolean);
  const round = (r) => ({ left: +r.left.toFixed(1), top: +r.top.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) });
  const sel = (el) => {
    if (!el || el.nodeType !== 1) return '';
    const cls = [...el.classList].slice(0, 3).join('.');
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls : '');
  };
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const eff = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity); return o; };
  const closedDetails = (el) => { const d = el.closest('details'); return !!d && !d.open && !(el.tagName === 'SUMMARY' && el.parentElement === d); };
  const isVisible = (el) => {
    if (!el || el.nodeType !== 1 || !el.isConnected) return false;
    if (el.closest('[inert]') || el.hidden) return false;
    if (el.closest('.nt-live') || el.closest('.nt-keys')) return false;
    if (closedDetails(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
    if (eff(el) < 0.9) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 0.5 && r.height >= 0.5;
  };
  const W = innerWidth, H = innerHeight;
  const inside = (r, tol = 0.75) => r.left >= -tol && r.top >= -tol && r.right <= W + tol && r.bottom <= H + tol;
  const scrollable = (a) => {
    const cs = getComputedStyle(a), oy = cs.overflowY, ox = cs.overflowX;
    return { cs, sx: /(auto|scroll|overlay)/.test(ox), sy: /(auto|scroll|overlay)/.test(oy) };
  };
  // Можно ли показать прямоугольник целиком: уже в экране или прокруткой ближайшего контейнера.
  const canReveal = (rect, el) => {
    if (inside(rect)) return true;
    for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      const { sx, sy } = scrollable(a);
      if (!sx && !sy) continue;
      const ar = a.getBoundingClientRect();
      if (!inside(ar, 1.5)) continue;
      const cl = ar.left + a.clientLeft, ct = ar.top + a.clientTop, cw = a.clientWidth, ch = a.clientHeight;
      const maxX = Math.max(0, a.scrollWidth - cw), maxY = Math.max(0, a.scrollHeight - ch);
      const x = rect.left - cl + a.scrollLeft, w = rect.width;
      const y = rect.top - ct + a.scrollTop, h = rect.height;
      const okX = sx ? (x >= -1 && x + w <= a.scrollWidth + 1 && x + w - cw <= maxX + 1) : (rect.left >= cl - 0.75 && rect.right <= cl + cw + 0.75);
      const okY = sy ? (y >= -1 && h <= ch + 1 && y + h - ch <= maxY + 1) : (rect.top >= ct - 0.75 && rect.bottom <= ct + ch + 0.75);
      if (okX && okY) return true;
    }
    return false;
  };
  // Обрезка текста/кнопки предком с overflow hidden/clip или нелистаемым auto/scroll.
  // Если внутри есть контейнер с прокруткой по оси, обрезка по этой оси допустима: до содержимого можно докрутить.
  const clipBy = (rect, el) => {
    const hits = [];
    let canRevealX = false, canRevealY = false;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const { sx, sy } = scrollable(a);
      if (sx && a.scrollWidth > a.clientWidth + 1) canRevealX = true;
      if (sy && a.scrollHeight > a.clientHeight + 1) canRevealY = true;
    }
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const { cs, sx, sy } = scrollable(a);
      const ox = cs.overflowX, oy = cs.overflowY;
      const canScrollX = sx && a.scrollWidth > a.clientWidth + 1;
      const canScrollY = sy && a.scrollHeight > a.clientHeight + 1;
      const clipsX = !canRevealX && (ox === 'hidden' || ox === 'clip' || (sx && !canScrollX));
      const clipsY = !canRevealY && (oy === 'hidden' || oy === 'clip' || (sy && !canScrollY));
      if (!clipsX && !clipsY) continue;
      const ar = a.getBoundingClientRect();
      const cl = ar.left + a.clientLeft, ct = ar.top + a.clientTop, cr = cl + a.clientWidth, cb = ct + a.clientHeight;
      if (clipsX && (rect.left < cl - 0.75 || rect.right > cr + 0.75)) hits.push({ by: sel(a), axis: 'x', overflow: ox + '/' + oy, clip: { left: +cl.toFixed(1), right: +cr.toFixed(1) } });
      if (clipsY && (rect.top < ct - 0.75 || rect.bottom > cb + 0.75)) hits.push({ by: sel(a), axis: 'y', overflow: ox + '/' + oy, clip: { top: +ct.toFixed(1), bottom: +cb.toFixed(1) } });
    }
    return hits;
  };

  // Видимая часть прямоугольника: пересечение с зажимающими предками (overflow не visible).
  // Строка, ушедшая под прокрутку, не считается перекрывающей то, что над ней в шапке.
  const visibleRect = (rect, el) => {
    let l = rect.left, t = rect.top, r = rect.right, b = rect.bottom;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const ar = a.getBoundingClientRect();
      if (cs.overflowX !== 'visible') { l = Math.max(l, ar.left + a.clientLeft); r = Math.min(r, ar.left + a.clientLeft + a.clientWidth); }
      if (cs.overflowY !== 'visible') { t = Math.max(t, ar.top + a.clientTop); b = Math.min(b, ar.top + a.clientTop + a.clientHeight); }
      if (r - l <= 0.5 || b - t <= 0.5) return null;
    }
    return { left: +l.toFixed(1), top: +t.toFixed(1), right: +r.toFixed(1), bottom: +b.toFixed(1), width: +(r - l).toFixed(1), height: +(b - t).toFixed(1) };
  };

  const failures = [];
  let count = 0;
  const add = (kind, item, detail) => failures.push({ kind, item, detail });

  // 1. Горизонтальная прокрутка страницы.
  count++;
  const de = document.documentElement, bd = document.body;
  const pageScroll = { innerWidth: W, docScrollWidth: de.scrollWidth, docClientWidth: de.clientWidth, bodyScrollWidth: bd.scrollWidth, scrollX: window.scrollX };
  if (de.scrollWidth > de.clientWidth + 1 || bd.scrollWidth > W + 1 || window.scrollX !== 0) add('page-scroll', 'страница', pageScroll);

  // 2. Видимые строки текста.
  const lines = [];
  for (const host of hosts) {
    const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const text = clean(n.data);
      if (!text) continue;
      const el = n.parentElement;
      if (!el || !isVisible(el)) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      const cs = getComputedStyle(el);
      for (const r0 of range.getClientRects()) {
        if (r0.width < 0.5 || r0.height < 0.5) continue;
        const rect = round(r0);
        const item = { text: text.slice(0, 90), el: sel(el), font: cs.fontSize + '/' + cs.lineHeight, rect };
        count += 2;
        if (!canReveal(rect, el)) add('text-outside', item, rect);
        const clip = clipBy(rect, el);
        if (clip.length) add('text-clipped', item, clip);
        lines.push({ rect, text: text.slice(0, 90), el: sel(el), node: n, element: el });
      }
    }
  }

  // 3. Видимые кнопки, ссылки-кнопки, пункты меню, раскрывашки.
  const controls = [];
  for (const host of hosts) {
    for (const el of host.querySelectorAll('button, a[href], summary, [role="menuitem"]')) {
      if (!isVisible(el)) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect(), rect = round(r);
      const text = clean(el.getAttribute('aria-label') || el.textContent).slice(0, 90);
      const inlineLink = el.tagName === 'A' && cs.display === 'inline';
      const item = { text, el: sel(el), tag: el.tagName.toLowerCase(), rect };
      count += 2;
      if (!canReveal(rect, el)) add('control-outside', item, rect);
      const clip = clipBy(rect, el);
      if (clip.length) add('control-clipped', item, clip);
      if (!inlineLink) {
        count++;
        if (r.width < 23.5 || r.height < 23.5) add('control-small', item, [rect.width, rect.height]);
      }
      controls.push({ rect, text, el: sel(el), inlineLink, element: el });
    }
  }

  // 4. Текст, обрезанный многоточием или числом строк.
  for (const host of hosts) {
    for (const el of host.querySelectorAll('*')) {
      if (!isVisible(el)) continue;
      const cs = getComputedStyle(el);
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
      if (!hasText) continue;
      const ell = cs.textOverflow && cs.textOverflow.includes('ellipsis');
      const clamp = cs.webkitLineClamp && cs.webkitLineClamp !== 'none';
      count++;
      if ((ell && el.scrollWidth > el.clientWidth + 1) || (clamp && el.scrollHeight > el.clientHeight + 1)) {
        add('ellipsis', { text: clean(el.textContent).slice(0, 90), el: sel(el) }, { textOverflow: cs.textOverflow, lineClamp: cs.webkitLineClamp, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight });
      }
    }
  }
  count += 2; // перекрытия текста и кнопок

  // 5. Перекрытие двух строк текста (разные текстовые узлы), только в пределах видимой части.
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i], b = lines[j];
      if (a.node === b.node) continue;
      const ra = visibleRect(a.rect, a.element), rb = visibleRect(b.rect, b.element);
      if (!ra || !rb) continue;
      const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (ix > 1.5 && iy > 1.5) add('text-overlap', { a: { text: a.text, el: a.el, rect: a.rect }, b: { text: b.text, el: b.el, rect: b.rect } }, { overlap: { w: +ix.toFixed(1), h: +iy.toFixed(1) } });
    }
  }

  // 6. Перекрытие двух кнопок (например, угловые кнопки поверх кнопки диалога или заголовка карточки).
  const ctrls = controls.filter((c) => !c.inlineLink);
  for (let i = 0; i < ctrls.length; i++) {
    for (let j = i + 1; j < ctrls.length; j++) {
      const a = ctrls[i], b = ctrls[j];
      const ra = visibleRect(a.rect, a.element), rb = visibleRect(b.rect, b.element);
      if (!ra || !rb) continue;
      const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (ix > 1.5 && iy > 1.5) add('control-overlap', { a: { text: a.text, el: a.el, rect: a.rect }, b: { text: b.text, el: b.el, rect: b.rect } }, { overlap: { w: +ix.toFixed(1), h: +iy.toFixed(1) } });
    }
  }

  // 7. Горизонтальная прокрутка внутри видимых блоков (текст уходит вбок).
  for (const host of hosts) {
    for (const el of host.querySelectorAll('*')) {
      if (el === root || !isVisible(el)) continue;
      const { sx } = scrollable(el);
      if (sx && el.scrollWidth > el.clientWidth + 1) {
        count++;
        add('inner-scroll-x', { el: sel(el) }, { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
      }
    }
  }

  return { state, failures, checks: count, stats: { lines: lines.length, controls: controls.length, vw: W, vh: H } };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: CHROME_ARGS });
try {
  for (const [W, H] of SIZES) {
    const tag = `${W}x${H}`;
    for (const lang of LANGS) {
      console.log(`\n== ${tag} ${lang} ==`);
      const touch = W < 800 || H < 500;
      const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
      page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
      try {
        await page.goto(`${URL_BASE}?lang=${lang}`, { waitUntil: 'load', timeout: 120000 });
        await page.waitForSelector('body.ready', { state: 'attached', timeout: 120000 });
        await page.waitForFunction(() => !document.getElementById('load'), null, { timeout: 30000 }).catch(() => {});
        await page.evaluate(() => document.fonts ? document.fonts.ready.then(() => true) : true);
        await page.waitForTimeout(450);

        const shotState = async (state) => {
          const base = path.join(DIR, `${tag}-${lang}-${state}.png`);
          await page.screenshot({ path: base, animations: 'disabled' });
          const scrollables = await page.evaluate(() => {
            const out = [];
            for (const sel of ['.nt-card', '.nt-sheet-body']) {
              const el = document.querySelector(sel); if (!el) continue;
              const cs = getComputedStyle(el);
              if (el.getClientRects().length && el.scrollHeight > el.clientHeight + 2 && /auto|scroll/.test(cs.overflowY)) out.push(sel);
            }
            return out;
          });
          for (const sel of scrollables) {
            await page.evaluate((s) => { const el = document.querySelector(s); if (el) el.scrollTop = el.scrollHeight; }, sel);
            await page.waitForTimeout(120);
            await page.screenshot({ path: base.replace(/\.png$/, `-bottom${sel === '.nt-sheet-body' ? '-dialog' : ''}.png`), animations: 'disabled' });
            await page.evaluate((s) => { const el = document.querySelector(s); if (el) el.scrollTop = 0; }, sel);
          }
        };
        const state = async (name) => {
          const r = await page.evaluate(inspectPage, name);
          checks += r.checks || 0;
          if (r.error) { fail(tag, lang, name, r.error); return; }
          if (r.failures.length) {
            await shotState(name);
            const kinds = {};
            for (const f of r.failures) {
              kinds[f.kind] = (kinds[f.kind] || 0) + 1;
              const what = f.kind === 'text-overlap' || f.kind === 'control-overlap'
                ? `"${f.item.a.text}" (${f.item.a.el} ${JSON.stringify(f.item.a.rect)}) и "${f.item.b.text}" (${f.item.b.el} ${JSON.stringify(f.item.b.rect)}), пересечение ${f.detail.overlap.w}x${f.detail.overlap.h}`
                : f.kind === 'text-clipped' || f.kind === 'control-clipped'
                  ? `"${f.item.text}" (${f.item.el} ${JSON.stringify(f.item.rect)}) обрезан ${f.detail.map((c) => `${c.by} по ${c.axis} [${c.clip.left ?? c.clip.top}..${c.clip.right ?? c.clip.bottom}] (${c.overflow})`).join('; ')}`
                  : typeof f.item === 'string' ? `${f.item} ${JSON.stringify(f.detail)}` : `${JSON.stringify(f.item)} ${JSON.stringify(f.detail)}`;
              fail(tag, lang, name, `${f.kind}: ${what}`);
            }
            console.log(`  кадры: ${path.join(DIR, `${tag}-${lang}-${name}`)}.png (${JSON.stringify(kinds)})`);
          } else {
            console.log(`  ок ${name} (строк ${r.stats.lines}, кнопок ${r.stats.controls})`);
          }
        };

        // Экран коробки.
        await state('box');

        // Поле.
        await page.locator('.nt-open').click();
        await page.waitForFunction(() => window.game && game.at === 'board' && !game.busy, null, { timeout: 30000 });
        await page.waitForTimeout(500);
        await state('board');

        // Пропуск во время хода.
        await page.evaluate(() => game.ui.setBusy(true));
        await page.waitForTimeout(320);
        await state('board-busy');
        await page.evaluate(() => game.ui.setBusy(false));
        await page.waitForTimeout(260);

        // Список проектов.
        await page.locator('.nt-projects').click();
        await page.waitForTimeout(280);
        await state('projects');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(260);

        // Диалог правил: сверху, снизу и с раскрытыми авторами.
        await page.evaluate(() => game.ui.openRules());
        await page.waitForTimeout(450);
        await state('rules');
        await page.evaluate(() => { const b = document.querySelector('.nt-sheet-body'); if (b) b.scrollTop = b.scrollHeight; });
        await page.waitForTimeout(160);
        await state('rules-bottom');
        await page.evaluate(() => { const c = document.querySelector('.nt-credits'); if (c) c.open = true; });
        await page.waitForTimeout(520);
        await state('rules-credits');
        await page.evaluate(() => { const c = document.querySelector('.nt-credits'); if (c) c.open = false; game.ui.closeRules(); });
        await page.waitForTimeout(380);

        // Карточки всех островов.
        for (const id of WORLDS) {
          await page.evaluate((wid) => game.ui.openProject(wid), id);
          await page.waitForTimeout(450);
          await state(`card-${id}`);
          if (id === 'finish') {
            await page.evaluate(() => { const d = document.querySelector('.nt-faq details'); if (d) d.open = true; });
            await page.waitForTimeout(520);
            await state('card-finish-faq');
            await page.evaluate(() => { const d = document.querySelector('.nt-faq details'); if (d) d.open = false; });
          }
          await page.evaluate(() => game.ui.closeProject());
          await page.waitForTimeout(380);
        }

        checks++;
        if (errs.length) fail(tag, lang, 'errors', `ошибки страницы: ${errs.join(' ; ')}`);
      } catch (e) {
        fail(tag, lang, 'run', 'проверка упала: ' + e.message);
        await page.screenshot({ path: path.join(DIR, `${tag}-${lang}-crash.png`) }).catch(() => {});
      } finally {
        await ctx.close().catch(() => {});
      }
    }
  }
} finally {
  await browser.close();
}
console.log(`\nПроверок: ${checks}, ошибок: ${fails.length}`);
if (fails.length) { console.log(fails.map((f) => ' - ' + f.msg).join('\n')); process.exit(1); }
console.log('check-layout: ok');
