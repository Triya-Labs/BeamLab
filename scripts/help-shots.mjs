// Takes the screenshots on the help page. Run `npm run help:shots` after changing the interface.
// It uses the built app, so the pictures match what users see.
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { preview } from 'vite';

const out = new URL('../public/help/', import.meta.url).pathname;
await mkdir(out, { recursive: true });
const server = await preview({ preview: { port: 4179 } });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await browser.newPage({
  viewport: { width: 1280, height: 860 },
  deviceScaleFactor: 2,
  serviceWorkers: 'block',
});

const shot = async (name) => {
  await page.waitForTimeout(400);
  await sharp(await page.screenshot())
    .webp({ quality: 80 })
    .toFile(`${out}${name}.webp`);
};
const tab = async (name) => {
  await page.click(`#t-${name}`);
  // bring the tab to the top of the view
  await page.evaluate(() => {
    const w = document.querySelector('#work');
    w.scrollTop +=
      document.querySelector('#tabs').getBoundingClientRect().top - w.getBoundingClientRect().top;
  });
};
const top = () => page.evaluate(() => (document.querySelector('#work').scrollTop = 0));

await page.goto('http://localhost:4179/');
await shot('overview');

await page.click('#rail [data-sel^="g"]');
await page.click('[data-pick]');
await page.waitForSelector('#studio .cat tbody tr');
await shot('section');
await page.click('#studio [data-close]');
await page.keyboard.press('Escape');

await tab('section-cut');
await shot('section-cut');
await tab('checks');
await page.click('.ck summary');
await shot('checks');
await tab('hand');
await page.waitForSelector('.katex');
await shot('hand');
await tab('report');
await page.waitForSelector('#rp-p svg');
await shot('report');

await top();
await page.click('#t-moving');
await page.fill('#tb-pos', '430');
await page.evaluate(() => (document.querySelector('#work').scrollTop = 190));
await shot('moving');

await browser.close();
await server.close();
