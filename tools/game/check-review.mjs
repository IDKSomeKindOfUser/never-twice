// Проверка восьми правил поведения готовой страницы: node tools/game/check-review.mjs
// Открывает готовую страницу parts/game.html?debug в Chrome через playwright-core. Печатает ok/FAIL по пунктам, код возврата 1 при ошибке.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'url';
import path from 'path';

const PAGE = pathToFileURL(path.resolve('mockups/parts/game.html')).href;
const DT = 1 / 60;
let errors = 0;

const dist = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - (b[i] ?? v))));
function assert() {
  const bad = [];
  return {
    ok(cond, msg) { if (!cond) bad.push(msg); },
    done() { if (bad.length) throw new Error(bad.join('; ')); },
  };
}

const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio', '--allow-file-access-from-files'],
});

async function openPage({ viewport = { width: 1440, height: 900 }, query = '?debug', init, context = {} } = {}) {
  const ctx = await browser.newContext({ viewport, ...context });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.goto(PAGE + query);
  await p.waitForSelector('body.ready', { state: 'attached', timeout: 60000 });
  return { p, ctx, errs, close: () => ctx.close() };
}

async function frames(p, sec) {
  await p.evaluate(async ({ n, dt }) => {
    for (let i = 0; i < n; i++) { part.step(dt); for (let k = 0; k < 8; k++) await null; }
    part.render();
  }, { n: Math.max(1, Math.round(sec / DT)), dt: DT });
}

async function there(p, cond, sec = 20) {
  const src = typeof cond === 'function' ? cond.toString() : cond;
  return p.evaluate(async ({ src, n, dt }) => {
    const f = new Function('return (' + src + ');')();
    for (let i = 0; i < n; i++) { part.step(dt); for (let k = 0; k < 8; k++) await null; if (f()) return true; }
    return f();
  }, { src, n: Math.max(1, Math.round(sec / DT)), dt: DT });
}

async function startBoard(p) {
  await p.evaluate(() => { game.start(); game.skip(); });
  await there(p, () => game.at === 'board' && !game.busy, 5);
  await frames(p, 0.35);
}

async function enter(p, id) {
  await p.evaluate((id) => { game.go(id); }, id);
  const ok = await there(p, new Function('return game.at === "inside" && !game.busy && game.worlds["' + id + '"].active && game.worlds["' + id + '"].mode === "in" && document.querySelector(".nt-panel").classList.contains("is-on")'), 25);
  if (!ok) throw new Error('не вошли в мир ' + id);
}

async function check(n, name, fn) {
  const a = assert();
  try {
    await fn(a);
  } catch (e) {
    a.ok(false, 'исключение: ' + (e?.message || e));
  }
  // done() бросает со списком провалов, печатаем одной строкой
  try { a.done(); console.log(`ok   ${n} ${name}`); }
  catch (e) { errors++; console.log(`FAIL ${n} ${name}: ${e.message}`); }
}

