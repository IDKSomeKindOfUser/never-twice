// Сборка частей в одну игру: порядок сцен, камера, нажатия. Сами движения живут в модулях частей.
import * as THREE from 'three';
import { makeStage, TOP, SHORT_CAT, SHORT_DICE_FAR } from './stage.js';
import { Spring, clamp } from './motion.js';
import { cells, islands, COUNT } from './cells.js';
import { makeCat } from './cat.js';
import { makeHands } from './hands.js';
import { makeBox } from './box.js';
import { makeDice } from './dice.js';
import { loadRapier } from './rapier.js';
import { makeHero } from './hero.js';
import { makeBoard } from './board.js';
import { makePlay, makeSheet } from './play.js';
import { makeWorlds, NAMES, compiled, within } from './worlds.js';
import { pace } from './breath.js';
import { makeUI } from './ui.js';
import { t } from './lang.js';
import { makePetting } from './touch.js';
import { makeMusic } from './music.js';
import { sfx } from './sound.js';

// Клавиатурные действия внутри миров: имена для poke() и короткие подписи кнопок.
const KEY_POKES = {
  prepka: [
    { names: ['pot'], label: 'Stir the pot' }, { names: ['soup'], label: 'Touch the soup' }, { names: ['hat'], label: 'Toss the hat' }, { names: ['screen'], label: 'Tap the screen' },
    { names: ['veg'], label: 'Flip a vegetable' }, { names: ['letter'], label: 'Shake the letters' }, { names: ['hero'], label: 'Touch the hero' },
  ],
  remotable: [
    { names: ['wave'], label: 'Lift the waves' }, { names: ['door'], label: 'Open a door' }, { names: ['boat'], label: 'Rock the boat' }, { names: ['laptop'], label: 'Tap the laptop' },
    { names: ['screen'], label: 'Tap the screen' }, { names: ['letter'], label: 'Shake the letters' }, { names: ['hero'], label: 'Touch the hero' },
  ],
  nasluh: [
    { names: ['radio'], label: 'Press a radio button' }, { names: ['peg'], label: 'Nudge a peg' }, { names: ['headphones'], label: 'Adjust the headphones' },
    { names: ['scarf'], label: 'Touch the scarf' }, { names: ['ball'], label: 'Roll the yarn ball' }, { names: ['hero'], label: 'Touch the hero' },
  ],
  stack: [{ names: ['item0'], label: 'Tug a thing on the line' }, { names: ['machine'], label: 'Spin the washer' }, { names: ['hero'], label: 'Touch the hero' }],
  night: [{ names: ['bug'], label: 'Catch a bug' }, { names: ['jar'], label: 'Tap the jar' }, { names: ['laptop'], label: 'Tap the laptop' }, { names: ['lamp'], label: 'Switch the lamp' }, { names: ['hero'], label: 'Wake the hero' }],
  bishkek: [
    { names: ['clock'], label: 'Rock the clock' }, { names: ['yurt'], label: 'Open the yurt' }, { names: ['mountain0'], label: 'Nudge a mountain' }, { names: ['cloud'], label: 'Touch the cloud' }, { names: ['hero'], label: 'Touch the hero' },
  ],
  chore: [
    { names: ['bag'], label: 'Shake the bag' }, { names: ['router'], label: 'Blink the router' }, { names: ['sock'], label: 'Swing the sock' }, { names: ['trash'], label: 'Step on the bin' },
    { names: ['present'], label: 'Nudge the gift' }, { names: ['tag', 'plant'], label: 'Touch the plant' }, { names: ['can'], label: 'Pour from the can' }, { names: ['hero'], label: 'Touch the hero' },
  ],
  finish: [
    { names: ['telegram'], label: 'Open Telegram' }, { names: ['github'], label: 'Open GitHub' }, { names: ['resume'], label: 'Open the résumé' }, { names: ['email'], label: 'Send an email' },
    { names: ['mailbox'], label: 'Tap the mailbox' }, { names: ['flag'], label: 'Raise the flag' }, { names: ['hero'], label: 'Touch the hero' },
  ],
};
const keyPokes = (id) => (KEY_POKES[id] || []).map((a) => ({ names: a.names, label: t(a.label) }));

