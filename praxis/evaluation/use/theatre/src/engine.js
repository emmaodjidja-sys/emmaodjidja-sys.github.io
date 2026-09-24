/* =====================================================================
   Evaluation departures · the theatre
   A departures-board reading of eval_use_abm_v3.

   The gate-5 credibility maths below is a deliberate, line-for-line mirror
   of the row player at ../index.html, which is itself a mirror of the
   Python model. If one changes, all three must. tests/gate5.test.js pins
   the two browser copies to each other.
   ===================================================================== */

const RHO = DATA.rho, VBONUS = DATA.validation_bonus, CAP = DATA.cap, H = DATA.horizon;

/* cred = team + VBONUS*posture ; involvement = .5*eng + .5*posture
   penalty = min(lam*involvement*(1-rho*guard), CAP) ; eff = clip(cred*(1-pen)) */
function effCredAt(e, posture, lam, guard){
  const inv = .5 * e.eng + .5 * posture;
  const pen = Math.min(lam * inv * (1 - (guard ? RHO : 0)), CAP);
  return Math.max(0, Math.min(1, (e.team + VBONUS * posture) * (1 - pen)));
}
function penaltyAt(inv, lam, guard){
  return Math.min(lam * inv * (1 - (guard ? RHO : 0)), CAP);
}
function outcomeAt(e, posture, lam, guard){
  if(e.resolve == null) return 'pending';
  if(e.pre) return e.pre;
  return e.ucred < effCredAt(e, posture, lam, guard) ? 'used' : 'credibility_fail';
}
function usedCount(key, lam, guard){
  const sc = DATA.scenarios[key];
  return sc.evals.filter(e => outcomeAt(e, sc.posture, lam, guard) === 'used').length;
}

/* ---------- vocabulary ---------- */
const COL = {
  used:'#2EC4B6',
  timing_miss:'#F59E0B',
  attention_lost:'#EA8C3E',
  relevance_miss:'#D2624A',
  credibility_fail:'#A8395B',
  relationship_severed:'#6B4763',
  pending:'#3A4A63'
};
const LABEL = {
  used:'Informed a decision',
  timing_miss:'Missed the window',
  attention_lost:'Lost to other priorities',
  relevance_miss:'Wrong questions',
  credibility_fail:'Not credible enough',
  relationship_severed:'Contact had left'
};
const ORDER = ['used','timing_miss','attention_lost','relevance_miss','credibility_fail','relationship_severed'];

const INK2 = '#A8BAD0', INK3 = '#6C819B';
const RULE_SOFT = 'rgba(148,178,214,.085)';
const TEAL = '#2EC4B6', TEAL_HI = '#5EEAD4', FIELD2 = '#0E1729';
const MONO = '"JetBrains Mono",ui-monospace,Menlo,monospace';
const SANS = '"DM Sans",system-ui,-apple-system,"Segoe UI",sans-serif';

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad2 = n => String(Math.max(0, Math.round(n))).padStart(2,'0');
const pad3 = n => String(Math.max(0, Math.round(n))).padStart(3,'0');
const clamp = (v,a,b) => v < a ? a : v > b ? b : v;
const lerp = (a,b,t) => a + (b-a)*t;
const ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2;

/* =====================================================================
   state + derived
   ===================================================================== */
const state = {
  scen:'baseline', w:0, wShown:0, lam:0, guard:false,
  tower:false, playing:false, act:0, camT:0
};
const BELIEF = {};

function rebuild(){
  Object.keys(DATA.scenarios).forEach(k => {
    const sc = DATA.scenarios[k];
    sc.evals.forEach(e => { e.outcome = outcomeAt(e, sc.posture, state.lam, state.guard); });
    /* commissioner belief: nudged up by each use, down by each miss, as it resolves */
    const bel = new Array(H); let b = 0.65, j = 0;
    const byRes = sc.evals.filter(e => e.resolve != null).slice().sort((a,c) => a.resolve - c.resolve);
    for(let w = 0; w < H; w++){
      while(j < byRes.length && byRes[j].resolve === w){
        b = clamp(b * (byRes[j].outcome === 'used' ? 1.03 : 0.9735), .05, .98); j++;
      }
      bel[w] = b;
    }
    BELIEF[k] = bel;
  });
}

/* stable per-evaluation identity and routing, computed once */
Object.keys(DATA.scenarios).forEach(k => {
  const evals = DATA.scenarios[k].evals;
  /* comet size varies subtly with duration (spec 3.3), so the population
     reads as individuals rather than identical dots. Normalised against
     this scenario's own duration range, not a shared constant, since
     baseline and redesign durations sit on very different scales; computed
     once here rather than per frame. */
  let durMin = Infinity, durMax = -Infinity;
  evals.forEach(e => { if(e.duration < durMin) durMin = e.duration; if(e.duration > durMax) durMax = e.duration; });
  const durSpan = Math.max(1, durMax - durMin);
  evals.forEach((e,i) => {
    e.id = 'E' + pad2(i+1);
    e.ix = i;
    e.lane = ((i * 37) % 9) - 4;         /* deterministic path separation */
    e.dock = 0;
    /* the week the gate shut on it while still airborne, as path progress */
    e.pHold = clamp((e.win_close - e.commission) / Math.max(1, e.duration), .08, .94);
    /* +-12% around the field's base comet size */
    e.szK = 0.88 + ((e.duration - durMin) / durSpan) * 0.24;
  });
  /* dock slots: used evaluations stack at their gate in resolve order */
  const per = {};
  DATA.scenarios[k].evals.slice().sort((a,b)=>(a.resolve??1e9)-(b.resolve??1e9)).forEach(e=>{
    const g = e.user >= 1 ? e.user : 0;
    e.dock = (per[g] = (per[g] || 0) + 1) - 1;
  });
});
rebuild();