/* 1. Пропуск выхода из Chore и входа в него в любой момент. */
await check(1, 'skip-chore-exit', async (a) => {
  const { p, errs, close } = await openPage();
  try {
    await startBoard(p);
    const kitchenHome = [5.285 + 3.376, 0.545, 1.28];
    // Обычный вход и выход сдвигают фигурку на клетку Chore: это и есть её поза на поле для входа.
    await enter(p, 'chore');
    await p.evaluate(() => { game.leave(); });
    const back0 = await there(p, () => game.at === 'board' && !game.busy, 8);
    a.ok(back0, 'обычный выход из Chore не вернул на поле');
    await frames(p, 0.25);
    const saved = await p.evaluate(() => { const r = game.hero.root; return { p: r.position.toArray(), q: r.quaternion.toArray(), s: r.scale.toArray() }; });
    for (const [label, delay] of [['early', 0.12], ['late', 1.1]]) {
      await enter(p, 'chore');
      await p.evaluate(() => { game.leave(); });
      await frames(p, delay);
      await p.evaluate(() => { game.skip(); });
      const ok = await there(p, () => game.at === 'board' && !game.busy, 8);
      a.ok(ok, `${label} exit skip: не вернулись на поле`);
      await frames(p, 0.4);
      const st = await p.evaluate(() => {
        const r = game.hero.root, rig = game.worlds.chore.debug.rig();
        return {
          p: r.position.toArray(), q: r.quaternion.toArray(), s: r.scale.toArray(),
          parent: r.parent === part.stage.scene, grow: game.hero.arms.grow.x, mode: game.worlds.chore.mode, active: game.worlds.chore.active,
          leaves: rig ? rig.leaves.flatMap((l) => [l.s.goal, l.drift.goal]) : [],
        };
      });
      a.ok(st.parent && st.mode === 'board' && !st.active, `${label} exit skip: сцена поля не восстановлена`);
      a.ok(dist(st.p, saved.p) < 1e-3 && dist(st.q, saved.q) < 1e-3 && dist(st.s, saved.s) < 1e-3, `${label} exit skip: фигурка не в позе поля (${JSON.stringify(st.p)} вместо ${JSON.stringify(saved.p)})`);
      a.ok(st.grow < 0.01, `${label} exit skip: руки остались подняты (${st.grow})`);
      a.ok(st.leaves.every((v) => v === 0), `${label} exit skip: остались отложенные действия кухни (${JSON.stringify(st.leaves)})`);
    }
    for (const [label, delay] of [['early', 0.25], ['late', 2.0]]) {
      await p.evaluate(() => { game.go('chore'); });
      const atInside = await there(p, () => game.at === 'inside', 10);
      a.ok(atInside, `${label} enter skip: переход не начался`);
      await frames(p, delay);
      await p.evaluate(() => { game.skip(); });
      const ok = await there(p, () => game.at === 'inside' && !game.busy && game.worlds.chore.mode === 'in', 6);
      a.ok(ok, `${label} enter skip: не доехали до мира`);
      const st = await p.evaluate(() => ({ parent: game.hero.root.parent === game.worlds.chore.root, pos: game.hero.root.position.toArray(), grow: game.hero.arms.grow.x, active: game.worlds.chore.active }));
      a.ok(st.parent && st.active, `${label} enter skip: герой не в мире`);
      a.ok(st.grow > 0.9, `${label} enter skip: руки не подняты (${st.grow})`);
      a.ok(dist(st.pos, kitchenHome) < 0.25, `${label} enter skip: герой не у кухни (${JSON.stringify(st.pos)})`);
      await p.evaluate(() => { game.leave(); });
      await frames(p, 0.12);
      await p.evaluate(() => { game.skip(); });
      const back = await there(p, () => game.at === 'board' && !game.busy, 8);
      a.ok(back, `${label} enter skip: не вернулись на поле`);
    }
    a.ok(errs.length === 0, 'ошибки страницы: ' + errs.join(' | '));
  } finally { await close(); }
});

/* 2. Resize не двигает общую фигурку чужим миром; неактивный Na sluh получает верный кадр при входе. */
await check(2, 'resize-inactive-pawn', async (a) => {
  const A = await openPage();
  let B;
  try {
    await startBoard(A.p);
    const before = await A.p.evaluate(() => game.hero.root.position.toArray());
    await A.p.setViewportSize({ width: 375, height: 812 });
    await A.p.waitForTimeout(120);
    const after = await A.p.evaluate(() => ({ p: game.hero.root.position.toArray(), parent: game.hero.root.parent === part.stage.scene, phone: game.worlds.nasluh.debug.sets.phone.group.visible }));
    a.ok(dist(before, after.p) < 1e-6, `resize сдвинул фигурку на поле: ${JSON.stringify(after.p)} вместо ${JSON.stringify(before)}`);
    a.ok(after.parent, 'фигурка ушла из сцены поля');
    a.ok(after.phone, 'неактивный Na sluh не перестроил свои наборы под новую ориентацию');
    await enter(A.p, 'nasluh');
    const cam = async (p) => p.evaluate(() => {
      const w = game.worlds.nasluh, c = w.camera();
      return { at: c.at.slice(), to: c.to.slice(), fov: c.fov, hero: game.hero.root.position.toArray() };
    });
    const ca = await cam(A.p);
    B = await openPage({ viewport: { width: 375, height: 812 } });
    await startBoard(B.p);
    await enter(B.p, 'nasluh');
    const cb = await cam(B.p);
    a.ok(dist(ca.at, cb.at) < 0.05 && dist(ca.to, cb.to) < 0.05 && Math.abs(ca.fov - cb.fov) < 0.01, `кадр Na sluh после resize не совпал со свежим телефоном: ${JSON.stringify(ca)} vs ${JSON.stringify(cb)}`);
    a.ok(dist(ca.hero, cb.hero) < 0.05, `фигурка в Na sluh после resize не совпала: ${JSON.stringify(ca.hero)} vs ${JSON.stringify(cb.hero)}`);
    a.ok(A.errs.length === 0 && B.errs.length === 0, 'ошибки страницы: ' + [...A.errs, ...B.errs].join(' | '));
  } finally { await A.close(); if (B) await B.close(); }
});

