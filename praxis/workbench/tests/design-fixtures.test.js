/* The invariant, stated as a test: a stored design recommendation must be one the
   advisor's own engine reproduces from the answers stored beside it.

   The bug this exists to prevent: both demo fixtures shipped a hand-written
   ranking (Contribution Analysis, Process Tracing, Case Study) that the engine
   could not produce from their answers, because two of the ten answers were slugs
   no scoring rule matched and were therefore scored as nothing. Opening Station 3
   showed the hand-written list; clicking "Revise Design Scoring" ran the real
   engine for the first time and silently replaced it with a different one. Nothing
   in the app or the suite could tell the two apart, because nothing ever compared
   the stored ranking to the answers it claimed to come from.

   This runs the real scoreDesigns, lifted from the advisor's source, against every
   shipped fixture. A fixture that a user could not have produced by pressing the
   button fails here. */
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var H = require('./helpers');

var W = H.loadWorkbench(['js/demo-data-gf.js', 'js/demo-data-zd.js']);
var V = W.PraxisDesignVocab;

// Lift the live scoring engine out of the advisor. No copy, no re-implementation:
// a re-implementation here would agree with itself and prove nothing.
// DESIGNS and scoreDesigns were extracted out of index.html into their own
// scoring.js (Task 6), so this is loaded through the same window-stub sandbox
// approach as helpers.loadWorkbench, rather than sliced out of the page source.
var scoringSrc = fs.readFileSync(
  path.join(__dirname, '..', '..', 'tools', 'evaluation-design-advisor', 'scoring.js'), 'utf8');
var engine = {};
engine.window = engine;
vm.createContext(engine);
vm.runInContext(scoringSrc, engine, { filename: 'scoring.js' });
H.assert(!!engine.AdvisorScoring, 'scoring.js exposes AdvisorScoring');
engine.scoreDesigns = engine.AdvisorScoring && engine.AdvisorScoring.scoreDesigns;
H.assert(typeof engine.scoreDesigns === 'function', 'advisor scoreDesigns is callable');

