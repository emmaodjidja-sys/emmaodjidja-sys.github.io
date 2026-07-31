'use strict';
var H = require('./helpers');
var W = H.loadWorkbench();
var U = W.PraxisUtils;

H.eq(U.diffDaysLocal('2026-07-01', '2026-07-15'), 14, 'diffDaysLocal forward');
H.eq(U.diffDaysLocal('2026-07-15', '2026-07-01'), -14, 'diffDaysLocal backward');
H.eq(U.diffDaysLocal('2026-07-11', '2026-07-11'), 0, 'diffDaysLocal same day');
H.eq(U.diffDaysLocal('2026-03-28', '2026-03-30'), 2, 'diffDaysLocal across DST change');
H.eq(U.diffDaysLocal('', '2026-07-11'), null, 'diffDaysLocal empty a');
H.eq(U.diffDaysLocal('2026-07-11', 'nope'), null, 'diffDaysLocal bad b');
H.eq(U.diffDaysLocal('2026-07-01T09:00:00.000Z', '2026-07-03'), 2, 'diffDaysLocal accepts leading-date ISO timestamps');

// resolveSelectedDesign: the one shared "which design is it" resolver every
// station (score displays, sample sizing, analysis suggestions, report and
// deck generation, first-review fidelity) must go through, instead of each
// re-deriving its own priority between selected_design and ranked_designs[0].
var RANKED = [
  { id: 'realist', name: 'Realist Evaluation', score: 125, display: 100 },
  { id: 'contributionAnalysis', name: 'Contribution Analysis', score: 120, display: 100 },
  { id: 'processTracing', name: 'Process Tracing', score: 98, display: 98 }
];

var withSelection = U.resolveSelectedDesign({ selected_design: 'contributionAnalysis', ranked_designs: RANKED });
H.eq(withSelection && withSelection.id, 'contributionAnalysis',
  'selected_design present and found in ranked_designs wins over rank 1');
H.eq(withSelection && withSelection.score, 120,
  'the resolved record is the full ranked_designs entry (score included), not a bare id');

H.eq((U.resolveSelectedDesign({ ranked_designs: RANKED }) || {}).id, 'realist',
  'no selected_design at all falls back to ranked_designs[0]');
H.eq((U.resolveSelectedDesign({ selected_design: null, ranked_designs: RANKED }) || {}).id, 'realist',
  'selected_design explicitly null falls back to ranked_designs[0]');
H.eq((U.resolveSelectedDesign({ selected_design: 'notARealId', ranked_designs: RANKED }) || {}).id, 'realist',
  'selected_design naming a design absent from the ranking falls back to ranked_designs[0]');
H.eq((U.resolveSelectedDesign({ selected_design: { id: 'processTracing' }, ranked_designs: RANKED }) || {}).id, 'processTracing',
  'selected_design as an {id} object (a shape SampleBridge already defended against) still resolves by id');

H.eq(U.resolveSelectedDesign({ selected_design: 'contributionAnalysis', ranked_designs: [] }), null,
  'a selected_design that cannot be found and no ranked_designs to fall back to returns null');
H.eq(U.resolveSelectedDesign({}), null, 'no selected_design and no ranked_designs returns null');
H.eq(U.resolveSelectedDesign(null), null, 'a missing design_recommendation returns null, not a throw');

H.summary('utils.test');