/* 3. Нулевой шаг кота не даёт NaN и не меняет состояние. */
await check(3, 'cat-zero-dt', async (a) => {
  const { p, errs, close } = await openPage();
  try {
    await startBoard(p);
    const st = await p.evaluate(() => {
      const cat = game.cat, S = cat.state, sk = cat.skin.skeleton;
      const snap = () => {
        const seen = new WeakSet(), out = [];
        const walk = (v, path, d) => {
          if (v === null || typeof v !== 'object') { if (typeof v === 'number') out.push(path + '=' + v); return; }
          if (seen.has(v) || d > 5) return; seen.add(v);
          if (typeof v.toArray === 'function') { out.push(path + '=[' + v.toArray().join(',') + ']'); return; }
          for (const k of Object.keys(v).sort()) { if (k === 'path' || k === 'jump' || k === 'paw' || k === 'look') continue; walk(v[k], path + '.' + k, d + 1); }
        };
        walk(S, 'S', 0); walk(cat.root.position, 'root.pos', 0); walk(cat.root.quaternion, 'root.q', 0);
        const finite = () => sk.bones.every((b) => b.matrixWorld.elements.every(Number.isFinite)) && out.every((s) => !/NaN|Infinity/.test(s));
        return { str: out.join(';'), finite: finite() };
      };
      const s0 = snap();
      cat.update(0);
      const s1 = snap();
      // Идём коту по столу и перемежаем шаг нулевым: старые скорости лап дают NaN в костях.
      cat.walkTo(4, -18);
      let bad = -1;
      for (let i = 0; i < 420; i++) {
        cat.update(i % 2 ? 0 : 1 / 60);
        if (sk.bones.some((b) => !b.matrixWorld.elements.every(Number.isFinite))) { bad = i; break; }
      }
      return { same: s0.str === s1.str, finite0: s0.finite && s1.finite, bad, pos: S.pos.toArray() };
    });
    a.ok(st.same, 'update(0) изменил состояние кота');
    a.ok(st.finite0, 'состояние не конечно до/после update(0)');
    a.ok(st.bad < 0, `после нулевого шага в костях NaN на кадре ${st.bad}, позиция ${JSON.stringify(st.pos)}`);
    a.ok(errs.length === 0, 'ошибки страницы: ' + errs.join(' | '));
  } finally { await close(); }
});

