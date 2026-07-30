/* Golden test: Task 6 - the Evaluation Design Advisor must rank designs on the
   raw, unclamped score, not the display-clamped one.

   The defect: scoreDesigns used to clamp every design's score to 0-100 BEFORE
   ranking (Math.max(0, Math.min(100, score))). In a cluster-level impact
   scenario, clusterRCT, steppedWedge, and rct all exceed 100 on the raw
   arithmetic and all clamped to exactly 100, so the sort resolved the
   three-way tie on declaration order (rct is declared first in DESIGNS) and
   the tool recommended an individually randomised RCT for an intervention
   that is assigned at cluster level: a materially wrong methodological
   recommendation on a live public tool.

   scoring.js (extracted verbatim from the advisor's inline script, apart from
   this one fix - see praxis/tools/evaluation-design-advisor/scoring.js) now
   ranks on the raw .score and keeps a separate, clamped .display only for
   rendering. The golden numbers below were derived by hand from the actual
   rule lines and cross-checked by running this exact scenario against the
   engine both before and after the clamp fix; see task-6-report.md for the
   full arithmetic and the pre-fix/post-fix ranking comparison. */
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var H = require('./helpers');

var SCORING = path.join(__dirname, '..', '..', 'tools', 'evaluation-design-advisor', 'scoring.js');
var src = fs.readFileSync(SCORING, 'utf8');

// Minimal window-stubbed sandbox, same approach as helpers.loadWorkbench, but
// standalone: scoring.js is not a workbench file (it lives under
// praxis/tools/), and needs no globals beyond a window to attach itself to.
var sandbox = {};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(src, sandbox, { filename: 'scoring.js' });

H.assert(!!sandbox.window.AdvisorScoring, 'scoring.js exposes window.AdvisorScoring');
var Scoring = sandbox.window.AdvisorScoring;
H.assert(typeof Scoring.scoreDesigns === 'function', 'AdvisorScoring.scoreDesigns is callable');
H.assert(!!Scoring.DESIGNS, 'AdvisorScoring.DESIGNS is exposed');

// Cluster-level impact scenario. Base 50, impact +25, attribution +20,
// randomisable +15, scaling +12, unit cluster: cRCT +15, rct -15, SW +10.
// Pre-fix all three clamped to 100 and rct won on declaration order.
var answers = {
  purpose: 'impact', causal: 'attribution', comparison: 'randomisable',
  maturity: 'scaling', unit: 'cluster'
};
var ranked = Scoring.scoreDesigns(answers);
H.eq(ranked[0].id, 'clusterRCT', 'cluster intervention ranks Cluster RCT first');
H.eq(ranked[1].id, 'steppedWedge', 'Stepped-Wedge ranks second (raw 132, not tied with either neighbour)');
H.eq(ranked[2].id, 'rct', 'individual RCT ranks third, not first (the exact defect this test exists to catch)');

var byId = {};
ranked.forEach(function(r) { byId[r.id] = r; });
H.eq(byId.clusterRCT.score, 137, 'Cluster RCT raw score');
H.eq(byId.steppedWedge.score, 132, 'Stepped-Wedge raw score');
H.eq(byId.rct.score, 107, 'individual RCT raw score');
H.eq(byId.clusterRCT.display, 100, 'display is clamped for the bar');

H.summary('advisor');
