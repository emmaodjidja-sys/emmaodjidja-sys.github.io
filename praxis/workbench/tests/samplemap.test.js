/* SampleMapCore.js maps a Station 3 design recommendation to a Sample Size
   Calculator design id and the caveat that route needs. It is pure by
   contract (no React, no DOM, no PraxisUtils) so this test vm-loads it ALONE,
   proving nothing was smuggled in as a dependency, then feeds it the shapes
   SampleBridge.js hands it at runtime: { design: <id or record>, answers },
   plus the optional tor_constraints fallback as a second argument.

   The guarantee this exists to enforce: a cluster-assigned intervention
   (answers.unit === 'cluster', or tor_constraints.unit_of_intervention ===
   'cluster' when answers.unit is missing) is never sized with a formula
   that treats every respondent as an independent draw. That set is
   twoProportions, twoMeans, singleProportion and did, not just
   twoProportions; the original single-literal guard let a cluster-assigned
   Difference-in-Differences (did) and pre/post or case-study designs
   (singleProportion) straight through with no reroute and no caveat. The
   Workbench says the reroute out loud when a route understates the sample. */
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var H = require('./helpers');

var CORE = path.join(__dirname, '..', 'js', 'stations', 'station4', 'SampleMapCore.js');

var sandbox = { window: {}, console: console };
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(CORE, 'utf8'), sandbox, { filename: 'SampleMapCore.js' });
var M = sandbox.window.PraxisSampleMap;

H.assert(!!M, 'SampleMapCore.js exposes window.PraxisSampleMap when loaded alone, with no other file in the sandbox');

// ── The brief's original contract, verbatim ─────────────────────────────
H.eq(M.getCalculatorId({ design: 'rct', answers: { unit: 'individual' } }), 'twoProportions',
  'individual RCT maps to two proportions');
H.eq(M.getCalculatorId({ design: 'rct', answers: { unit: 'cluster' } }), 'clusterRCT',
  'cluster-unit RCT reroutes to the cluster calculator');
H.eq(M.getCalculatorId({ design: 'psm', answers: { unit: 'cluster' } }), 'clusterRCT',
  'cluster-unit PSM reroutes to the cluster calculator');
H.eq(M.getCalculatorId({ design: 'cluster_rct', answers: {} }), 'clusterRCT',
  'legacy id still maps');
H.eq(M.getCalculatorCaveat({ design: 'rdd', answers: {} }).indexOf('lower bound') >= 0, true,
  'RDD carries a lower-bound caveat');
H.eq(M.getCalculatorCaveat({ design: 'rct', answers: { unit: 'individual' } }), null,
  'clean route carries no caveat');

// ── No path reaches an individual-level formula from a cluster assignment ──
// Every calculator id that treats a respondent as an independent draw
// (twoProportions, twoMeans, singleProportion, did) must reroute once the
// intervention is cluster-assigned, regardless of which design id maps to
// it. This is a membership test over that set, not equality with one
// literal: the leak this closes was that did (Diff-in-Differences) and
// singleProportion (pre_post, case_study) shared no code path with rct/psm/
// rdd's twoProportions equality check and so passed straight through.
['rct', 'psm', 'propensity_score', 'rdd', 'regression_discontinuity'].forEach(function (id) {
  H.eq(M.getCalculatorId({ design: id, answers: { unit: 'cluster' } }), 'clusterRCT',
    'cluster-unit ' + id + ' (maps to twoProportions) reroutes to clusterRCT, never reaches the individual estimator');
});
// did (Diff-in-Differences): the shipped Global Fund demo ranks this design
// first (demo-data.js) and a cluster-assigned unit is one Station 3 answer
// away. Before this fix, mapped === 'did' !== 'twoProportions' meant the
// single-literal guard missed it entirely.
H.eq(M.getCalculatorId({ design: 'did', answers: { unit: 'cluster' } }), 'clusterRCT',
  'cluster-unit did reroutes to clusterRCT, closing the leak the single-literal guard had');