/* 4. Клавиатурные списки: острова на поле и вещи внутри мира. */
await check(4, 'keyboard-lists', async (a) => {
  const { p, errs, close } = await openPage();
  let ru;
  try {
    await startBoard(p);
    const active = () => p.evaluate(() => {
      const e = document.activeElement, r = e && e.getBoundingClientRect ? e.getBoundingClientRect() : { width: 0, height: 0 };
      const cs = e && e.nodeType === 1 ? getComputedStyle(e) : null;
      return { tag: e?.tagName, text: (e?.textContent || '').trim(), cls: typeof e?.className === 'string' ? e.className : '', w: r.width, h: r.height, outline: cs?.outlineStyle, ow: parseFloat(cs?.outlineWidth) || 0 };
    });
    const boardKeys = () => p.evaluate(() => [...document.querySelectorAll('.nt-ui button')].filter((b) => /^Go to /.test(b.textContent.trim())).map((b) => ({ id: b.dataset.go, text: b.textContent.trim(), disabled: b.disabled, hidden: !!b.closest('[hidden]'), inert: !!b.closest('[inert]') })));
    const islands = ['Prepka', 'Remotable', 'Na sluh', 'Stack', 'Bishkek', 'Night', 'Chore', 'Finish'];
    let keys = await boardKeys();
    a.ok(keys.length === islands.length, `на поле ${keys.length} кнопок-островов вместо ${islands.length}`);
    a.ok(islands.every((n) => keys.some((k) => k.text === 'Go to ' + n)), 'нет кнопок Go to для всех островов: ' + JSON.stringify(keys.map((k) => k.text)));
    // Настоящий Tab до первого острова.
    let hit = false;
    for (let i = 0; i < 16 && !hit; i++) { await p.keyboard.press('Tab'); const e = await active(); if (/^Go to /.test(e.text)) hit = true; }
    let e = await active();
    a.ok(hit && e.text === 'Go to Prepka', 'Tab не дошёл до кнопки острова: ' + e.text);
    a.ok(e.w > 40 && e.h >= 44, `кнопка острова при фокусе не видна/низкая: ${e.w}x${e.h}`);
    a.ok(e.outline !== 'none' && e.ow >= 2, `нет кольца фокуса на кнопке острова: ${e.outline} ${e.ow}`);
    // Кнопка Stack — четвёртая по порядку.
    for (let i = 0; i < 3; i++) await p.keyboard.press('Tab');
    e = await active();
    a.ok(e.text === 'Go to Stack', 'Tab не дошёл до Stack: ' + e.text);
    await p.keyboard.press('Enter');
    a.ok(await p.evaluate(() => game.busy), 'Enter по Go to Stack не запустил переход');
    const busyKeys = await boardKeys();
    a.ok(busyKeys.every((k) => k.disabled || k.hidden || k.inert), 'кнопки поля доступны во время перехода');
    const inStack = await there(p, () => game.at === 'inside' && !game.busy && game.worlds.stack.mode === 'in' && document.querySelector('.nt-panel').classList.contains('is-on'), 20);
    a.ok(inStack, 'Go to Stack не привёл в мир Stack');
    await frames(p, 0.15);
    const worldInfo = await p.evaluate(() => [...document.querySelectorAll('.nt-ui button[data-poke]')].filter((b) => !b.disabled && !b.closest('[hidden]')).map((b) => ({ name: b.dataset.poke, text: b.textContent.trim(), h: b.getBoundingClientRect().height })));
    a.ok(worldInfo.length > 0 && worldInfo.length <= 8, `в Stack ${worldInfo.length} кнопок мира (нужно 1..8)`);
    a.ok(worldInfo.every((b) => b.text && b.text !== b.name), 'у кнопок мира нет человеческих подписей');
    e = await active();
    a.ok(worldInfo.some((b) => b.text === e.text), 'фокус потерялся при появлении набора мира: ' + e.text + ' / ' + e.tag);
    // Enter по сфокусированной вещи: Stack возвращает название технологии, карточка показывает заметку.
    if (e.text !== 'Tug a thing on the line') { // первая кнопка мира должна быть сфокусирована; подстрахуемся Tab
      for (let i = 0; i < 8; i++) { const x = await active(); if (x.text === 'Tug a thing on the line') break; await p.keyboard.press('Tab'); }
    }
    await p.keyboard.press('Enter');
    const note = await p.locator('.nt-note').textContent();
    a.ok(/React/.test(note), `Enter по вещи Stack не показал заметку: "${note}"`);
    await p.keyboard.press('Escape');
    const out = await there(p, () => game.at === 'board' && !game.busy, 15);
    a.ok(out, 'Escape из мира не вернул на поле');
    await frames(p, 0.1);
    const afterExit = await p.evaluate(() => ({
      pokes: document.querySelectorAll('.nt-ui button[data-poke]').length,
      ae: { tag: document.activeElement?.tagName, text: (document.activeElement?.textContent || '').trim(), inert: !!document.activeElement?.closest('[inert]'), body: document.activeElement === document.body },
      boardDisabled: [...document.querySelectorAll('.nt-ui button')].filter((b) => /^Go to /.test(b.textContent.trim())).some((b) => b.disabled),
    }));
    a.ok(afterExit.pokes === 0, `набор мира остался после выхода (${afterExit.pokes})`);
    a.ok(!afterExit.ae.body && afterExit.ae.tag && !afterExit.ae.inert, 'фокус потерялся при снятии набора мира: ' + JSON.stringify(afterExit.ae));
    a.ok(!afterExit.boardDisabled, 'кнопки поля остались выключены после выхода');
    // Ночь: подписи из задания, poke('bug') без цифры, заметка о пойманном жуке.
    let goNight = false;
    for (let i = 0; i < 16 && !goNight; i++) { await p.keyboard.press('Tab'); const x = await active(); goNight = x.text === 'Go to Night'; }
    a.ok(goNight, 'Tab с поля не дошёл до Go to Night');
    await p.keyboard.press('Enter');
    const inNight = await there(p, () => game.at === 'inside' && !game.busy && game.worlds.night.mode === 'in' && document.querySelector('.nt-panel').classList.contains('is-on'), 20);
    a.ok(inNight, 'Go to Night не привёл в мир Night');
    await frames(p, 0.15);
    const night = await p.evaluate(() => [...document.querySelectorAll('.nt-ui button[data-poke]')].filter((b) => !b.disabled && !b.closest('[hidden]')).map((b) => ({ name: b.dataset.poke, text: b.textContent.trim() })));
    const wantNight = ['Catch a bug', 'Tap the jar', 'Tap the laptop', 'Switch the lamp', 'Wake the hero'];
    a.ok(night.length === 5 && wantNight.every((x) => night.some((b) => b.text === x)), 'кнопки Night не совпали: ' + JSON.stringify(night));
    a.ok(night.find((b) => b.text === 'Catch a bug')?.name === 'bug', 'кнопка Catch a bug должна звать poke("bug") без цифры');
    e = await active();
    a.ok(e.text === 'Catch a bug', 'фокус не перешёл на первый элемент набора мира: ' + e.text);
    await p.keyboard.press('Enter');
    const bugNote = await p.locator('.nt-note').textContent();
    a.ok(/1 of 3 bugs caught/.test(bugNote), `Catch a bug не поймал жука: "${bugNote}"`);
    // Узкий экран: кнопка при фокусе не ниже 44px и не перекрывает карточку и угловые кнопки.
    await p.setViewportSize({ width: 375, height: 812 });
    await p.waitForTimeout(120);
    const narrow = await p.evaluate(() => {
      const ae = document.activeElement, r = ae.getBoundingClientRect();
      const hit = (q) => Math.max(0, Math.min(r.right, q.right) - Math.max(r.left, q.left)) > 0.5 && Math.max(0, Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)) > 0.5;
      const card = document.querySelector('.nt-card').getBoundingClientRect();
      const corner = [...document.querySelectorAll('.nt-corner .nt-cbtn, .nt-corner .nt-lang')].filter((x) => !x.hidden).map((x) => x.getBoundingClientRect());
      const skip = document.querySelector('.nt-skip').getBoundingClientRect();
      return { text: ae.textContent.trim(), h: r.height, w: r.width, inVp: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, hitCard: hit(card), hitCorner: corner.some(hit), hitSkip: hit(skip) };
    });
    a.ok(narrow.inVp && narrow.w > 20, 'кнопка мира не в экране на 375px: ' + JSON.stringify(narrow));
    a.ok(narrow.h >= 44, `кнопка мира ниже 44px на узком экране: ${narrow.h}`);
    a.ok(!narrow.hitCard && !narrow.hitCorner && !narrow.hitSkip, 'кнопка мира перекрывает карточку или кнопки: ' + JSON.stringify(narrow));
    a.ok(errs.length === 0, 'ошибки страницы: ' + errs.join(' | '));
    // Русские подписи на странице ?lang=ru.
    ru = await openPage({ viewport: { width: 1440, height: 900 }, query: '?debug&lang=ru' });
    await startBoard(ru.p);
    const ruBoard = await ru.p.evaluate(() => [...document.querySelectorAll('.nt-ui button')].filter((b) => /^Go to /.test(b.textContent.trim())).length === 0 && [...document.querySelectorAll('.nt-ui button')].filter((b) => /^Перейти/.test(b.textContent.trim())).map((b) => b.textContent.trim()));
    a.ok(ruBoard.length === 8 && ruBoard.every((t) => /[А-Яа-я]/.test(t)), 'русские подписи островов не найдены: ' + JSON.stringify(ruBoard));
    await ru.p.evaluate(() => { game.go('night'); });
    await there(ru.p, () => game.at === 'inside' && !game.busy && game.worlds.night.mode === 'in' && document.querySelector('.nt-panel').classList.contains('is-on'), 20);
    await frames(ru.p, 0.15);
    const ruNight = await ru.p.evaluate(() => [...document.querySelectorAll('.nt-ui button[data-poke]')].filter((b) => !b.disabled && !b.closest('[hidden]')).map((b) => b.textContent.trim()));
    a.ok(ruNight.length === 5 && ruNight.every((t) => /[А-Яа-я]/.test(t) && !/^[A-Za-z ]+$/.test(t)), 'русские подписи Night не найдены: ' + JSON.stringify(ruNight));
    a.ok(ru.errs.length === 0, 'ошибки русской страницы: ' + ru.errs.join(' | '));
  } finally { await close(); if (ru) await ru.close(); }
});