// Экран загрузки живёт в самой странице (tools/game/loader.html). На страницах отдельных частей его нет.
// На сайте миры, физика и звуки приходят по ходу игры. Страница с диска готовит всё сразу, как и адрес с ?all.
const lazy = typeof NT_SITE !== 'undefined' && NT_SITE && !new URLSearchParams(location.search).has('all');
const load = window.ntLoad ?? Object.assign(async () => {}, { done() {}, fail(e) { throw e; } });

async function main() {
if (lazy) loadRapier().catch(() => {}); // движок физики качается с самого начала сборки, а не после готовности
await load(0.5, 'parts');
const V = (x, y, z) => new THREE.Vector3(x, y, z), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let quiet = 0; // в спокойном режиме время мира идёт только после ввода: 2,5 с на нажатие, 0,6 с на прицеливание
const wake = (sec) => { if (calm) quiet = Math.max(quiet, sec); };
const canvas = document.querySelector('canvas'), stage = makeStage(canvas), { scene, camera, phone } = stage;
let fit = () => stage.size(); addEventListener('resize', () => fit()); // телефон могут повернуть ещё во время загрузки
const ui = makeUI({}), music = makeMusic({ base: location.pathname.includes('/parts/') ? '../music/' : 'music/' });
ui.setGo(Object.entries(islands).map(([id, v]) => ({ id, label: `${t('Go to')} ${t(v.title)}` })));
const handsP = makeHands({ stage, phone }), diceP = makeDice({ stage, phone });
const [hands, dice, hero, board] = await Promise.all([handsP, diceP, makeHero({ stage, phone }), makeBoard({ stage, phone })]);
const diceReady = lazy ? diceP.then((d) => d.load()).catch(() => {}) : null; // физика и её первый тяжёлый шаг греются, пока собирается сцена, а не во время открытия коробки
hero.lag = 0; // голова поворачивается плавно, без мелкой тряски от прыжков фигурки; миры собираются позже и этого не меняют
await load(0.56);
const box = await makeBox({ stage, phone }); await load(0.6, 'cat'); const play = await makePlay({ stage, phone, hands, dice, hero });
{ const p = board.poke; board.poke = (name) => { if (calm) wake(2.5); return p(name); }; }
let world = null; // мир, в котором идёт сцена; null на поле
let replacingStack = null; // старый Stack, которого пересобираем после поворота: фигурка ещё занята им, но новый мир уже готовится
// Спокойный режим считает вводом нажатия и poke в текущем мире, а point() — движение мыши для фонарика.
const atlas = makeWorlds({ stage, hero, free: () => !world || world === replacingStack, moving: () => box.busy || play.busy || world?.mode === 'enter' || world?.mode === 'exit', made(id, w) {
  const pk = w.poke; w.poke = (name, x) => { if (calm && world === w) wake(2.5); return pk(name, x); };
  if (w.point) { const pt = w.point; w.point = (x, y) => { if (calm && world === w) wake(0.6); return pt(x, y); }; }
  if (id === 'night') w.oncatch = (n) => ui.setNote(n < 3 ? `${n} ${t('of 3 bugs caught.')}` : t('All three caught. Good night.'));
} }), worlds = atlas.done;
const inWorld = () => !!world && world.mode !== 'board', drawn = () => !!world?.active;
const cat = makeCat({ shells: phone ? 14 : 30 }); cat.root.scale.setScalar(3.4);
const petting = makePetting({ hands, cat }), sheet = makeSheet({ stage, hands, sheet: board.props.rules, calm });
hero.root.scale.setScalar(1.2);
scene.add(hands.root, dice.root, hero.root, board.root, box.root, cat.root, cat.shade);

// ---- состояние
let at = 'box', busy = false, seed = (Date.now() % 1e6) + 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), die = () => 1 + Math.floor(rnd() * 6);
const setBusy = (b) => { busy = b; ui.setBusy(b); };
const tableOn = (on) => { board.root.visible = hero.root.visible = dice.root.visible = on; };
// хвост кота упирается в поле, вещи и фигурку
const heroBox = { x0: 0, x1: 0, z0: 0, z1: 0, top: 0 }; { const s = board.solid(); s.boxes.push(heroBox); cat.solid = { top: TOP, ...s }; }
play.place(0); hands.right.park(); hands.left.park(); dice.rest([5, 3]); cat.place(9.5, -8.6, -33, 0); ui.setScreen('box');
stage.renderer.domElement.style.touchAction = 'none';
/** Рисует сцену один раз со всеми скрытыми вещами: шейдеры и геометрия готовы заранее, в игре нет задержек. */
const heat = async (sc) => { const was = []; sc.traverse((o) => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); await compiled([...stage.renderer.compile(sc, camera)].map((m) => stage.renderer.properties.get(m).currentProgram)); await load(0); stage.renderer.render(sc, camera); for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; } };
if (!lazy) { for (const [i, id] of NAMES.entries()) { await load(0.62 + 0.32 * i / NAMES.length, 'sew'); await atlas.need(id, false); } await dice.load(); }
await load(0.95, 'set'); await heat(scene); hands.right.park(); hands.left.park(); tableOn(false); // все шейдеры собраны до начала игры

