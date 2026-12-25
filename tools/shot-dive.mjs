// Кадры варианта f по местам пути: node tools/shot-dive.mjs wide|phone 0.1 0.5 1.4 ... ; лист в .work/shots/dive-<вид>.png
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const [tag, ...at] = process.argv.slice(2);
const [width, height] = tag === 'phone' ? [375, +process.env.H || 812] : [1440, 900];
const groups = 3;
const name = process.env.H ? `${tag}${process.env.H}` : tag;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(Array.from({ length: groups }, async (_, k) => {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 400)));
  page.on('pageerror', (e) => console.log('error:', e.message.slice(0, 300)));
  await page.goto(pathToFileURL(resolve('mockups/landing-f.html')).href);
  await page.waitForSelector('.ready, .no-3d', { timeout: 30000 });
  await page.waitForTimeout(2600);
  for (let i = k; i < at.length; i += groups) {
    // Место: номер раздела плюс доля его длины.
    await page.evaluate((p) => { const l = document.querySelectorAll('main section'); const s = l[Math.floor(p)]; scrollTo({ top: s.offsetTop + (p % 1) * (s.offsetHeight - (s === l[l.length - 1] ? innerHeight : 0)), behavior: 'instant' }); dispatchEvent(new Event('land')); }, +at[i]);
    await page.waitForTimeout(1500 + (+process.env.WAIT || 0));
    await page.screenshot({ path: `.work/shots/dive-${name}-${i}.png` });
  }
}));
await browser.close();
const cols = tag === 'phone' ? 8 : 3;
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `.work/shots/dive-${name}-%d.png`, '-frames:v', '1', '-vf', `trim=end_frame=${at.length},scale=${tag === 'phone' ? 240 : 640}:-1,tile=${cols}x${Math.ceil(at.length / cols)}:padding=4`, `.work/shots/dive-${name}.png`]);
