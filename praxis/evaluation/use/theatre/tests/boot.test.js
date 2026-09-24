/* Boots the built theatre headlessly and asserts it renders.
   Three scroll depths (opening, mid act two, free play) plus a
   reduced-motion pass. Zero console errors tolerated at any depth.

   Needs puppeteer, which is not recorded as a project dependency: npm
   install --no-save puppeteer, or run from an environment where it is
   already installed.

   Run: node praxis/evaluation/use/theatre/tests/boot.test.js        */

const path = require('path');
const puppeteer = require('puppeteer');

const PAGE = 'file:///' + path.join(__dirname, '..', 'index.html').replace(/\\/g, '/');

/* Floors derived by measurement, not guesswork. Method: run this test against
   the unmodified page (full render) at all three depths in both passes, then
   edit src/stage.js so draw() returns immediately after background() and does
   nothing else, rebuild, run again (background only), and restore.

   Re-derived after the fix that moved the unit panel's readable text (title,
   in-the-air count, commissioner belief bar) off the canvas and into the DOM
   tally ribbon (see stage.js drawUnit and director.js hud()): that text used
   to contribute much of the bright signal at the opening depth, where act
   one's camera sits close on the unit, so the full-render bright floor moved.

   Background only (draw() returning right after background(), so only the
   navy gradient and its corner vignette are on screen): lit measured 0.0006
   to 0.0009 across the three depths, identical in both the normal and
   reduced-motion pass (the background has no motion-gated content). bright
   measured 0.000 at every depth in both passes: the composite 'lighter' glow
   layer never pushes a channel anywhere near the cutoff even at its own
   centre, so this is a structural zero, not just an observed one.

   Full render (current page): lit measured from 0.479 (its lowest value,
   opening depth, both passes) up to 0.612. bright measured from 0.0006 (its
   lowest value, opening depth, normal-motion pass) up to 0.0203.

   LIT_FLOOR sits at 0.115: comfortably above the background-only ceiling
   (+0.114) and comfortably below the full-render floor (+0.364). The margin
   is now so wide on both sides that this assertion cannot meaningfully fail;
   see the note at its use below. BRIGHT_FLOOR sits at 0.0003, between the
   structural background zero and the full-render floor of 0.0006. Both
   figures were stable to four decimal places across repeated runs, so
   neither floor sits inside measurement noise despite the smaller absolute
   gap than before. */
const LIT_FLOOR = 0.115;
const BRIGHT_FLOOR = 0.0003;

async function canvasMetrics(page){
  /* painted = fraction of sampled pixels that are opaque at all. A canvas that
     was never drawn to is transparent black, so this collapses to zero.
     lit = fraction of the OPAQUE pixels that differ from the raw field colour.
     A painted but empty field gives painted 1, lit 0. Honestly: LIT_FLOOR now
     sits so far above the background-only ceiling and so far below the
     full-render floor (see the derivation above) that this assertion cannot
     meaningfully fail. It stays as a coarse sanity check, not protection;
     do not mistake it for a gate that is actually watching anything.
     bright = fraction of the OPAQUE pixels whose brightest channel exceeds a
     cutoff. The field is a dark navy gradient with faint low-alpha glows,
     so it stays dim; real content (teal aircraft and gates, near-white
     text) pushes a channel well past the cutoff, while the background alone
     never does. BRIGHT_FLOOR sits close to that structural zero (see the
     derivation above), so bright is the metric doing the real work of
     separating "background only" from "background plus content"; it is the
     load-bearing assertion in this file. */
  return page.evaluate(() => {
    const c = document.getElementById('sky');
    if(!c || !c.width || !c.height) return { painted:0, lit:0, bright:0, w:c?c.width:0, h:c?c.height:0 };
    const x = c.getContext('2d');
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let painted = 0, lit = 0, bright = 0, n = 0;
    for(let i = 0; i < d.length; i += 4 * 97){
      n++;
      if(d[i+3] > 250){
        painted++;
        const r = d[i], g = d[i+1], b = d[i+2];
        if(Math.abs(r - 11) + Math.abs(g - 17) + Math.abs(b - 32) > 18) lit++;
        if(Math.max(r, g, b) > 90) bright++;
      }
    }
    return { painted: painted / n, lit: painted ? lit / painted : 0, bright: painted ? bright / painted : 0, w: c.width, h: c.height };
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
    ok(r.errors.length === 0, tag + 'console errors: ' + r.errors.join(' | '));
    r.metrics.forEach((m, i) => {
      ok(m.w > 0 && m.h > 0, tag + 'canvas has zero backing size at depth ' + i);
      ok(m.painted > 0.98, tag + 'canvas not fully painted at depth ' + i + ' (' + m.painted.toFixed(3) + ')');
      ok(m.lit > LIT_FLOOR, tag + 'too little drawn content (lit) at depth ' + i + ' (' + m.lit.toFixed(4) + ')');
      ok(m.bright > BRIGHT_FLOOR, tag + 'too little drawn content (bright) at depth ' + i + ' (' + m.bright.toFixed(4) + ')');
    });
    ok(r.actVisible, tag + 'no act copy or deck visible at final depth');
    console.log(tag + 'painted/lit/bright per depth: ' + r.metrics.map(m => m.painted.toFixed(3) + '/' + m.lit.toFixed(3) + '/' + m.bright.toFixed(4)).join(', '));
  }

  console.log(failures === 0 ? '\nboot test PASS' : '\nboot test FAIL (' + failures + ')');
  process.exit(failures === 0 ? 0 : 1);
})();
