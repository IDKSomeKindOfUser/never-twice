import { build } from 'esbuild';
await build({ entryPoints: { 'cat-page': 'mockups/game/cat-page.js' }, outdir: 'mockups/shared', bundle: true, minify: true, format: 'iife', loader: { '.jpg': 'dataurl' }, logLevel: 'info' });
