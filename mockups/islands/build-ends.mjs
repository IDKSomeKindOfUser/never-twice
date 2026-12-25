import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile } from 'node:fs/promises';

const dir = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const cli = require.resolve(process.platform === 'win32'
  ? `@esbuild/win32-${process.arch}/esbuild.exe` : 'esbuild/bin/esbuild');

const pages = [
  ['chore-a', 'Chore · Cards', 'The other sock. One photo of a sock. It finds the match, or tells you to let go.'],
  ['chore-b', 'Chore · Kitchen', 'A bag of bags, a sock, a bin, a present, a router and a thirsty plant. The plant texts you first. Politely, then less politely.'],
  ['finish-a', 'Finish · Cat in the box', 'An open game box with four patches inside the lid. Telegram, Email, GitHub, Résumé.'],
  ['finish-b', 'Finish · Mail', 'A handful of letters by the post box. Telegram, Email, GitHub, Résumé.'],
];
for (const [base, title, description] of pages) {
  const out = new URL(base + '.html', import.meta.url);
  execFileSync(cli, [base + '.js', '--bundle', '--minify', '--legal-comments=none',
    '--format=iife', '--global-name=island', '--loader:.jpg=dataurl', '--outfile=' + base + '.html'],
  { cwd: dir, stdio: 'inherit' });
  const js = await readFile(out, 'utf8');
  await writeFile(out, `<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>body{margin:0}canvas{display:block;width:100vw;height:100dvh}</style>
<main><canvas role="img" aria-label="${title}. ${description}"></canvas></main>
<script>${js.replaceAll('</script', '<\\/script')}
island.default()</script></html>`);
}
