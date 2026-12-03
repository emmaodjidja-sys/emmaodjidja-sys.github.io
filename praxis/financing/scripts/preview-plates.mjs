// Renders every plate with the still renderer in Chrome, for looking at.
// Writes tests/out/plates/NN.png (1440 by 720 plus the nine palette swatches) and tests/out/plates/NN-390.png (390 by 640).
// Usage: node scripts/preview-plates.mjs [ids...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { startServer } from './serve.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(APP, 'tests/out/plates');
const BUNDLE = path.join(APP, 'tests/out/plate2d.bundle.js');
fs.mkdirSync(OUT, { recursive: true });

await build({ entryPoints: [path.join(APP, 'src/app/plate2d.js')], bundle: true, format: 'iife', globalName: 'plate2d', outfile: BUNDLE, logLevel: 'warning' });

const server = await startServer({});
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  // Failed loads are reported by URL instead; the browser's own favicon request is not ours.
  page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(r.status() + ' ' + r.url()); });
  // Any page on the server's origin will do, so the manifest and grids load same-origin.
  await page.goto(server.url + 'plates.json');
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#222;font:12px/1.2 ui-monospace,Consolas,monospace}
    .host{display:block} .strip{display:flex;width:1440px}
    .sw{flex:1;height:64px;display:flex;flex-direction:column;justify-content:flex-end;padding:6px 8px;box-sizing:border-box}
  </style><body></body>`);
  await page.addScriptTag({ path: BUNDLE });
  await page.evaluate(async base => { window.P = await plate2d.loadPlates(base); }, server.url);
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : await page.evaluate(() => Object.keys(P.manifest.plates));

  for (const id of ids) {
    for (const [w, h, name, swatches] of [[1440, 720, id, true], [390, 640, id + '-390', false]]) {
      await page.evaluate(async ({ id, w, h, swatches }) => {
        document.body.innerHTML = '';
        const wrap = document.createElement('div'); wrap.id = 'shot'; wrap.style.width = w + 'px';
        const c = document.createElement('canvas'); c.className = 'host'; c.style.width = w + 'px'; c.style.height = h + 'px';
        wrap.append(c); document.body.append(wrap);
        const meta = { ...P.manifest.plates[id], w: P.manifest.w, h: P.manifest.h };
        plate2d.drawPlate(c, await P.tone(id), meta, meta.palette);
        if (!swatches) return;
        const lum = hex => { const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        const strip = document.createElement('div'); strip.className = 'strip';
        for (const [k, hex] of Object.entries(meta.palette)) {
          const s = document.createElement('div'); s.className = 'sw'; s.style.background = hex; s.style.color = lum(hex) > 0.25 ? '#000' : '#fff';
          s.textContent = k + ' ' + hex; strip.append(s);
        }
        wrap.append(strip);
      }, { id, w, h, swatches });
      await page.locator('#shot').screenshot({ path: path.join(OUT, name + '.png') });
    }
    console.log('plate ' + id + ': ' + path.join(OUT, id + '.png') + ', ' + path.join(OUT, id + '-390.png'));
  }
} finally {
  await browser.close();
  await server.close();
}
if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exit(1); }
