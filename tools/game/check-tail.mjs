// Хвост кота не проходит сквозь стол, поле и вещи на нём, лежит на столе (за край не уходит, там его не видно) и не дёргается.
// node tools/game/check-tail.mjs   (нужен собранный mockups/parts/game.html)
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'url'; import path from 'path';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.addInitScript(() => { Date.now = () => 1; }); // случайные прогулки кота в каждом прогоне одинаковы
await p.goto(pathToFileURL(path.resolve('mockups/parts/game.html')).href + '?debug'); await p.waitForSelector('.ready', { state: 'attached', timeout: 60000 });
const res = await p.evaluate(async () => {
  const run = async (n, each) => { for (let i = 0; i < n; i++) { part.step(1 / 60); await null; await null; each?.(i); } };
  game.start(); game.skip(); await run(240);
  const V = part.stage.camera.position.constructor, M = part.stage.camera.matrixWorld.constructor, root = game.board.root;
  root.updateMatrixWorld(true);
  // габариты вещей по их же геометрии
  const boxes = {};
  for (const batch of root.children.filter((c) => c.isBatchedMesh)) {
    const pos = batch.geometry.attributes.position;
    batch.userData.owner.forEach((name, id) => {
      const m = new M(); batch.getMatrixAt(id, m); const g = batch.getGeometryRangeAt(batch.getGeometryIdAt(id)), e = (boxes[name] ??= [new V(1e9, 1e9, 1e9), new V(-1e9, -1e9, -1e9)]);
      for (let k = g.vertexStart; k < g.vertexStart + g.vertexCount; k++) { const v = new V().fromBufferAttribute(pos, k).applyMatrix4(m); e[0].min(v); e[1].max(v); }
    });
  }
  const bones = game.cat.skin.skeleton.bones, J = [5, 6, 7, 8, 9, 10].map((n) => bones.find((x) => x.name === `Bone.${String(n).padStart(3, '0')}`));
  const TABLE = -0.4, EDGE = -31, BOARD = { x: 15.2, z0: -13.2, z1: 9, top: 0.2 }, R = 0.9;
  const joints = () => { game.cat.root.updateMatrixWorld(true); const a = J.map((j) => j.getWorldPosition(new V())); return a; };
  const points = () => { const a = joints(), out = []; a.forEach((q, i) => { out.push(q); if (a[i + 1]) out.push(q.clone().lerp(a[i + 1], 0.5)); }); out.push(J[5].localToWorld(new V(0, -0.14, -0.4))); /* конец последней кости, как в cat.js */ return out.slice(1); }; // без основания: там таз
  const worst = {}; let where = '';
  const note = (key, depth) => { if (depth > (worst[key]?.depth ?? 0.15)) worst[key] = { depth: +depth.toFixed(2), where }; };
  const probe = () => {
    for (const q of points()) {
      if (q.z > EDGE) note('стол', TABLE + R - q.y);
      if (Math.abs(q.x) < BOARD.x && q.z > BOARD.z0 && q.z < BOARD.z1) note('поле', BOARD.top + R - q.y);
      for (const [name, [lo, hi]] of Object.entries(boxes)) {
        if (/^(tree|rules)/.test(name)) continue; // ёлки гнутся сами, лист лежит плашмя
        const dx = Math.min(q.x - (lo.x - R), hi.x + R - q.x), dz = Math.min(q.z - (lo.z - R), hi.z + R - q.z), dy = hi.y + R - q.y;
        if (dx > 0 && dz > 0 && dy > 0) note(name, Math.min(dx, dz, dy));
      }
    }
  };
  const place = async (x, z, yaw, pose) => { where = `${pose} ${x},${z} ${yaw}°`; game.cat.place(x, TABLE, z, yaw * Math.PI / 180); game.cat.pose(pose); game.cat.finish(); await run(240); };
  // вплотную к вещам дальнего ряда: горы, коробка Finish, часы, колода
  for (const [x, z, yaw] of [[-8, -23, 180], [10, -23, 180], [-12, -23, 180], [0, -23, 180], [-9, -20, 90], [12, -20, -90], [-2, -20, 90]]) for (const pose of ['sit', 'lie']) { await place(x, z, yaw, pose); probe(); }
  // на ходу над вещами
  where = 'ходьба'; game.cat.place(-14, TABLE, -18, Math.PI / 2); game.cat.pose('stand'); game.cat.finish(); await run(60);
  let prev = null, jerk = 0;
  const watch = (i) => { if (i % 2) return; probe(); const s = game.cat.state.pos, now = joints().map((q) => q.sub(s)); if (prev) now.forEach((q, k) => { jerk = Math.max(jerk, q.distanceTo(prev[k])); }); prev = now; };
  game.cat.walkTo(14, -22); await run(500, watch);
  where = 'дошёл и сел'; game.cat.pose('sit'); await run(150, watch); // хвост заворачивается на край поля
  // сидя и лёжа у дальнего края весь хвост на столе: за краем стол его закрывает, и это выглядит как «сквозь стол»
  let low = { z: 99, y: 99 };
  for (const [x, z, yaw, mode] of [[0, -24, 0, 'sit'], [11, -23, 10, 'sit'], [0, -25, 0, 'sit'], [-8, -25, 40, 'sit'], [0, -25, 90, 'lie'], [-8, -25, -100, 'lie']]) { await place(x, z, yaw, mode); for (const q of points()) low = { z: Math.min(low.z, +q.z.toFixed(1)), y: Math.min(low.y, +q.y.toFixed(1)) }; }
  // в покое не дрожит
  await place(10, -23, 180, 'sit'); let rest = joints(), shake = 0; await run(30, () => { const now = joints(); now.forEach((q, k) => { shake = Math.max(shake, q.distanceTo(rest[k])); }); rest = now; });
  return { worst, low, jerk: +jerk.toFixed(2), shake: +shake.toFixed(3) };
});
await b.close();
const bad = [];
for (const [k, v] of Object.entries(res.worst)) bad.push(`хвост внутри «${k}» на ${v.depth} (${v.where})`);
if (!(res.low.z >= -31 && res.low.y >= -0.4)) bad.push(`хвост ушёл за край или под стол: z ${res.low.z}, y ${res.low.y}`);
if (res.jerk > 2) bad.push(`рывок на ходу: ${res.jerk} за 2 кадра`);
if (res.shake > 0.15) bad.push(`дрожит в покое: ${res.shake} за кадр`);
if (errs.length) bad.push('ошибки страницы: ' + errs.slice(0, 3).join('; '));
for (const s of bad) console.log('СБОЙ', s);
console.log('рывок', res.jerk, 'дрожь', res.shake, 'крайние точки', JSON.stringify(res.low));
console.log(bad.length ? `check-tail: ошибок ${bad.length}` : 'check-tail: ок'); process.exit(bad.length ? 1 : 0);
