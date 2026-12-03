// Takes one screen of every opener, every body and every footer of the eight pages, for looking at.
// Usage: node scripts/shots.mjs [--gl] [--w 1440 --h 900] [--out tests/out/shots]
// Writes into <out>/<w>x<h> (with -gl after the size when WebGL is on), so runs at different sizes keep apart:
//   overview-cover.png, then for each page <page id>-open.png, <page id>-body.png and <page id>-foot.png;
//   <page id>-body2.png and up, and <page id>-foot2.png, where what stands between the opener and the footer, or the
//   footer, is longer than one screen (six screens at most);
//   _sheetN.png, contact sheets that tile every shot, to find where to look. Read the shots themselves at full size.
// Without --gl WebGL is blocked, which is the static page. With --gl the live scene runs, and each shot waits until the
// stage has printed the plate in view or stood up the page's instrument. Exits with 1 when a page reports an error.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startServer } from './serve.mjs';
import { PAGES, SLUG } from '../src/app/nav.js';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 1 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const gl = process.argv.includes('--gl');
const W = Number(arg('--w', 1440)), H = Number(arg('--h', 900));
if (!(W >= 240 && H >= 240)) { console.error('--w and --h must be numbers of 240 or more'); process.exit(1); }
const OUT = path.join(path.resolve(APP, arg('--out', 'tests/out/shots')), `${W}x${H}${gl ? '-gl' : ''}`);
fs.mkdirSync(OUT, { recursive: true });
// screens from an earlier run go first, so a body that got shorter leaves no stale screen behind; only this script's own names
for (const f of fs.readdirSync(OUT)) if (/^([a-z]+-(cover|open|body\d*|foot\d*)|_sheet\d+)\.png$/.test(f)) fs.rmSync(path.join(OUT, f));

const GL_ARGS = ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];
const NO_WEBGL = "(() => { const g0 = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g0.call(this, t, ...a); }; })();";
const BAR = 44, MAX_SCREENS = 6;
const small = W < 500;

const server = await startServer({});
const browser = await chromium.launch({ channel: 'chrome', args: gl ? GL_ARGS : [] });
const errors = [], names = [];
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: small, hasTouch: small });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  if (!gl) await page.addInitScript(NO_WEBGL);

  // Scrolls so the top of `sel` is `offset` below the top of the screen, plus `down` more, and waits until every
  // plate on screen is printed and every entrance (the matrix dots, the gold line) has played out. In the live scene a
  // plate is printed when the stage has settled in the host that shows most, and on an instrument page when the
  // instrument stands; a still the dots have not printed yet is unseen and is not waited for.
  // Returns how far the bottom of `end` (or of `sel`) is below the screen's.
  const goTo = (sel, offset, down, end) => page.evaluate(async ({ sel, offset, down, end }) => {
    const el = document.querySelector(sel);
    scrollTo(0, Math.max(0, el.getBoundingClientRect().top + scrollY - offset + down));
    const blank = () => [...document.querySelectorAll('canvas.still')].some(c => { const r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.height > 0 && !c.dataset.drawn && getComputedStyle(c).opacity !== '0'; });
    const playing = () => document.getAnimations().some(a => a.playState === 'running' && Number.isFinite(a.effect.getComputedTiming().endTime));
    const shown = h => { const r = h.getBoundingClientRect(); return Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) * r.width; };
    const printing = () => {
      const s = window.__stage; if (document.documentElement.dataset.scene !== 'live') return false;
      if (!s) return true;
      const d = s.debug(), inst = document.querySelector('[data-instrument]'), c = document.querySelector('canvas.gl');
      if (d.dead) return false;
      if (!c) return true;
      const best = Math.max(0, ...[...document.querySelectorAll('[data-host]:not([data-thumb])')].map(shown)), here = shown(c.closest('[data-host]'));
      // the dots have yet to move to the host in view; off the screen the stage draws nothing, so there is nothing to wait for
      if (!inst && best > 0 && here * 1.15 < best) return true;
      if (!here) return false;
      return d.morphing || d.cur !== d.target || (!!inst && d.cur !== inst.dataset.instrument);
    };
    const t0 = performance.now();
    await new Promise(done => setTimeout(done, 120));
    while ((blank() || playing() || printing()) && performance.now() - t0 < 180000) await new Promise(done => setTimeout(done, 50));
    return document.querySelector(end || sel).getBoundingClientRect().bottom - innerHeight;
  }, { sel, offset, down, end });
  const shoot = async (name, settle) => { await page.waitForTimeout(settle); await page.screenshot({ path: path.join(OUT, name + '.png') }); names.push(name); };
  // the colour transitions, and in the live scene the overlay's fade in, play out before a shot
  const openSettle = gl ? 1000 : 450;

  for (const id of PAGES) {
    await page.goto(server.url + SLUG[id]);
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
    await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
    await page.evaluate(() => document.fonts.ready);
    if (id === 'overview') { await goTo('#top', 0, 0); await shoot('overview-cover', openSettle); }
    // the opener under the bar: a section page as it opens, This edition as the cover's button lands on it
    await goTo('main > article > .opener', BAR, 0); await shoot(`${id}-open`, openSettle);
    // the body, then whatever stands between it and the footer: the contents on the overview, the next line elsewhere
    const step = H - BAR - 80;
    for (let n = 0; n < MAX_SCREENS; n++) {
      const below = await goTo('main > article > .body', BAR, n * step, 'main');
      await shoot(`${id}-body${n ? n + 1 : ''}`, 350);
      if (below <= 0) break;
    }
    for (let n = 0; n < MAX_SCREENS; n++) {
      const below = await goTo('footer.foot', 0, n * (H - 80));
      await shoot(`${id}-foot${n ? n + 1 : ''}`, openSettle);
      if (below <= 0) break;
    }
  }

  // contact sheets: every shot as a tile with its name under it
  const cols = small ? 6 : 3, per = small ? 12 : 9, tw = small ? 300 : 620, th = Math.round(tw * H / W);
  const sheet = await (await browser.newContext({ viewport: { width: cols * (tw + 8) + 8, height: 200 }, deviceScaleFactor: 1 })).newPage();
  for (let k = 0, n = 1; k < names.length; k += per, n++) {
    const tiles = names.slice(k, k + per).map(nm => `<figure style="margin:0"><img src="data:image/png;base64,${fs.readFileSync(path.join(OUT, nm + '.png')).toString('base64')}" width="${tw}" height="${th}" style="display:block"><figcaption>${nm}</figcaption></figure>`);
    await sheet.setContent(`<body style="margin:8px;background:#222;display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:8px;font:11px/1.6 monospace;color:#ddd">${tiles.join('')}</body>`);
    await sheet.screenshot({ path: path.join(OUT, `_sheet${n}.png`), fullPage: true });
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(`${names.length} shots in ${OUT}`);
if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exit(1); }
