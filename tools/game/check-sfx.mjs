// Звуки в момент касания: node tools/game/check-sfx.mjs [части через запятую]. Без записи картинки, время шагами по 1/120 с.
// Номера: R01 кнопка, R02 карточка, R03 перелёт, R04-R06 коробка, R07 войлок, R08 эмаль с водой, R09 дерево, R10 дверь, R11 защёлка,
// R12 ткань, R13 лист, R14 карточка щелчком, R15 кубики в руке, R16 удар кубика, R17 фигурка, R18 мурчание, R19 лапы, R20 суп, R21 ложка,
// R22 всплеск, R23 струя, R24 капля, R25 море, R26 ветер, R27 порыв, R28 стирка, R29 кнопка радио, R30 вязание, R31 сигнал радио,
// R32 банка, R33 жук, R34 часы, R35 прибытие в Bishkek, R36 роутер, R37 почтовый ящик.
import { build } from 'esbuild'; import { chromium } from 'playwright-core'; import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const T = 0.06;
const w = (world, wait, dur, at, x) => ({ world, wait, dur, at: at.map(([t, n]) => [t, `game.worlds.${world}.poke('${n}', 0.2)`]), ...x });
const b = (dur, at, hits) => ({ dur, at: at.map(([t, n]) => [t, `game.board.poke('${n}')`]), hits });
// hits: [номер, секунда, допуск]; min: [номер, от, до, сколько]; loops: [номер, с, по] — звук длится всё это время (допуск 0,3 с)
const CASES = {
  box: { open: { fresh: 1, dur: 5.4, at: [[0.2, 'game.start()']], hits: [['R12', 0.55], ['R04', 1.22], ['R05', 1.45], ['R06', 2.82]] } },
  board: {
    rise: { fresh: 1, dur: 5.4, at: [[0.2, 'game.start()']], hits: [], min: [['R07', 3.4, 5.4, 1], ['R09', 3.4, 5.4, 1], ['R14', 3.4, 5.4, 1]] },
    deck: b(3.6, [[0.3, 'deck'], [1.4, 'deck'], [2.5, 'deck']], [['R14', 0.3], ['R14', 1.4], ['R14', 2.5]]),
    felt: b(4.2, [[0.3, 'yurt'], [1.2, 'tree3'], [2.1, 'mount0'], [3, 'tree8']], [['R07', 0.3], ['R07', 1.2], ['R07', 2.1], ['R07', 3]]),
    wood: b(4.2, [[0.3, 'laptop'], [1.2, 'clock'], [2.1, 'spool'], [3, 'finishbox']], [['R09', 0.3], ['R09', 1.2], ['R09', 2.1], ['R09', 3]]),
    rest: b(4, [[0.3, 'pot'], [1.2, 'washer'], [2.1, 'phones'], [3, 'door1']], [['R08', 0.3], ['R09', 1.2], ['R09', 2.1], ['R10', 3.09, 0.12]]),
  },
  dice: { roll: { dur: 9, scene: 'roll', at: [], hits: [['R15', 1.95]], min: [['R16', 2.8, 6, 4]], dice: 1 } },
  play: { roll: { dur: 9, scene: 'roll', at: [], hits: [], min: [['R17', 3, 9, 4]] }, rules: { dur: 7, scene: 'sheet', at: [], hits: [['R13', 0.8], ['R13', 1.95], ['R13', 4.85], ['R13', 5.9]] } },
  cat: { pet: { dur: 7.4, scene: 'pet', at: [], hits: [['R12', 1.1, 0.12], ['R12', 3.3, 0.12]], loops: [['R18', 0.8, 5.9]], ends: ['R18'] }, walk: { dur: 4.6, at: [[0.1, 'game.cat.walkTo(-12, -23)']], hits: [], min: [['R19', 0.1, 4.6, 6]] } },
  prepka: {
    dive: { dive: 'prepka', dur: 7, at: [[0.2, "game.go('prepka')"], [4.2, 'game.leave()']], hits: [['R03', 0.95, 0.12], ['R03', 4.55, 0.12]] },
    pot: w('prepka', 1, 3.4, [[0.3, 'pot'], [1.8, 'pot']], { hits: [['R08', 0.3], ['R08', 1.8]], loops: [['R20', 0, 3.4]] }),
    soup: w('prepka', 3, 7, [[0.8, 'veg0'], [3.6, 'veg2']], { hits: [], min: [['R22', 0.8, 7, 2]], loops: [['R20', 0, 7], ['R21', 0, 7]] }),
    all: { all: ['pot', 'soup', 'hat', 'screen', 'veg', 'letter', 'hero'], world: 'prepka' },
  },
  remotable: {
    doors: w('remotable', 1, 4.2, [[0.4, 'door0'], [2.4, 'door0']], { hits: [['R11', 0.4], ['R10', 0.49], ['R10', 2.49], ['R11', 2.92, 0.1]], loops: [['R25', 0, 4.2]] }),
    all: { all: ['wave', 'door', 'boat', 'laptop', 'screen', 'letter', 'hero'], world: 'remotable' },
  },
  nasluh: {
    radio: w('nasluh', 2, 5, [[0.4, 'button0'], [1.6, 'button1'], [2.8, 'button2'], [4, 'button3']], { hits: [0.4, 1.6, 2.8, 4].flatMap((t) => [['R29', t], ['R31', t + 0.08, 0.1]]) }),
    knit: { world: 'nasluh', wait: 2, dur: 7.2, at: [], hits: [], loops: [['R30', 0, 7.2]] },
    all: { all: ['radio', 'peg', 'headphones', 'scarf', 'ball', 'hero'], world: 'nasluh' },
  },
  stack: {
    cloth: w('stack', 1, 3.8, [[0.3, 'item0'], [1.4, 'item1'], [2.5, 'item2']], { hits: [0.3, 1.4, 2.5].flatMap((t) => [['R12', t], ['R29', t + 0.03], ['R10', t + 0.12]]) }),
    washer: w('stack', 1, 5, [[0.4, 'machine']], { hits: [['R09', 0.4]], loops: [['R28', 0.45, 3.2]], ends: ['R28'] }),
    all: { all: ['item0', 'machine', 'hero'], world: 'stack' },
  },
  night: { bug: w('night', 1, 4.2, [[0.4, 'bug0'], [2.9, 'jar']], { hits: [['R33', 0.4], ['R32', 2.9]], min: [['R32', 0.4, 2.8, 1]] }), all: { all: ['bug', 'jar', 'laptop', 'lamp', 'hero'], world: 'night' } },
  bishkek: {
    clock: w('bishkek', 1, 4.6, [[0.3, 'clock'], [2.5, 'clock']], { hits: [['R34', 0.3], ['R09', 0.3], ['R34', 2.5], ['R09', 2.5]] }),
    run: { dive: 'bishkek', dur: 4.6, at: [[0.2, "game.go('bishkek')"]], hits: [['R35', 1.48, 0.12]] },
    wind: { world: 'bishkek', wait: 2, dur: 9, at: [], hits: [], min: [['R27', 0, 9, 1]], loops: [['R26', 0, 9]] },
    all: { all: ['clock', 'yurt', 'mountain0', 'cloud', 'hero'], world: 'bishkek' },
  },
  chore: {
    water: { world: 'chore', wait: 32, dur: 8, at: [], hits: [], once: ['R23'], ends: ['R23'] },
    drop: w('chore', 8, 4.4, [[0.3, 'can'], [2.3, 'can']], { hits: [['R08', 0.3], ['R08', 2.3]], min: [['R24', 0.3, 4.4, 2]] }),
    router: w('chore', 8, 3, [[0.3, 'router'], [1.6, 'router']], { hits: [['R09', 0.3], ['R36', 0.32], ['R09', 1.6], ['R36', 1.62]] }),
    all: { all: ['bag', 'router', 'sock', 'trash', 'present', 'plant', 'tag', 'can', 'hero'], world: 'chore' },
  },
  ui: { press: { dur: 4.4, at: [[0.3, "document.querySelector('.nt-projects').click()"], [1.3, "document.querySelector('.nt-projects').click()"], [2.3, "document.querySelector('.nt-rules-btn').click()"], [3.3, "document.querySelector('.nt-rules .nt-close, .nt-close').click()"]], hits: [['R01', 0.3], ['R02', 0.3], ['R01', 1.3], ['R01', 2.3], ['R02', 2.3], ['R01', 3.3]] } },
  finish: { mail: w('finish', 1, 4.8, [[0.3, 'mailbox'], [2.9, 'mailbox']], { hits: [['R37', 0.3], ['R37', 2.9]] }), all: { all: ['mailbox', 'flag', 'hero'], world: 'finish' } },
};
const parts = (process.argv[2] ?? Object.keys(CASES).join(',')).split(','), jobs = parts.flatMap((p) => { if (!CASES[p]) throw new Error('нет части ' + p); return Object.entries(CASES[p]).map(([n, c]) => [`${p}/${n}`, c]); });
fs.mkdirSync('mockups/parts', { recursive: true });
await build({ entryPoints: { 'sfx-check': 'mockups/game/game-page.js' }, outdir: 'mockups/parts', bundle: true, minify: true, format: 'iife', loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.webp': 'dataurl', '.glb': 'binary', '.bin': 'binary', '.woff2': 'dataurl', '.mp3': 'binary' }, logLevel: 'warning' });
fs.writeFileSync('mockups/parts/sfx-check.html', '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas><nav></nav><script src="sfx-check.js"></script>');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0;
const steps = (p, sec) => p.evaluate(async (n) => { for (let i = 0; i < n; i++) { part.step(1 / 60); await null; await null; await null; } }, Math.round(sec * 60));
const inside = async (p, id) => { await p.evaluate((id) => { game.go(id); game.skip(); }, id); for (let i = 0; i < 60 && !(await p.evaluate(() => game.at === 'inside' && !game.busy)); i++) { await p.evaluate(() => game.busy && game.skip()); await steps(p, 0.1); } if (await p.evaluate(() => game.at) !== 'inside') throw new Error('не вошли в мир'); };
async function one(name, c) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }), fails = [], fail = (m) => fails.push(m); p.on('pageerror', (e) => fail('ошибка страницы: ' + e.message));
  await p.addInitScript(() => { let s = 7; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; window.L = []; window.clock = -1; });
  await p.goto(pathToFileURL(path.resolve('mockups/parts/sfx-check.html')).href + '?debug'); await p.waitForSelector('.ready', { state: 'attached', timeout: 60000 });
  await p.evaluate(() => { game.sfx.tap = (kind, id, gain, delay) => L.push({ kind, id, gain, t: clock < 0 ? -1 : clock + delay }); });
  if (c.scene) { await p.evaluate((s) => part.scenes[s].start(), c.scene); await steps(p, 1 / 60); }
  else if (!c.fresh) {
    await p.evaluate(() => { game.start(); game.skip(); }); await steps(p, 3);
    const id = c.world ?? c.dive; if (id) { const n = await p.evaluate(() => L.length); await inside(p, id); const k = await p.evaluate((n) => L.slice(n).filter((x) => x.kind === 'play').length, n); if (k > 6) fail(`при пропуске хода прозвучало ${k} одиночных звуков, можно не больше 6`); }
    if (c.dive) { await steps(p, 1); await p.evaluate(() => { game.leave(); game.skip(); }); await steps(p, 1.5); }
    if (c.wait) await steps(p, c.wait);
  }
  if (c.all) {
    await steps(p, 3);
    for (const n of c.all) { const got = await p.evaluate(async ([id, n]) => { const from = L.length, W = game.worlds[id]; clock = 0; if (!W.poke(n, 0.2)) W.poke(n + '0', 0.2); for (let i = 0; i < 60; i++) { part.step(1 / 120); clock += 1 / 120; await null; await null; } const got = L.slice(from).filter((x) => x.kind !== 'stop').map((x) => x.id); for (let i = 0; i < 180; i++) { part.step(1 / 60); await null; } return got; }, [c.world, n]); if (!got.length) fail(`нажатие «${n}» без звука`); }
    // выход: ни один длящийся звук не остаётся
    await p.evaluate(() => { game.leave(); }); await steps(p, 4); if (await p.evaluate(() => game.at) !== 'board') fail('не вышли на поле');
  } else {
    const probes = await p.evaluate(async ([dur, at]) => { const d = []; for (let k = 0; k < Math.round(dur * 120); k++) { clock = k / 120; for (const [when, js] of at) if (Math.round(when * 120) === k) (0, eval)(js); part.step(1 / 120); await null; await null; await null; const x = game.dice.probes(); d.push([clock, x.d0[1], x.d1[1]]); } return d; }, [c.dur, c.at]);
    const log = await p.evaluate(() => L), now = log.filter((x) => x.kind === 'play' && x.t >= 0), left = now.slice();
    for (const [id, t, tol = T] of c.hits) { const i = left.findIndex((x) => x.id === id && Math.abs(x.t - t) <= tol); if (i < 0) fail(`${id} ждали в ${t} ± ${tol}, было: ${now.filter((x) => x.id === id).map((x) => x.t.toFixed(2)).join(' ') || 'нет'}`); else left.splice(i, 1); }
    for (const [id, a, z, n] of c.min ?? []) { const k = now.filter((x) => x.id === id && x.t >= a && x.t <= z).length; if (k < n) fail(`${id}: ${k} раз с ${a} по ${z}, нужно не меньше ${n}`); }
    const spans = (id) => { const s = []; for (const x of log) if (x.id === id) { if (x.kind === 'loop') s.push([x.t, Infinity]); if (x.kind === 'stop') { const o = s.findLast((y) => y[1] === Infinity); if (o) o[1] = x.t; } } return s; };
    for (const [id, a, z] of c.loops ?? []) if (!spans(id).some(([s, e]) => s <= a + 0.3 && e >= z - 0.3)) fail(`${id} должен длиться с ${a} по ${z}, было: ${JSON.stringify(spans(id))}`);
    for (const id of c.ends ?? []) if (spans(id).some(([, e]) => e === Infinity)) fail(`${id} не остановлен`);
    for (const id of c.once ?? []) if (!spans(id).some(([s, e]) => s >= 0 && e - s > 0.5 && e - s < 6)) fail(`${id} должен начаться и закончиться, было: ${JSON.stringify(spans(id))}`);
    if (c.dice) for (const o of [1, 2]) { let last = -1; for (let k = 2; k < probes.length; k++) { const v0 = (probes[k - 1][o] - probes[k - 2][o]) * 120, v1 = (probes[k][o] - probes[k - 1][o]) * 120, t = probes[k - 1][0]; if (t > 3 && v0 < -4 && v1 - v0 > 6 && t - last > 0.045) { last = t; if (!now.some((x) => x.id === 'R16' && Math.abs(x.t - t) <= 0.05)) fail(`кубик ${o} ударил в ${t.toFixed(2)}, звука нет`); } } }
    for (const id of new Set(now.map((x) => x.id))) { const ts = now.filter((x) => x.id === id).map((x) => x.t).sort((a, b) => a - b); for (let i = 0; i + 14 < ts.length; i++) if (ts[i + 14] - ts[i] < 1) { fail(`${id}: больше 14 раз за секунду`); break; } }
    if (process.argv.includes('--log')) console.log(name, log.filter((x) => x.t >= 0).map((x) => `${x.kind === 'play' ? '' : x.kind + ':'}${x.id}@${x.t.toFixed(2)}x${x.gain}`).join(' '));
    if (c.world) { await p.evaluate(() => { game.leave(); }); await steps(p, 4); }
  }
  if (c.world) { const open = await p.evaluate(() => { const n = {}; for (const x of L) if (x.kind !== 'play') n[x.id] = (n[x.id] ?? 0) + (x.kind === 'loop' ? 1 : -1); return Object.entries(n).filter(([, v]) => v > 0).map(([k]) => k); }); if (open.length) fail(`после выхода из мира звучат: ${open.join(', ')}`); }
  const vol = await p.evaluate(() => L.filter((x) => x.gain < 0 || x.gain > 1.2 || !/^R(0[1-9]|[12]\d|3[0-7])$/.test(x.id)).map((x) => `${x.id} ${x.gain}`)); if (vol.length) fail(`громкость вне 0…1,2 или неизвестный номер: ${vol.slice(0, 4).join(', ')}`);
  await p.close(); bad += fails.length; console.log(fails.length ? 'ОШИБКА' : 'ок    ', name, fails.map((f) => '\n    ' + f).join(''));
}
const worker = async () => { while (jobs.length) { const [n, c] = jobs.shift(); try { await one(n, c); } catch (e) { bad++; console.log('ОШИБКА', n, e.message.slice(0, 300)); } } };
await Promise.all([worker(), worker(), worker()]); await browser.close(); console.log(bad ? `ошибок ${bad}` : 'check-sfx: ок'); process.exitCode = bad ? 1 : 0;