/* 5. Отказ play() гасит звук; AbortError не считается сбоем; следующее нажатие снова пробует. */
await check(5, 'sound-reject', async (a) => {
  const { p, errs, close } = await openPage({
    init: () => {
      window.__play = { calls: 0, mode: 'normal' };
      const orig = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        window.__play.calls++;
        if (window.__play.mode === 'reject') { window.__play.mode = 'normal'; return Promise.reject(new DOMException('blocked', 'NotAllowedError')); }
        if (window.__play.mode === 'abort') { window.__play.mode = 'normal'; return Promise.reject(new DOMException('aborted', 'AbortError')); }
        return orig.apply(this, arguments);
      };
      window.__audios = []; const Orig = window.Audio;
      window.Audio = function (...args) { const el = new Orig(...args); window.__audios.push(el); return el; };
    },
  });
  try {
    const sound = () => p.evaluate(() => { const b = document.querySelector('.nt-sound'); return { pressed: b.getAttribute('aria-pressed'), label: b.getAttribute('aria-label'), calls: window.__play.calls, playing: window.__audios.filter((x) => !x.paused).length, audios: window.__audios.length }; });
    await p.evaluate(() => { window.__play.mode = 'reject'; });
    await p.locator('.nt-sound').click();
    await p.waitForTimeout(250);
    let st = await sound();
    a.ok(st.calls === 1, `первое нажатие должно позвать play() один раз (${st.calls})`);
    a.ok(st.pressed === 'false' && st.label === 'Turn sound on', `после отказа play() кнопка не выключена: ${st.pressed} / ${st.label}`);
    a.ok(st.playing === 0, `после отказа play() звук продолжает играть (${st.playing})`);
    // Следующее нажатие снова включает и пробует play().
    await p.locator('.nt-sound').click();
    await p.waitForTimeout(700);
    st = await sound();
    a.ok(st.pressed === 'true' && st.label === 'Turn sound off', `повторное нажатие не включило звук: ${st.pressed} / ${st.label}`);
    a.ok(st.calls === 2 && st.audios > 0, `повторное нажатие не вызвало play(): calls=${st.calls}, audios=${st.audios}`);
    // Сбой play() при возврате из скрытой вкладки тоже гасит звук.
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForTimeout(120);
    await p.evaluate(() => { window.__play.mode = 'reject'; Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForTimeout(250);
    st = await sound();
    a.ok(st.pressed === 'false' && st.playing === 0, `отказ play() при возврате вкладки не выключил звук: ${JSON.stringify(st)}`);
    await p.evaluate(() => { delete document.hidden; });
    // AbortError от собственной паузы/смены трека не считается сбоем: звук остаётся включён.
    await p.locator('.nt-sound').click();
    await p.waitForTimeout(400);
    await p.evaluate(() => { window.__play.mode = 'abort'; });
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForTimeout(100);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForTimeout(250);
    st = await sound();
    a.ok(st.pressed === 'true', `AbortError выключил звук: ${JSON.stringify(st)}`);
    await p.evaluate(() => { delete document.hidden; });
    a.ok(errs.length === 0, 'ошибки страницы: ' + errs.join(' | '));
  } finally { await close(); }
});

/* 6. После закрытия карточки фокус остаётся на её открывашке, а не уходит на Roll. */
await check(6, 'project-focus-opener', async (a) => {
  const { p, errs, close } = await openPage();
  try {
    // Запуск с клавиатуры: Tab до «Open the box», Enter.
    let hit = false;
    for (let i = 0; i < 10 && !hit; i++) { await p.keyboard.press('Tab'); hit = await p.evaluate(() => document.activeElement?.classList.contains('nt-open')); }
    a.ok(hit, 'Tab не дошёл до Open the box');
    await p.keyboard.press('Enter'); // start()
    a.ok(await there(p, () => game.at === 'board' && !game.busy, 10), 'старт с клавиатуры не дошёл до поля');
    await frames(p, 0.2);
    // Projects -> Prepka.
    await p.keyboard.press('Tab');
    let e = await p.evaluate(() => ({ cls: String(document.activeElement?.className || ''), text: (document.activeElement?.textContent || '').trim() }));
    a.ok(/nt-projects/.test(e.cls), 'Tab с Roll не дошёл до Projects: ' + JSON.stringify(e));
    await p.keyboard.press('Enter');
    e = await p.evaluate(() => ({ cls: String(document.activeElement?.className || ''), go: document.activeElement?.dataset?.go }));
    a.ok(e.go === 'prepka', 'меню не сфокусировало Prepka: ' + JSON.stringify(e));
    await p.keyboard.press('Enter');
    const inside = await there(p, () => game.at === 'inside' && !game.busy && game.worlds.prepka.mode === 'in' && document.querySelector('.nt-panel').classList.contains('is-on'), 20);
    a.ok(inside, 'выбор Prepka не открыл карточку');
    await frames(p, 0.15);
    e = await p.evaluate(() => ({ cls: String(document.activeElement?.className || ''), text: (document.activeElement?.textContent || '').trim() }));
    a.ok(/nt-name/.test(e.cls), 'фокус не в карточке проекта после открытия: ' + JSON.stringify(e));
    await p.keyboard.press('Escape');
    const back = await there(p, () => game.at === 'board' && !game.busy, 15);
    a.ok(back, 'Escape из карточки не вернул на поле');
    await frames(p, 0.1);
    e = await p.evaluate(() => ({ cls: String(document.activeElement?.className || ''), act: document.activeElement?.dataset?.act, text: (document.activeElement?.textContent || '').trim(), tag: document.activeElement?.tagName }));
    a.ok(e.act === 'projects' || /nt-projects/.test(e.cls), 'фокус не остался на исходной кнопке Projects: ' + JSON.stringify(e));
    // Если открывашка пропала/скрыта, фокус уходит на Roll.
    await p.evaluate(() => { document.querySelector('.nt-projects').style.display = 'none'; game.go('prepka'); });
    const inside2 = await there(p, () => game.at === 'inside' && !game.busy && game.worlds.prepka.mode === 'in', 20);
    a.ok(inside2, 'не вошли в Prepka со скрытой открывашкой');
    await p.keyboard.press('Escape');
    const back2 = await there(p, () => game.at === 'board' && !game.busy, 15);
    a.ok(back2, 'Escape со скрытой открывашкой не вернул на поле');
    await frames(p, 0.1);
    e = await p.evaluate(() => ({ act: document.activeElement?.dataset?.act, text: (document.activeElement?.textContent || '').trim() }));
    a.ok(e.act === 'roll', 'при скрытой открывашке фокус не на Roll: ' + JSON.stringify(e));
    a.ok(errs.length === 0, 'ошибки страницы: ' + errs.join(' | '));
  } finally { await close(); }
});

/* 7. На узком экране Tab в правилах прокручивает лист к каждому сфокусированному элементу. */
await check(7, 'rules-tab-scroll', async (a) => {
  const { p, errs, close } = await openPage({ viewport: { width: 375, height: 812 } });
  try {
    let hit = false;
    for (let i = 0; i < 10 && !hit; i++) { await p.keyboard.press('Tab'); hit = await p.evaluate(() => document.activeElement?.classList.contains('nt-open')); }
    a.ok(hit, 'Tab не дошёл до Open the box');
    await p.keyboard.press('Enter');
    await there(p, () => game.at === 'board' && !game.busy, 10);
    await frames(p, 0.2);
    await p.keyboard.press('Tab'); // Projects
    await p.keyboard.press('Tab'); // Rules
    const onRules = await p.evaluate(() => document.activeElement?.dataset?.act === 'rules');
    a.ok(onRules, 'Tab не дошёл до Rules');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(300);
    let opened = false, seen = [];
    for (let i = 0; i < 24; i++) {
      await p.keyboard.press('Tab');
      await p.waitForTimeout(20);
      const st = await p.evaluate(() => {
        const ae = document.activeElement, sheet = document.querySelector('.nt-sheet'), body = document.querySelector('.nt-sheet-body');
        const s = sheet.getBoundingClientRect(), b = body.getBoundingClientRect(), r = ae.getBoundingClientRect();
        const inBody = body.contains(ae);
        return {
          tag: ae.tagName, text: (ae.textContent || '').trim().slice(0, 32), cls: String(ae.className || ''), open: document.querySelector('.nt-credits').open,
          inRules: !!ae.closest('.nt-sheet'), vis: r.top >= (inBody ? b.top : s.top) - 1 && r.bottom <= (inBody ? b.bottom : s.bottom) + 1 && r.left >= -1 && r.right <= innerWidth + 1,
          isSummary: ae.tagName === 'SUMMARY' && !!ae.closest('.nt-credits'),
        };
      });
      a.ok(st.inRules, 'фокус вышел из листа правил: ' + JSON.stringify(st));
      a.ok(st.vis, `сфокусированный элемент не виден в области правил: ${st.tag} "${st.text}"`);
      seen.push(st.tag + ':' + st.text);
      if (st.isSummary && !st.open && !opened) { await p.keyboard.press('Enter'); opened = true; await p.waitForTimeout(50); }
      if (st.tag === 'A' && /sketchfab|creativecommons|polyhaven|incompetech|freemusicarchive/.test(await p.evaluate(() => document.activeElement?.href || ''))) break;
    }
    a.ok(seen.some((s) => /^SUMMARY:/.test(s)) && seen.some((s) => /^A:/.test(s)), 'Tab не дошёл до Credits и ссылок: ' + JSON.stringify(seen.slice(0, 6)));
    a.ok(errs.length === 0, 'ошибки страницы: ' + errs.join(' | '));
  } finally { await close(); }
});

/* 8. Спокойный режим: в простое мир, кот и поле не идут; после ввода идут 2,5 с; движение мыши — 0,6 с. */
await check(8, 'calm-idle', async (a) => {
  const { p, errs, close } = await openPage({ context: { reducedMotion: 'reduce' } });
  try {
    await startBoard(p);
    const catT = () => p.evaluate(() => game.cat.state.t);
    const t0 = await catT();
    await frames(p, 1.5);
    const t1 = await catT();
    a.ok(t1 === t0, `кот в покое идёт в спокойном режиме: ${t0} -> ${t1}`);
    await p.evaluate(() => { game.go('night'); });
    const inside = await there(p, () => game.at === 'inside' && !game.busy && game.worlds.night.mode === 'in' && document.querySelector('.nt-panel').classList.contains('is-on'), 10);
    a.ok(inside, 'не вошли в Night в спокойном режиме');
    await frames(p, 0.2);
    const nightState = () => p.evaluate(() => {
      const w = game.worlds.night, v = game.hero.root.position.clone();
      return {
        bugs: w.debug.bugs.map((b) => b.group.getWorldPosition(v).toArray()),
        lamp: w.debug.lamp.rotation.toArray().slice(0, 3),
        torch: w.debug.torch.quaternion.toArray(),
      };
    });
    const s0 = await nightState();
    await frames(p, 1.5);
    const s1 = await nightState();
    a.ok(dist(s0.bugs.flat(), s1.bugs.flat()) < 1e-6 && dist(s0.lamp, s1.lamp) < 1e-6, 'мир в простое продолжает идти в спокойном режиме');
    // Нажатие клавиши включает анимацию на 2,5 с, потом снова замирает.
    await p.keyboard.press('Shift');
    await frames(p, 0.8);
    const s2 = await nightState();
    a.ok(dist(s1.bugs.flat(), s2.bugs.flat()) > 1e-4 || dist(s1.lamp, s2.lamp) > 1e-4, 'после нажатия клавиши мир не ожил');
    await frames(p, 2.1); // всего 2,9 с > 2,5 с
    const s3 = await nightState();
    await frames(p, 0.8);
    const s4 = await nightState();
    a.ok(dist(s3.bugs.flat(), s4.bugs.flat()) < 1e-6 && dist(s3.lamp, s4.lamp) < 1e-6, 'после 2,5 с мир не замер');
    // Poke внутри мира тоже будит на 2,5 с.
    await p.evaluate(() => { game.worlds.night.poke('lamp', 0); });
    await frames(p, 0.5);
    const s5 = await nightState();
    a.ok(dist(s4.lamp, s5.lamp) > 1e-4, 'poke не оживил мир');
    await frames(p, 2.6);
    const s6 = await nightState();
    await frames(p, 0.8);
    const s7 = await nightState();
    a.ok(dist(s6.bugs.flat(), s7.bugs.flat()) < 1e-6 && dist(s6.lamp, s7.lamp) < 1e-6, 'после poke мир не замер через 2,5 с');
    // Движение мыши — 0,6 с на прицеливание фонарика.
    await p.mouse.move(420, 320);
    await p.mouse.move(760, 470);
    await frames(p, 0.25);
    const s8 = await nightState();
    a.ok(dist(s7.torch, s8.torch) > 1e-4, 'движение мыши не навело фонарик');
    await frames(p, 0.5); // всего 0,75 с
    const s9 = await nightState();
    await frames(p, 0.7);
    const s10 = await nightState();
    a.ok(dist(s9.torch, s10.torch) < 1e-6 && dist(s9.bugs.flat(), s10.bugs.flat()) < 1e-6, 'после 0,6 с движения мыши мир не замер');
    // Сброс скрытой вкладки не мешает проверке ошибок.
    a.ok(errs.length === 0, 'ошибки страницы: ' + errs.join(' | '));
  } finally { await close(); }
});

await browser.close();
console.log(errors ? `\nПровалено проверок: ${errors}` : '\ncheck-review: ok');
process.exit(errors ? 1 : 0);