H.eq(M.getCalculatorId({ design: 'diff_in_diff', answers: { unit: 'cluster' } }), 'clusterRCT',
  'cluster-unit diff_in_diff (did alias) reroutes to clusterRCT');
// pre_post / case_study map to singleProportion, a one-arm formula. A
// one-arm cluster design reroutes to clusterSurvey (the calculator's own
// multi-stage cluster-sample module), not clusterRCT, which is a two-arm
// comparison module a one-arm design has no intervention/control split for.
H.eq(M.getCalculatorId({ design: 'pre_post', answers: { unit: 'cluster' } }), 'clusterSurvey',
  'cluster-unit pre_post reroutes to clusterSurvey (one-arm cluster module), not clusterRCT');
H.eq(M.getCalculatorId({ design: 'prePost', answers: { unit: 'cluster' } }), 'clusterSurvey',
  'cluster-unit prePost (pre_post alias) reroutes to clusterSurvey');
H.eq(M.getCalculatorId({ design: 'case_study', answers: { unit: 'cluster' } }), 'clusterSurvey',
  'cluster-unit case_study reroutes to clusterSurvey');
H.eq(M.getCalculatorId({ design: 'caseStudy', answers: { unit: 'cluster' } }), 'clusterSurvey',
  'cluster-unit caseStudy (case_study alias) reroutes to clusterSurvey');
// A design id the map has never heard of still reroutes on cluster unit
// rather than silently falling through to the individual default.
H.eq(M.getCalculatorId({ design: 'unknown_design_xyz', answers: { unit: 'cluster' } }), 'clusterRCT',
  'an unrecognised design id still reroutes on cluster unit instead of defaulting to twoProportions');
// its sizes time points, not respondents: cluster assignment does not
// apply to it, and it must not be swept into the individual-level set.
H.eq(M.getCalculatorId({ design: 'its', answers: { unit: 'cluster' } }), 'its',
  'its is left alone under a cluster assignment; it sizes time points, not respondents');
H.eq(M.getCalculatorId({ design: 'interrupted_time_series', answers: { unit: 'cluster' } }), 'its',
  'interrupted_time_series (its alias) is left alone under a cluster assignment');
// stepped_wedge is already a cluster-style design; nothing to reroute.
H.eq(M.getCalculatorId({ design: 'stepped_wedge', answers: { unit: 'cluster' } }), 'steppedWedge',
  'stepped_wedge is already cluster-appropriate and is left alone');

// ── Caveat text: non-cluster route, each pair carries its own accurate,
//    non-null text (not just equal to each other, which would also pass if
//    both returned null) ────────────────────────────────────────────────
var rddCaveat = M.getCalculatorCaveat({ design: 'rdd', answers: {} });
var rdCaveatAlias = M.getCalculatorCaveat({ design: 'regression_discontinuity', answers: {} });
H.assert(rddCaveat !== null, 'non-cluster rdd carries a non-null caveat');
H.assert(rddCaveat.indexOf('regression discontinuity') >= 0, 'rdd caveat names the design');
H.assert(rddCaveat.indexOf('lower bound') >= 0, 'rdd caveat says treat the figure as a lower bound');
H.eq(rdCaveatAlias, rddCaveat, 'regression_discontinuity carries the identical caveat text as rdd');

var psmCaveat = M.getCalculatorCaveat({ design: 'psm', answers: {} });
var psmCaveatAlias = M.getCalculatorCaveat({ design: 'propensity_score', answers: {} });
H.assert(psmCaveat !== null, 'non-cluster psm carries a non-null caveat');
H.assert(psmCaveat.indexOf('matched design') >= 0, 'psm caveat names the design');
H.assert(psmCaveat.indexOf('lower bound') >= 0, 'psm caveat says treat the figure as a lower bound');
H.eq(psmCaveatAlias, psmCaveat, 'propensity_score carries the identical caveat text as psm');

