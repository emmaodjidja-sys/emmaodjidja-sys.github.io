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

const INK = '#E9F0F8', INK2 = '#A8BAD0', INK3 = '#6C819B';
const RULE = 'rgba(148,178,214,.17)', RULE_SOFT = 'rgba(148,178,214,.085)';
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
  DATA.scenarios[k].evals.forEach((e,i) => {
    e.id = 'E' + pad2(i+1);
    e.ix = i;
    e.lane = ((i * 37) % 9) - 4;         /* deterministic path separation */
    e.dock = 0;
    /* the week the gate shut on it while still airborne, as path progress */
    e.pHold = clamp((e.win_close - e.commission) / Math.max(1, e.duration), .08, .94);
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
   layout
   ===================================================================== */
const cv = document.getElementById('sky');
const ctx = cv.getContext('2d');
let W = 0, Hh = 0, DPR = 1;
const L = {};

function layout(){
  const r = cv.getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = Math.max(320, r.width); Hh = Math.max(360, r.height);
  cv.width = Math.round(W * DPR); cv.height = Math.round(Hh * DPR);

  const narrow = W < 780;
  const PAD = clamp(W * .024, 18, 34);
  const top = PAD + clamp(Hh * .14, 62, 108);
  /* on narrow the act copy owns the bottom half of the stage in its own panel,
     so the field stops well short of it rather than being drawn underneath */
  const bot = narrow ? Math.max(top + 200, Hh * .52)
                     : Hh - PAD - clamp(Hh * .115, 58, 88);
  const fh = Math.max(180, bot - top);

  L.PAD = PAD; L.top = top; L.bot = bot; L.fh = fh;
  L.narrow = narrow;

  L.gateW = narrow ? clamp(W * .30, 96, 132) : clamp(W * .165, 112, 212);
  L.gateX = W - PAD - L.gateW;
  const gTop = top, gSpan = fh * (L.narrow ? .76 : .715);
  L.gh = gSpan / 9;
  L.gTop = gTop;
  L.gateH = Math.max(13, L.gh - Math.min(6, L.gh * .18));

  L.hazeX = L.gateX;
  L.hazeW = L.gateW;
  L.hazeY = gTop + gSpan + fh * .045;
  L.hazeH = Math.max(46, bot - L.hazeY - fh * .02);

  L.unitW = narrow ? clamp(W * .36, 116, 150) : clamp(W * .175, 132, 226);
  L.unitH = clamp(fh * .225, 74, 116);
  L.unitX = PAD;
  L.unitY = top + fh * .085;
  L.src = { x: L.unitX + L.unitW, y: L.unitY + L.unitH * .52 };

  /* the run strip sits along the top, clear of the week readout on the left and
     the gate column on the right, so the act copy owns the bottom left corner */
  L.stripX = PAD + clamp(W * .135, 150, 210);
  L.stripW = L.gateX - 26 - L.stripX;
  L.stripY = PAD + clamp(Hh * .052, 34, 52);
  L.stripH = 7;
}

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

/* =====================================================================
   drawing helpers
   ===================================================================== */
function rr(x, y, w, h, r){
  ctx.beginPath();
  if(ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else {
    const k = Math.min(r, w/2, h/2);
    ctx.moveTo(x+k, y); ctx.arcTo(x+w, y, x+w, y+h, k); ctx.arcTo(x+w, y+h, x, y+h, k);
    ctx.arcTo(x, y+h, x, y, k); ctx.arcTo(x, y, x+w, y, k); ctx.closePath();
  }
}
function glow(x, y, r, colour, alpha){
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha; ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = prev;
}
function label(s, x, y, size, colour, align, weight, track){
  ctx.font = `${weight||500} ${size}px ${MONO}`;
  ctx.fillStyle = colour; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
  if(track){
    let cx = x;
    if(align === 'right'){ let tw = 0; for(const ch of s) tw += ctx.measureText(ch).width + track; cx = x - tw + track; }
    ctx.textAlign = 'left';
    for(const ch of s){ ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + track; }
  } else ctx.fillText(s, x, y);
}
function sans(s, x, y, size, colour, align, weight){
  ctx.font = `${weight||600} ${size}px ${SANS}`;
  ctx.fillStyle = colour; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}
function fit(px){ return Math.max(7, px); }
/* mono text with a dark halo, for labels that sit over the lambda shutter */
function haloLabel(s, x, y, size, colour, align, weight, track){
  ctx.save();
  /* keep the halo proportional: a fixed 2.4px stroke swamps 7px gate labels */
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.5, size * .30);
  ctx.strokeStyle = 'rgba(8,13,26,.82)';
  ctx.font = `${weight||500} ${size}px ${MONO}`;
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
  if(track){
    let cx = x;
    if(align === 'right'){ let tw = 0; for(const ch of s) tw += ctx.measureText(ch).width + track; cx = x - tw + track; }
    ctx.textAlign = 'left';
    for(const ch of s){ ctx.strokeText(ch, cx, y); cx += ctx.measureText(ch).width + track; }
  } else ctx.strokeText(s, x, y);
  ctx.restore();
  label(s, x, y, size, colour, align, weight, track);
}
/* the field fades out before it reaches the HUD, at any camera zoom */
function scrims(){
  const topH = L.top - 6, botH = Hh - L.bot + 18;
  if(topH > 0){
    const g = ctx.createLinearGradient(0, 0, 0, topH);
    g.addColorStop(0, '#0B1120'); g.addColorStop(.62, 'rgba(11,17,32,.92)');
    g.addColorStop(1, 'rgba(11,17,32,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, topH);
  }
  if(botH > 0){
    const g = ctx.createLinearGradient(0, Hh - botH, 0, Hh);
    g.addColorStop(0, 'rgba(11,17,32,0)'); g.addColorStop(.26, 'rgba(11,17,32,.86)');
    g.addColorStop(.52, 'rgba(11,17,32,.99)'); g.addColorStop(1, '#0B1120');
    ctx.fillStyle = g; ctx.fillRect(0, Hh - botH, W, botH);
  }
}

/* =====================================================================
   scene
   ===================================================================== */
let T = 0;

function background(){
  const g = ctx.createLinearGradient(0, 0, W * .35, Hh);
  g.addColorStop(0, '#0B1120'); g.addColorStop(1, '#0D1526');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, Hh);
  glow(L.gateX + L.gateW * .5, L.top + L.fh * .34, Math.max(L.fh * .8, 240), 'rgba(46,196,182,.055)', 1);
  glow(L.unitX + L.unitW * .5, L.src.y, Math.max(L.fh * .5, 170), 'rgba(46,196,182,.045)', 1);
}

function drawHaze(w){
  const E = DATA.scenarios[state.scen].evals;
  const n = E.filter(e => e.user < 0).length;
  const inHere = E.filter(e => e.user < 0 && w >= e.arrival).length;
  /* decisions that are live right now with nobody aimed at them. In the
     baseline run this is where almost all the open windows are. */
  const open = E.filter(e => e.user < 0 && w >= e.win_open && w <= e.win_close).length;
  ctx.save(); ctx.globalAlpha = n === 0 ? .3 : 1;

  if(n > 0){
    glow(L.hazeX + L.hazeW * .5, L.hazeY + L.hazeH * .5, L.hazeH * .95, 'rgba(107,71,99,.30)', 1);
    if(open > 0){
      const pulse = reduce ? .9 : .72 + .28 * Math.sin(T * 1.9);
      glow(L.hazeX + L.hazeW * .5, L.hazeY + L.hazeH * .5, L.hazeH * 1.25, 'rgba(46,196,182,.22)', pulse);
    }
  }
  ctx.setLineDash([5, 4]); ctx.lineWidth = open > 0 ? 1.5 : 1.1;
  ctx.strokeStyle = open > 0 ? 'rgba(46,196,182,.75)' : (n > 0 ? 'rgba(168,140,170,.48)' : RULE_SOFT);
  rr(L.hazeX, L.hazeY, L.hazeW, L.hazeH, 9); ctx.stroke();
  ctx.setLineDash([]);

  const s = fit(Math.min(9, L.gateW * .072));
  label('UNASSIGNED AIRSPACE', L.hazeX + 9, L.hazeY + s + 9, s,
        n > 0 ? '#C4A8C0' : INK3, 'left', 600, .6);
  if(n === 0){
    label('empty', L.hazeX + L.hazeW - 10, L.hazeY + L.hazeH - 11, fit(9), INK3, 'right', 500, .5);
    label('every evaluation has a user', L.hazeX + 9, L.hazeY + s * 2.4 + 10,
          fit(s - .8), INK3, 'left', 500);
    ctx.restore(); return;
  }

  label(open > 0 ? open + ' window' + (open === 1 ? '' : 's') + ' open, nobody attached'
                 : 'no named user',
        L.hazeX + 9, L.hazeY + s * 2.4 + 10, fit(s - .8),
        open > 0 ? '#7FD9CE' : INK3, 'left', open > 0 ? 600 : 500);

  const cap = fit(7.5);
  ctx.font = `600 ${fit(Math.min(26, L.hazeH * .38))}px ${MONO}`;
  ctx.fillStyle = '#C4A8C0'; ctx.textAlign = 'right';
  ctx.fillText(String(inHere), L.hazeX + L.hazeW - 10, L.hazeY + L.hazeH - cap - 12);
  label('of ' + n + ' arrived', L.hazeX + L.hazeW - 10, L.hazeY + L.hazeH - 9,
        cap, INK3, 'right', 500);
  ctx.restore();
}

function drawGates(w){
  const sc = DATA.scenarios[state.scen];
  const load = sc.desk_load[clamp(Math.round(w), 0, H - 1)] || 0;
  const inv = .5 * FACT[state.scen].meanEng + .5 * sc.posture;
  const pen = penaltyAt(inv, state.lam, state.guard);
  const ls = fit(Math.min(9.5, L.gateW * .075));

  for(let u = 1; u <= 9; u++){
    const g = gateBox(u);
    const wins = sc.evals.filter(e => e.user === u).map(e => [e.win_open, e.win_close]);
    const open = wins.find(iv => w >= iv[0] && w <= iv[1]);
    const closing = open ? open[1] - w : null;

    if(open){
      const pulse = reduce ? 1 : .82 + .18 * Math.sin(T * 2.1 + u);
      glow(g.x + g.w * .5, g.cy, g.h * 2.1, 'rgba(46,196,182,.30)', pulse);
    }
    ctx.fillStyle = open ? 'rgba(20,52,60,.74)' : 'rgba(16,24,42,.62)';
    rr(g.x, g.y, g.w, g.h, 6); ctx.fill();
    ctx.lineWidth = open ? 1.5 : 1;
    ctx.strokeStyle = open ? TEAL : RULE;
    rr(g.x, g.y, g.w, g.h, 6); ctx.stroke();

    /* the independence discount, drawn at the size the formula gives it */
    if(pen > .012){
      const sh = pen * g.h;
      ctx.save(); rr(g.x, g.y, g.w, g.h, 6); ctx.clip();
      const sg = ctx.createLinearGradient(0, g.y, 0, g.y + sh);
      sg.addColorStop(0, 'rgba(168,57,91,.62)'); sg.addColorStop(1, 'rgba(168,57,91,.20)');
      ctx.fillStyle = sg; ctx.fillRect(g.x, g.y, g.w, sh);
      ctx.strokeStyle = 'rgba(200,90,126,.75)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(g.x, g.y + sh); ctx.lineTo(g.x + g.w, g.y + sh); ctx.stroke();
      ctx.restore();
      if(u === 1 && sh > 15) haloLabel('λ discount', g.x + 13, g.y + sh - 5, fit(8), '#E8A6BA', 'left', 600, .4);
    }

    /* open/shut light */
    ctx.fillStyle = open ? TEAL_HI : 'rgba(120,140,168,.34)';
    rr(g.x + 6, g.cy - g.h * .19, 2.6, g.h * .38, 1.3); ctx.fill();

    haloLabel('GATE ' + u, g.x + 13, g.cy + ls * .36, ls,
              open ? '#BFF3ED' : (pen > .012 ? '#E4C2CD' : INK3), 'left', 600, .5);

    if(open && closing != null && g.h > 15){
      const late = closing <= 4;
      haloLabel(Math.max(0, Math.round(closing)) + 'w', g.x + g.w - 9, g.cy + ls * .36,
                fit(ls - .5), late ? '#F59E0B' : '#7FD9CE', 'right', 600);
    } else if(!open && g.h > 15){
      haloLabel('shut', g.x + g.w - 9, g.cy + ls * .36, fit(ls - 1),
                pen > .012 ? 'rgba(200,160,176,.75)' : 'rgba(120,140,168,.42)', 'right', 500);
    }

    /* desk congestion: the competing demands on this desk this week */
    const dots = Math.round(load * 5);
    for(let k = 0; k < 5; k++){
      ctx.fillStyle = k < dots ? 'rgba(168,186,208,.55)' : 'rgba(148,178,214,.13)';
      const dw = Math.min(3, g.h * .12);
      ctx.fillRect(g.x + g.w - 9 - k * (dw + 2), g.y + 4, dw, dw);
    }

    /* docked: evaluations from this gate that informed a decision */
    const docked = sc.evals.filter(e => e.user === u && e.resolve != null &&
      w >= e.resolve && e.outcome === 'used');
    docked.forEach((e, i) => {
      const dx = g.x + 13 + i * 6.5, dy = g.y + g.h - 4.5;
      if(dx > g.x + g.w - 14) return;
      ctx.fillStyle = TEAL_HI; ctx.fillRect(dx, dy - 3, 3.4, 3.4);
    });
  }
}

function drawUnit(w){
  const sc = DATA.scenarios[state.scen];
  const inAir = sc.evals.filter(e => w >= e.commission && w < e.arrival).length;
  const bel = BELIEF[state.scen][clamp(Math.round(w), 0, H - 1)] || 0;
  const x = L.unitX, y = L.unitY, ww = L.unitW, hh = L.unitH;

  /* a pulse on the week an evaluation is commissioned */
  const justOut = sc.evals.some(e => Math.abs(w - e.commission) < .9);
  if(justOut && !reduce) glow(L.src.x, L.src.y, hh * 1.5, 'rgba(46,196,182,.34)', 1);

  ctx.fillStyle = 'rgba(16,26,46,.86)';
  rr(x, y, ww, hh, 10); ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = RULE;
  rr(x, y, ww, hh, 10); ctx.stroke();

  const s = fit(Math.min(9.5, ww * .062));
  label('EVALUATION UNIT', x + 12, y + s + 11, s, INK, 'left', 600, .7);

  const bigS = fit(Math.min(30, hh * .32));
  ctx.font = `600 ${bigS}px ${MONO}`; ctx.fillStyle = TEAL_HI; ctx.textAlign = 'left';
  ctx.fillText(pad2(inAir), x + 12, y + hh * .60);
  label('in the air', x + 16 + ctx.measureText(pad2(inAir)).width, y + hh * .60, fit(s - .6), INK3, 'left', 500);

  const bx = x + 12, by = y + hh - 15, bw = ww - 24, bh = 4;
  ctx.fillStyle = 'rgba(148,178,214,.16)'; rr(bx, by, bw, bh, 2); ctx.fill();
  ctx.fillStyle = TEAL; rr(bx, by, Math.max(1, bw * bel), bh, 2); ctx.fill();
  label('commissioner belief', bx, by - 5, fit(s - 1.6), INK3, 'left', 500, .4);
  label(bel.toFixed(2), bx + bw, by - 5, fit(s - 1.2), INK2, 'right', 600);

  /* the spine down to the field */
  ctx.strokeStyle = RULE_SOFT; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.moveTo(L.src.x, L.src.y); ctx.lineTo(L.src.x + 16, L.src.y); ctx.stroke();
  ctx.setLineDash([]);
}

function drawFlights(w){
  const sc = DATA.scenarios[state.scen];
  const TRAIL = .085;                       /* trail length, in path progress */
  const seg = reduce ? 5 : 9;

  for(const e of sc.evals){
    const f = flight(e, w);
    if(f.st === 'stand' || f.st === 'resolved') continue;
    const P = pathOf(e);

    if(f.st === 'apron'){
      const at = bez(P, 1);
      const c = f.late ? COL.timing_miss : TEAL_HI;
      ctx.fillStyle = c; ctx.globalAlpha = .9;
      ctx.beginPath(); ctx.arc(at.x - 4, at.y, 2.4, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }

    const holding = f.st === 'hold';
    const c = holding ? COL.timing_miss : TEAL;
    const base = bez(P, f.p);
    let px = base.x, py = base.y, ang;

    if(holding){
      /* a holding pattern: it has not arrived, and nobody is waiting */
      const r = Math.min(13, L.fh * .026);
      const ph = reduce ? e.ix : T * 1.15 + e.ix * .7;
      px = base.x + Math.cos(ph) * r * 1.5;
      py = base.y + Math.sin(ph) * r;
      ang = Math.atan2(Math.cos(ph) * r, -Math.sin(ph) * r * 1.5) + Math.PI;
      ctx.strokeStyle = 'rgba(245,158,11,.30)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(base.x, base.y, r * 1.5, r, 0, 0, 6.2832); ctx.stroke();
    } else {
      const a0 = bez(P, Math.max(0, f.p - .01));
      ang = Math.atan2(base.y - a0.y, base.x - a0.x);
      /* analytic trail: redrawn from the curve each frame, so scrubbing is exact */
      ctx.lineCap = 'round';
      for(let k = 0; k < seg; k++){
        const u1 = Math.max(0, f.p - TRAIL * (k + 1) / seg);
        const u2 = Math.max(0, f.p - TRAIL * k / seg);
        if(u2 <= 0) break;
        const q1 = bez(P, u1), q2 = bez(P, u2);
        ctx.globalAlpha = (1 - k / seg) * .5;
        ctx.strokeStyle = c; ctx.lineWidth = (1 - k / seg) * 1.9 + .25;
        ctx.beginPath(); ctx.moveTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    /* the aircraft */
    const sz = Math.max(3.4, Math.min(5.4, L.fh * .0105));
    ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
    ctx.fillStyle = holding ? COL.timing_miss : TEAL_HI;
    ctx.beginPath();
    ctx.moveTo(sz * 1.5, 0); ctx.lineTo(-sz, sz * .78);
    ctx.lineTo(-sz * .45, 0); ctx.lineTo(-sz, -sz * .78);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    if(holding && !reduce) glow(px, py, sz * 4.4, 'rgba(245,158,11,.30)', 1);
  }
  ctx.globalAlpha = 1;
}

function drawStrip(w){
  if(L.stripW < 190) return;
  const sc = DATA.scenarios[state.scen];
  const n = sc.evals.length;
  const gap = 1.6;
  const cw = (L.stripW - gap * (n - 1)) / n;
  if(cw < .8) return;
  for(let i = 0; i < n; i++){
    const e = sc.evals[i];
    const x = L.stripX + i * (cw + gap);
    const done = e.resolve != null && w >= e.resolve;
    ctx.fillStyle = done ? COL[e.outcome] : (w >= e.commission ? 'rgba(148,178,214,.22)' : 'rgba(148,178,214,.08)');
    ctx.fillRect(x, L.stripY, cw, L.stripH);
  }
  label('EACH OF THE ' + n + ' EVALUATIONS, IN ORDER OF COMMISSION',
        L.stripX, L.stripY - 7, fit(8), INK3, 'left', 500, .5);
}

/* the exemplar callout: one named evaluation, its gate, and the arithmetic */
function drawExemplar(w, alpha){
  const e = FACT.ex;
  if(!e || alpha <= .01 || state.scen !== 'baseline' || L.narrow) return;
  if(w < e.commission) return;
  const P = pathOf(e);
  const f = flight(e, w);
  let at;
  if(f.st === 'hold') at = bez(P, e.pHold);
  else if(f.st === 'air') at = bez(P, f.p);
  else at = bez(P, 1);

  ctx.save(); ctx.globalAlpha = alpha;
  const r = Math.min(22, L.fh * .046);
  ctx.strokeStyle = 'rgba(245,158,11,.85)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(at.x, at.y, r, 0, 6.2832); ctx.stroke();

  /* the annotation lives in the open space under the unit, never over the
     gate column, so the leader line can be long without the text colliding */
  const s = fit(Math.min(10, L.fh * .022));
  const lines = [
    e.id + ' · departed week ' + pad3(e.commission),
    'gate ' + e.user + ' shut week ' + pad3(e.win_close),
    'arrives week ' + pad3(e.arrival) + ', ' + (e.arrival - e.win_close) + ' weeks late'
  ];
  ctx.font = `500 ${s}px ${MONO}`;
  const tw = Math.max(...lines.map(t => ctx.measureText(t).width));
  const lx = L.unitX + 2;
  const ly = Math.min(L.unitY + L.unitH + clamp(L.fh * .10, 30, 60), L.bot - s * 4.2);

  ctx.strokeStyle = 'rgba(245,158,11,.38)'; ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(lx + tw + 9, ly + s * .4);
  ctx.lineTo(at.x - r - 4, at.y);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(11,17,32,.72)';
  rr(lx - 7, ly - s - 5, tw + 16, s * 3 + 18, 6); ctx.fill();
  lines.forEach((t, i) => {
    label(t, lx, ly + i * (s + 5), s, i === 2 ? '#F59E0B' : INK2, 'left', i === 2 ? 600 : 500);
  });
  ctx.restore();
}

/* =====================================================================
   camera
   ===================================================================== */
const CAM = { x:0, y:0, z:1, tx:0, ty:0, tz:1 };
function aimCamera(){
  const a = state.act;
  let z = 1, cx = W / 2, cy = (L.top + L.bot) / 2;
  if(L.narrow){ CAM.tx = cx; CAM.ty = cy; CAM.tz = 1; return; }
  /* the opening still has to establish the whole stage: unit left, gates right */
  if(a === 0){ z = 1.12; cx = W * .44; cy = L.src.y + L.fh * .14; }
  else if(a === 3){ z = 1.14; cx = L.gateX + L.gateW * .3; cy = L.gTop + L.gh * 4.2; }
  else if(a === 4){ z = 1.10; cx = L.gateX + L.gateW * .25; cy = L.gTop + L.gh * 4.2; }
  CAM.tz = z; CAM.tx = cx; CAM.ty = cy;
}
function applyCamera(){
  const k = reduce ? 1 : .07;
  CAM.z += (CAM.tz - CAM.z) * k;
  CAM.x += (CAM.tx - CAM.x) * k;
  CAM.y += (CAM.ty - CAM.y) * k;
  ctx.translate(W / 2, Hh / 2);
  ctx.scale(CAM.z, CAM.z);
  ctx.translate(-CAM.x, -CAM.y);
}

/* =====================================================================
   the frame
   ===================================================================== */
function draw(){
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  background();
  ctx.save();
  applyCamera();
  const w = state.wShown;
  drawHaze(w);
  drawGates(w);
  drawFlights(w);
  drawUnit(w);
  drawExemplar(w, state.exAlpha || 0);
  ctx.restore();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  scrims();
  drawStrip(w);
}
