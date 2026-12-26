// Сборка страницы одной части: node tools/game/build.mjs <имя>. Вход mockups/game/<имя>-page.js, выход mockups/parts/<имя>.html и .js
import { build } from 'esbuild'; import fs from 'fs'; import { shell, loader, HEAD } from './page.mjs';
const n = process.argv[2]; if (!n) throw new Error('нужно имя части');
await build({ entryPoints: { [n]: `mockups/game/${n}-page.js` }, outdir: 'mockups/parts', bundle: true, minify: true, format: 'iife', loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.webp': 'dataurl', '.glb': 'binary', '.bin': 'binary', '.woff2': 'dataurl', '.mp3': 'binary' }, logLevel: 'warning' });
fs.writeFileSync(`mockups/parts/${n}.html`, shell(n, `<nav></nav><script src="${n}.js"></script>`));
console.log(`mockups/parts/${n}.html`, (fs.statSync(`mockups/parts/${n}.js`).size / 1e6).toFixed(1) + ' МБ');
if (n === 'game') { // готовая страница для просмотра
  fs.copyFileSync('mockups/parts/game.js', 'mockups/never-twice.js');
  // Экран загрузки встроен в страницу: он виден сразу, пока скачивается сам скрипт игры.
  fs.writeFileSync('mockups/never-twice.html', shell('Never Twice', loader({ src: 'never-twice.js', size: fs.statSync('mockups/never-twice.js').size }), 'en', HEAD));
}
