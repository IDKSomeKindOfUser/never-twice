// Проверка части «кубики»: все 36 пар чисел × 3 зерна в headless-браузере.
// node tools/game/check-dice.mjs
// Верхняя грань считается по мировым матрицам точек, а не по полю values.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'url';
import path from 'path';

const LIM = {
  zone: { x0: 16.5, x1: 34, z0: -8, z1: 16 }, pen: 0.03, overlap: 0.03, settle: [1.1, 1.9],
  // Скорость полёта с высоты 7 при g=170 доходит до ~49 ед/с, это 0.41 ед за кадр 1/120; 0.5 — запас выше физического максимума.
  prepMs: 60, dp: 0.5, da: 20, lastDp: 0.005, lastDa: 0.25, tilt: 0.5,
};

const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 640, height: 400 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(pathToFileURL(path.resolve('mockups/parts/dice.html')).href + '?debug');
await page.waitForSelector('.ready', { state: 'attached', timeout: 60000 });

const rows = await page.evaluate(async () => {
  const THREE = part.THREE, HALF = 0.825, ROUND = 0.23, CORE = HALF - ROUND, TOP = -0.4, BOARD_TOP = 0.2;
  const BOARD = { x0: -15.2, x1: 15.2, z0: -13.2, z1: 9 };
  const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)], Z = new THREE.Vector3(0, 0, 1);
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), vv = new THREE.Vector3(), sc = new THREE.Vector3();

  // Верхняя грань по мировым матрицам: мировая нормаль каждой точки-грани берётся из matrixWorld.
  function topFromMatrix(inst, i) {
    let best = -2, face = 0;
    inst.dice[i].updateWorldMatrix(true, true);
    inst.dice[i].traverse((o) => {
      if (!o.isMesh || !o.userData.face) return;
      o.matrixWorld.decompose(vv, qq, sc);
      const y = Z.clone().applyQuaternion(qq).y;
      if (y > best) { best = y; face = o.userData.face; }
    });
    return { face, tilt: Math.acos(Math.min(1, Math.max(-1, best))) * 180 / Math.PI };
  }
  function snap(inst) {
    const p = [], q = [];
    for (let i = 0; i < 2; i++) { p.push(inst.dice[i].position.toArray()); q.push(inst.dice[i].quaternion.toArray()); }
    return { p, q };
  }
  // Глубина опоры скруглённого кубика вдоль вертикали: core*(|R_y*| сумма) + radius.
  function supportY(q) {
    m4.makeRotationFromQuaternion(qq.set(q[0], q[1], q[2], q[3])); const e = m4.elements;
    return CORE * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) + ROUND;
  }
  function onBoard(p) { return p[0] > BOARD.x0 && p[0] < BOARD.x1 && p[2] > BOARD.z0 && p[2] < BOARD.z1; }
  // Просвет между двумя скруглёнными коробками (15 осей SAT для ядер + радиусы). Меньше нуля — перекрытие.
  function gapDice(pA, qA, pB, qB) {
    const A = AX.map((a) => a.clone().applyQuaternion(qq.set(qA[0], qA[1], qA[2], qA[3])).toArray());
    const B = AX.map((a) => a.clone().applyQuaternion(qq.set(qB[0], qB[1], qB[2], qB[3])).toArray());
    const d = [pB[0] - pA[0], pB[1] - pA[1], pB[2] - pA[2]], axes = [...A, ...B];
    for (const a of A) for (const b of B) {
      const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(c[0], c[1], c[2]);
      if (l > 1e-6) axes.push([c[0] / l, c[1] / l, c[2] / l]);
    }
    const sup = (O, n) => CORE * (Math.abs(n[0] * O[0][0] + n[1] * O[0][1] + n[2] * O[0][2]) + Math.abs(n[0] * O[1][0] + n[1] * O[1][1] + n[2] * O[1][2]) + Math.abs(n[0] * O[2][0] + n[1] * O[2][1] + n[2] * O[2][2]));
    let gap = -1e9;
    for (const n of axes) gap = Math.max(gap, Math.abs(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) - sup(A, n) - sup(B, n));
    return gap - 2 * ROUND;
  }

  const out = [];
  for (const seed of [1, 2, 3]) {
    const inst = await part.makeDice({ phone: false, seed });
    inst.root.updateMatrixWorld(true);
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) {
      const t0 = performance.now();
      const acc = inst.prepare([a, b], part.plans.throw);
      const prepMs = performance.now() - t0;
      inst.root.updateMatrixWorld(true);
      const start = snap(inst);
      let startErr = 0;
      for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) startErr = Math.max(startErr, Math.abs(start.p[i][k] - acc.pos[i].getComponent(k)));
      const pr = inst.release();
      let promised = null; pr.then((v) => { promised = v; });
      let prev = start, steps = 0, maxPen = -1e9, maxOverlap = 0, maxDp = 0, maxDa = 0, lastDp = 0, lastDa = 0, end = null;
      const h = 1 / 120;
      while (inst.busy && steps < 1200) {
        inst.update(h); steps++;
        inst.root.updateMatrixWorld(true);
        const cur = snap(inst);
        let dpF = 0, daF = 0;
        for (let i = 0; i < 2; i++) {
          const dp = Math.hypot(cur.p[i][0] - prev.p[i][0], cur.p[i][1] - prev.p[i][1], cur.p[i][2] - prev.p[i][2]);
          const dot = Math.abs(cur.q[i][0] * prev.q[i][0] + cur.q[i][1] * prev.q[i][1] + cur.q[i][2] * prev.q[i][2] + cur.q[i][3] * prev.q[i][3]);
          const da = 2 * Math.acos(Math.min(1, dot)) * 180 / Math.PI;
          dpF = Math.max(dpF, dp); daF = Math.max(daF, da); maxDp = Math.max(maxDp, dp); maxDa = Math.max(maxDa, da);
          const sy = supportY(cur.q[i]), ground = onBoard(cur.p[i]) ? BOARD_TOP : TOP;
          maxPen = Math.max(maxPen, ground - (cur.p[i][1] - sy));
        }
        lastDp = dpF; lastDa = daF;
        maxOverlap = Math.max(maxOverlap, -gapDice(cur.p[0], cur.q[0], cur.p[1], cur.q[1]));
        prev = cur; end = cur;
      }
      const vals = await pr;
      inst.root.updateMatrixWorld(true);
      const top0 = topFromMatrix(inst, 0), top1 = topFromMatrix(inst, 1);
      const gapEnd = gapDice(end.p[0], end.q[0], end.p[1], end.q[1]);
      const floats = [0, 1].map((i) => (end.p[i][1] - supportY(end.q[i])) - (onBoard(end.p[i]) ? BOARD_TOP : TOP));
      out.push({
        seed, a, b, top: [top0.face, top1.face], tilt: [top0.tilt, top1.tilt], promised: vals ? vals.slice() : null,
        pos: end.p.map((p) => [p[0], p[2]]), floats: floats.map((x) => -x), gapEnd,
        settle: steps * h, dur: acc.dur, attempts: acc.attempts, ok: acc.ok, prepMs, startErr,
        maxPen, maxOverlap, maxDp, maxDa, lastDp, lastDa,
      });
    }
    inst.root.removeFromParent?.();
  }
  return out;
});
await b.close();

