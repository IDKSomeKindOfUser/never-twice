import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile } from 'node:fs/promises';

const dir = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const cli = require.resolve(process.platform === 'win32'
  ? `@esbuild/win32-${process.arch}/esbuild.exe` : 'esbuild/bin/esbuild');

for (const name of ['Stack', 'Bishkek', 'Night']) {
  const base = name.toLowerCase(), out = new URL(base + '.html', import.meta.url);
  // Сборка без каналов дочернего процесса в Windows.
  execFileSync(cli, [base + '.js', '--bundle', '--minify', '--legal-comments=none',
    '--format=iife', '--loader:.jpg=dataurl', '--outfile=' + base + '.html'],
  { cwd: dir, stdio: 'inherit' });
  const js = await readFile(out, 'utf8');
  await writeFile(out, `<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}</title>
<style>body{margin:0}canvas{display:block;width:100vw;height:100dvh}</style>
<main><canvas role="img" aria-label="${name}"></canvas></main>
<script>${js.replaceAll('</script', '<\\/script')}</script></html>`);
}