// ---- камера: её целиком ведёт текущая сцена, сверху только слабый сдвиг за курсором
const mx = new Spring(0, 0.8), my = new Spring(0, 0.8), free = new Spring(1, 0.7), a0 = V(0, 0, 0); let shot = stage.view('box');
function cameraStep(dt) {
  mx.update(dt); my.update(dt); const led = sheet.out || box.busy || inWorld(); free.to(led || calm ? 0 : 1).update(dt);
  shot = box.camera() ?? (inWorld() ? world.camera() : at === 'box' && !box.time ? stage.view('box') : play.camera(stage.view('board')));
  const near = petting.near; if (near && at !== 'inside' && at !== 'out') { const s = cat.state.pos, far = Math.tan((19 * Math.PI) / 180) / Math.tan((shot.fov * Math.PI) / 360), m = (v, g, k) => v.map((x, i) => x + (g[i] - x) * k * near); shot = { at: m(shot.at, [s.x, s.y + 14 * far, s.z + 26 * far], 0.5), to: m(shot.to, [s.x, petting.head.y - 3, s.z], 0.62), fov: shot.fov }; }
  a0.set(...shot.at); a0.x += mx.x * 1.4 * free.x; a0.y += my.x * 0.8 * free.x; stage.look(a0.toArray(), shot.to, shot.fov);
}

