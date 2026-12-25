// Сборка страницы одной части: node tools/game/build.mjs <имя>. Вход mockups/game/<имя>-page.js, выход mockups/parts/<имя>.html и .js
import { build } from 'esbuild'; import fs from 'fs';
const n = process.argv[2]; if (!n) throw new Error('нужно имя части');
await build({ entryPoints: { [n]: `mockups/game/${n}-page.js` }, outdir: 'mockups/parts', bundle: true, minify: true, format: 'iife', loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.webp': 'dataurl', '.glb': 'binary', '.bin': 'binary', '.woff2': 'dataurl', '.mp3': 'binary' }, logLevel: 'warning' });
fs.writeFileSync(`mockups/parts/${n}.html`, `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${n}</title><style>html,body{margin:0;height:100%;background:#140d09;overflow:hidden}canvas{display:block;width:100vw;height:100dvh;touch-action:none}nav{position:fixed;left:12px;bottom:12px;display:flex;gap:6px;flex-wrap:wrap}button{font:600 14px system-ui;padding:9px 13px;border:0;border-radius:9px;background:#f1e2c4;color:#1d120b;cursor:pointer}</style><canvas></canvas><nav></nav><script src="${n}.js"></script></html>`);
console.log(`mockups/parts/${n}.html`, (fs.statSync(`mockups/parts/${n}.js`).size / 1e6).toFixed(1) + ' МБ');
if (n === 'game') { // готовая страница для просмотра
  fs.copyFileSync('mockups/parts/game.js', 'mockups/never-twice.js');
  // Экран загрузки встроен в страницу: он виден сразу, пока скачивается сам скрипт игры.
  const loader = fs.readFileSync('tools/game/loader.html', 'utf8').replace('__FONT__', 'data:font/woff2;base64,' + fs.readFileSync('mockups/game/assets/ui-dela.woff2').toString('base64')).replace('__SIZE__', fs.statSync('mockups/never-twice.js').size).replace('__SRC__', 'never-twice.js');
  fs.writeFileSync('mockups/never-twice.html', fs.readFileSync('mockups/parts/game.html', 'utf8').replace('lang="ru"', 'lang="en"').replace('<title>game', '<title>Never Twice').replace('<nav></nav><script src="game.js"></script>', () => loader));
}
