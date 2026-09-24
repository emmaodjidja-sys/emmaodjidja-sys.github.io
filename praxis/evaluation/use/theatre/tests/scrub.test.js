/* Scrub-exactness: almost everything this page draws is a pure function of
   the simulated week, so scrolling away from a position and back must
   reproduce an identical picture. A wall-clock (T-based) dependency in the
   holding orbit shipped through nine reviews before being caught late,
   because nothing tested this invariant. This does.

   Method: under emulated prefers-reduced-motion (which the app uses as the
   single switch that freezes every declared wall-clock exception: the
   camera holds still and centred, event rings and particle spawns and
   sweep pings are suppressed, and glow pulses fall back to fixed
   constants; see the `reduce` branches throughout src/stage.js), drive the
   real scroll-linked director to a target simulated week by binary
   searching scroll position (director()'s mapping from scroll fraction to
   week is monotonic within an act, via engine.js's ease()), capture the
   canvas, scroll to a different week, scroll back to the exact same pixel
   offset as the first visit, capture again, and diff every byte of both
   captures. Two round trips, matching the ones the review ran by hand:
   week 120 -> 40 -> 120 (crossing the act one/two boundary backward and
   forward) and week 120 -> 207 -> 120 (the far end of act two, where
   several baseline evaluations are still in a holding pattern at trace
   end). Both must return zero pixels different, max channel delta zero.

   This test needs puppeteer, which is not recorded as a project dependency
   (see boot.test.js's own note): npm install --no-save puppeteer, or run
   from an environment where it is already installed.

   Run: node praxis/evaluation/use/theatre/tests/scrub.test.js          */

const path = require('path');
const puppeteer = require('puppeteer');

const PAGE = 'file:///' + path.join(__dirname, '..', 'index.html').replace(/\\/g, '/');

let failures = 0, checks = 0;
const ok = (cond, msg) => { checks++; if(!cond){ failures++; console.error('  FAIL  ' + msg); } };

/* Act ranges taken from src/director.js's ACTS table: act one spans scroll
   fraction [0, .15) and simulated week [0, 52] (baseline); act two spans
   [.15, .40) and week [52, 207] (baseline). Kept a hair inside each
   boundary so the binary search never lands exactly on a boundary value,
   which would tip director()'s "last act whose s0 <= s" rule into the
   neighbouring act. */
/* the upper margin below act two's 0.40 boundary has to survive scrollTo's
   integer-pixel rounding, not just floating point comparison: at the scroll
   span this page ships (a few thousand px), an epsilon much smaller than
   one pixel's worth of scroll fraction rounds away to nothing, and the
   search lands exactly on the act two/three boundary instead of just
   inside it. 0.002 is comfortably more than one pixel at any span this
   page produces. */
const ACT_ONE = { sLo: 0.001, sHi: 0.149 };
const ACT_TWO = { sLo: 0.151, sHi: 0.398 };

async function scrollToWeek(page, targetWeek, range){
  return page.evaluate((targetWeek, sLo, sHi) => {
    const wrap = document.getElementById('stage-wrap');
    const span = wrap.offsetHeight - window.innerHeight;
    function trySpan(s){
      const y = Math.round(wrap.offsetTop + span * s);
      window.scrollTo(0, y);
      director();
      return y;
    }
    let lo = sLo, hi = sHi, y = trySpan(lo);
    for(let i = 0; i < 45; i++){
      const mid = (lo + hi) / 2;
      y = trySpan(mid);
      if(state.w < targetWeek) lo = mid; else hi = mid;
    }
    return { y, w: state.w, act: state.act, scen: state.scen };
  }, targetWeek, range.sLo, range.sHi);
}

/* re-visit an already-known scroll offset exactly, byte for byte the same
   window.scrollTo argument as the first visit */
async function scrollToY(page, y){
  await page.evaluate((y) => { window.scrollTo(0, y); director(); }, y);
}

async function settle(page){
  await page.evaluate(() => new Promise(resolve => {
    let n = 0;
    (function tick(){ if(++n >= 10) resolve(); else requestAnimationFrame(tick); })();
  }));
  await new Promise(r => setTimeout(r, 120));
}

