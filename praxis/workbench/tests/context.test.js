'use strict';
// Smoke tests for the state machine: getInitialState and reducer run in node.
var H = require('./helpers');
var W = H.loadWorkbench();
var C = W.PraxisContext;
var S = W.PraxisSchema;

var s0 = C.getInitialState();
H.eq(s0.ui.projectLoaded, false, 'fresh state has no project loaded');
H.eq(s0.ui.activeStation, 0, 'fresh state opens on station 0');

var s1 = C.reducer(s0, { type: C.ACTION_TYPES.SET_ACTIVE_STATION, station: 3 });
H.eq(s1.ui.activeStation, 3, 'SET_ACTIVE_STATION updates activeStation');
H.assert(s1.context === s0.context, 'SET_ACTIVE_STATION does not touch context');

// NEXT MAINTAINER: SET_ACTIVE_STATION does not clamp its input (unlike
// SET_COMMISSIONER_STATION, which clamps to [0, MAX_CSTATION] in the reducer
// below). This asserts the actual current behavior, not the bounded behavior
// a caller might expect; every real dispatch site passes a literal 0-9, so it
// has not mattered in practice, but it is not enforced here.
var s2 = C.reducer(s0, { type: C.ACTION_TYPES.SET_ACTIVE_STATION, station: 99 });
H.eq(s2.ui.activeStation, 99, 'SET_ACTIVE_STATION is not clamped to MAX_STATION (documents current behavior)');

var s3 = C.reducer(s0, { type: C.ACTION_TYPES.SET_COMMISSIONER_STATION, station: 99 });
H.eq(s3.ui.commissionerStation, S.MAX_CSTATION, 'SET_COMMISSIONER_STATION clamps above at MAX_CSTATION');

var s4 = C.reducer(s0, { type: C.ACTION_TYPES.SET_COMMISSIONER_STATION, station: -5 });
H.eq(s4.ui.commissionerStation, 0, 'SET_COMMISSIONER_STATION clamps below at 0');

H.summary('context.test');