// --- Разбор результатов в Node: здесь же единственное место, где выносятся оценки.
const fails = [];
const check = (r, name, ok, val) => { if (!ok) fails.push(`seed ${r.seed} ${r.a}${r.b} ${name}: ${val}`); };
for (const r of rows) {
  check(r, 'числа сверху', r.top[0] === r.a && r.top[1] === r.b, `матрица дала ${r.top}`);
  check(r, 'наклон', Math.max(...r.tilt) < LIM.tilt, `${Math.max(...r.tilt).toFixed(3)}°`);
  check(r, 'зона x/z', r.pos.every(([x, z]) => x - 0.825 >= LIM.zone.x0 && x + 0.825 <= LIM.zone.x1 && z - 0.825 >= LIM.zone.z0 && z + 0.825 <= LIM.zone.z1), JSON.stringify(r.pos));
  check(r, 'стол: проникновение', r.maxPen <= LIM.pen, `${r.maxPen.toFixed(4)}`);
  check(r, 'стол: итог', r.floats.every((f) => f <= 0.02 && f >= -LIM.pen), `низ ${r.floats.map((f) => f.toFixed(4))}`);
  check(r, 'кубики: перекрытие', r.maxOverlap <= LIM.overlap, `${r.maxOverlap.toFixed(4)}`);
  check(r, 'кубики: итоговый просвет', r.gapEnd > 0, `${r.gapEnd.toFixed(4)}`);
  check(r, 'время покоя', r.settle >= LIM.settle[0] - 1e-9 && r.settle <= LIM.settle[1] + 1e-9 && Math.abs(r.settle - r.dur) <= 1 / 120 + 1e-6, `${r.settle.toFixed(3)} (запись ${r.dur.toFixed(3)})`);
  check(r, 'подготовка мс', r.prepMs < LIM.prepMs, `${r.prepMs.toFixed(1)}`);
  check(r, 'непрерывность позы', r.maxDp <= LIM.dp, `${r.maxDp.toFixed(3)}`);
  check(r, 'непрерывность поворота', r.maxDa <= LIM.da, `${r.maxDa.toFixed(2)}°`);
  check(r, 'рывок в конце', r.lastDp <= LIM.lastDp && r.lastDa <= LIM.lastDa, `${r.lastDp.toFixed(4)} / ${r.lastDa.toFixed(3)}°`);
  check(r, 'старт совпал с планом', r.startErr <= 1e-4, `${r.startErr}`);
  check(r, 'промис', r.promised && r.promised[0] === r.top[0] && r.promised[1] === r.top[1], JSON.stringify(r.promised));
  check(r, 'вариант найден', r.ok, 'нет удачного варианта');
}
if (errors.length) fails.push(...errors.map((e) => 'консоль: ' + e));