// ---- ход игры
// крышка закрывает весь экран: в этот миг кот под столом переходит на сторону, откуда будет прыгать на телефоне боком
box.onCover = (past) => { tableOn(past); if (past) { play.place(0); board.appear(); if (stage.short()) cat.place(SHORT_CAT[0], -8.6, -33, 0); } };
let hurry = calm, turn = 0, waiting = 0;
/** Доводит до конца всё, что сейчас движется. */
const settle = () => sfx.skip(() => { box.finish(); play.finish(); board.finish(); world?.finish(); sheet.finish(); dice.finish(); });
/** Запускает действие; если зритель попросил пропустить ход, сразу доводит его до конца. */
const run = (f) => { const p = f(); if (hurry) settle(); return p; };
const skip = () => { if (at === 'sheet') return putBack(); hurry = true; settle(); };
const free4 = () => { hurry = calm; setBusy(false); };
async function start() {
  if (at !== 'box' || busy) return; setBusy(true);
  await run(() => box.open(hands)); at = 'board'; ui.setScreen('board'); free4(); guess(); catEnter();
}
/** Ждёт то, что ещё не готово. Подготовка в это время идёт крупными кусками: на столе ничего не движется, кроме кота. */
const until = async (p) => { waiting++; const late = setTimeout(() => ui.say(t('One moment, still sewing.')), 400); try { return await p; } catch (e) { console.warn(e); return null; } finally { clearTimeout(late); waiting--; } };
/** Заранее собирает миры, куда вероятнее всего приведёт следующий бросок. */
const guess = () => { if (!lazy) return; const odds = {}; for (let n = 2; n <= 12; n++) { const id = cells[(play.cell + n) % COUNT].island; if (atlas.has(id)) odds[id] = (odds[id] ?? 0) + 6 - Math.abs(7 - n); } atlas.guess(Object.keys(odds).sort((a, b) => odds[b] - odds[a]).slice(0, 2)); };
const wideNow = () => innerWidth / innerHeight > 0.9;
let stackJob = null;
/** Stack собран под другое положение экрана: собирает новый и подменяет старый, не выходя из мира. */
function keepStack() {
  const cur = worlds.stack;
  if (!cur || cur.wide === wideNow()) return null;
  if (stackJob) return stackJob;
  stackJob = (async () => {
    try {
      while (worlds.stack && worlds.stack.wide !== wideNow()) {
        const old = worlds.stack; replacingStack = old;
        let next;
        try { next = await atlas.rebuild('stack'); } finally { if (replacingStack === old) replacingStack = null; }
        while (world === old && old.mode !== 'in') await new Promise((r) => setTimeout(r, 30)); // даём стыку доиграть, иначе его ожидание повиснет
        if (world === old) { old.dispose(); next.enter({ from: stage.view('board') }); next.finish(); world = next; }
        else old.dispose();
      }
    } finally { stackJob = null; }
  })();
  return stackJob;
}
const split = (n) => { const a = clamp(1 + Math.floor(rnd() * 6), Math.max(1, n - 6), Math.min(6, n - 1)); return [a, n - a]; };
const things = (id) => { const v = islands[id]; return board.names.filter((n) => { const p = board.props[n].position; return !/^(tree|spool|rules)/.test(n) && Math.hypot((p.x - v.x) / v.rx, (p.z - v.z) / v.rz) < 1.25; }); };
async function travel(target, values) {
  if (at !== 'board' || busy) return; const my = ++turn; setBusy(true); board.hover(null); petting.drop(); const id = cells[target].island;
  if (id === 'stack' && worlds.stack && worlds.stack.wide !== wideNow()) await keepStack();
  if (atlas.has(id)) atlas.need(id).catch(() => {});
  if (values) { if (dice.loaded || await until(within(dice.load().then(() => true), 'физика'))) await run(() => play.throwDice(values)); ui.roll(values); }
  if (target !== play.cell) await run(() => play.moveTo(target));
  if (atlas.has(id) && !worlds[id]) { await until(atlas.need(id)); if (turn !== my) return; }
  if (worlds[id]) {
    world = worlds[id]; at = 'inside'; panel = id; ui.armProject(); ui.setPokes(keyPokes(id)); music.scene(id); ui.setDiving(true); const inside = run(() => world.enter({ from: shot }));
    await inside; if (turn !== my) return;
  } else if (id) { for (const n of things(id)) board.poke(n); ui.say(`${t('You landed on')} ${t(islands[id].title)}.`); }
  else ui.say(t('An empty space. Roll again.'), 2500);
  free4(); guess();
}
const roll = () => { const v = [die(), die()]; return travel((play.cell + v[0] + v[1]) % COUNT, v); };
const go = (id) => { const t = islands[id].cell, n = t - play.cell; return travel(t, n >= 2 && n <= 12 ? split(n) : null); };
let panel = null; // карточка проекта ждёт, пока камера окажется внутри
async function leave() {
  if (at !== 'inside') return; const my = ++turn; panel = null; ui.closeProject(); ui.setPokes(null); music.scene('board'); at = 'out'; setBusy(true);
  await run(() => world.exit({ to: stage.view('board') })); if (turn !== my) return; world = null; at = 'board'; ui.setScreen('board'); free4(); guess();
}
ui.on('start', start); ui.on('roll', roll); ui.on('go', (id) => go(id.replace('-', ''))); ui.on('skip', skip); ui.on('exit', leave); ui.on('sound', (on) => { if (typeof on !== 'boolean' || on !== music.on) music.toggle(); if (music.on) sfx.enable(); else sfx.disable(); });
// Звук включён по умолчанию: браузер даёт играть только после жеста, поэтому включаем с первым нажатием. Кнопку звука оно не трогает.
const autoSound = (e) => {
  if (e.target.closest?.('.nt-sound') || navigator.userActivation?.hasBeenActive === false) return; // Escape жестом не считается
  removeEventListener('pointerup', autoSound, true); removeEventListener('keydown', autoSound, true);
  if (music.wanted && !music.on) { ui.setSound(true); music.toggle(); sfx.enable(); }
};
addEventListener('pointerup', autoSound, true); addEventListener('keydown', autoSound, true);
document.addEventListener('visibilitychange', () => sfx.hidden(document.hidden)); ui.on('again', async () => { await leave(); travel(0); });

