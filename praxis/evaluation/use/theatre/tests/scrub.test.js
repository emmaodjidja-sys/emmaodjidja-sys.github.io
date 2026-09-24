/* Scrub-exactness: almost everything this page draws is a pure function of
   the simulated week, so scrolling away from a position and back must
   reproduce the same picture. Two passes, with different reach. The reach of
   each is stated below, and the statements are measured rather than assumed,
   because an earlier version of this header claimed coverage this file did
   not have, and a false claim of coverage is how the original bug survived
   nine reviews in the first place.

   ===================================================================
   PASS ONE, emulated reduced motion, exact pixel identity
   ===================================================================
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
   captures. Two round trips: week 120 -> 40 -> 120 (crossing the act
   one/two boundary backward and forward) and week 120 -> 207 -> 120 (the
   far end of act two, where several baseline evaluations are still in a
   holding pattern at trace end). Both must return zero pixels different,
   max channel delta zero.

   WHAT PASS ONE COVERS. Week-pure drawing, exactly, to the byte. A wall
   clock term introduced anywhere in week-pure code fails it loudly: a
   reviewer injected one into the comet heading and got 2870 of 5760000
   bytes differing and a clean failure.

   WHAT PASS ONE DOES NOT COVER. Reduced motion is what makes byte identity
   a legal assertion at all, and the price is that every `!reduce` branch is
   unreachable in this pass. Code that only animates when reduced motion is
   off is therefore completely outside pass one's reach. That includes the
   exact bug this file used to name as its reason for existing: the holding
   orbit whose phase read the wall clock (src/stage.js drawFlights, the line
   now reading `const ph = reduce ? e.ix : w * .105 + e.ix * .7`), which
   shipped through nine reviews. Under reduced motion that phase is the
   constant e.ix, so the bug's wall-clock term sits in the branch pass one
   does not take. Measured, not reasoned: restoring that exact bug and
   running pass one gives 0 of 5760000 bytes differing and a clean PASS.

   ===================================================================
   PASS TWO, normal motion, amplitude bounded
   ===================================================================
   Added to reach into the branches pass one cannot see. Under normal motion
   the declared wall-clock exceptions (haze drift, mote drift, aperture
   pulse, beacon breath, unit breath, particle garnish, sweep brightening)
   legitimately differ between two visits, so byte identity is unavailable
   and asserting it would fail for correct reasons. What is available is
   amplitude. Every one of those exceptions is a low-alpha effect. Measured
   on the healthy page over eight runs and forty-eight legs: the largest
   single-channel difference any of them ever produced was 61, and the count
   of pixels differing by more than 64 in any channel was zero in every
   single leg. Content is the opposite: teal #2EC4B6 against the navy field
   is a channel difference of about 180. So pass two counts only pixels
   whose largest channel difference exceeds AMP, and it measures two legs:

     the CONTROL leg, sitting still at one fixed scroll offset for a
     measured stretch of wall clock, changing nothing but the wall clock;

     the TRIP leg, an away-and-back round trip over the same elapsed wall
     clock, returning to the identical scroll offset.

   Two separate assertions come out of that, and they catch different faults.

   ASSERTION ONE, on the control leg: sitting still must not move any
   high-amplitude pixel. This is the one that recovers the original bug.
   Measured with the nine-review bug restored (`ph = T * 1.15 + e.ix * .7`,
   the rate the current comment records as the old visual rate): the control
   leg reports max channel delta 225 and 288 to 345 pixels over AMP, against
   0 pixels and max 61 on the healthy page. So the class of fault that
   survived nine reviews and that pass one provably cannot see does now fail
   a test in this repository.

   ASSERTION TWO, trip against control: a round trip must not add
   high-amplitude difference beyond what sitting still for the same elapsed
   time adds. This catches scroll-history dependence, meaning state that is
   a function of how the scroll arrived rather than where it is. Measured on
   a genuine injected fault of that class (the same holding-orbit phase
   reading a high-water mark of the largest week seen so far instead of the
   current week): invisible to pass one (0 of 5760000 bytes differ, clean
   PASS) and a loud failure here on the 120 -> 207 -> 120 trip, max channel
   delta 224 and 345 pixels over AMP, against 0 for the control leg in the
   same run.

   WHAT PASS TWO DOES NOT COVER. Assertion two on its own cannot see a pure
   wall-clock dependency, because sitting still advances the wall clock by
   exactly as much as a round trip does, so a T-driven term moves the same
   amount in both legs and the comparison cancels it. That is measurable
   too: with the original bug in, trip and control both report about 300
   pixels over AMP and the ratio between them is roughly one. Assertion one
   is what covers that class, and it only covers it while the fault is
   high-amplitude; a wall-clock dependency whose entire visual effect stays
   under AMP per channel is below the floor of both assertions. Neither
   assertion is a substitute for the other, and neither is byte-exact.

   Also not covered, and worth naming: pass two forces scroll-behavior to
   auto (see the note where it is injected), so it does not exercise the
   page's smooth-scrolling path. And the raw count of differing pixels is
   reported but deliberately NOT asserted: on the healthy page a round trip
   moved 645000 to 660000 of 1440000 pixels by at least one unit, which is
   45 per cent of the canvas, and the scroll-history fault above moved
   662042, only 0.3 per cent more than the healthy maximum. The raw count
   cannot see that fault at all. Amplitude is doing all of the work.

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

/* Pass two's constants, all derived by measurement on 2026-09-24 rather than
   picked. AMP is the per-channel difference above which a pixel counts as
   high amplitude: the healthy page's declared wall-clock exceptions topped
   out at a single-channel difference of 61 over eight runs and forty-eight
   legs, with zero pixels above 64, so AMP at 96 sits about 1.6 times the
   measured ceiling. The two faults measured against it produced max deltas
   of 224 and 225 and hundreds of pixels over AMP, so widening the margin
   this far costs nothing in detection.

   CAP is how many high-amplitude pixels either leg may move before failing.
   Both legs measured exactly 0 on the healthy page in every leg of every
   run, so CAP at 32 is pure slack against a stray particle or a subpixel
   camera residual, and is two orders of magnitude below the 288 to 508
   pixels the injected faults produced. Assertion two is expressed as trip
   <= control + CAP rather than trip <= CAP so that the control stays part
   of the claim: if a legitimately high-amplitude wall-clock effect is ever
   added and CAP is deliberately raised for it, assertion two still measures
   the trip against the animation actually running, not against a constant.

   As shipped, with the explicit convergence wait in settleEased rather than
   the fixed frame count the derivation above used, five consecutive runs of
   this file reported a max channel delta of 37 to 53 on every leg of every
   trip and 0 pixels over AMP throughout. So the working margin is about
   twice the observed ceiling, and the counts being asserted sit at zero. */
