// Снимает макеты на прокрутке: node tools/shot-mockup.mjs <файл.html>... ; кадры и лист в .work/shots
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const out = resolve('.work/shots');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const jobs = process.argv.slice(2).flatMap((f) => [[f, 'wide', 1440, 900], [f, 'phone', 375, 812]]);
await Promise.all(
  jobs.map(async ([file, tag, width, height]) => {
    const name = `${basename(file, '.html')}-${tag}`;
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('console', (m) => m.type() === 'error' && console.log(name, 'console:', m.text().slice(0, 300)));
    page.on('pageerror', (e) => console.log(name, 'error:', e.message.slice(0, 300)));
    await page.goto(pathToFileURL(resolve(file)).href);
    await page.waitForTimeout(3000);
    const n = 8;
    for (let i = 0; i < n; i++) {
      await page.evaluate((t) => window.scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * t, behavior: 'instant' }), i / (n - 1));
      await page.waitForTimeout(1600);
      await page.screenshot({ path: `${out}/${name}-${i}.png` });
    }
    const info = await page.evaluate(() => ({ height: document.documentElement.scrollHeight, overflowX: document.documentElement.scrollWidth - innerWidth }));
    console.log(name, JSON.stringify(info));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${out}/${name}-%d.png`, '-vf', `scale=${tag === 'wide' ? 720 : 300}:-1,tile=${tag === 'wide' ? '2x4' : '8x1'}:padding=6`, '-frames:v', '1', `${out}/${name}.png`]);
  }),
);
await browser.close();
