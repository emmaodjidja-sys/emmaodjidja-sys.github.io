/* =====================================================================
   the stage. Everything that touches the canvas lives here.
   engine.js above provides: DATA, FACT, state, L, gateBox, targetOf,
   pathOf, bez, flight, census, rebuild, COL, LABEL, ORDER, palette
   constants, reduce, pad2, pad3, clamp, lerp, ease.
   ===================================================================== */
const cv = document.getElementById('sky');
const ctx = cv.getContext('2d');
let W = 0, Hh = 0, DPR = 1;

/* the narrow-layout breakpoint, single JS source of truth for layout() and
   aimCamera() below. Mirrors the CSS media query @media (max-width:780px)
   in src/shell.html; if one moves, the other must move with it, since
   nothing at runtime reads the stylesheet back to keep them in step. */
const NARROW_BP = 780;

/* ---------- baked sprites: all glow comes from these, never shadowBlur ---------- */
function bakeGlow(hex){
  const s = 96, c = document.createElement('canvas');
  c.width = c.height = s;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(s/2, s/2, 0, s/2, s/2, s/2);
  g.addColorStop(0, hex);
  g.addColorStop(.35, hex + 'AA');
  g.addColorStop(1, hex + '00');
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  return c;
}
function bakeHaze(){
  const s = 512, c = document.createElement('canvas');
  c.width = c.height = s;
  const x = c.getContext('2d');
  /* a soft cloud: many faint offset radial blobs, deterministic */
  for(let i = 0; i < 46; i++){
    const a = i * 2.399963;                       /* golden angle */
    const rr = s * .12 + (i % 7) * s * .035;
    const px = s/2 + Math.cos(a) * rr, py = s/2 + Math.sin(a) * rr * .62;
    const r = s * .10 + (i % 5) * s * .022;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(46,90,120,.05)');
    g.addColorStop(1, 'rgba(46,90,120,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(px, py, r, 0, 6.2832); x.fill();
  }
  return c;
}
const SPR = {
  teal:   bakeGlow('#2EC4B6'),
  tealHi: bakeGlow('#5EEAD4'),
  gold:   bakeGlow('#F59E0B'),
  wine:   bakeGlow('#A8395B'),
  haze:   bakeHaze()
};
function drawSprite(img, x, y, r, alpha){
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prev;
}

/* ---------- particle pool: fixed slots, zero allocation in the loop ---------- */
function makePool(cap){
  const P = new Array(cap);
  for(let i = 0; i < cap; i++) P[i] = { on:false, x:0, y:0, vx:0, vy:0, t:0, ttl:1, size:1, color:'#fff' };
  let cursor = 0;
  return {
    spawn(x, y, vx, vy, ttl, size, color){
      for(let k = 0; k < cap; k++){
        const p = P[(cursor + k) % cap];
        if(!p.on){
          cursor = (cursor + k + 1) % cap;
          p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
          p.t = 0; p.ttl = ttl; p.size = size; p.color = color;
          return p;
        }
      }
      return null;                                 /* pool saturated: drop, never grow */
    },
    update(dt){
      for(let i = 0; i < cap; i++){
        const p = P[i];
        if(!p.on) continue;
        p.t += dt;
        if(p.t >= p.ttl){ p.on = false; continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
    },
    draw(){
      const prev = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      for(let i = 0; i < cap; i++){
        const p = P[i];
        if(!p.on) continue;
        const a = 1 - p.t / p.ttl;
        ctx.globalAlpha = a * a * .55;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size/2, p.y - p.size/2, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = prev;
    },
    count(){ let n = 0; for(let i = 0; i < cap; i++) if(P[i].on) n++; return n; }
  };
}
const POOL = makePool(600);

/* ---------- event rings: pure functions of the week, nothing stored ----------
   An event fires once at sim week E. While w - E sits inside a short forward
   window, the ring is drawn directly from that delta: radius and alpha are a
   closed-form function of (w - E). Nothing is pushed into an array, nothing
   is aged per frame, there is no per-frame state at all.

   This replaces the old fxRing, which pushed a new transient object into a
   40-entry array on EVERY frame its trigger condition held, rather than once
   per event. Parking the clock inside a trigger window saturated that array
   in about 120ms and turned a discrete event into a static bullseye of
   concentric rings; the same stacking happened on any large scroll jump,
   because the eased wShown chase sweeps through intermediate trigger weeks
   on its way to the target. Deriving the ring purely from (w - E) cannot
   stack no matter how the clock moves (parked, jumped, or scrubbed
   backward), and it reproduces byte-identically at a given w, which is the
   same scrub-exactness discipline the rest of the field already follows. */
function ring(x, y, r, alpha, color, width){
  ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.stroke();
  ctx.globalAlpha = 1;
}
function eventRing(x, y, d, win, r1, color, width){
  if(reduce || d < 0 || d >= win) return;
  const u = d / win;
  ring(x, y, 2 + (r1 - 2) * (1 - Math.pow(1 - u, 3)), (1 - u) * .8, color, (width || 1.6) * (1 - u * .5));
}

function layout(){
  const r = cv.getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = Math.max(320, r.width); Hh = Math.max(360, r.height);
  cv.width = Math.round(W * DPR); cv.height = Math.round(Hh * DPR);

  const narrow = W < NARROW_BP;
  const PAD = clamp(W * .024, 18, 34);
  /* the shell's own CSS breakpoint (max-width:780px, NARROW_BP) is INCLUSIVE,
     so at exactly W===NARROW_BP the chrome is already in phone/narrow mode
     (the skip/jump button relocates to a fixed top:76/height:26, bottom edge
     102) while narrow (W<NARROW_BP) is still false, so this file keeps using
     the wide, full-height field geometry underneath it. On a short landscape
     viewport in that single-pixel gap (found at 780x420) GATE 1's label
     then lands under that relocated button. Only in that gap, raise the
     top floor enough to clear it (worked out from the field's screen-space
     centring, screen_y = Hh/2 - fh/2 + top/2 when bot does not depend on
     top, which holds for the wide bot formula below); every other width
     keeps the original floor, since only this exact gap combines
     wide-field geometry with a relocated button. */
  const camGapAt780 = !narrow && W <= NARROW_BP;
  const top = PAD + clamp(Hh * .14, camGapAt780 ? 125 : 62, camGapAt780 ? 145 : 108);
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

/* the act four/five scrim: a shutter descending over the gate column in act
   four, then lifting partway across act five. Drawn WHILE the camera
   transform is still active (called from inside the applyCamera() block in
   draw(), unlike drawGrade below), because act four's whole point is a
   push-in that recentres the gate column on screen; a screen-space rect
   anchored on the untransformed L.gateX would stay pinned at the gate
   column's un-panned position and miss the column by a few hundred pixels
   once the camera has zoomed and recentred on it. This is a purely
   decorative overlay, a loss of light rather than a measurement, and never
   touches the real lambda discount gradient drawn per-gate in drawGates.

   It used to wash the column in COL.credibility_fail (the same wine/pink
   the real per-gate penalty overlay uses) and draw its own pink boundary
   rule, so the composed frame carried ten pink rules where only nine were
   real: nine faithful readouts of penaltyAt(inv,lam,guard)*g.h, and one
   mood with no model quantity behind it, in a colour that told the viewer
   it was data. The shutter is now a neutral darkening (no hue from the
   failure ramp at all) with no boundary rule of its own, so every pink
   rule left in frame is the real one. */
function drawGateScrim(){
  if(state.tower || L.narrow) return;
  if(state.act !== 3 && state.act !== 4) return;
  const u = state.actU || 0;
  /* the real gate column extent, not the full field height: L.gh is
     gSpan/9 (see layout()), so L.gh*9 recovers gSpan exactly. Using L.fh
     here previously let the scrim bleed past the ninth gate into the haze
     and void box below it. */
  const colH = L.gh * 9;
  /* act four: the shutter drops from nothing to fully down over the first
     five-sevenths of the act. Act five: it lifts from fully down to 35%
     down over roughly the first three-quarters of the act, then holds
     there rather than snapping to nothing at the act boundary, so the
     act four -> five transition reads as a lift, not a cut. */
  const drop = state.act === 3 ? clamp(u * 1.4, 0, 1) : lerp(1, .35, clamp(u * 1.3, 0, 1));
  if(drop <= .002) return;
  const sx = L.gateX - 18, sw = W - sx;
  const g = ctx.createLinearGradient(0, L.gTop, 0, L.gTop + colH * drop);
  g.addColorStop(0, 'rgba(6,10,20,.36)');
  g.addColorStop(1, 'rgba(6,10,20,.05)');
  ctx.fillStyle = g;
  ctx.fillRect(sx, L.gTop - 8, sw, colH * drop + 8);
}

/* the full-screen grade: a per-act colour wash, act four's desaturation, and
   the rewind beat's scanlines. Screen space, drawn after the camera has been
   restored, because a colour grade should wash the whole visible frame
   evenly rather than pan and zoom with the field beneath it. */
function drawGrade(){
  if(state.tower || state.act < 0 || !ACTS[state.act] || !ACTS[state.act].grade) return;
  const a = ACTS[state.act];
  const u = state.actU || 0;
  /* fade the grade in over the first fifth of the act */
  const on = clamp(u * 5, 0, 1);
  if(a.grade.desat > 0){
    ctx.save();
    ctx.globalCompositeOperation = 'saturation';
    ctx.globalAlpha = a.grade.desat * on;
    ctx.fillStyle = '#7A8699';
    ctx.fillRect(0, 0, W, Hh);
    ctx.restore();
  }
  ctx.fillStyle = a.grade.tint;
  ctx.globalAlpha = on;
  ctx.fillRect(0, 0, W, Hh);
  ctx.globalAlpha = 1;

  /* the rewind beat: while the shown week chases a big jump backward, draw
     scanlines whose density follows the gap. Exposed as state.rewind (0..1)
     as well, so the same signal is available to anything else that wants it. */
  const gap = state.w - state.wShown;
  state.rewind = (!reduce && gap < 0) ? clamp(-gap / 60, 0, 1) : 0;
  if(state.rewind > 0 && gap < -8){
    ctx.globalAlpha = state.rewind * .16;
    ctx.fillStyle = TEAL_HI;
    for(let y = 0; y < Hh; y += 7) ctx.fillRect(0, y, W, 1);
    ctx.globalAlpha = 1;
  }
}

/* =====================================================================
   scene
   ===================================================================== */
let T = 0;

function background(){
  const g = ctx.createLinearGradient(0, 0, W * .35, Hh);
  g.addColorStop(0, '#0A0F1D'); g.addColorStop(.55, '#0B1120'); g.addColorStop(1, '#0D1526');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, Hh);
  /* corner vignette, screen space */
  const v = ctx.createRadialGradient(W * .5, Hh * .46, Math.min(W, Hh) * .28,
                                     W * .5, Hh * .46, Math.max(W, Hh) * .78);
  v.addColorStop(0, 'rgba(4,7,14,0)'); v.addColorStop(1, 'rgba(3,5,11,.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, Hh);
}

/* motes: fixed deterministic field, drifting with time */
const MOTES = [];
for(let i = 0; i < 42; i++){
  MOTES.push({ sx: (i * 137.508) % 1, sy: (i * 61.803) % 1,
               dx: .5 + (i % 5) * .28, r: .6 + (i % 3) * .5, a: .05 + (i % 4) * .022 });
}

function drawAtmosphere(w){
  /* haze layer, slowest parallax. Offsets frozen under reduced motion, matching
     the sweep (early return) and the motes (if(!reduce) block) below. */
  const hx = reduce ? 0 : Math.sin(T * .05) * 8;
  const hy = reduce ? 0 : Math.cos(T * .04) * 10;
  ctx.save(); applyCameraLayer(.25);
  drawSprite(SPR.haze, W * .30 + hx, Hh * .38, Math.max(W, Hh) * .5, .5);
  drawSprite(SPR.haze, W * .68 - hy, Hh * .62, Math.max(W, Hh) * .42, .38);
  ctx.restore();

  /* grid + motes layer */
  ctx.save(); applyCameraLayer(.55);
  const cx = L.src.x, cy = L.src.y;
  /* halved from .045: at full strength the rings and fan read as a radar
     chart rather than faint texture, competing with flights and gates.
     Brightened where the sweep currently points (spec 3.1): a conic
     gradient centred on the unit, computed from sweepAngle(w) directly
     (a pure function of the simulated week) rather than the module-level
     SWEEP_A, since drawSweep has not run yet this frame and SWEEP_A would
     still hold last frame's angle. Off under reduced motion, matching the
     sweep wedge itself (drawSweep's own early return below), since this is
     cosmetically the same rotating-sweep effect the reduced-motion pass
     already disables. Falls back to the flat colour if conic gradients
     are not supported. */
  let gridStroke = 'rgba(148,178,214,.0225)';
  if(!reduce && ctx.createConicGradient){
    const sweepA = sweepAngle(w);
    const gg = ctx.createConicGradient(sweepA, cx, cy);
    gg.addColorStop(0, 'rgba(148,178,214,.085)');
    gg.addColorStop(.04, 'rgba(148,178,214,.03)');
    gg.addColorStop(.12, 'rgba(148,178,214,.0225)');
    gg.addColorStop(1, 'rgba(148,178,214,.0225)');
    gridStroke = gg;
  }
  ctx.strokeStyle = gridStroke; ctx.lineWidth = 1;
  for(let r = 1; r <= 6; r++){
    ctx.beginPath(); ctx.arc(cx, cy, r * Math.max(W, Hh) * .11, 0, 6.2832); ctx.stroke();
  }
  for(let b = 0; b < 10; b++){
    const a = -0.55 + b * 0.14;                     /* fan toward the gates */
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * W * 1.2, cy + Math.sin(a) * W * 1.2);
    ctx.stroke();
  }
  if(!reduce){
    for(const m of MOTES){
      const mx = ((m.sx + T * .004 * m.dx) % 1) * W;
      const my = m.sy * Hh;
      ctx.globalAlpha = m.a * (0.7 + 0.3 * Math.sin(T * .8 + m.sx * 20));
      ctx.fillStyle = '#A8BAD0';
      ctx.fillRect(mx, my, m.r, m.r);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/* radar sweep: a rotating additive wedge from the unit. Angle follows the
   sim clock so scrubbing rewinds it. Flights inside the wedge brighten
   (handled in drawFlights via sweepBoost). */
let SWEEP_A = 0;
function sweepAngle(w){ return (w * .55) % 6.2832; }
/* consumed by drawFlights, to brighten aircraft the sweep has just passed */
function sweepBoost(x, y){
  if(reduce) return 0;
  const a = Math.atan2(y - L.src.y, x - L.src.x);
  let d = a - SWEEP_A;
  while(d > Math.PI) d -= 6.2832;
  while(d < -Math.PI) d += 6.2832;
  return d < 0 && d > -.5 ? (1 + d / .5) : 0;      /* trailing edge glow */
}
function drawSweep(w){
  if(reduce) return;
  SWEEP_A = sweepAngle(w);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const R = Math.max(W, Hh) * .95;
  const g = ctx.createConicGradient
    ? ctx.createConicGradient(SWEEP_A, L.src.x, L.src.y)
    : null;
  if(g){
    g.addColorStop(0, 'rgba(46,196,182,.10)');
    g.addColorStop(.06, 'rgba(46,196,182,.028)');
    g.addColorStop(.12, 'rgba(46,196,182,0)');
    g.addColorStop(1, 'rgba(46,196,182,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(L.src.x, L.src.y);
    ctx.arc(L.src.x, L.src.y, R, SWEEP_A - .55, SWEEP_A + .1); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawHaze(w){
  const E = DATA.scenarios[state.scen].evals;
  const n = E.filter(e => e.user < 0).length;
  const inHere = E.filter(e => e.user < 0 && w >= e.arrival).length;
  /* decisions that are live right now with nobody aimed at them. In the
     baseline run this is where almost all the open windows are. */
  const open = E.filter(e => e.user < 0 && w >= e.win_open && w <= e.win_close).length;
  const cx = L.hazeX + L.hazeW * .5, cy = L.hazeY + L.hazeH * .5;

  /* the void itself: a hole, not an object. Darkest at the centre, fading
     out toward the dashed rim, so the box reads as recessed rather than
     lit. Drawn before the embers so the pile sits legibly on top of it,
     and before the open-window pulse so that pulse still reads as light
     inside a hollow, not as the hollow itself. */
  if(n > 0){
    ctx.save();
    rr(L.hazeX, L.hazeY, L.hazeW, L.hazeH, 9); ctx.clip();
    const hole = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(L.hazeW, L.hazeH) * .72);
    hole.addColorStop(0, 'rgba(4,2,7,.62)');
    hole.addColorStop(.55, 'rgba(9,5,12,.32)');
    hole.addColorStop(1, 'rgba(9,5,12,0)');
    ctx.fillStyle = hole;
    ctx.fillRect(L.hazeX, L.hazeY, L.hazeW, L.hazeH);
    ctx.restore();

    /* the one thing in the box allowed to glow: an open decision window
       with nobody attached. This pulse carries real meaning (Task 5) and
       must survive the void becoming a hole rather than a lit disc. */
    if(open > 0){
      const pulse = reduce ? .9 : .72 + .28 * Math.sin(T * 1.9);
      glow(cx, cy, L.hazeH * 1.1, 'rgba(46,196,182,.20)', pulse);
    }
  }

  /* embers: the accumulated evidence, the pile that should visibly grow as
     the run proceeds. Deterministic pseudo-random scatter keyed on the
     ember index (a hash, not the sim clock or a small modulus), so
     scrubbing backward always reproduces the same picture, and distinct
     counts no longer collapse onto a handful of repeated positions.
     Settles toward the bottom like sediment and narrows toward the top of
     the pile, staying clear of the title/status text above and the
     arrived count at lower right. */
  if(n > 0 && inHere > 0){
    for(let i = 0; i < inHere; i++){
      const h1 = Math.sin(i * 12.9898 + 1.7) * 43758.5453; const r1 = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 78.233 + 4.1) * 12543.987;   const r2 = h2 - Math.floor(h2);
      const settle = Math.pow(r2, 1.7);
      const yFrac = .90 - settle * .46;
      const spread = .50 - settle * .30;
      const xFrac = .32 + (r1 - .5) * spread;
      const ex = L.hazeX + xFrac * L.hazeW, ey = L.hazeY + yFrac * L.hazeH;
      const sz = 2.2 + r1 * 1.1;
      ctx.globalAlpha = .5 + r2 * .32;
      ctx.fillStyle = r1 > .5 ? '#A8395B' : '#6B4763';
      ctx.fillRect(ex - sz * .5, ey - sz * .5, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  /* void implosion: drawn from the freshest ghost arrival's delta rather
     than spawned as a transient, so it cannot pile up (named fix, see
     eventRing above) */
  let voidD = Infinity;
  for(const e of E){
    if(e.user < 0){ const d = w - e.arrival; if(d >= 0 && d < voidD) voidD = d; }
  }
  eventRing(cx, cy, voidD, 1.2, L.hazeH * .7, 'rgba(107,71,99,.8)');
  ctx.save(); ctx.globalAlpha = n === 0 ? .3 : 1;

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
  const depth = Math.min(7, L.gh * .16);          /* the slab's extruded edge */

  for(let u = 1; u <= 9; u++){
    const g = gateBox(u);
    const wins = sc.evals.filter(e => e.user === u).map(e => [e.win_open, e.win_close]);
    const open = wins.find(iv => w >= iv[0] && w <= iv[1]);
    const closing = open ? open[1] - w : null;
    /* shutter progress: 0 fully open aperture, 1 fully shut. Drops over the
       final half week of an open window and stays down when no window is open. */
    let shut = 1;
    if(open) shut = closing < .5 ? 1 - closing / .5 : 0;
    let shutD = Infinity;
    for(const iv of wins){ const d = w - iv[1]; if(d >= 0 && d < shutD) shutD = d; }

    /* extruded slab: dark face, lighter top edge, engraved side.
       Face fill and border stroke ride `shut` continuously rather than
       switching on the `open` boolean, so the whole slab visibly cools
       as the window closes instead of staying static until the instant
       it flips. shut is exactly 0 or 1 at both rest states, so this
       reduces to the old boolean look whenever nothing is mid-close. */
    ctx.fillStyle = '#0A1322';
    rr(g.x + 3, g.y + 3, g.w, g.h, 6); ctx.fill();          /* drop shadow */
    ctx.fillStyle = mix('#122A32', '#0F1626', shut);
    ctx.globalAlpha = lerp(.92, .94, shut);
    rr(g.x, g.y, g.w, g.h, 6); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(148,178,214,.07)';
    rr(g.x, g.y, g.w, depth, 6); ctx.fill();                /* top bevel light */
    ctx.lineWidth = lerp(1.4, 1, shut);
    ctx.strokeStyle = mix(TEAL, '#94B2D6', shut);
    ctx.globalAlpha = lerp(.8, .17, shut);
    rr(g.x, g.y, g.w, g.h, 6); ctx.stroke();
    ctx.globalAlpha = 1;

    /* the aperture: an inner slot that glows while open */
    const ax = g.x + 6, aw = g.w - 12, ay = g.y + depth + 2, ah = g.h - depth - 8;
    if(ah > 4){
      ctx.fillStyle = '#060B15';
      rr(ax, ay, aw, ah, 3); ctx.fill();
      if(open){
        const pulse = reduce ? 1 : .8 + .2 * Math.sin(T * 2.1 + u);
        drawSprite(SPR.teal, ax + aw * .5, ay + ah * .5, aw * .7, .5 * pulse * (1 - shut));
        /* landing corridor: a faint wedge spilling left across the field */
        if(!L.narrow && shut < 1){
          const cg = ctx.createLinearGradient(g.x - L.fh * .8, 0, g.x, 0);
          cg.addColorStop(0, 'rgba(46,196,182,0)');
          cg.addColorStop(1, 'rgba(46,196,182,' + (.10 * (1 - shut)) + ')');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.moveTo(g.x - L.fh * .8, g.cy - L.gh * 1.1);
          ctx.lineTo(g.x, g.cy - g.h * .5);
          ctx.lineTo(g.x, g.cy + g.h * .5);
          ctx.lineTo(g.x - L.fh * .8, g.cy + L.gh * 1.1);
          ctx.closePath(); ctx.fill();
        }
      }
      /* the physical shutter */
      if(shut > 0){
        ctx.fillStyle = 'rgba(26,36,56,.96)';
        rr(ax, ay, aw, Math.max(2, ah * shut), 3); ctx.fill();
        /* the travelling edge catches a brief amber tint while it is
           actually mid-drop (open still true, shut ramping); once it
           settles into the static shut state the tint is gone, so it
           reads as a passing highlight on the moving edge, not a
           permanent stain on every shut gate */
        ctx.strokeStyle = open ? mix('#94B2D6', COL.timing_miss, shut * .5) : '#94B2D6';
        ctx.globalAlpha = .25; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(ax, ay + ah * shut); ctx.lineTo(ax + aw, ay + ah * shut); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      /* amber flare at the instant the window shuts: strengthened (wider
         ring, brighter, thicker stroke) now that the slab itself eases
         into its shut colours over the preceding half week, so the exact
         closing instant still reads as a distinct event and not just the
         tail of a fade. Colour comes from COL.timing_miss's own channels
         rather than a raw hex duplicate. */
      eventRing(g.x + g.w * .5, g.cy, shutD, .7, g.w * .62, 'rgba(' + rgbOf(COL.timing_miss).join(',') + ',.95)', 2.4);
    }

    /* lambda discount overlay: unchanged semantics, drawn over the slab */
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
    /* guard brackets: drawn when the guard is on */
    if(state.guard){
      ctx.strokeStyle = 'rgba(94,234,212,.65)'; ctx.lineWidth = 1.4;
      const k = 6;
      ctx.beginPath();
      ctx.moveTo(g.x - 4, g.y + k); ctx.lineTo(g.x - 4, g.y - 2); ctx.lineTo(g.x + k, g.y - 2);
      ctx.moveTo(g.x + g.w - k, g.y + g.h + 2); ctx.lineTo(g.x + g.w + 4, g.y + g.h + 2); ctx.lineTo(g.x + g.w + 4, g.y + g.h - k);
      ctx.stroke();
    }

    /* a plate under the GATE N label: the docking beam in drawFlights crosses
       the box at g.cy on its way in, and this keeps the label reading as
       text on a panel rather than a line drawn over bare digits */
    ctx.font = `600 ${ls}px ${MONO}`;
    let gtw = 0; for(const ch of 'GATE ' + u) gtw += ctx.measureText(ch).width + .5;
    const plateTop = Math.max(g.y + depth + 1, g.cy - ls * .78);
    const plateBot = Math.min(g.y + g.h - 1, plateTop + ls * 1.5);
    ctx.fillStyle = 'rgba(6,11,21,.5)';
    rr(g.x + 9, plateTop, Math.min(g.w - 18, gtw + 10), Math.max(0, plateBot - plateTop), 3); ctx.fill();

    haloLabel('GATE ' + u, g.x + 13, g.cy + ls * .36, ls,
              open ? '#BFF3ED' : (pen > .012 ? '#E4C2CD' : INK3), 'left', 600, .5);
    if(open && closing != null && g.h > 15){
      const late = closing <= 4;
      haloLabel(Math.max(0, Math.round(closing)) + 'w', g.x + g.w - 9, g.cy + ls * .36,
                fit(ls - .5), late ? COL.timing_miss : '#7FD9CE', 'right', 600);
      /* countdown pips burning down across the window */
      const span = open[1] - open[0];
      const left = clamp(closing / Math.max(1, span), 0, 1);
      const pw = Math.min(3, g.h * .12);
      for(let k2 = 0; k2 < 5; k2++){
        ctx.fillStyle = k2 < Math.ceil(left * 5) ? 'rgba(94,234,212,.8)' : 'rgba(148,178,214,.14)';
        ctx.fillRect(g.x + 13 + k2 * (pw + 2), g.y + 4, pw, pw);
      }
    } else if(!open && g.h > 15){
      haloLabel('shut', g.x + g.w - 9, g.cy + ls * .36, fit(ls - 1),
                pen > .012 ? 'rgba(200,160,176,.75)' : 'rgba(120,140,168,.42)', 'right', 500);
    }

    /* desk congestion dots: unchanged, top right */
    const dots = Math.round(load * 5);
    for(let k3 = 0; k3 < 5; k3++){
      ctx.fillStyle = k3 < dots ? 'rgba(168,186,208,.55)' : 'rgba(148,178,214,.13)';
      const dw = Math.min(3, g.h * .12);
      ctx.fillRect(g.x + g.w - 9 - k3 * (dw + 2), g.y + 4, dw, dw);
    }

    /* docked cells: every resolved evaluation at this gate, lit inside the
       slab bottom and coloured by its actual outcome from the established
       COL failure ramp, not just the ones that landed well. Showing only
       'used' cells here made every gate read as good news during act four,
       the one act about things going wrong: at lambda 0.60 most of a
       redesign gate's resolved evaluations are credibility_fail, and that
       has to be visible in the slab, not just in the tally ribbon. */
    const docked = sc.evals.filter(e => e.user === u && e.resolve != null && w >= e.resolve);
    docked.forEach((e, i) => {
      const dx = g.x + 13 + i * 6.5, dy = g.y + g.h - 4.5;
      if(dx > g.x + g.w - 14) return;
      ctx.fillStyle = COL[e.outcome] || COL.pending;
      ctx.fillRect(dx, dy - 3, 3.4, 3.4);
      if(!reduce && Math.abs(w - e.resolve) < .6){
        const spr = e.outcome === 'used' ? SPR.tealHi
                  : (e.outcome === 'credibility_fail' || e.outcome === 'relationship_severed') ? SPR.wine
                  : SPR.gold;
        drawSprite(spr, dx + 1.7, dy - 1.3, 8, .8);
      }
    });
  }
}

function drawUnit(w){
  const sc = DATA.scenarios[state.scen];
  const x = L.unitX, y = L.unitY, ww = L.unitW, hh = L.unitH;

  /* a pulse on the week an evaluation is commissioned */
  const justOut = sc.evals.some(e => Math.abs(w - e.commission) < .9);
  if(justOut && !reduce) drawSprite(SPR.tealHi, L.src.x, L.src.y, hh * 1.1, .5);
  /* departure ring: drawn from the nearest commission delta (named fix) */
  let outD = Infinity;
  for(const e of sc.evals){ const d = w - e.commission; if(d >= 0 && d < outD) outD = d; }
  eventRing(L.src.x, L.src.y, outD, 1.8, hh * .9, 'rgba(94,234,212,.7)');
  /* the standing beacon: a quiet breathing glow at the mouth */
  drawSprite(SPR.teal, L.src.x, L.src.y, hh * .55,
             reduce ? .28 : .22 + .1 * Math.sin(T * 1.3));

  /* a minimal glass presence behind the beacon, deliberately carrying no
     readable text. The unit's "in the air" count already lives in the DOM
     tally ribbon, and commissioner belief now lives there too (see hud() in
     director.js and the .t-bel tile in shell.html), because this panel sits
     inside the camera transform: acts two and five push the camera far
     enough right that any text painted here gets sliced against the left
     edge of the viewport at common desktop widths. Nothing left to draw
     here is text, so nothing left here can be clipped mid-glyph. */
  ctx.fillStyle = 'rgba(14,24,44,.72)';
  rr(x, y, ww, hh, 12); ctx.fill();
  ctx.fillStyle = 'rgba(148,178,214,.05)';
  rr(x, y, ww, hh * .38, 12); ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(148,178,214,.28)';
  rr(x, y, ww, hh, 12); ctx.stroke();

  /* the spine down to the field */
  ctx.strokeStyle = RULE_SOFT; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.moveTo(L.src.x, L.src.y); ctx.lineTo(L.src.x + 16, L.src.y); ctx.stroke();
  ctx.setLineDash([]);
}

/* color mix helper: hex to rgb once, cached */
const RGB = {};
function rgbOf(hex){
  if(!RGB[hex]){
    RGB[hex] = [parseInt(hex.slice(1,3),16), parseInt(hex.slice(3,5),16), parseInt(hex.slice(5,7),16)];
  }
  return RGB[hex];
}
function mix(hexA, hexB, t){
  const a = rgbOf(hexA), b = rgbOf(hexB);
  return 'rgb(' + Math.round(a[0]+(b[0]-a[0])*t) + ',' + Math.round(a[1]+(b[1]-a[1])*t) + ',' +
         Math.round(a[2]+(b[2]-a[2])*t) + ')';
}
/* how far a holding flight has decayed toward its failure color, 0..1 */
function holdRamp(e, w){ return clamp((w - e.win_close) / 2, 0, 1); }

function drawFlights(w){
  const sc = DATA.scenarios[state.scen];
  const TRAIL = .10;
  const seg = reduce ? 5 : 10;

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
      /* landing: a short docking beam from the gate plus a burst ring,
         drawn around the arrival week so scrubbing replays it.
         targetOf() puts the arrival point at the gate box's near (left)
         edge, i.e. exactly gb.x,gb.cy, so a beam drawn from that same
         point to itself is a zero-length no-op. Start it from the box's
         far edge instead, so it reads as a jet bridge reaching out across
         the gate to the aircraft. */
      if(!f.late && e.user >= 1 && Math.abs(w - e.arrival) < 1.4){
        const gb = gateBox(e.user);
        const k = 1 - Math.abs(w - e.arrival) / 1.4;
        ctx.strokeStyle = 'rgba(94,234,212,' + (k * .55) + ')';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(gb.x + gb.w, gb.cy); ctx.lineTo(at.x, at.y); ctx.stroke();
        /* landing burst: drawn from this evaluation's own arrival delta
           (named fix); no transient object, cannot pile up */
        eventRing(at.x, at.y, w - e.arrival, 1.2, 26, 'rgba(94,234,212,.9)');
      }
      continue;
    }

    const holding = f.st === 'hold';
    const ramp = holding ? holdRamp(e, w) : 0;
    const failHex = COL[e.pre || 'timing_miss'] || COL.timing_miss;
    const c = holding ? mix(TEAL, failHex, ramp) : TEAL;
    const base = bez(P, f.p);
    let px = base.x, py = base.y, ang;

    if(holding){
      const r = Math.min(15, L.fh * .03);
      /* orbit phase is a function of the week, not the wall clock (named
         fix): everything else in a holding pattern already derives from w,
         and driving this one term from T made it the sole non-transient
         thing on the field that failed to reproduce when scrubbing away
         from a position and back. .105 rad/week matches the old visual
         rate (1.15 rad/sec) at the free-play playback speed of 11 weeks/sec. */
      const ph = reduce ? e.ix : w * .105 + e.ix * .7;
      px = base.x + Math.cos(ph) * r * 1.5;
      py = base.y + Math.sin(ph) * r;
      ang = Math.atan2(Math.cos(ph) * r, -Math.sin(ph) * r * 1.5) + Math.PI;
      /* decaying orbit ring, in the decayed color */
      ctx.strokeStyle = mix(TEAL, failHex, ramp);
      ctx.globalAlpha = .34 - ramp * .12; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(base.x, base.y, r * 1.5, r, 0, 0, 6.2832); ctx.stroke();
      ctx.globalAlpha = 1;
      /* the corridor it lost: a snapped dashed remnant toward its gate */
      if(ramp < 1){
        const t = P.t;
        ctx.setLineDash([2, 6]); ctx.globalAlpha = (1 - ramp) * .3;
        ctx.strokeStyle = failHex; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(t.x, t.y); ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
    } else {
      const a0 = bez(P, Math.max(0, f.p - .01));
      ang = Math.atan2(base.y - a0.y, base.x - a0.x);
      /* analytic trail (scrub-exact), brighter and tapered */
      ctx.lineCap = 'round';
      for(let k = 0; k < seg; k++){
        const u1 = Math.max(0, f.p - TRAIL * (k + 1) / seg);
        const u2 = Math.max(0, f.p - TRAIL * k / seg);
        if(u2 <= 0) break;
        const q1 = bez(P, u1), q2 = bez(P, u2);
        ctx.globalAlpha = Math.pow(1 - k / seg, 1.6) * .65;
        ctx.strokeStyle = c; ctx.lineWidth = Math.pow(1 - k / seg, 1.4) * 2.6 + .2;
        ctx.beginPath(); ctx.moveTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y); ctx.stroke();
      }
      ctx.lineCap = 'butt';
      ctx.globalAlpha = 1;
      /* particle garnish along the trail, only while the clock advances.
         Every second evaluation emits particles, to halve the cost. */
      if(!reduce && Math.abs(state.w - state.wShown) < 3 && e.ix % 2 === 0){
        const q = bez(P, Math.max(0, f.p - .012));
        POOL.spawn(q.x + (e.ix % 3 - 1), q.y + (e.ix % 5 - 2) * .6,
                   -(base.x - q.x) * 2.2, -(base.y - q.y) * 2.2,
                   .7, 1.4, e.ix % 3 ? TEAL : TEAL_HI);
      }
    }

    /* the comet head: glow sprite under a small bright core. Scaled by
       e.szK (spec 3.3, +-12% keyed to this evaluation's own duration
       against its scenario's range, computed once in engine.js) so the
       population reads as individuals rather than identical dots. */
    const sz = Math.max(3.6, Math.min(5.8, L.fh * .011)) * (e.szK || 1);
    const boost = sweepBoost(px, py);
    const spr = holding ? (ramp > .55 ? SPR.wine : SPR.gold) : SPR.teal;
    drawSprite(spr, px, py, sz * (4.2 + boost * 2), .5 + boost * .35);
    /* radar sweep ping: boost is already a pure function of w and this
       comet's position (via sweepAngle(w)), so it is drawn directly rather
       than spawning a transient (named fix); this is the one call site
       that was not week-delta based at all, since the sweep repeats every
       revolution rather than firing once. */
    if(!reduce && boost > .6){
      const su = (boost - .6) / .4;
      ring(px, py, 14 * (.5 + .5 * su), su * .5, 'rgba(94,234,212,.5)', 1);
    }
    ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
    ctx.fillStyle = holding ? mix(COL.timing_miss, failHex, ramp) : TEAL_HI;
    ctx.beginPath();
    ctx.moveTo(sz * 1.6, 0); ctx.lineTo(-sz, sz * .8);
    ctx.lineTo(-sz * .45, 0); ctx.lineTo(-sz, -sz * .8);
    ctx.closePath(); ctx.fill();
    /* bright nose */
    ctx.fillStyle = '#EAFFFB';
    ctx.beginPath(); ctx.arc(sz * .9, 0, sz * .34, 0, 6.2832); ctx.fill();
    ctx.restore();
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
    if(!reduce && done && Math.abs(w - e.resolve) < 1.2){
      drawSprite(e.outcome === 'used' ? SPR.tealHi : SPR.gold,
                 x + cw / 2, L.stripY + L.stripH / 2, 9, .8);
    }
  }
  label('EACH OF THE ' + n + ' EVALUATIONS, IN ORDER OF COMMISSION',
        L.stripX, L.stripY - 7, fit(8), INK3, 'left', 500, .5);
}

/* the exemplar callout: one named evaluation, its gate, and the arithmetic.
   Split in two, because the annotation names the very mechanism the page
   exists to explain and cannot be allowed to clip.

   drawExemplarMark draws only the ring around the comet, from INSIDE the
   camera transform (called from inside applyCamera() in draw()), since it
   marks a specific comet whose position is a data quantity that legitimately
   pans and zooms with the field.

   drawExemplarLabel draws the annotation text and its leader line AFTER the
   camera has been restored, in screen space, because act two's rightward
   camera drift plus its exemplar-tracking push-in (see aimCamera) can carry
   camera-space text well past the left edge of the viewport. Text is chrome,
   not a data mark, so it does not need to live inside the transform; only
   its leader line needs to know where the (transformed) comet ended up on
   screen, which drawExemplarMark records into EX_AT for it to read. */
let EX_AT = null;
function exemplarAt(e, w){
  const P = pathOf(e);
  const f = flight(e, w);
  if(f.st === 'hold') return bez(P, e.pHold);
  if(f.st === 'air') return bez(P, f.p);
  return bez(P, 1);
}
/* apply the exact same maths applyCameraLayer(1) bakes into the canvas
   transform, explicitly, so a world point's screen position can be computed
   from outside that transform rather than guessed at */
function worldToScreen(x, y){
  return { x: (x - CAM.x) * CAM.z + W / 2, y: (y - CAM.y) * CAM.z + Hh / 2 };
}
function drawExemplarMark(w, alpha){
  EX_AT = null;
  const e = FACT.ex;
  if(!e || alpha <= .01 || state.scen !== 'baseline' || L.narrow) return;
  if(w < e.commission) return;
  const at = exemplarAt(e, w);
  EX_AT = at;

  ctx.save(); ctx.globalAlpha = alpha;
  const r = Math.min(22, L.fh * .046);
  ctx.strokeStyle = 'rgba(245,158,11,.85)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(at.x, at.y, r, 0, 6.2832); ctx.stroke();
  ctx.restore();
}
function drawExemplarLabel(w, alpha){
  const e = FACT.ex;
  if(!e || alpha <= .01 || state.scen !== 'baseline' || L.narrow || !EX_AT) return;
  if(w < e.commission) return;
  const r = Math.min(22, L.fh * .046);
  const at = worldToScreen(EX_AT.x, EX_AT.y);

  ctx.save(); ctx.globalAlpha = alpha;

  /* the annotation lives in the open space under the unit, never over the
     gate column, so the leader line can be long without the text colliding.
     lx/ly are plain layout coordinates (not camera-transformed), so the box
     sits at a fixed, always-on-screen position regardless of camera pan. */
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

  /* the ring itself scales with the camera zoom (it is drawn inside the
     transform), so its on-screen radius is r * CAM.z; stop the leader line
     just short of that on-screen edge rather than the un-zoomed radius */
  ctx.strokeStyle = 'rgba(245,158,11,.38)'; ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(lx + tw + 9, ly + s * .4);
  ctx.lineTo(at.x - r * CAM.z - 4, at.y);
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
/* ACTS (with its cam/grade keyframes) is declared later in director.js, in
   the same script scope. Every caller of aimCamera (the frame loop, boot,
   the resize handler) lives in director.js and runs only after ACTS has
   been initialised, so referencing it directly here is safe. A helper that
   does typeof ACTS === 'undefined' would look like a safe guard but is not:
   a same-scope `const ACTS` sits in the temporal dead zone until that line
   runs, and `typeof` on a TDZ binding throws a ReferenceError rather than
   returning 'undefined', so such a guard would misfire instead of guarding. */
function aimCamera(){
  if(reduce){ CAM.tx = W / 2; CAM.ty = (L.top + L.bot) / 2; CAM.tz = 1; return; }
  /* W <= NARROW_BP, not L.narrow (W < NARROW_BP): the shell's own CSS
     breakpoint is inclusive of 780, so at exactly that width the chrome is
     already in phone/narrow mode (compact deck, relocated jump button,
     stacked act copy) while L.narrow would still say "wide". Camera zoom on
     top of that narrow chrome pushed content above the CAM.y centre
     (starting with GATE 1) upward on screen enough to collide with the
     relocated jump button on short landscape phones (found at 780x420, Act
     Two, zoom as mild as 1.002-1.05): matching the camera's cutoff to the
     CSS breakpoint removes the interaction at its source instead of
     fighting it with a layout offset. */
  if(W <= NARROW_BP || state.tower || state.act < 0 || !ACTS[state.act] || !ACTS[state.act].cam){
    CAM.tx = W / 2; CAM.ty = (L.top + L.bot) / 2; CAM.tz = 1; return;
  }
  const a = ACTS[state.act];
  const u = state.actU || 0;
  const k0 = a.cam[0], k1 = a.cam[1];
  let tz = lerp(k0.z, k1.z, u);
  let tx = lerp(k0.cx(), k1.cx(), u);
  let ty = lerp(k0.cy(), k1.cy(), u);

  /* act two: the plan calls for the camera to track the exemplar and push in
     when its gate shuts. The base keyframes above only drift right, so bias
     the target toward the exemplar's gate as the sim clock nears its
     win_close, and ease back out afterward. Restrained: focus is a
     symmetric hat centred on the closing week, and bias tops out at .5 of
     the way there, so this is a nudge on top of the drift, not a lock-on. */
  if(state.act === 1 && FACT.ex){
    const e = FACT.ex;
    const gap = Math.abs(state.wShown - e.win_close);
    const focus = clamp(1 - gap / 16, 0, 1);
    const bias = focus * focus * .5;
    const g = gateBox(e.user);
    tx = lerp(tx, g.x - L.gateW * .05, bias);
    ty = lerp(ty, g.cy, bias);
    tz = lerp(tz, k1.z + .08, bias);
  }

  CAM.tz = tz; CAM.tx = tx; CAM.ty = ty;
}
function stepCamera(dt){
  const k = reduce ? 1 : Math.min(1, dt * 4.2);
  CAM.z += (CAM.tz - CAM.z) * k;
  CAM.x += (CAM.tx - CAM.x) * k;
  CAM.y += (CAM.ty - CAM.y) * k;
}
function applyCameraLayer(par){
  const cx = W / 2 + (CAM.x - W / 2) * par;
  const cy = Hh / 2 + (CAM.y - Hh / 2) * par;
  const z = 1 + (CAM.z - 1) * par;
  ctx.translate(W / 2, Hh / 2);
  ctx.scale(z, z);
  ctx.translate(-cx, -cy);
}
function applyCamera(){ applyCameraLayer(1); }

/* =====================================================================
   the frame
   ===================================================================== */
function draw(){
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  background();
  drawAtmosphere(state.wShown);
  ctx.save();
  applyCamera();
  const w = state.wShown;
  drawSweep(w);
  drawHaze(w);
  drawGates(w);
  drawFlights(w);
  POOL.draw();
  drawUnit(w);
  drawExemplarMark(w, state.exAlpha || 0);
  drawGateScrim();
  ctx.restore();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawExemplarLabel(w, state.exAlpha || 0);
  scrims();
  drawGrade();
  drawStrip(w);
}