const AMP = 96;
const CAP = 32;

/* ===================================================================
   shared scroll and capture machinery
   =================================================================== */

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

async function captureAsSnapshot(page, slot){
  await page.evaluate((slot) => {
    const c = document.getElementById('sky');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    (window.__snap || (window.__snap = {}))[slot] = new Uint8ClampedArray(d);
  }, slot);
}

/* ===================================================================
   pass one: reduced motion, byte identity
   =================================================================== */

async function settle(page){
  await page.evaluate(() => new Promise(resolve => {
    let n = 0;
    (function tick(){ if(++n >= 10) resolve(); else requestAnimationFrame(tick); })();
  }));
  await new Promise(r => setTimeout(r, 120));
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

/* ===================================================================
   pass two: normal motion, amplitude bounded
   =================================================================== */

/* Under normal motion nothing is instantaneous: the shown week eases toward
   its scroll target (director.js frame(), with a deliberately slow rate for
   large backward jumps so the act three rewind reads as a rewind) and the
   camera chases its aim exponentially (stage.js stepCamera). Waiting a fixed
   number of frames is not good enough, because the camera's convergence is
   governed by elapsed time rather than frame count (k = dt * 4.2), so the
   same frame count on a 120Hz display buys half the convergence. Wait for
   the real conditions instead, and report whether they were actually met so
   a timeout fails the test rather than quietly comparing unsettled frames.
   CAM is a top-level binding of the same script, like state and director. */
async function settleEased(page){
  return page.evaluate(() => new Promise(resolve => {
    const t0 = performance.now();
    let extra = 0;
    (function tick(){
      const weekDone = state.w === state.wShown;
      const camDone = Math.abs(CAM.x - CAM.tx) < 1e-2 &&
                      Math.abs(CAM.y - CAM.ty) < 1e-2 &&
                      Math.abs(CAM.z - CAM.tz) < 1e-6;
      if(weekDone && camDone) extra++; else extra = 0;
      if(extra >= 6) return resolve({ ms: performance.now() - t0, converged: true });
      if(performance.now() - t0 > 15000) return resolve({ ms: performance.now() - t0, converged: false });
      requestAnimationFrame(tick);
    })();
  }));
}

/* run frames without touching the scroll position for a measured stretch */
async function dwell(page, ms){
  return page.evaluate((ms) => new Promise(resolve => {
    const t0 = performance.now();
    (function tick(){
      if(performance.now() - t0 >= ms) return resolve(performance.now() - t0);
      requestAnimationFrame(tick);
    })();
  }), ms);
}

async function diffAmplitude(page, slotA, slotB, amp){
  return page.evaluate((slotA, slotB, amp) => {
    const a = window.__snap[slotA], b = window.__snap[slotB];
    if(a.length !== b.length) return { rawPx: -1, highPx: -1, maxDelta: -1, totalPx: 0, lenMismatch: true };
    let rawPx = 0, highPx = 0, maxDelta = 0;
    for(let i = 0; i < a.length; i += 4){
      let m = 0;
      for(let k = 0; k < 4; k++){
        const d = Math.abs(a[i+k] - b[i+k]);
        if(d > m) m = d;
      }
      if(m > 0){
        rawPx++;
        if(m > maxDelta) maxDelta = m;
        if(m > amp) highPx++;
      }
    }
    return { rawPx, highPx, maxDelta, totalPx: a.length / 4 };
  }, slotA, slotB, amp);
}

async function roundTripAmplitude(page, label, weekHome, weekAway, rangeHome, rangeAway){
  const home = await scrollToWeek(page, weekHome, rangeHome);
  ok(Math.abs(home.w - weekHome) < 0.5, label + `: home search missed its target (wanted ${weekHome}, landed on ${home.w.toFixed(3)} in act ${home.act}/${home.scen})`);
  const s1 = await settleEased(page);
  ok(s1.converged, label + ': home visit never settled (week and camera still moving after ' + Math.round(s1.ms) + 'ms)');
  await captureAsSnapshot(page, 'n_home1');
  const homeW1 = await page.evaluate(() => state.wShown);

  /* the trip leg, timed in the page's own clock so the control leg can be
     given exactly the same stretch of wall time to animate through */
  await page.evaluate(() => { window.__t0 = performance.now(); });
  const away = await scrollToWeek(page, weekAway, rangeAway);
  ok(Math.abs(away.w - weekAway) < 0.5, label + `: away search missed its target (wanted ${weekAway}, landed on ${away.w.toFixed(3)} in act ${away.act}/${away.scen})`);
  const s2 = await settleEased(page);
  ok(s2.converged, label + ': away visit never settled (week and camera still moving after ' + Math.round(s2.ms) + 'ms)');
  await scrollToY(page, home.y);
  const s3 = await settleEased(page);
  ok(s3.converged, label + ': return visit never settled (week and camera still moving after ' + Math.round(s3.ms) + 'ms)');
  await captureAsSnapshot(page, 'n_home2');
  const elapsed = await page.evaluate(() => performance.now() - window.__t0);
  const homeW2 = await page.evaluate(() => state.wShown);
  const back = await page.evaluate(() => ({ y: window.scrollY, w: state.w }));

  const trip = await diffAmplitude(page, 'n_home1', 'n_home2', AMP);

  /* the control leg: same scroll offset, same elapsed wall time, no scrolling */
  await dwell(page, elapsed);
  await captureAsSnapshot(page, 'n_still');
  const control = await diffAmplitude(page, 'n_home2', 'n_still', AMP);

  return { label, home, away, back, homeW1, homeW2, elapsed, trip, control };
}

/* ===================================================================
   drivers
   =================================================================== */

async function runPassOne(){
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const errors = [];
  page.on('console', m => { if(m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(PAGE, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);

  const trips = [
    await roundTrip(page, 'week 120 -> 40 -> 120', 120, 40, ACT_TWO, ACT_ONE),
    await roundTrip(page, 'week 120 -> 207 -> 120', 120, 207, ACT_TWO, ACT_TWO)
  ];
  await browser.close();

  console.log('\n=== pass one, reduced motion, byte identity ===');
  for(const t of trips){
    console.log(`\n${t.label}`);
    console.log(`  home: week target ${t.home.w.toFixed(3)} (act ${t.home.act}, scen ${t.home.scen}), wShown before ${t.homeW1.toFixed(3)}, after ${t.homeW2.toFixed(3)}`);
    console.log(`  away: week target ${t.away.w.toFixed(3)} (act ${t.away.act}, scen ${t.away.scen})`);
    console.log(`  diff: ${t.diff.diffCount} of ${t.diff.total} bytes differ, max channel delta ${t.diff.maxDelta}`);
    ok(!t.diff.lenMismatch, t.label + ': canvas backing size changed between visits');
    ok(Math.abs(t.homeW1 - t.homeW2) < 1e-6, t.label + `: wShown drifted between visits (${t.homeW1} vs ${t.homeW2})`);
    ok(t.diff.diffCount === 0, t.label + `: ${t.diff.diffCount} pixels differ (max delta ${t.diff.maxDelta})`);
  }
  ok(errors.length === 0, 'pass one console errors: ' + errors.join(' | '));
}

async function runPassTwo(){
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900 });
  const errors = [];
  page.on('console', m => { if(m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(PAGE, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  /* the shell ships html{scroll-behavior:smooth}, turned off by its own
     prefers-reduced-motion media query, which is why pass one never meets
     this. Smooth scrolling makes window.scrollTo asynchronous, so the
     synchronous director() call inside the binary search reads a stale
     scrollY and the search converges on nothing: unpatched, a search for
     week 120 landed on week 0 and the whole comparison was between two
     unrelated frames. Forcing it to auto is the same state pass one gets
     from the media query. The cost is stated in the header: pass two does
     not exercise the smooth-scrolling path. */
  await page.addStyleTag({ content: 'html{scroll-behavior:auto !important}' });

  const trips = [
    await roundTripAmplitude(page, 'week 120 -> 40 -> 120', 120, 40, ACT_TWO, ACT_ONE),
    await roundTripAmplitude(page, 'week 120 -> 207 -> 120', 120, 207, ACT_TWO, ACT_TWO)
  ];
  await browser.close();

  console.log('\n=== pass two, normal motion, amplitude bounded (AMP ' + AMP + ', CAP ' + CAP + ') ===');
  for(const t of trips){
    console.log(`\n${t.label}`);
    console.log(`  home: week ${t.home.w.toFixed(3)} (act ${t.home.act}), away: week ${t.away.w.toFixed(3)} (act ${t.away.act}), back: y ${t.back.y} week ${t.back.w.toFixed(3)}`);
    console.log(`  elapsed matched to ${Math.round(t.elapsed)}ms on both legs`);
    console.log(`  TRIP    high ${t.trip.highPx} px over ${AMP}, max delta ${t.trip.maxDelta}, raw ${t.trip.rawPx} of ${t.trip.totalPx} px (raw not asserted)`);
    console.log(`  CONTROL high ${t.control.highPx} px over ${AMP}, max delta ${t.control.maxDelta}, raw ${t.control.rawPx} of ${t.control.totalPx} px (raw not asserted)`);
    ok(!t.trip.lenMismatch && !t.control.lenMismatch, t.label + ': canvas backing size changed between captures');
    ok(t.back.y === t.home.y, t.label + `: return landed on a different scroll offset (${t.home.y} then ${t.back.y})`);
    ok(Math.abs(t.homeW1 - t.homeW2) < 1e-6, t.label + `: wShown drifted between visits (${t.homeW1} vs ${t.homeW2})`);
    /* assertion one: nothing high-amplitude may move on the wall clock alone */
    ok(t.control.highPx <= CAP, t.label + `: sitting still for ${Math.round(t.elapsed)}ms moved ${t.control.highPx} pixels by more than ${AMP} (cap ${CAP}, max delta ${t.control.maxDelta}). Something high-contrast is animating on the wall clock, which is the class of fault that shipped through nine reviews.`);
    /* assertion two: a round trip may not add high-amplitude difference
       beyond what sitting still for the same elapsed time adds */
    ok(t.trip.highPx <= t.control.highPx + CAP, t.label + `: the round trip moved ${t.trip.highPx} high-amplitude pixels against the control leg's ${t.control.highPx} (allowance ${t.control.highPx + CAP}, max delta ${t.trip.maxDelta}). Something in the picture depends on how the scroll got here, not on where it is.`);
  }
  ok(errors.length === 0, 'pass two console errors: ' + errors.join(' | '));
}

(async () => {
  await runPassOne();
  await runPassTwo();

  console.log('\n' + '-'.repeat(58));
  console.log(failures === 0
    ? `scrub test PASS (${checks} checks)`
    : `scrub test FAIL (${failures} of ${checks} checks)`);
  process.exit(failures === 0 ? 0 : 1);
})();
