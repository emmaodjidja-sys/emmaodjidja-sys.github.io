// Writes the share picture of each of the eight pages to og/<page id>.jpg.
// Usage: node scripts/og.mjs
// Each page is opened in static mode (?static, motion reduced, WebGL blocked) in a 1200 by 630 window, so the picture is the
// top of the page as a reader without the 3D scene sees it. The script waits until the first still has been printed and the
// fonts have loaded, then saves the window as a JPEG. The quality starts at 86 and goes down in steps of 4 until the file
// is under 250 KB. A page's picture is written only when that page reported no error and the file is under the limit;
// otherwise the old picture stays, the error is listed, and the script exits with code 1 after the last page. A first still that stays empty stops the script.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startServer } from './serve.mjs';
import { PAGES, SLUG } from '../src/app/nav.js';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(APP, 'og');
const W = 1200, H = 630, LIMIT = 250 * 1024, FIRST = 86, STEP = 4, LOWEST = 30;
const NO_WEBGL = "(() => { const g0 = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g0.call(this, t, ...a); }; })();";

// The first still of the page lies inside the window and has been printed (data-drawn) and shown.
const PRINTED = () => {
  const c = [...document.querySelectorAll('canvas.still')].find(k => k.getBoundingClientRect().top < innerHeight);
  return !!c && !!c.dataset.drawn && getComputedStyle(c).opacity === '1';
};

fs.mkdirSync(OUT, { recursive: true });
const server = await startServer({});
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.addInitScript(NO_WEBGL);
  for (const id of PAGES) {
    const before = errors.length;
    await page.goto(server.url + SLUG[id] + '?static');
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 60000 });
    await page.waitForFunction(PRINTED, null, { timeout: 60000, polling: 100 });
    await page.evaluate(async () => { await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
    await page.evaluate(() => scrollTo(0, 0));
    let quality = FIRST, buf;
    for (;;) {
      buf = await page.screenshot({ type: 'jpeg', quality });
      if (buf.length < LIMIT || quality - STEP < LOWEST) break;
      quality -= STEP;
    }
    if (buf.length >= LIMIT) errors.push(`${id}: ${buf.length} bytes at quality ${quality}, over the limit`);
    if (errors.length === before) {
      fs.writeFileSync(path.join(OUT, id + '.jpg'), buf);
      console.log(`og/${id}.jpg  ${Math.round(buf.length / 1024)} KB  quality ${quality}`);
    } else console.log(`og/${id}.jpg  not written`);
  }
} finally {
  await browser.close();
  await server.close();
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
