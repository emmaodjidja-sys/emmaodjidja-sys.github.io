/* SampleMapCore.js maps a Station 3 design recommendation to a Sample Size
   Calculator design id and the caveat that route needs. It is pure by
   contract (no React, no DOM, no PraxisUtils) so this test vm-loads it ALONE,
   proving nothing was smuggled in as a dependency, then feeds it the shapes
   SampleBridge.js hands it at runtime: { design: <id or record>, answers }.

   The guarantee this exists to enforce: a cluster-assigned intervention
   (answers.unit === 'cluster') is never sized with an individual-level
   formula (twoProportions), whatever design id got it there, and the
   Workbench says so out loud when a route understates the sample. */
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

// ── The brief's contract, verbatim ──────────────────────────────────────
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

// ── No path reaches an individual estimator from a cluster assignment ──────
// Every design id in the map that DESIGN_MAP would otherwise route to
// twoProportions must reroute once answers.unit is 'cluster'.
['rct', 'psm', 'propensity_score', 'rdd', 'regression_discontinuity'].forEach(function (id) {
  H.eq(M.getCalculatorId({ design: id, answers: { unit: 'cluster' } }), 'clusterRCT',
    'cluster-unit ' + id + ' never reaches the individual estimator');
});
// A design id the map has never heard of still reroutes on cluster unit
// rather than silently falling through to the individual default.
H.eq(M.getCalculatorId({ design: 'unknown_design_xyz', answers: { unit: 'cluster' } }), 'clusterRCT',
  'an unrecognised design id still reroutes on cluster unit instead of defaulting to twoProportions');

// ── Both aliased caveats carry identical text ───────────────────────────────
H.eq(M.getCalculatorCaveat({ design: 'regression_discontinuity', answers: {} }),
  M.getCalculatorCaveat({ design: 'rdd', answers: {} }),
  'regression_discontinuity carries the same caveat text as rdd');
H.eq(M.getCalculatorCaveat({ design: 'propensity_score', answers: {} }),
  M.getCalculatorCaveat({ design: 'psm', answers: {} }),
  'propensity_score carries the same caveat text as psm');

// A cluster reroute that has no dedicated understating-sample caveat (e.g. a
// plain RCT) still gets an honest, different caveat explaining the reroute,
// rather than silently showing no caveat at all.
var rerouteCaveat = M.getCalculatorCaveat({ design: 'rct', answers: { unit: 'cluster' } });
H.assert(rerouteCaveat !== null, 'a cluster reroute with no dedicated caveat still explains itself');
H.assert(rerouteCaveat.indexOf('cluster') >= 0, 'the reroute caveat names the cluster assignment');

// ── Defensive shape handling (the shapes SampleBridge.js may actually pass) ─
H.eq(M.getCalculatorId({ design: { id: 'rct' }, answers: { unit: 'cluster' } }), 'clusterRCT',
  'a design record (not a bare id string) in .design still reroutes on cluster unit');
H.eq(M.getCalculatorId({ id: 'cluster_rct', answers: {} }), 'clusterRCT',
  'a record passed directly, with no .design wrapper, still resolves by its own .id');
H.eq(M.getCalculatorId(null), 'twoProportions', 'a missing design record falls back to the default calculator');
H.eq(M.getCalculatorId({ design: 'unknown_design_xyz', answers: {} }), 'twoProportions',
  'an unrecognised design id with no cluster assignment falls back to the default calculator');

H.summary('samplemap');
