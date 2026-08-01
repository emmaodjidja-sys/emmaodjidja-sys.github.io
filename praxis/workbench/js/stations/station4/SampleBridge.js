/**
 * SampleBridge.js
 * Bridges Station 3 Design Advisor output to the Sample Size Calculator.
 * Maps design IDs and manages postMessage communication with the calculator iframe.
 */
(function () {
  'use strict';

  var h = React.createElement;

  /**
   * Takes the design_recommendation object from Station 3 and returns
   * the corresponding Sample Calculator design ID.
   *
   * The design-id -> calculator-id map and the cluster-routing rule live in
   * SampleMapCore.js (window.PraxisSampleMap), a dependency-free module that
   * also drives the node test suite in isolation. This function's job is
   * only to resolve WHICH design record is "the" design (deferring to
   * PraxisUtils.resolveSelectedDesign so the calculator sizes for what the
   * evaluator selected, not just whatever ranked first) and to hand
   * PraxisSampleMap the id plus the answers object it needs to detect a
   * cluster-level assignment.
   *
   * Every exit routes through PraxisSampleMap.getCalculatorId, including
   * when no design_recommendation or no resolvable design exists, so the
   * cluster rule (and its tor_constraints fallback, torUnit) is the single
   * place a calculator id is decided. Returning a bare default from here
   * directly would let a falsy design id with a cluster-assigned answer
   * bypass the cluster rule entirely.
   *
   * @param {Object} designRec - state.context.design_recommendation
   * @param {string} [torUnit] - tor_constraints.unit_of_intervention, the
   *   fallback cluster signal PraxisSampleMap consults when answers.unit
   *   is missing
   * @returns {string} Calculator design ID
   */
  function designToCalculatorId(designRec, torUnit) {
    if (!designRec) return PraxisSampleMap.getCalculatorId({ design: null, answers: null }, torUnit);

    // The evaluator's selection wins over the raw top rank
    // (PraxisUtils.resolveSelectedDesign, js/utils.js), so the calculator
    // sizes for the design actually chosen, not just whatever scored
    // first. Only fall through to the older ranked/designs/selected
    // shapes when the modern selected_design/ranked_designs pair has
    // nothing to offer.
    var topDesign = PraxisUtils.resolveSelectedDesign(designRec);

    if (!topDesign) {
      if (designRec.ranked && Array.isArray(designRec.ranked) && designRec.ranked.length > 0) {
        topDesign = designRec.ranked[0];
      } else if (designRec.designs && Array.isArray(designRec.designs) && designRec.designs.length > 0) {
        // Sort by score descending, pick first
        var sorted = designRec.designs.slice().sort(function (a, b) {
          return (b.score || 0) - (a.score || 0);
        });
        topDesign = sorted[0];
      } else if (designRec.selected) {
        topDesign = designRec.selected;
      }
    }

    var designId = topDesign ? (topDesign.id || topDesign.design_id || topDesign.designId || '') : null;
    return PraxisSampleMap.getCalculatorId({ design: designId, answers: designRec.answers }, torUnit);
  }

  /**
   * React hook that manages postMessage communication between the workbench
   * and the Sample Size Calculator iframe.
   *
   * @param {React.RefObject} iframeRef - ref to the calculator iframe element
   * @param {string} designId - raw design ID from Station 3
   * @param {Function} onExport - callback when calculator exports sample parameters
   * @param {Object} [answers] - design_recommendation.answers, so a cluster-level
   *   assignment (answers.unit === 'cluster') still reroutes the calculator the
   *   embedded iframe actually loads, not only the caveat text shown beside it
   * @param {string} [torUnit] - tor_constraints.unit_of_intervention, the
   *   fallback cluster signal used when answers.unit is missing
   */
  function useSampleBridge(iframeRef, designId, onExport, answers, torUnit) {
    var calculatorDesignId = designToCalculatorId(
      designId ? { selected: { id: designId }, answers: answers } : null,
      torUnit
    );

    var readyState = React.useState(false);
    var ready = readyState[0];
    var setReady = readyState[1];

    React.useEffect(function () {
      function handleMessage(event) {
        if (event.origin !== window.location.origin) return;
        if (!event.data || typeof event.data !== 'object') return;

        var type = event.data.type;

        if (type === 'SAMPLE_READY') {
          setReady(true);
          // Calculator is ready, send initial configuration
          var iframe = iframeRef.current;
          if (iframe && iframe.contentWindow) {
            iframe.contentWindow.postMessage({
              type: 'PRAXIS_INIT',
              payload: { design: calculatorDesignId }
            }, window.location.origin);
          }
        }

        if (type === 'SAMPLE_EXPORT') {
          if (typeof onExport === 'function') {
            onExport(event.data.payload || event.data);
          }
        }
      }

      window.addEventListener('message', handleMessage);
      return function () {
        window.removeEventListener('message', handleMessage);
      };
    }, [iframeRef, calculatorDesignId, onExport]);

    // The calculator iframe unmounts when its overlay closes; callers reset the
    // ready flag before re-mounting so the loading state reflects reality.
    var resetReady = React.useCallback(function () { setReady(false); }, []);

    return { calculatorDesignId: calculatorDesignId, ready: ready, resetReady: resetReady };
  }

  // ── Public API ──
  window.designToCalculatorId = designToCalculatorId;
  window.useSampleBridge = useSampleBridge;
})();
