/**
 * SampleMapCore.js
 * Pure mapping from a Station 3 design recommendation to a Sample Size
 * Calculator design id, plus the methodological caveat the route needs.
 * No React, no DOM, no PraxisUtils: this file must stay loadable alone in
 * the node test sandbox. Resolving which design record is "the" design
 * (PraxisUtils.resolveSelectedDesign, js/utils.js) is SampleBridge.js's
 * job, not this module's; SampleBridge hands this module the already
 * resolved id (or record) plus the answers object, via the shapes
 * designIdOf accepts below. tor_constraints.unit_of_intervention is a
 * second, independent cluster signal (older imports, or a project whose
 * Station 3 answers were never saved); callers pass it explicitly as
 * torUnit so this module never has to reach for it itself.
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

  // Calculator ids whose formula treats every respondent as an independent
  // draw. Sizing a cluster-assigned intervention with any of these
  // understates the required sample because it ignores intra-cluster
  // correlation. its is deliberately excluded: that module sizes time
  // points, not respondents, so cluster assignment does not apply to it.
  var INDIVIDUAL_LEVEL_IDS = {
    twoProportions: true,
    twoMeans: true,
    singleProportion: true,
    did: true
  };

  // Where a cluster-assigned intervention reroutes to. singleProportion
  // (a one-arm prevalence/coverage estimate) reroutes to the calculator's
  // own multi-stage cluster-sample module, clusterSurvey, rather than
  // clusterRCT, which is a two-arm comparison module and would ask for an
  // intervention/control split a one-arm design does not have. clusterSurvey
  // is confirmed reachable through the calculator's own PRAXIS_INIT
  // handshake (praxis/tools/sample-size-calculator/index.html: DESIGNS
  // includes {id:'clusterSurvey', ...}, and the calculator's own mount-time
  // check is DESIGNS.some(function(d){ return d.id === init.design; })).
  var CLUSTER_ROUTE_FOR = {
    twoProportions: 'clusterRCT',
    twoMeans: 'clusterRCT',
    did: 'clusterRCT',
    singleProportion: 'clusterSurvey'
  };

  var RDD_KEYS = { rdd: true, regression_discontinuity: true };
  var PSM_KEYS = { psm: true, propensity_score: true };

  // Each sentence must stay true regardless of whether a cluster reroute is
  // also in effect, so the wording branches on that. The RDD figure
  // deliberately does not assert a precise multiplier (the exact figure is
  // not independently verifiable), only that it is understated and roughly
  // on that order.
  function designCaveatFor(id, cluster) {
    if (RDD_KEYS[id]) {
      return cluster
        ? 'A regression discontinuity design typically needs substantially more sample than a randomised comparison for the same power, commonly cited at roughly three times or more (Schochet 2009). Treat the figure below as a lower bound even after the cluster adjustment above.'
        : 'The embedded calculator sizes an individually randomised comparison. A regression discontinuity design typically needs substantially more sample for the same power, commonly cited at roughly three times or more (Schochet 2009). Treat the figure below as a lower bound.';
    }
    if (PSM_KEYS[id]) {
      return cluster
        ? 'A matched design needs further inflation for reduced overlap and matching variance, beyond the cluster adjustment above. Treat the figure below as a lower bound.'
        : 'The embedded calculator sizes a randomised comparison. A matched design needs inflation for reduced overlap and matching variance. Treat the figure below as a lower bound.';
    }
    return null;
  }

  // The wording names the field the target calculator module actually has:
  // clusterRCT takes an intra-cluster correlation, clusterSurvey takes a
  // design effect instead (it has no icc field). Naming the wrong field
  // would itself be an inaccuracy.
  function clusterRerouteCaveat(routedTo) {
    if (routedTo === 'clusterSurvey') {
      return 'The intervention assigns at cluster level, so the cluster survey calculator is shown. Enter the design effect and cluster size from your context.';
    }
    return 'The intervention assigns at cluster level, so the cluster calculator is shown. Enter the intra-cluster correlation and cluster size from your context.';
  }

  // designRec is whatever SampleBridge.js hands this module. Two shapes are
  // handled defensively, both accepting the same three id keys SampleBridge
  // itself extracts from a ranked_designs record (id, design_id, designId):
  //   1. a normalised wrapper: { design: <id string or record>, answers: {...} }
  //   2. a record passed directly, carrying its own id (no .design wrapper)
  // Anything else falls through to '', which DESIGN_MAP misses, so
  // getCalculatorId still resolves to DEFAULT_CALCULATOR_ID rather than throwing.
  function designIdOf(designRec) {
    if (!designRec) return '';
    var d = designRec.design;
    if (typeof d === 'string') return d;
    if (d && typeof d === 'object') return d.id || d.design_id || d.designId || '';
    return designRec.id || designRec.design_id || designRec.designId || '';
  }

  // The assignment-unit answer is the authoritative signal when present,
  // even if it disagrees with tor_constraints (Station 3's "unit" question
  // is deliberately re-askable and can be revised after Station 0; a real
  // migrated fixture carries tor_constraints.unit_of_intervention: 'cluster'
  // alongside answers.unit: 'system' for exactly this reason). torUnit is
  // consulted only as a fallback when answers.unit is missing entirely, so
  // a project whose Station 3 answers were never saved, or an older
  // imported .praxis file, is still caught rather than failing open.
  function isClusterUnit(designRec, torUnit) {
    var answersUnit = designRec && designRec.answers && designRec.answers.unit;
    if (answersUnit) return answersUnit === 'cluster';
    return torUnit === 'cluster';
  }

  function getCalculatorId(designRec, torUnit) {
    var id = designIdOf(designRec);
    var mapped = DESIGN_MAP[id] || DEFAULT_CALCULATOR_ID;
    // A cluster-level intervention must never be sized with an individual
    // formula, whatever design was chosen upstream.
    if (isClusterUnit(designRec, torUnit) && INDIVIDUAL_LEVEL_IDS[mapped]) {
      return CLUSTER_ROUTE_FOR[mapped];
    }
    return mapped;
  }

  function getCalculatorCaveat(designRec, torUnit) {
    var id = designIdOf(designRec);
    var mapped = DESIGN_MAP[id] || DEFAULT_CALCULATOR_ID;
    var cluster = isClusterUnit(designRec, torUnit);
    var parts = [];

    // What is on screen first: whether this route was rerouted to a
    // cluster module at all, and which one.
    if (cluster && INDIVIDUAL_LEVEL_IDS[mapped]) {
      parts.push(clusterRerouteCaveat(CLUSTER_ROUTE_FOR[mapped]));
    }
    // The additional warning: whether the design itself (RDD, PSM) still
    // understates the sample beyond whatever route was used.
    var designCaveat = designCaveatFor(id, cluster);
    if (designCaveat) parts.push(designCaveat);

    return parts.length ? parts.join(' ') : null;
  }

  window.PraxisSampleMap = { getCalculatorId: getCalculatorId, getCalculatorCaveat: getCalculatorCaveat };
})();
