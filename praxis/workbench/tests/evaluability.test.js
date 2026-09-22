/* One assessment, one number.

   The bug this file exists to prevent: Station 0's Phase 3 card recomputed the
   evaluability score from tor_constraints/project_meta on every render, while the
   SummaryBar directly above it, the station header chip, the context drawer,
   Station 8's report and the commissioner lens all rendered the PERSISTED
   context.evaluability.score. Reopening a saved project therefore showed the same
   assessment as two different numbers on one screen (the case that surfaced it read
   61 on the chip and 67 in the card).

   Underneath that sat a second defect: fc03a0e split Data into availability (15)
   plus a quality penalty and added Attribution Complexity (10), but left schema.js
   on the old 5-dimension scale where Data was worth 25. Both sets total 100, which
   is why six months of files were written on a scale the renderer no longer used
   without anyone ever seeing a wrong total.

   Part A tests the data layer against the real schema. Part B renders the REAL
   Station0 and Phase3Assessment through a hook shim, so a regression in either the
   rehydration or the card fails here loudly. */
'use strict';
var H = require('./helpers');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

function load(extraFiles, extraGlobals) {
  var sandbox = { console: console };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  Object.keys(extraGlobals || {}).forEach(function(k) { sandbox[k] = extraGlobals[k]; });
  vm.createContext(sandbox);
  ['js/utils.js', 'js/design-vocab.js', 'js/schema.js',
   'js/stations/station0/EvaluabilityScorer.js'].concat(extraFiles || []).forEach(function(f) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, { filename: f });
  });
  return sandbox;
}

var base = load();
var S = base.PraxisSchema;
var EV = base.EvaluabilityScorer;

function effective(d) { return d.adjusted_score != null ? d.adjusted_score : d.system_score; }
function total(ev) { return ev.dimensions.reduce(function(s, d) { return s + effective(d); }, 0); }

// ---- Part A1: the two dimension sets are the same set ------------------------
// This is the invariant whose violation caused the whole thing. schema.js loads
// before the scorer, so neither imports the other; this is what holds them together.
H.eq(S.EVALUABILITY_DIMENSIONS.length, EV.DIMENSION_META.length, 'schema and scorer agree on dimension count');
S.EVALUABILITY_DIMENSIONS.forEach(function(d, i) {
  var m = EV.DIMENSION_META[i];
  H.eq(d.id, m.id, 'dimension ' + i + ' id matches the scorer');
  H.eq(d.label, m.label, 'dimension ' + d.id + ' label matches the scorer');
  H.eq(d.max, m.max, 'dimension ' + d.id + ' max matches the scorer');
});
H.eq(S.EVALUABILITY_DIMENSIONS.reduce(function(s, d) { return s + d.max; }, 0), 100, 'dimension maxima total 100');
H.eq(S.createEmptyContext().evaluability.dimensions.length, 6, 'the empty context carries all six dimensions');

// ---- Part A2: a legacy 5-dimension file --------------------------------------
// Shaped exactly like the ICT-DF file that surfaced this: hand-authored dimension
// scores on the retired 25-point Data scale, a stored total the current rubric does
// not reproduce, and blockers recorded under the old thresholds.
function legacyContext() {
  return {
    schema: 'praxis-workbench',
    version: '1.9.0',
    project_meta: {
      programme_name: 'Evaluation of the ITU ICT Development Fund',
      operating_context: 'stable', timeline: 'medium', programme_maturity: 'mature',
      country: 'Global', sectors: ['Governance'], budget: 'high'
    },
    tor_constraints: {
      evaluation_purpose: ['outcome', 'process', 'learning'],
      causal_inference_level: 'contribution', comparison_feasibility: 'none',
      data_available: 'routine_only', unit_of_intervention: 'system',
      programme_complexity: 'complicated'
    },
    evaluability: {
      score: 61,
      dimensions: [
        { id: 'data', label: 'Data Availability', max: 25, system_score: 14, adjusted_score: null, justification: 'Heterogeneous results frameworks; no baselines.' },
        { id: 'toc', label: 'ToC Clarity', max: 20, system_score: 10, adjusted_score: null, justification: 'The Fund has no explicit theory of change.' },
        { id: 'timeline', label: 'Timeline Adequacy', max: 20, system_score: 16, adjusted_score: null, justification: 'A full one-year assignment.' },
        { id: 'context', label: 'Operating Context', max: 15, system_score: 13, adjusted_score: null, justification: 'Records centralised at HQ Geneva.' },
        { id: 'comparison', label: 'Comparison Feasibility', max: 20, system_score: 8, adjusted_score: null, justification: 'No counterfactual; before/after only.' }
      ],
      blockers: [
        { dimension: 'comparison', label: 'Comparison Feasibility', score: 8, max: 20 },
        { dimension: 'toc', label: 'ToC Clarity', score: 10, max: 20 }
      ],
      recommendations: ['Reconstruct a fund-level theory of change at inception.'],
      completed_at: '2026-07-16T09:00:00.000Z'
    }
  };
}