// Ruling: no precise multiplier is asserted for RDD (the figure is not
// independently verifiable); the caveat says "substantially more" and
// "roughly three times or more", not a specific band like "2.5 to 3 times".
H.assert(rddCaveat.indexOf('2.5') < 0, 'rdd caveat does not assert a precise multiplier band');
H.assert(rddCaveat.indexOf('roughly three times or more') >= 0,
  'rdd caveat states the substantially-more-sample warning without a precise band');
H.assert(rddCaveat.indexOf('Schochet 2009') >= 0, 'rdd caveat keeps the citation');

// ── Caveat text: cluster route, both the reroute sentence AND the design's
//    own caveat appear together, not one instead of the other ───────────
var rddClusterCaveat = M.getCalculatorCaveat({ design: 'rdd', answers: { unit: 'cluster' } });
H.assert(rddClusterCaveat !== null, 'cluster-unit rdd still carries a caveat');
H.assert(rddClusterCaveat.indexOf('cluster calculator is shown') >= 0,
  'cluster-unit rdd caveat states the calculator shown is the cluster one (what is on screen first)');
H.assert(rddClusterCaveat.indexOf('intra-cluster correlation') >= 0,
  'cluster-unit rdd caveat tells the user to enter ICC, since clusterRCT needs it');
H.assert(rddClusterCaveat.indexOf('regression discontinuity') >= 0,
  'cluster-unit rdd caveat still carries the RDD-specific warning (the additional warning, after)');
H.assert(rddClusterCaveat.indexOf('lower bound') >= 0,
  'cluster-unit rdd caveat still says treat the figure as a lower bound');
H.assert(rddClusterCaveat.indexOf('individually randomised') < 0,
  'cluster-unit rdd caveat does not claim the calculator sizes an individually randomised comparison; that would be false once rerouted');

var psmClusterCaveat = M.getCalculatorCaveat({ design: 'psm', answers: { unit: 'cluster' } });
H.assert(psmClusterCaveat !== null, 'cluster-unit psm still carries a caveat');
H.assert(psmClusterCaveat.indexOf('cluster calculator is shown') >= 0,
  'cluster-unit psm caveat states the calculator shown is the cluster one');
H.assert(psmClusterCaveat.indexOf('matched design') >= 0,
  'cluster-unit psm caveat still carries the PSM-specific warning');
H.assert(psmClusterCaveat.indexOf('lower bound') >= 0,
  'cluster-unit psm caveat still says treat the figure as a lower bound');

// A cluster reroute that has no dedicated understating-sample caveat (e.g. a
// plain RCT, or did) still gets an honest caveat explaining the reroute,
// rather than silently showing no caveat at all.
var rerouteCaveat = M.getCalculatorCaveat({ design: 'rct', answers: { unit: 'cluster' } });
H.assert(rerouteCaveat !== null, 'a cluster reroute with no dedicated caveat still explains itself');
H.assert(rerouteCaveat.indexOf('cluster') >= 0, 'the reroute caveat names the cluster assignment');

var didCaveat = M.getCalculatorCaveat({ design: 'did', answers: { unit: 'cluster' } });
H.assert(didCaveat !== null, 'cluster-unit did carries the reroute caveat (the leak this task closes)');
H.assert(didCaveat.indexOf('cluster calculator is shown') >= 0, 'cluster-unit did caveat names the cluster calculator');

// The clusterSurvey route names the field that module actually has
// (design effect), not the clusterRCT field (ICC) it does not have.
var prePostCaveat = M.getCalculatorCaveat({ design: 'prePost', answers: { unit: 'cluster' } });
H.assert(prePostCaveat !== null, 'cluster-unit prePost carries the reroute caveat');
H.assert(prePostCaveat.indexOf('cluster survey calculator') >= 0,
  'cluster-unit prePost caveat names the cluster survey calculator, matching the clusterSurvey route');
