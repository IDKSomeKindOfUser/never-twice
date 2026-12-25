import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome' });
await Promise.all([['prepka', 'https://meal-prep-orpin-one.vercel.app'], ['remotable', 'https://remotable-beta.vercel.app'], ['na-sluh', 'https://na-sluh.vercel.app']].map(async ([n, u]) => {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  await p.goto(u, { waitUntil: 'load', timeout: 30000 });
  await p.waitForTimeout(4000);
  await p.screenshot({ path: `mockups/shared/${n}.jpg`, type: 'jpeg', quality: 82 });
}));
await b.close();