// The precondition: on the OLD scale the stored total and the live rubric disagree,
// which is the divergence the two surfaces were each rendering one half of.
H.eq(legacyContext().evaluability.score, 61, 'the legacy file stores 61');
H.eq(EV.score(legacyContext().tor_constraints, legacyContext().project_meta).score, 67,
     'the live rubric produces 67 from the same inputs');

var m = S.migrate(legacyContext());
var ev = m.evaluability;

H.eq(ev.dimensions.length, 6, 'legacy block is remapped onto six dimensions');
H.eq(ev.dimensions.map(function(d) { return d.id; }).join(','),
     'data,toc,timeline,context,comparison,complexity', 'dimensions come back in schema order');
H.eq(ev.dimensions[0].max, 15, 'Data is remapped onto the 15-point scale');
H.eq(ev.dimensions[0].label, 'Data Availability & Quality', 'Data picks up its current label');

// The one invariant every surface depends on.
H.eq(ev.score, total(ev), 'evaluability.score equals the sum of its own dimensions');

// Judgment survives: what the evaluator held each dimension to be is carried across
// as an explicit override wherever the rubric now disagrees, with its reasoning.
H.eq(ev.dimensions[1].system_score, 20, 'ToC keeps the rubric score as the system column');
H.eq(ev.dimensions[1].adjusted_score, 10, 'ToC keeps the evaluator judgment as an override');
H.eq(ev.dimensions[1].justification, 'The Fund has no explicit theory of change.', 'the justification survives');
H.eq(ev.dimensions[0].adjusted_score, 8, 'Data 14/25 rescales proportionally to 8/15');
H.eq(ev.dimensions[5].adjusted_score, null, 'the new dimension carries no invented override');
H.eq(ev.dimensions[5].system_score, 7, 'the new dimension takes the rubric score');

// Blockers are the evaluator's flags and Station 8 prints them as Key Constraints.
// Neither clears the scorer's own sub-40% rule, so a recompute would delete both.
H.eq(ev.blockers.map(function(b) { return b.dimension; }).sort().join(','), 'comparison,toc',
     'recorded blockers survive the remap');
H.eq(ev.blockers.filter(function(b) { return b.dimension === 'toc'; })[0].score, 10,
     'a blocker carries its current score');

// Idempotent, because it runs on every load.
H.eq(JSON.stringify(S.migrate(JSON.parse(JSON.stringify(m))).evaluability), JSON.stringify(ev),
     'normalising an already-normal block changes nothing');

// ---- Part A3: what it must NOT touch -----------------------------------------
var untouched = legacyContext();
untouched.evaluability.score = null;
untouched.evaluability.dimensions.forEach(function(d) { d.system_score = null; d.adjusted_score = null; });
H.eq(S.migrate(untouched).evaluability.score, null, 'an unscored assessment is left alone, not zeroed');

var outNewer = S.migrate({ schema: 'praxis-workbench', version: '9.9.9', evaluability: legacyContext().evaluability });
H.eq(outNewer.evaluability.dimensions.length, 5, 'a newer file shape is not guessed at');
H.eq(outNewer.evaluability.score, 61, 'a newer file keeps its own total');

// ---- Part A4: the shipped demos ----------------------------------------------
var demoBox = load(['js/demo-data.js', 'js/demo-data-gf.js', 'js/demo-data-zd.js']);
['PRAXIS_DEMO', 'PRAXIS_DEMO_GF', 'PRAXIS_DEMO_ZD'].forEach(function(name) {
  var d = demoBox.PraxisSchema.migrate(JSON.parse(JSON.stringify(demoBox[name])));
  H.eq(d.evaluability.dimensions.length, 6, name + ' migrates onto six dimensions');
  H.eq(d.evaluability.score, total(d.evaluability), name + ' score equals its own dimension sum');
});

