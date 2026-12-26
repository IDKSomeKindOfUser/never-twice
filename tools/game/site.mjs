// Сборка для хостинга: node tools/game/site.mjs. Выход dist/: страница, части игры и вещи отдельными файлами.
// Миры, физика и звуки скачиваются по ходу игры. Сборка для открытия с диска остаётся в build.mjs.
import { build } from 'esbuild'; import fs from 'fs'; import path from 'path'; import { shell, loader, HEAD } from './page.mjs';
import zlib from 'zlib'; import { delta } from '../../mockups/game/delta.js';
const OUT = 'dist', ENTRY = 'mockups/game/game-page.js', PAGE = 'tools/game/loader.html';

// Физика хранит свой wasm строкой внутри скрипта. Выносим его в файл: браузер собирает его, пока он качается.
const wasm = { name: 'wasm', setup(b) {
  b.onLoad({ filter: /rapier3d-compat[\\/]dist[\\/]rapier\.mjs$/ }, (a) => {
    let found = 0; const dir = path.dirname(a.path), src = fs.readFileSync(a.path, 'utf8');
    const contents = src.replace(/module_or_path:\w+\.toByteArray\("([A-Za-z0-9+/=]+)"\)\.buffer/g, (_, code) => { found++; fs.mkdirSync('.work', { recursive: true }); fs.writeFileSync('.work/rapier.wasm', Buffer.from(code, 'base64')); return 'module_or_path:RAPIER_WASM'; });
    if (found !== 1) throw new Error(`rapier.mjs: wasm найден ${found} раз, ждали один`);
    return { contents: `import RAPIER_WASM from ${JSON.stringify(path.resolve('.work/rapier.wasm'))};\n${contents}`, loader: 'js', resolveDir: dir };
  });
} };

// Геометрия поля уходит на сайт разностями: так brotli хостинга жмёт лучше. Разбирает board.js.
const pack = { name: 'pack', setup(b) {
  b.onLoad({ filter: /[\\/]board[^\\/]*\.bin$/ }, (a) => {
    const file = fs.readFileSync(a.path), zipped = file[0] === 0x1f && file[1] === 0x8b, out = delta(zipped ? zlib.gunzipSync(file) : file);
    return { contents: zipped ? zlib.gzipSync(out, { level: 9 }) : out, loader: 'file' };
  });
} };

fs.rmSync(OUT, { recursive: true, force: true });
const { metafile } = await build({
  entryPoints: { game: ENTRY }, outdir: `${OUT}/a`, bundle: true, minify: true, format: 'esm', splitting: true, target: 'es2022', metafile: true, logLevel: 'warning',
  define: { NT_SITE: 'true' }, publicPath: '/a/', entryNames: '[name]-[hash]', chunkNames: '[name]-[hash]', assetNames: '[name]-[hash]', plugins: [wasm, pack],
  loader: Object.fromEntries(['.jpg', '.png', '.webp', '.glb', '.bin', '.woff2', '.mp3', '.wasm'].map((x) => [x, 'file'])),
});

// Что нужно для первого экрана: игра, её постоянные части и вещи, на которые они ссылаются.
const outs = metafile.outputs, entry = Object.keys(outs).find((k) => outs[k].entryPoint === ENTRY), need = new Set(), inputs = new Set();
(function walk(k) { if (need.has(k)) return; need.add(k); Object.keys(outs[k].inputs).forEach((i) => inputs.add(i)); outs[k].imports.forEach((i) => { if (i.kind === 'import-statement') walk(i.path); }); })(entry);
const url = (k) => '/' + path.posix.relative(OUT, k);
const made = Object.fromEntries(Object.entries(outs).flatMap(([k, o]) => Object.keys(o.inputs).filter(() => !k.endsWith('.js')).map((i) => [i, k])));
// Вещи, которые берёт только один вид экрана или один язык; остальные нужны всем. Проверяет tools/game/check-site.mjs.
const WHO = { 'board-field.webp': 'desk', 'board-field-n.webp': 'desk', 'board-atlas.webp': 'desk', 'board-field-s.webp': 'phone', 'board-field-n-s.webp': 'phone', 'board-atlas-s.webp': 'phone', 'box-top.jpg': 'en', 'box-front.jpg': 'en', 'box-side.jpg': 'en', 'board-rules.webp': 'en' };
const files = [...[...need].map((k) => [url(k), outs[k].bytes, '']), ...[...inputs].filter((i) => made[i]).map((i) => [url(made[i]), outs[made[i]].bytes, WHO[path.basename(i)] ?? '']), ...Object.keys(made).filter((i) => /assets\/.*-ru\.(jpg|webp|bin)$/.test(i)).map((i) => [url(made[i]), outs[made[i]].bytes, 'ru'])];
fs.writeFileSync(`${OUT}/index.html`, shell('Never Twice', loader({ src: url(entry), files }), 'en', HEAD));
fs.copyFileSync('mockups/og.jpg', `${OUT}/og.jpg`);

for (const d of ['music', 'resume']) fs.cpSync(`mockups/${d}`, `${OUT}/${d}`, { recursive: true });
const all = fs.readdirSync(`${OUT}/a`), size = (l) => (l.reduce((s, f) => s + fs.statSync(`${OUT}/a/${f}`).size, 0) / 1e6).toFixed(1);
console.log(`dist/a: файлов ${all.length}, ${size(all)} МБ; скриптов ${all.filter((f) => f.endsWith('.js')).length}, ${size(all.filter((f) => f.endsWith('.js')))} МБ`);
