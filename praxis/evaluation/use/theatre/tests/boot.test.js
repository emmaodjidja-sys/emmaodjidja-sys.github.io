/* Boots the built theatre headlessly and asserts it renders.
   Three scroll depths (opening, mid act two, free play) plus a
   reduced-motion pass. Zero console errors tolerated at any depth.

   What actually gates in here: `bright` (see BRIGHT_FLOORS) and `painted`.
   `lit` is reported as a diagnostic only and asserts nothing; the reason is
   measured and recorded at its print site below. Do not add a floor to
   `lit` without re-measuring, because a background-only render scores
   HIGHER on it than the real page does at some depths.

   Needs puppeteer, which is not recorded as a project dependency: npm
   install --no-save puppeteer, or run from an environment where it is
   already installed.

   Run: node praxis/evaluation/use/theatre/tests/boot.test.js        */

const path = require('path');
const puppeteer = require('puppeteer');

const PAGE = 'file:///' + path.join(__dirname, '..', 'index.html').replace(/\\/g, '/');

/* Floors derived by measurement, not guesswork, and re-derived from scratch
   on 2026-09-24. Method: run the metric below against the unmodified page
   (full render) at all three depths in both passes, three runs each; then
   patch src/stage.js so draw() returns immediately after drawAtmosphere()
   and does nothing else, rebuild, measure again (background only), restore,
   rebuild. Both halves were measured in place in the repository so the
   vendored webfonts resolved in both, and every pixel of the canvas was
   scanned rather than a sample (see canvasMetrics).

   BACKGROUND ONLY, every one of the 1,440,000 pixels, every depth, both
   passes, three runs each: bright = 0.000000 exactly. Not "small": zero
   pixels. The gradient, the vignette, the haze sprites, the grid and fan,
   the conic sweep brightening and the drifting motes together never push
   any channel of any pixel past the cutoff of 90. That is the structural
   property the whole test rests on, and it is now verified exhaustively
   rather than by sampling.

   FULL RENDER, same conditions, min and max over three runs:
     depth 0 (scroll .02, act one, camera tight on the unit)
       normal   0.000910 to 0.000972      reduced  0.001833 (bit stable)
     depth 1 (scroll .30, mid act two)
       normal   0.017969 to 0.018104      reduced  0.001537 (bit stable)
     depth 2 (scroll .95, free play)
       normal   0.016616 to 0.016699      reduced  0.016869 (bit stable)

   Why the floor is now per depth AND per motion pass rather than one global
   number. The six cells span a factor of twenty. Depth 0 in the normal pass
   is legitimately the dimmest: act one's camera sits close on the unit, and
   the unit panel's readable text (title, in-the-air count, belief bar)
   correctly lives in the DOM tally ribbon now, not on the canvas. Depth 1
   in the reduced pass is legitimately dim for an unrelated reason: the
   camera holds wide and centred and the sweep, rings and particles are all
   suppressed. Any single global floor has to clear the smallest of the six
   cells, so it was left twenty-four times below the largest of them, where
   it could not fail. That is exactly the collapse that happened: one global
   floor, dragged down to the weakest cell, protecting nothing anywhere else.

   Each floor below is half its own cell's lowest measured value, rounded
   down to two significant figures. Half is a real margin, not a rubber
   stamp: it fires when a depth loses half its bright content, and the
   run-to-run spread being measured here is at most three per cent (the
   reduced-motion cells were byte identical across runs), so every floor
   sits roughly thirty times the observed noise away from its measurement.
   Relative to the single 0.0003 floor these replace, depths 1 and 2 gain
   twenty-five-fold and twenty-eight-fold more protection.

   Be blunt about the weakest cell: depth 0 in the normal pass measures
   0.00094, about 1350 lit-past-cutoff pixels out of 1.44 million, so its
   floor of 0.00045 is a small absolute number. It is still an honest gate,
   because the thing it separates from is a verified exact zero, and it
   still fails on a blank canvas (proved: see the report). But it is the
   thinnest of the six and any further move of foreground content off the
   canvas at the opening depth should be treated as a reason to re-measure,
   not as a reason to nudge this number down again. */
const BRIGHT_FLOORS = {
  normal:  [0.00045, 0.0089,  0.0083],
  reduced: [0.00091, 0.00076, 0.0084]
};