// ---- листок правил: руки подносят его к глазам, нажатие или Escape кладёт обратно
async function readRules() {
  if (at !== 'board' || busy) return; petting.drop(); at = 'sheet'; busy = true; ui.setHolding(true); board.hover(null); ui.say(t('The rules sheet is in your hands. Press Escape to put it back.'));
  await run(() => sheet.take()); // читают прямо с листа; крупный текст открывает кнопка «Правила»
}
async function putBack() { if (at !== 'sheet') return; const ok = await run(() => sheet.back()); if (ok && !sheet.out) { at = 'board'; ui.setHolding(false); free4(); } }
ui.on('rulesclose', putBack); addEventListener('keydown', (e) => { if (e.key === 'Escape') putBack(); });
/** Рука гладит кота; если руки заняты или движение выключено, кот отвечает сам. */
function petCat() { if (calm) wake(2.5); idle = 0; if (busy || calm || cat.state.jump) return cat.pet(); if (cat.state.path) { job++; cat.pose('sit'); } petting.pet(); }

// ---- кот: запрыгивает на стол за полем и живёт там
let job = 0, idle = 0; const LANE = -23;
const catHome = () => (stage.short() ? [...SHORT_CAT, -0.5] : [11, LANE, 0.25]); // на телефоне боком кот за полем не влезает в кадр
const act = async (f) => { const id = ++job; idle = 0; await f(() => id === job); };
const catEnter = () => act(async (ok) => { const [x, z, yaw] = catHome(); if (calm) { cat.place(x, TOP, z, yaw); cat.pose('sit'); return; } await cat.jumpTo(x, TOP, z, 0.25); if (ok()) cat.pose('sit'); });
const roomToLie = () => Math.cos(cat.state.yaw) < 0.3; // мордой к полю кот не ложится: вытянутые лапы прошли бы сквозь фигурки
const catWalk = (x, z) => { catStep.next = 45 + rnd() * 45; return act(async (ok) => { if (await cat.walkTo(clamp(x, -34, 34), clamp(z, -25, LANE)) && ok()) cat.pose(rnd() < 0.5 || !roomToLie() ? 'sit' : 'lie'); }); };
function catStep(dt) {
  if (catStep.next === undefined) catStep.next = 45 + rnd() * 45;
  if (!catStep.tail) { const bones = cat.skin.skeleton.bones; catStep.tail = [5, 6, 7, 8, 9, 10].map((n) => bones.find((b) => b.name === `Bone.${String(n).padStart(3, '0')}`)); catStep.tailPts = catStep.tail.map(() => new THREE.Vector3()); }
  idle += dt;
  if (at !== 'board' || petting.busy) { idle = 0; if (petting.busy && !catStep.pet) { catStep.pet = true; catStep.next = 45 + rnd() * 45; } } else catStep.pet = false;
  if (at === 'board' && !calm && idle >= catStep.next && !cat.state.path && !cat.state.jump) {
    idle = 0;
    if (rnd() < 0.2 && !stage.short()) catWalk((rnd() - 0.5) * 50, LANE - rnd() * 5);
    else { const m = cat.state.mode, other = m === 'lie' ? 'sit' : 'lie'; if (m !== 'sit' && m !== 'lie') cat.pose('sit'); else if (rnd() < 0.5) cat.pose(other === 'lie' && !roomToLie() ? 'sit' : other); catStep.next = 45 + rnd() * 45; }
  }
  { const h = hero.root.position; Object.assign(heroBox, { x0: h.x - 1.7, x1: h.x + 1.7, z0: h.z - 1.6, z1: h.z + 1.6, top: h.y + 4.1 }); }
  cat.update(dt);
  for (let i = 0; i < 6; i++) catStep.tail[i].getWorldPosition(catStep.tailPts[i]);
}