/* =====================================================================
   facts, computed from the data so the copy cannot drift from the model
   ===================================================================== */
const FACT = (() => {
  const f = {};
  for(const k of ['baseline','redesign']){
    const E = DATA.scenarios[k].evals;
    const late = E.filter(e => e.arrival > e.win_close);
    const lw = late.map(e => e.arrival - e.win_close).sort((a,b)=>a-b);
    const dur = E.map(e => e.duration).sort((a,b)=>a-b);
    /* weeks on which at least one evaluation is in a holding pattern */
    let circWeeks = 0;
    for(let w = 0; w < H; w++){
      if(E.some(e => w >= e.commission && w < e.arrival && w > e.win_close)){ circWeeks++; }
    }
    f[k] = {
      n: E.length,
      named: E.filter(e => e.user >= 1).length,
      ghost: E.filter(e => e.user < 0).length,
      late: late.length,
      /* the run total splits: some of the late arrivals land after the trace ends */
      lateByEnd: late.filter(e => e.arrival <= H - 1).length,
      lateAfterEnd: late.filter(e => e.arrival > H - 1).length,
      circWeeks,
      lateMed: lw.length ? lw[Math.floor(lw.length/2)] : 0,
      durMed: dur[Math.floor(dur.length/2)],
      used0: usedCount(k, 0, false),
      used6: usedCount(k, .6, false),
      used6g: usedCount(k, .6, true),
      posture: DATA.scenarios[k].posture,
      meanEng: E.reduce((s,e)=>s+e.eng,0)/E.length
    };
    f[k].pen6 = penaltyAt(.5*f[k].meanEng + .5*f[k].posture, .6, false);
  }
  /* the exemplar: a named-user evaluation that misses its window inside the
     horizon, chosen as the latest arrival so the callout is the clearest case */
  const cands = DATA.scenarios.baseline.evals
    .filter(e => e.user >= 1 && e.pre === 'timing_miss' && e.arrival < H);
  cands.sort((a,b) => (b.arrival - b.win_close) - (a.arrival - a.win_close));
  f.ex = cands[0] || null;
  f.reasonMix = (() => {
    const m = {};
    DATA.scenarios.baseline.evals.forEach(e => {
      const o = e.outcome; if(o !== 'pending') m[o] = (m[o]||0)+1;
    });
    return m;
  })();
  return f;
})();

/* =====================================================================
   layout geometry. Filled by stage.layout(), read by the kinematics.
   ===================================================================== */
const L = {};

function gateBox(u){
  const y = L.gTop + (u - 1) * L.gh;
  return { x: L.gateX, y, w: L.gateW, h: L.gateH, cy: y + L.gateH / 2 };
}
function targetOf(e){
  if(e.user >= 1){ const g = gateBox(e.user); return { x: g.x, y: g.cy, gate: true, u: e.user }; }
  const n = Math.max(1, FACT[state.scen].ghost);
  const row = (e.ix % 7) - 3;
  return { x: L.hazeX, y: L.hazeY + L.hazeH * .5 + row * Math.min(9, L.hazeH / 9), gate: false, u: 0 };
}

/* cubic bezier from the unit to a target, separated by the evaluation's lane */
function pathOf(e){
  const s = L.src, t = targetOf(e);
  const dx = t.x - s.x;
  const lane = e.lane * Math.min(13, L.fh * .028);
  return {
    p0: s,
    p1: { x: s.x + dx * .42, y: s.y + lane },
    p2: { x: t.x - dx * .40, y: t.y - lane * .45 },
    p3: { x: t.x, y: t.y },
    t
  };
}
function bez(P, u){
  const v = 1 - u, a = v*v*v, b = 3*v*v*u, c = 3*v*u*u, d = u*u*u;
  return { x: a*P.p0.x + b*P.p1.x + c*P.p2.x + d*P.p3.x,
           y: a*P.p0.y + b*P.p1.y + c*P.p2.y + d*P.p3.y };
}

/* =====================================================================
   flight state
   ===================================================================== */
function flight(e, w){
  if(w < e.commission) return { st:'stand' };
  if(w >= e.arrival){
    if(e.resolve != null && w >= e.resolve) return { st:'resolved', o:e.outcome };
    return { st:'apron', late: e.arrival > e.win_close };
  }
  const p = clamp((w - e.commission) / Math.max(1, e.duration), 0, 1);
  if(w > e.win_close) return { st:'hold', p:e.pHold };
  return { st:'air', p };
}

function census(w){
  const E = DATA.scenarios[state.scen].evals;
  const c = { air:0, hold:0, intime:0, late:0, used:0 };
  for(const e of E){
    const f = flight(e, w);
    if(f.st === 'air') c.air++;
    else if(f.st === 'hold') c.hold++;
    if(w >= e.arrival){ if(e.arrival > e.win_close) c.late++; else c.intime++; }
    if(f.st === 'resolved' && f.o === 'used') c.used++;
  }
  return c;
}