function check(name, ctx, opts) {
  H.assert(!!ctx, name + ' fixture is present');
  if (!ctx) return;
  var rec = ctx.design_recommendation;
  H.assert(!!rec, name + ': has a design_recommendation');
  if (!rec) return;

  // 1. Every stored answer is a value the engine actually reacts to.
  var norm = V.normalizeAnswers(rec.answers);
  H.eq(norm.rejected.length, 0,
    name + ': no stored answer is unscoreable' +
    (norm.rejected.length ? ' (' + norm.rejected.map(function(r) { return r.key + '=' + r.raw; }).join(', ') + ')' : ''));
  H.eq(Object.keys(norm.answers).length, 10, name + ': all ten design parameters are answered');

  // 2. The stored ranking is exactly what the engine produces from those answers.
  //    This is the assertion that would have caught the original defect. Compared
  //    on the raw .score (what the ranking itself runs on, post Task 6), not the
  //    clamped .display: comparing against .display cannot detect drift above
  //    100 (two designs both raw-120 both display as 100, and so would a future
  //    move to raw-500), so it is only used as a documented, named fallback for
  //    fixture content this file is not allowed to correct (see opts.frozen
  //    below), never as the default.
  var fresh = engine.scoreDesigns(norm.answers);
  H.eq(rec.ranked_designs.length, fresh.length, name + ': stored ranking has the full design set');

  if (opts && opts.frozenDisplayOnly) {
    // This fixture predates Task 6 (the clamp fix that made scoreDesigns rank
    // on the raw, unclamped score) and its content is explicitly frozen by
    // that task's brief, so it cannot be corrected here. Its stored "score"
    // field is therefore still the OLD clamped value: for any design whose
    // true raw score exceeds 100, that stored number no longer equals a fresh
    // raw re-score, through no fault of the engine. The only comparison that
    // can be honest against frozen content is against the clamped .display
    // value, which is what pressing the button today would still show even
    // though ranking now runs on the raw score underneath. This is a strictly
    // weaker guarantee than the raw comparison below, and is not extended to
    // any other fixture: it exists solely because this one cannot be touched.
    H.eq(
      rec.ranked_designs.map(function(d) { return d.id + ':' + d.score; }).join(','),
      fresh.map(function(d) { return d.id + ':' + d.display; }).join(','),
      name + ': stored ranking is byte-for-byte what a re-score displays (frozen fixture, raw comparison not possible)');
  } else {
    H.eq(
      rec.ranked_designs.map(function(d) { return d.id + ':' + d.score; }).join(','),
      fresh.map(function(d) { return d.id + ':' + d.score; }).join(','),
      name + ': stored ranking is byte-for-byte what a re-score produces (raw score)');
    // Where the fixture also carries .display (true of every fixture written
    // or corrected after Task 6), check that too, so a future change to the
    // clamp itself would still be caught here even though the ranking no
    // longer depends on it.
    if (rec.ranked_designs.length && rec.ranked_designs.every(function(d) { return d.display != null; })) {
      H.eq(
        rec.ranked_designs.map(function(d) { return d.id + ':' + d.display; }).join(','),
        fresh.map(function(d) { return d.id + ':' + d.display; }).join(','),
        name + ': stored display values are byte-for-byte what a re-score produces');
    }
  }

  // 3. The fingerprint vouches for the answers it was actually scored from.
  H.eq(rec.answers_fingerprint, V.fingerprintAnswers(norm.answers),
    name + ': fingerprint matches the stored answers, so Station 3 reads it as current');

  // 4. The selected design is one the engine ranked, the justification is
  //    real, and every station agrees on which design "the design" means.
  //    ranked_designs[0] and selected_design can legitimately differ (an
  //    evaluator choosing the second-ranked design on their own judgement,
  //    exactly what both fixtures show), so PraxisUtils.resolveSelectedDesign
  //    (js/utils.js), the one shared resolver every station-facing site now
  //    goes through, must resolve to the SAME design as selected_design, not
  //    silently fall back to rank 1. This is the assertion that would have
  //    caught ranked_designs[0] and selected_design disagreeing in the
  //    shipped ZD demo before the fix below: eight sites split on which one
  //    won, so a generated report could show one design on its Methodology
  //    slide and a different design in the justification beneath it.
  H.assert(fresh.some(function(d) { return d.id === rec.selected_design; }),
    name + ': selected_design exists in the ranking');
  H.assert((rec.justification || '').length > 80, name + ': carries a written justification');

  var resolved = W.PraxisUtils.resolveSelectedDesign(rec);
  H.assert(!!resolved, name + ': resolveSelectedDesign returns a design');
  if (rec.selected_design) {
    H.eq(resolved && resolved.id, rec.selected_design,
      name + ': resolveSelectedDesign agrees with the stored selected_design (not silently ranked_designs[0])');
  }

  // 5. Ties are real here and must not be silently ranked. If the top two are
  //    level, the justification has to account for the second, not leave a reader
  //    to assume the order meant something.
  if (fresh[0].score === fresh[1].score) {
    var second = fresh[1].name.split(' ')[0];
    H.assert(rec.justification.indexOf(second) >= 0,
      name + ': justification addresses "' + fresh[1].name + '", which scores level with the top design');
  }

  // 6. ToR and the stored answers must not contradict each other.
  var bridged = V.torToDesignAnswers(ctx.tor_constraints, ctx.project_meta);
  H.eq(bridged.rejected.length, 0,
    name + ': ToR block carries no unscoreable values' +
    (bridged.rejected.length ? ' (' + bridged.rejected.map(function(r) { return r.key + '=' + r.raw; }).join(', ') + ')' : ''));
  Object.keys(bridged.answers).forEach(function(k) {
    H.eq(norm.answers[k], bridged.answers[k],
      name + ': stored answer "' + k + '" agrees with the ToR it was derived from');
  });
}

// GF is frozen (Task 6's brief: demo-data-gf.js content is out of scope), so
// its top two, both raw 120 under the corrected engine, are still stored at
// the old clamped 100/100. That happens to still be a true tie (GF's
// justification says so and is correct either way), so the frozen fixture is
// not stale, only unable to prove itself against the stronger raw check.
check('GF demo', W.PRAXIS_DEMO_GF, { frozenDisplayOnly: true });
// ZD was corrected for Task 6's downstream fix: realist (125) now genuinely
// outranks contributionAnalysis (120), both display and reasons match a fresh
// re-score exactly, and the justification no longer claims a tie that does
// not exist. No exception needed.
check('ZD demo', W.PRAXIS_DEMO_ZD);

// The ICT-DF file is a real deliverable rather than a fixture in this repo, so it
// is checked only when present on disk. Same invariant, no exceptions for it.
var ICTDF = 'C:/Users/emmao/OneDrive/Desktop/Projects/Marc+ITU/ICT-DF-Evaluation.praxis';
if (fs.existsSync(ICTDF)) {
  check('ICT-DF file', JSON.parse(fs.readFileSync(ICTDF, 'utf8')));
} else {
  console.log('skip - ICT-DF .praxis not on this machine');
}

H.summary('design-fixtures');