// ---- нажатия
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), ball = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8));
const shoot = (e) => { ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); ray.setFromCamera(ptr, camera); };
const overCat = () => { const s = cat.state, y = s.mode === 'lie' ? 5.5 : 8.5; ball.position.set(s.pos.x + Math.sin(s.yaw) * 2, s.pos.y + y, s.pos.z + Math.cos(s.yaw) * 2); ball.scale.set(7, y, 7); ball.updateMatrixWorld(); return ray.intersectObject(ball).length > 0; };
/** Вещь ответила: контакт открывается по строке-идентификатору, иначе строка становится заметкой. */
const pokeWorld = (name, x = 0) => { const told = world.poke(name, x); if (typeof told === 'string' && !ui.contact(told)) ui.setNote(t(told)); };
/** Нажатие внутри мира: вещь отвечает, в Stack называет технологию, в Chore шутит, в Finish открывает контакт. */
const touchWorld = () => { world.point?.(ptr.x, ptr.y); const n = world.pick(ptr.x, ptr.y); if (n) pokeWorld(n, ptr.x); };
ui.on('poke', (names) => { if (at !== 'inside' || busy || !world) return; for (const n of names) pokeWorld(n, 0); });
canvas.addEventListener('pointermove', (e) => {
  shoot(e); mx.to(ptr.x); my.to(ptr.y); let hot = false;
  if (at === 'box') { hot = ray.intersectObject(box.root, true).length > 0; box.hover?.(hot); }
  else if (at === 'board' && !busy) { const h = board.hit(ray); board.hover(h?.island ?? null); hot = !!h || ray.intersectObject(dice.root, true).length > 0; }
  if (at === 'board') { const c = overCat(); hot ||= c; if (c && e.buttons && !petting.busy) petCat(); } if (at === 'inside') { world.point?.(ptr.x, ptr.y); hot = !!world.pick(ptr.x, ptr.y); };
  const t = ray.intersectObject(stage.table)[0]; cat.lookAt(t ? t.point.setY(1) : ray.ray.at(50, V(0, 0, 0))); canvas.style.cursor = hot ? 'pointer' : 'default';
});
canvas.addEventListener('click', (e) => {
  shoot(e); if (at === 'box') { if (ray.intersectObject(box.root, true).length) start(); return; }
  if (at === 'inside') { return touchWorld(); } if (at === 'sheet') return putBack(); if (at !== 'board') return;
  const h = board.hit(ray); if (h) { if (h.prop === 'rules') return camera.aspect < 0.6 ? undefined : readRules(); /* телефон стоя: лист за краем, правила по кнопке */ if (h.prop) board.poke(h.prop); if (h.island && !busy) go(h.island); return; }
  if (!busy && ray.intersectObject(dice.root, true).length) return roll();
  if (overCat()) return petCat();
  const t = ray.intersectObject(stage.table)[0]; if (t && t.point.z < -15) catWalk(t.point.x, t.point.z);
});

addEventListener('pointerdown', () => wake(2.5), { capture: true, passive: true });
addEventListener('keydown', () => wake(2.5), { capture: true, passive: true });

