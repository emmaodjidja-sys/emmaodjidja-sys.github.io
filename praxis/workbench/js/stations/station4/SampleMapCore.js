/**
 * SampleMapCore.js
 * Pure mapping from a Station 3 design recommendation to a Sample Size
 * Calculator design id, plus the methodological caveat the route needs.
 * No React, no DOM, no PraxisUtils: this file must stay loadable alone in
 * the node test sandbox. Resolving which design record is "the" design
 * (PraxisUtils.resolveSelectedDesign, js/utils.js) is SampleBridge.js's
 * job, not this module's; SampleBridge hands this module the already
 * resolved id (or record) plus the answers object, via the shapes
 * designIdOf accepts below.
 */
(function () {
  'use strict';

  // ── Design ID mapping: Design Advisor -> Sample Calculator ──
  // Copied verbatim from SampleBridge.js. There is exactly one definition of
  // this map in the codebase; SampleBridge.js delegates here rather than
  // keeping its own copy.
  var DESIGN_MAP = {
    rct:                      'twoProportions',
    cluster_rct:              'clusterRCT',
    clusterRCT:               'clusterRCT',
    stepped_wedge:            'steppedWedge',
    steppedWedge:             'steppedWedge',
    did:                      'did',
    diff_in_diff:             'did',
    its:                      'its',
    interrupted_time_series:  'its',
    psm:                      'twoProportions',
    propensity_score:         'twoProportions',
    rdd:                      'twoProportions',
    regression_discontinuity: 'twoProportions',
    pre_post:                 'singleProportion',
    prePost:                  'singleProportion',
    case_study:               'singleProportion',
    caseStudy:                'singleProportion'
  };

  var DEFAULT_CALCULATOR_ID = 'twoProportions';

  // Designs whose individual-level formula understates the required sample.
  // The calculator has no dedicated module for them, so the honest posture
  // is: route to the nearest module and say out loud what the figure is not.
  var RDD_CAVEAT = 'The embedded calculator sizes an individually randomised comparison. A regression discontinuity design typically needs 2.5 to 3 times this sample for the same power (Schochet 2009). Treat the figure below as a lower bound.';
  var PSM_CAVEAT = 'The embedded calculator sizes a randomised comparison. A matched design needs inflation for reduced overlap and matching variance. Treat the figure below as a lower bound.';
  var CAVEATS = {
    rdd: RDD_CAVEAT,
    regression_discontinuity: RDD_CAVEAT,
    psm: PSM_CAVEAT,
    propensity_score: PSM_CAVEAT
  };

  // designRec is whatever SampleBridge.js hands this module. Two shapes are
  // handled defensively:
  //   1. a normalised wrapper: { design: <id string or record with .id>, answers: {...} }
  //   2. a record passed directly, carrying its own .id (no .design wrapper)
  // Anything else falls through to '', which DESIGN_MAP misses, so
  // getCalculatorId still resolves to DEFAULT_CALCULATOR_ID rather than throwing.
  function designIdOf(designRec) {
    if (!designRec) return '';
    var d = designRec.design;
    if (typeof d === 'string') return d;
    if (d && typeof d === 'object') return d.id || '';
    if (designRec.id) return designRec.id;
    return '';
  }

  function getCalculatorId(designRec) {
    var id = designIdOf(designRec);
    var mapped = DESIGN_MAP[id] || DEFAULT_CALCULATOR_ID;
    // A cluster-level intervention must never be sized with an individual
    // formula, whatever design was chosen upstream.
    var unit = designRec && designRec.answers && designRec.answers.unit;
    if (unit === 'cluster' && mapped === 'twoProportions') return 'clusterRCT';
    return mapped;
  }

  function getCalculatorCaveat(designRec) {
    var id = designIdOf(designRec);
    var unit = designRec && designRec.answers && designRec.answers.unit;
    if (unit === 'cluster' && (DESIGN_MAP[id] || DEFAULT_CALCULATOR_ID) === 'twoProportions' && !CAVEATS[id]) {
      return 'The intervention assigns at cluster level, so the cluster calculator is shown. Enter the intra-cluster correlation and cluster size from your context.';
    }
    return CAVEATS[id] || null;
  }

  window.PraxisSampleMap = { getCalculatorId: getCalculatorId, getCalculatorCaveat: getCalculatorCaveat };
})();