H.assert(prePostCaveat.indexOf('design effect') >= 0,
  'cluster-unit prePost caveat asks for design effect, the field clusterSurvey actually has');
H.assert(prePostCaveat.indexOf('intra-cluster correlation') < 0,
  'cluster-unit prePost caveat does not ask for ICC, a field clusterSurvey does not have');

// ── Defensive shape handling (the shapes SampleBridge.js may actually pass,
//    now covering all three id keys SampleBridge itself extracts) ────────
H.eq(M.getCalculatorId({ design: { id: 'rct' }, answers: { unit: 'cluster' } }), 'clusterRCT',
  'a design record (not a bare id string) in .design still reroutes on cluster unit');
H.eq(M.getCalculatorId({ design: { design_id: 'did' }, answers: { unit: 'cluster' } }), 'clusterRCT',
  'a design record keyed by design_id (not .id) in .design still resolves and reroutes');
H.eq(M.getCalculatorId({ design: { designId: 'prePost' }, answers: { unit: 'cluster' } }), 'clusterSurvey',
  'a design record keyed by designId (not .id) in .design still resolves and reroutes');
H.eq(M.getCalculatorId({ id: 'cluster_rct', answers: {} }), 'clusterRCT',
  'a record passed directly, with no .design wrapper, still resolves by its own .id');
H.eq(M.getCalculatorId({ design_id: 'did', answers: { unit: 'cluster' } }), 'clusterRCT',
  'a record passed directly, keyed by design_id, still resolves and reroutes');
H.eq(M.getCalculatorId({ designId: 'cluster_rct', answers: {} }), 'clusterRCT',
  'a record passed directly, keyed by designId, still resolves');
H.eq(M.getCalculatorId(null), 'twoProportions', 'a missing design record falls back to the default calculator');
H.eq(M.getCalculatorId({ design: 'unknown_design_xyz', answers: {} }), 'twoProportions',
  'an unrecognised design id with no cluster assignment falls back to the default calculator');

// ── tor_constraints fallback (second argument, torUnit) ──────────────────
// answers.unit missing entirely: torUnit is consulted.
H.eq(M.getCalculatorId({ design: 'rct', answers: {} }, 'cluster'), 'clusterRCT',
  'with answers.unit absent, a cluster torUnit fallback still reroutes');
H.eq(M.getCalculatorId({ design: 'rct' }, 'cluster'), 'clusterRCT',
  'with answers missing entirely (not just answers.unit), a cluster torUnit fallback still reroutes');
// answers.unit malformed (not an object with a .unit): torUnit is consulted.
H.eq(M.getCalculatorId({ design: 'rct', answers: 'not-an-object' }, 'cluster'), 'clusterRCT',
  'with a malformed answers value, a cluster torUnit fallback still reroutes rather than throwing');
// answers.unit present and explicit: it wins over a disagreeing torUnit,
// even toward "not cluster" (Station 3's answer can revise Station 0's).
H.eq(M.getCalculatorId({ design: 'rct', answers: { unit: 'individual' } }, 'cluster'), 'twoProportions',
  'an explicit answers.unit of individual wins over a disagreeing cluster torUnit');
H.eq(M.getCalculatorId({ design: 'rct', answers: { unit: 'system' } }, 'cluster'), 'twoProportions',
  'an explicit answers.unit of system also wins over a disagreeing cluster torUnit, and is not itself treated as cluster');
// torUnit absent or not cluster: no reroute.
H.eq(M.getCalculatorId({ design: 'rct', answers: {} }, 'facility'), 'twoProportions',
  'a non-cluster torUnit value does not reroute (torUnit must literally equal cluster)');
H.eq(M.getCalculatorId({ design: 'rct', answers: {} }), 'twoProportions',
  'no torUnit argument at all behaves exactly as before (backward compatible, no reroute)');

H.summary('samplemap');