async function canvasMetrics(page){
  /* Every pixel is scanned, not one in ninety-seven as this used to do. The
     sampled version was actively misleading at the dimmest depth: depth 0 in
     the normal pass returned exactly 9 bright pixels out of 14,846 samples on
     every run, because the stride happened to hit the same handful of pixels
     each time, while a full scan of the same frames gave 1311, 1355 and 1399
     of 1,440,000. A load-bearing gate should not be reading nine pixels. The
     full scan costs a single pass over an ImageData buffer already in hand.

     painted = fraction of pixels that are opaque at all. A canvas that was
     never drawn to is transparent black, so this collapses to zero.
     bright = fraction of the OPAQUE pixels whose brightest channel exceeds a
     cutoff of 90. This is the load-bearing gate. The field is a dark navy
     gradient with faint low-alpha glows, so background alone measures an
     exact zero on it (verified over all 1.44M pixels, see above); real
     content (teal aircraft and gates, gate labels, the strip) pushes a
     channel well past the cutoff. Positive therefore proves foreground.
     lit = fraction of the OPAQUE pixels differing from the raw field colour.
     Reported, never asserted. See the note at the print site. */
  return page.evaluate(() => {
    const c = document.getElementById('sky');
    if(!c || !c.width || !c.height) return { painted:0, lit:0, bright:0, w:c?c.width:0, h:c?c.height:0 };
    const x = c.getContext('2d');
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let painted = 0, lit = 0, bright = 0, n = 0;
    for(let i = 0; i < d.length; i += 4){
      n++;
      if(d[i+3] > 250){
        painted++;
        const r = d[i], g = d[i+1], b = d[i+2];
        if(Math.abs(r - 11) + Math.abs(g - 17) + Math.abs(b - 32) > 18) lit++;
        if(Math.max(r, g, b) > 90) bright++;
      }
    }
    return { painted: painted / n, lit: painted ? lit / painted : 0, bright: painted ? bright / painted : 0,
             brightN: bright, sampleN: n, w: c.width, h: c.height };
  });
}

async function run(reducedMotion){
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900 });
  if(reducedMotion) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const errors = [];
  page.on('console', m => { if(m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(PAGE, { waitUntil: 'networkidle0' });
  /* the vendored webfonts must be in before anything is measured, or a first
     depth can be sampled while canvas text is still falling back */
  await page.evaluate(() => document.fonts.ready);

  const depths = [0.02, 0.30, 0.95];
  const metrics = [];
  for(const f of depths){
    await page.evaluate(fr => {
      const h = document.documentElement.scrollHeight - innerHeight;
      scrollTo(0, Math.round(h * fr));
    }, f);
    await new Promise(r => setTimeout(r, 1400));
    metrics.push(await canvasMetrics(page));
  }

  /* act copy must be visible somewhere mid-scroll */
  const actVisible = await page.evaluate(() =>
    !!document.querySelector('.act.on') || !!document.querySelector('.deck.on'));

  await browser.close();
  return { errors, metrics, actVisible };
}

(async () => {
  let failures = 0;
  const ok = (cond, msg) => { if(!cond){ failures++; console.error('  FAIL  ' + msg); } };

  for(const rm of [false, true]){
    const r = await run(rm);
    const tag = rm ? '[reduced motion] ' : '';
    const floors = BRIGHT_FLOORS[rm ? 'reduced' : 'normal'];
    ok(r.errors.length === 0, tag + 'console errors: ' + r.errors.join(' | '));
    r.metrics.forEach((m, i) => {
      ok(m.w > 0 && m.h > 0, tag + 'canvas has zero backing size at depth ' + i);
      ok(m.painted > 0.98, tag + 'canvas not fully painted at depth ' + i + ' (' + m.painted.toFixed(3) + ')');
      ok(m.bright > floors[i], tag + 'too little drawn content (bright) at depth ' + i +
        ': ' + m.bright.toFixed(6) + ' (' + m.brightN + ' of ' + m.sampleN +
        ' px) is at or below this depth\'s floor of ' + floors[i].toFixed(6));
    });
    ok(r.actVisible, tag + 'no act copy or deck visible at final depth');
    console.log(tag + 'painted/bright(floor) per depth: ' + r.metrics.map((m, i) =>
      m.painted.toFixed(3) + '/' + m.bright.toFixed(6) + '(' + floors[i].toFixed(6) + ')').join(', '));
    /* lit is printed and NOTHING else. It is not asserted, and no floor may be
       put back on it without a fresh measurement, because it does not separate
       a drawn page from a blank one at all. Measured 2026-09-24: full render
       lit ran 0.4820 to 0.6114 across the six depth-by-pass cells, while a
       background-only render ran 0.4398 to 0.4923 across the same six. Those
       ranges overlap, and worse, the overlap is the wrong way round in
       places: deleting every scrap of foreground at depth 0 in the normal
       pass RAISED lit from 0.4820 to 0.4923. The old LIT_FLOOR of 0.115 sat
       four times below the lowest background-only reading, so it could not
       have failed on a blank canvas even in principle. Keep the number for
       eyeballing composition changes; do not read it as protection. */
    console.log(tag + 'lit per depth (DIAGNOSTIC ONLY, asserts nothing): ' +
      r.metrics.map(m => m.lit.toFixed(4)).join(', '));
  }

  console.log(failures === 0 ? '\nboot test PASS' : '\nboot test FAIL (' + failures + ')');
  process.exit(failures === 0 ? 0 : 1);
})();