async function captureAsSnapshot(page, slot){
  await page.evaluate((slot) => {
    const c = document.getElementById('sky');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    (window.__snap || (window.__snap = {}))[slot] = new Uint8ClampedArray(d);
  }, slot);
}

async function diffSnapshots(page, slotA, slotB){
  return page.evaluate((slotA, slotB) => {
    const a = window.__snap[slotA], b = window.__snap[slotB];
    if(a.length !== b.length) return { diffCount: -1, maxDelta: -1, total: 0, lenMismatch: true };
    let diffCount = 0, maxDelta = 0;
    for(let i = 0; i < a.length; i++){
      const delta = Math.abs(a[i] - b[i]);
      if(delta > 0){ diffCount++; if(delta > maxDelta) maxDelta = delta; }
    }
    return { diffCount, maxDelta, total: a.length };
  }, slotA, slotB);
}

async function roundTrip(page, label, weekHome, weekAway, rangeHome, rangeAway){
  const home = await scrollToWeek(page, weekHome, rangeHome);
  ok(Math.abs(home.w - weekHome) < 0.5, label + `: home search missed its target (wanted ${weekHome}, landed on ${home.w.toFixed(3)} in act ${home.act}/${home.scen})`);
  await settle(page);
  await captureAsSnapshot(page, 'before');
  const homeW1 = await page.evaluate(() => state.wShown);

  const away = await scrollToWeek(page, weekAway, rangeAway);
  /* the away leg's own binary search is trusted to land close to its target
     week too: if a margin above ever shrinks past what scrollTo's integer-
     pixel rounding can resolve, the search silently lands in the wrong act
     (as it did once while writing this test, landing on week 0 of act
     three instead of week 207 of act two) and the round trip would then be
     comparing two different, unrelated pictures rather than testing
     anything about scrub-exactness. */
  ok(Math.abs(away.w - weekAway) < 0.5, label + `: away search missed its target (wanted ${weekAway}, landed on ${away.w.toFixed(3)} in act ${away.act}/${away.scen})`);
  await settle(page);

  await scrollToY(page, home.y);
  await settle(page);
  await captureAsSnapshot(page, 'after');
  const homeW2 = await page.evaluate(() => state.wShown);

  const diff = await diffSnapshots(page, 'before', 'after');
  return { label, home, away, homeW1, homeW2, diff };
}

(async () => {
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const errors = [];
  page.on('console', m => { if(m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(PAGE, { waitUntil: 'networkidle0' });

  const trips = [
    await roundTrip(page, 'week 120 -> 40 -> 120', 120, 40, ACT_TWO, ACT_ONE),
    await roundTrip(page, 'week 120 -> 207 -> 120', 120, 207, ACT_TWO, ACT_TWO)
  ];

  for(const t of trips){
    console.log(`\n${t.label}`);
    console.log(`  home: week target ${t.home.w.toFixed(3)} (act ${t.home.act}, scen ${t.home.scen}), wShown before ${t.homeW1.toFixed(3)}, after ${t.homeW2.toFixed(3)}`);
    console.log(`  away: week target ${t.away.w.toFixed(3)} (act ${t.away.act}, scen ${t.away.scen})`);
    console.log(`  diff: ${t.diff.diffCount} of ${t.diff.total} bytes differ, max channel delta ${t.diff.maxDelta}`);
    ok(!t.diff.lenMismatch, t.label + ': canvas backing size changed between visits');
    ok(Math.abs(t.homeW1 - t.homeW2) < 1e-6, t.label + `: wShown drifted between visits (${t.homeW1} vs ${t.homeW2})`);
    ok(t.diff.diffCount === 0, t.label + `: ${t.diff.diffCount} pixels differ (max delta ${t.diff.maxDelta})`);
  }

  ok(errors.length === 0, 'console errors: ' + errors.join(' | '));

  await browser.close();

  console.log('\n' + '-'.repeat(58));
  console.log(failures === 0
    ? `scrub test PASS (${checks} checks)`
    : `scrub test FAIL (${failures} of ${checks} checks)`);
  process.exit(failures === 0 ? 0 : 1);
})();