const seed1 = rows.filter((r) => r.seed === 1);
const table = seed1.map((r) => {
  const s = rows.filter((x) => x.a === r.a && x.b === r.b);
  const rng = (f) => { const v = s.map(f); return [Math.min(...v), Math.max(...v)]; };
  const st = rng((x) => x.settle), pm = rng((x) => x.prepMs);
  return {
    'числа': `${r.a}${r.b}`, 'верх': s.map((x) => `${x.top[0]}${x.top[1]}`).join('/'),
    'кубик 0 (x,z)': r.pos[0].map((v) => v.toFixed(2)).join(', '), 'кубик 1 (x,z)': r.pos[1].map((v) => v.toFixed(2)).join(', '),
    'покой с': `${st[0].toFixed(2)}–${st[1].toFixed(2)}`, 'подг. мс': pm[1].toFixed(1),
    'проникн.': Math.max(...s.map((x) => x.maxPen)).toFixed(4), 'перекр.': Math.max(...s.map((x) => x.maxOverlap)).toFixed(4),
    'скачок поз': Math.max(...s.map((x) => x.maxDp)).toFixed(3), 'скачок°': Math.max(...s.map((x) => x.maxDa)).toFixed(2),
    'наклон°': Math.max(...s.map((x) => Math.max(...x.tilt))).toFixed(3),
  };
});
console.table(table);
const tried = rows.filter((r) => r.attempts > 1).length, maxTries = Math.max(...rows.map((r) => r.attempts));
const maxPrep = Math.max(...rows.map((r) => r.prepMs)), maxPen = Math.max(...rows.map((r) => r.maxPen)), maxOv = Math.max(...rows.map((r) => r.maxOverlap));
console.log(`случаев: ${rows.length}, провалов: ${fails.length}, ошибок консоли: ${errors.length}`);
console.log(`с подбором варианта: ${tried} из ${rows.length} (больше всего попыток: ${maxTries}); подготовка макс ${maxPrep.toFixed(1)} мс; проникновение макс ${maxPen.toFixed(4)}; перекрытие макс ${maxOv.toFixed(4)}`);
if (fails.length) { console.log('ПРОВАЛЫ:'); for (const f of fails.slice(0, 30)) console.log('  ' + f); if (fails.length > 30) console.log(`  ... ещё ${fails.length - 30}`); process.exitCode = 1; }
else console.log('OK: все проверки прошли');