// ---- Part B: the real Station0 and Phase3Assessment --------------------------
// A two-hook shim, as in firstreview.privacy.test.js. Station0 is a pure function of
// props, so replaying it against a persisted hook array is a faithful render.
function renderStation0(context, mutateHooks) {
  var hookState = [];
  var hookIdx = 0;
  function useState(init) {
    var i = hookIdx++;
    if (!(i in hookState)) hookState[i] = (typeof init === 'function') ? init() : init;
    return [hookState[i], function(v) {
      hookState[i] = (typeof v === 'function') ? v(hookState[i]) : v;
    }];
  }
  function createElement(type, props) {
    return { type: type, props: props || {}, children: Array.prototype.slice.call(arguments, 2) };
  }
  var captured = null;
  var dispatched = [];
  var box = load(['js/stations/station0/Phase3Assessment.js', 'js/stations/station0/Station0.js'], {
    React: { createElement: createElement, useState: useState },
    PraxisContext: { ACTION_TYPES: { SAVE_STATION: 'SAVE_STATION', SET_ACTIVE_STATION: 'SET_ACTIVE_STATION', SET_SENSITIVITY: 'SET_SENSITIVITY' } },
    PraxisIcons: { check: function() { return null; }, chevronDown: function() { return null; }, chevronRight: function() { return null; } },
    SectionCard: function SectionCard() { return null; },
    Phase1Programme: function Phase1Programme() { return null; },
    Phase2ToR: function Phase2ToR() { return null; },
    PhaseReview: function PhaseReview() { return null; },
    StationNav: undefined
  });
  // Capture what Station0 hands the card, then render the real card from it.
  var realPhase3 = box.Phase3Assessment;
  box.Phase3Assessment = function(props) { captured = props; return realPhase3(props); };
  function render() {
    hookIdx = 0;
    var tree = box.Station0({ state: { context: context }, dispatch: function(a) { dispatched.push(a); } });
    // The shim does not recurse into child components, so render the card itself.
    var card = null;
    (function walk(n) {
      if (!n || typeof n !== 'object' || card) return;
      if (Array.isArray(n)) return n.forEach(walk);
      if (n.type === box.Phase3Assessment) { card = n.type(n.props); return; }
      walk(n.children);
    })(tree);
    return card;
  }
  // hookState[0] is Station0's phase hook; start on Phase 3, the assessment screen.
  hookState[0] = 3;
  var card = render();
  if (mutateHooks) { mutateHooks(hookState); card = render(); }
  return { props: captured, card: card, dispatched: dispatched };
}

// Walk a shim element tree for the first node with a given className.
function findByClass(node, cls) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (var i = 0; i < node.length; i++) {
      var found = findByClass(node[i], cls);
      if (found) return found;
    }
    return null;
  }
  if (node.props && node.props.className === cls) return node;
  return findByClass(node.children, cls);
}

var saved = S.migrate(legacyContext());       // what the app holds after opening the file
var savedScore = saved.evaluability.score;

var r = renderStation0(saved);
H.assert(r.props !== null, 'Station0 renders the Phase 3 card');

// THE REGRESSION. Before the fix this read the live rubric total, not the saved one.
var composite = findByClass(r.card, 'wb-composite-score');
H.assert(composite !== null, 'the composite score card renders');
H.eq(composite.children[0], savedScore, 'the card shows the saved assessment, not a recompute');
H.assert(savedScore !== 67, 'and the saved assessment is not merely the rubric total by coincidence');

// The audit trail survives the reload, which seeding overrides to {} destroyed.
H.eq(Object.keys(r.props.overrides).length, 5, 'every persisted override is rehydrated');
H.eq(r.props.overrides.toc.adjustedScore, 10, 'an override keeps its score across a reload');
H.eq(r.props.overrides.toc.justification, 'The Fund has no explicit theory of change.',
     'an override keeps its justification');
H.eq(r.props.recomputedFrom, null, 'nothing was edited, so nothing is flagged as rescored');

// The system column still reports the rubric, so "original auto-score" stays true.
H.eq(r.props.scoringResult.score, 67, 'the system total remains the rubric total');
H.eq(r.props.scoringResult.recommendations[0], 'Reconstruct a fund-level theory of change at inception.',
     'the saved recommendations are kept, not replaced by generic rule output');

// Saving an untouched assessment must not move the number.
var saveBtn = null;
(function walk(n) {
  if (!n || typeof n !== 'object' || saveBtn) return;
  if (Array.isArray(n)) return n.forEach(walk);
  if (n.props && typeof n.props.onClick === 'function' &&
      String(n.props.className || '').indexOf('wb-btn-primary') !== -1) { saveBtn = n; return; }
  walk(n.children);
})(r.card);
H.assert(!!saveBtn, 'the Phase 3 save button renders');
if (saveBtn) {
  saveBtn.props.onClick();
  var payload = r.dispatched.filter(function(a) { return a.type === 'SAVE_STATION' && a.stationId === 0; })[0];
  H.assert(!!payload, 'saving dispatches a station 0 payload');
  H.eq(payload.payload.evaluability.score, savedScore, 'saving an untouched assessment writes back the same score');
  H.eq(payload.payload.evaluability.dimensions.length, 6, 'the saved payload keeps all six dimensions');
}

// Editing an input SHOULD rescore, and must say so rather than substitute silently.
var edited = renderStation0(S.migrate(legacyContext()), function(hookState) {
  // hookState[3] is the ToR draft and hookState[6] the dirty flag: exactly what
  // handleTorChange writes when the evaluator changes a ToR answer.
  hookState[3] = Object.assign({}, hookState[3], { comparison_feasibility: 'randomisable' });
  hookState[6] = true;
});
H.eq(edited.props.recomputedFrom, savedScore, 'an edited assessment reports the saved score it moved from');
H.assert(edited.props.scoringResult.score !== 67, 'an edited ToR actually changes the rubric total');

H.summary('evaluability');