// Герой обновляется внутри world.update: на поле и в мире это одна и та же фигурка.
function step(dt) {
  if (window.part?.after > 0 && (window.part.after -= dt) <= 0) putBack();
  let adt = dt;
  if (calm) {
    quiet = Math.max(0, quiet - dt);
    const moving = box.busy || play.busy || (sheet.out && !sheet.read) || (world && (world.mode === 'enter' || world.mode === 'exit'));
    if (!quiet && !moving) adt = 0;
  }
  box.update(adt); const table = !drawn(); if (table) play.update(adt); petting.update(adt); sheet.update(adt); hands.update(adt); dice.update(adt); if (table) { board.update(adt); catStep(adt); board.nudge(catStep.tailPts, adt); } (world ?? hero).update(adt);
  if (panel && drawn()) { ui.openProject(panel); panel = null; } cameraStep(dt);
}
const render = () => stage.renderer.render(drawn() ? world.scene : scene, camera);
stage.render = render;
let wasShort;
fit = () => {
  stage.size(); for (const w of Object.values(worlds)) w.resize(); sheet.resize();
  const short = stage.short(); dice.setFar(short ? SHORT_DICE_FAR : Infinity);
  // телефон повернули: кот переезжает на место нового кадра
  if (wasShort !== undefined && short !== wasShort && at !== 'box') { job++; const [x, z, yaw] = catHome(); cat.place(x, TOP, z, yaw); cat.pose('sit'); }
  wasShort = short;
  keepStack()?.catch((e) => console.warn(e));
}; fit();
const probes = () => ({ ...sheet.probes(), левая: hands.left.grip.getWorldPosition(V(0, 0, 0)).toArray(), камера: camera.position.toArray(), фигурка: hero.root.getWorldPosition(V(0, 0, 0)).toArray(), кот: cat.root.position.toArray(), рука: hands.right.grip.getWorldPosition(V(0, 0, 0)).toArray(), крышка: box.lid.getWorldPosition(V(0, 0, 0)).toArray() });
window.game = { sfx, stage, cat, hands, box, dice, hero, board, play, worlds, need: atlas.need, atlas, ui, petting, sheet, readRules, putBack, petCat, start, roll, go, leave, skip, get at() { return at; }, get busy() { return busy; } };
const jump = (cell) => { box.open(hands); settle(); at = 'board'; ui.setScreen('board'); play.place(cell); const [x, z, yaw] = catHome(); cat.place(x, TOP, z, yaw); cat.pose('sit'); };
window.part = { stage, step, probes, render, scenes: { pet: { dur: 7, start: () => { jump(0); petCat(); } }, petLie: { dur: 7, start: () => { jump(0); cat.pose('lie'); cat.finish(); petCat(); } }, sheet: { dur: 7, start: () => { jump(0); readRules().then(() => { window.part.after = 0.9; }); } }, open: { dur: 7, start }, roll: { dur: 9, start: () => { jump(0); travel(5, [2, 3]); } }, toPrepka: { dur: 12, start: () => { jump(0); go('prepka'); } }, out: { dur: 4, start: () => { jump(islands.prepka.cell); world = worlds.prepka; world.enter({}); world.finish(); at = 'inside'; leave(); } } } };
if (!new URLSearchParams(location.search).has('debug')) { let last = performance.now(), frameCost = 5, frameGap = 16.7; stage.renderer.setAnimationLoop((t) => {
  const gap = t - last, dt = Math.min(0.05, Math.max(0, gap / 1000)), from = performance.now(); last = t; step(dt); render();
  if (!lazy) return; // подготовке миров остаётся то время кадра, которое не заняла игра
  const cost = performance.now() - from; frameCost += (cost - frameCost) * 0.1; if (gap > 4 && gap < 60) frameGap += (gap - frameGap) * 0.05; pace.budget = waiting ? 30 : clamp(frameGap - frameCost - 3, 4, 12);
}); }
document.body.classList.add('ready'); load.done(); if (lazy) (diceReady ?? dice.load().catch(() => {})).then(guess); // первый бросок возможен через несколько секунд
}
main().catch(load.fail);
