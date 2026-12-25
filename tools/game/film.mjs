// Раскадровка и замер рывков одной части.
// node tools/game/film.mjs <часть> <сцена|all> [--mp4] [--n 16] [--from 0] [--to 3] [--w 640] [--h 400] [--cam x,y,z,tx,ty,tz,fov]
// Лист: .work/parts/<часть>/<сцена>.png, ролик .mp4, замеры .json. Время ненастоящее: 120 шагов в секунду, поэтому медленная видеокарта на замер не влияет.
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs'; import { execFileSync } from 'child_process';
const [name, which = 'all', ...rest] = process.argv.slice(2), opt = (k, d) => { const i = rest.indexOf('--' + k); return i < 0 ? d : rest[i + 1]; }, mp4 = rest.includes('--mp4');
const W = +opt('w', 640), H = +opt('h', 400), N = +opt('n', 16), dir = `.work/parts/${name}`; fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const open = async () => { const p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', (e) => { console.log('ОШИБКА', e.message); process.exitCode = 1; }); p.on('console', (m) => m.type() === 'error' && console.log('console', m.text())); await p.goto(pathToFileURL(path.resolve(`mockups/parts/${name}.html`)).href + '?debug'); await p.waitForSelector('.ready', { state: 'attached', timeout: 60000 }); await p.evaluate(() => part.ready); return p; };
const first = await open(), names = which === 'all' ? await first.evaluate(() => Object.keys(part.scenes)) : which.split(','); await first.close();
const q = [...names];
const work = async () => { while (q.length) { const s = q.shift(), p = await open(), dur = await p.evaluate((s) => { part.scenes[s].start(); return part.scenes[s].dur; }, s);
  const from = +opt('from', 0), to = Math.min(dur, +opt('to', dur)), cam = opt('cam', ''), D = `${dir}/${s}`; fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true });
  const total = Math.round(dur * 120), a = Math.round(from * 120), z = Math.round(to * 120), every = mp4 ? 4 : Math.max(1, Math.floor((z - a) / (N - 1))), rows = []; let f = 0;
  for (let i = 0; i < total; i += 120) { const r = await p.evaluate(async ([i, m, a, z, every, cam]) => { const shots = [], rows = []; for (let k = 0; k < m; k++) { part.step(1 / 120); await null; await null; await null; rows.push(part.probes()); const n = i + k; if (n >= a && n <= z && (n - a) % every === 0) { if (cam) { const c = cam.split(',').map(Number); part.stage.look(c.slice(0, 3), c.slice(3, 6), c[6] || 30); } part.stage.render(); shots.push([n, part.stage.renderer.domElement.toDataURL('image/jpeg', 0.9).slice(23)]); } } return { shots, rows }; }, [i, Math.min(120, total - i), a, z, every, cam]);
    rows.push(...r.rows); for (const [n, d] of r.shots) fs.writeFileSync(`${D}/${String(f++).padStart(4, '0')}.jpg`, Buffer.from(d, 'base64')); }
  await p.close();
  const cols = 4, step = mp4 ? Math.max(1, Math.ceil(f / N)) : 1;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', `${D}/%04d.jpg`, '-frames:v', '1', '-vf', `select='not(mod(n,${step}))',scale=480:-1,tile=${cols}x${Math.ceil(Math.ceil(f / step) / cols)}`, '-fps_mode', 'vfr', `${dir}/${s}.png`]);
  if (mp4) execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', `${D}/%04d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', `${dir}/${s}.mp4`]);
  fs.rmSync(D, { recursive: true, force: true });
  // замер: [x,y,z] в единицах сцены или [x,y,z,w] кватернион. hit: части, которым положено ударяться (кубик о стол)
  const out = {}; for (const key of Object.keys(rows[0] ?? {})) { const X = rows.map((r) => r[key]).filter(Boolean), quat = X[0]?.length === 4, h = 1 / 120; if (X.length < 5) continue;
    const vel = []; for (let i = 1; i < X.length; i++) { if (quat) { const d = Math.abs(X[i].reduce((s, v, k) => s + v * X[i - 1][k], 0)); vel.push([2 * Math.acos(Math.min(1, d)) / h]); } else vel.push(X[i].map((v, k) => (v - X[i - 1][k]) / h)); }
    let vm = 0, jump = 0, at = 0; for (let i = 0; i < vel.length; i++) { vm = Math.max(vm, Math.hypot(...vel[i])); if (i) { const d = Math.hypot(...vel[i].map((v, k) => v - vel[i - 1][k])); if (d > jump) { jump = d; at = i / 120; } } }
    out[key] = { скорость: +vm.toFixed(2), скачокСкорости: +jump.toFixed(3), доля: +(jump / (vm || 1)).toFixed(3), когда: +at.toFixed(2) }; }
  fs.writeFileSync(`${dir}/${s}.json`, JSON.stringify(out, null, 1)); console.log(`\n${s} (${dur} с) -> ${dir}/${s}.png`); console.table(out);
} };
await Promise.all([work(), work()]); await b.close();
