
/* =====================================================================
   the acts
   Every figure below is pulled from FACT, which is computed from DATA at
   load. Nothing about the model is written into the copy by hand.
   ===================================================================== */
const B = FACT.baseline, R = FACT.redesign;
const f  = (v) => `<span class="fig">${v}</span>`;
const fb = (v) => `<span class="fig bad">${v}</span>`;

const ACTS = [
  { s0:0.00, s1:0.15, scen:'baseline', w:[0, 52],    lam:[0,0],   guard:()=>false, ex:0,
    cam:[{z:1.26, cx:()=>W*.34, cy:()=>L.src.y+L.fh*.10}, {z:1.02, cx:()=>W*.5, cy:()=>(L.top+L.bot)/2}],
    grade:{tint:'rgba(' + rgbOf(TEAL).join(',') + ',.04)', desat:0},
    no:'Act one · the commission',
    h:'Fifty-two evaluations | leave the building',
    p:`One every four weeks, each aimed at a real decision. The unit is busy and the
       commissioner is hopeful. Under baseline rules the median evaluation takes
       ${f(B.durMed + ' weeks')} to deliver.` },

  { s0:0.15, s1:0.40, scen:'baseline', w:[52, H-1],  lam:[0,0],   guard:()=>false, ex:1,
    cam:[{z:1.0, cx:()=>W*.5, cy:()=>(L.top+L.bot)/2}, {z:1.07, cx:()=>W*.58, cy:()=>(L.top+L.bot)/2}],
    grade:{tint:'rgba(' + rgbOf(COL.timing_miss).join(',') + ',.03)', desat:0},
    no:'Act two · the race',
    h:'Each one is racing | a gate that will close',
    p:`A gate glows while its window is open and goes dark the week it shuts. An
       evaluation still airborne when that happens enters a holding pattern. Across
       the run ${fb(B.late)} of the ${B.n} arrive after their gate has gone dark, a
       median of ${fb(B.lateMed + ' weeks')} late. Watch the right-hand column: the
       decisions are happening, but ${fb(B.ghost)} evaluations were aimed at nobody.` },

  { s0:0.40, s1:0.62, scen:'redesign', w:[0, H-1],   lam:[0,0],   guard:()=>false, ex:0,
    cam:[{z:1.0, cx:()=>W*.5, cy:()=>(L.top+L.bot)/2}, {z:1.0, cx:()=>W*.5, cy:()=>(L.top+L.bot)/2}],
    grade:{tint:'rgba(' + rgbOf(TEAL_HI).join(',') + ',.05)', desat:0},
    no:'Act three · the redesign',
    h:'Shorten the work. | Name the user.',
    p:`The same seeded run, rewound to week zero and replayed under redesign rules.
       Median delivery falls from ${B.durMed} weeks to ${f(R.durMed)}. Every evaluation
       now has a named user, the unassigned airspace empties, and ${f(R.used0)} of
       ${R.n} inform a decision.` },

  { s0:0.62, s1:0.77, scen:'redesign', w:[H-1, H-1], lam:[0,0.6], guard:()=>false, ex:0,
    cam:[{z:1.05, cx:()=>L.gateX+L.gateW*.2, cy:()=>L.gTop+L.gh*4.2}, {z:1.16, cx:()=>L.gateX+L.gateW*.3, cy:()=>L.gTop+L.gh*4.2}],
    grade:{tint:'rgba(' + rgbOf(COL.credibility_fail).join(',') + ',.06)', desat:.45},
    no:'Act four · the turn',
    h:'Arriving | is not enough',
    p:`What makes the redesign fast is involvement: the unit works alongside the user.
       That same involvement is what a sceptic discounts. Price independence at
       ${fb('&#955; = 0.60')} and a shutter falls across every gate.
       ${f(R.used0)} becomes ${fb(R.used6)}. Under baseline rules this dial changed
       nothing, because baseline evaluations were never close enough to anyone
       to be doubted.` },

  { s0:0.77, s1:0.89, scen:'redesign', w:[H-1, H-1], lam:[0.6,0.6], guard:(u)=>u>0.32, ex:0,
    cam:[{z:1.12, cx:()=>L.gateX+L.gateW*.25, cy:()=>L.gTop+L.gh*4.2}, {z:1.0, cx:()=>W*.5, cy:()=>(L.top+L.bot)/2}],
    grade:{tint:'rgba(' + rgbOf(TEAL).join(',') + ',.05)', desat:.1},
    no:'Act five · the guard',
    h:'Keep the closeness. | Protect the reading.',
    p:`Transparent method, pre-committed questions, arms-length quality assurance.
       The guard neutralises ${f('&#961; = 0.60')} of the discount without undoing the
       involvement that made the work fast. ${fb(R.used6)} returns to ${f(R.used6g)}.` }
];
const TOWER_S = ACTS[ACTS.length - 1].s1;

/* ---------- act panels ---------- */
const ROMAN = ['I','II','III','IV','V'];
const actsEl = document.getElementById('acts');
ACTS.forEach((a, i) => {
  const d = document.createElement('div');
  d.className = 'act'; d.id = 'act-' + i;
  d.dataset.roman = ROMAN[i] || '';
  d.innerHTML = `<p class="no">${a.no}</p><h2>${
    (a.h.includes('|') ? a.h.split('|') : [a.h]).map(t => `<span class="ln">${t.trim()}</span>`).join('')
  }</h2><p>${a.p}</p>`;
  actsEl.appendChild(d);
});

/* ---------- legend ---------- */
(() => {
  const k = document.getElementById('key');
  ORDER.forEach(o => {
    const s = document.createElement('span');
    s.innerHTML = `<i style="background:${COL[o]}"></i>${LABEL[o]}`;
    k.appendChild(s);
  });
})();

/* ---------- colophon table ---------- */
(() => {
  const tb = document.getElementById('ftab-b');
  const rows = [
    ['Have a named user',            B.named, R.named, 'hi'],
    ['Arrive after the gate has shut', B.late, R.late, 'lo'],
    ['Median weeks late, when late', B.lateMed, R.lateMed, 'lo'],
    ['Median weeks to deliver',      B.durMed, R.durMed, ''],
    ['Inform a decision, &#955; = 0',      B.used0, R.used0, 'hi'],
    ['Inform a decision, &#955; = 0.60',   B.used6, R.used6, 'lo'],
    ['Inform a decision, &#955; = 0.60 with the guard', B.used6g, R.used6g, 'hi']
  ];
  tb.innerHTML = rows.map(r =>
    `<tr><td>${r[0]}</td><td class="${r[3]==='lo'?'lo':''}">${r[1]}</td><td class="${r[3]||''}">${r[2]}</td></tr>`
  ).join('');
})();

/* =====================================================================
   HUD
   ===================================================================== */
const el = {
  wk: document.getElementById('wk'), scen: document.getElementById('scen'),
  land: document.getElementById('t-land'), air: document.getElementById('t-air'),
  hold: document.getElementById('t-hold'), div: document.getElementById('t-div'),
  use: document.getElementById('t-use'), as: document.getElementById('t-as'),
  bel: document.getElementById('t-bel'),
  tc: document.getElementById('tc-i'),
  cue: document.getElementById('cue'),
  deck: document.getElementById('tower-controls'), live: document.getElementById('live'),
  lam: document.getElementById('lam'), lamV: document.getElementById('lam-v'),
  guard: document.getElementById('guard'), scrub: document.getElementById('scrub'),
  scrubV: document.getElementById('scrub-v'), play: document.getElementById('play'),
  playIcon: document.getElementById('play-icon'), jump: document.getElementById('jump'),
  wrap: document.getElementById('stage-wrap')
};

/* hoisted rather than defined inside hud(), which runs every animation
   frame: a fresh closure sixty times a second buys nothing here. */
function setT(node, v){
  if(node.textContent !== String(v)){
    node.textContent = v;
    node.classList.remove('tick'); void node.offsetWidth; node.classList.add('tick');
  }
}

let lastAct = -1;
function hud(){
  const w = state.wShown;
  el.wk.firstChild.nodeValue = pad3(w);
  el.tc.style.width = (w / (H - 1) * 100) + '%';
  el.scen.textContent = state.scen === 'redesign' ? 'Full redesign' : 'Baseline rules';
  el.scen.classList.toggle('redesign', state.scen === 'redesign');
  const c = census(w);
  setT(el.air, c.air); setT(el.hold, c.hold);
  setT(el.land, c.intime); setT(el.div, c.late); setT(el.use, c.used);
  /* same source, same rounding, same cadence as the canvas readout this
     replaces (see drawUnit in stage.js): BELIEF[scen] sampled at the shown
     week, once per frame */
  const bel = BELIEF[state.scen][clamp(Math.round(w), 0, H - 1)] || 0;
  setT(el.bel, bel.toFixed(2));
  el.as.textContent = pad3(w);
  el.lamV.textContent = state.lam.toFixed(2);
  el.guard.setAttribute('aria-pressed', String(state.guard));
  el.guard.textContent = state.guard ? 'Guard on' : 'Guard off';
  el.lam.value = state.lam;
  el.scrub.value = Math.round(w);
  el.scrubV.textContent = pad3(w);
  document.getElementById('sc-baseline').setAttribute('aria-pressed', String(state.scen === 'baseline'));
  document.getElementById('sc-redesign').setAttribute('aria-pressed', String(state.scen === 'redesign'));

  if(state.act !== lastAct){
    lastAct = state.act;
    ACTS.forEach((a, i) => document.getElementById('act-' + i)
      .classList.toggle('on', i === state.act && !state.tower));
    if(!state.tower && ACTS[state.act]){
      const a = ACTS[state.act];
      el.live.textContent = a.no + '. ' + a.h.replace(/\s*\|\s*/g, ' ') + '. ' +
        a.p.replace(/<[^>]+>/g, '').replace(/&#955;/g, 'lambda')
           .replace(/&#961;/g, 'rho').replace(/\s+/g, ' ').trim();
    }

    /* count the act's figures up from zero on entry. Each figure's true target
       is captured once, in a data attribute, the first time this ever runs for
       that node: if a viewer scrolls back into an act mid count-up the live
       textContent is a partial value, and re-reading it as a fresh target would
       leave the figure permanently short. Every restart also bumps a generation
       token so a stale in-flight tick recognises itself as superseded and stops
       writing, rather than fighting a newer count-up over the same node. */
    const panel = document.getElementById('act-' + state.act);
    if(panel && !reduce){
      panel.querySelectorAll('.fig').forEach(fg => {
        if(fg.dataset.target === undefined){
          const m = fg.textContent.match(/^(\d+)(.*)$/);
          if(!m) return;
          fg.dataset.target = m[1];
          fg.dataset.tail = m[2];
        }
        const target = parseInt(fg.dataset.target, 10), tail = fg.dataset.tail;
        if(target < 2) return;
        /* pad the in-flight value with leading zeros to the target's own digit
           count, so the element's text is the same width on every frame: at a
           narrow viewport a shrinking digit count reflows the act paragraph by
           a line, which briefly overlaps the tally ribbon below it. .fig is
           already tabular-nums, so a constant digit count makes the element
           width exactly constant. The last frame equals target itself, whose
           string is already 'digits' long, so no unpadding step is needed. */
        const digits = fg.dataset.target.length;
        const gen = (fg._figGen = (fg._figGen || 0) + 1);
        const t0 = performance.now(), dur = 700;
        (function tick(now){
          if(fg._figGen !== gen) return;
          const u = clamp((now - t0) / dur, 0, 1);
          const v = Math.round(target * (1 - Math.pow(1 - u, 3)));
          fg.textContent = String(v).padStart(digits, '0') + tail;
          if(u < 1) requestAnimationFrame(tick);
        })(t0);
      });
    }
  }
}

/* In free play the act never changes, so the live region has to be driven by
   the controls instead. Without this it keeps announcing the last act's state,
   which goes stale the moment anyone touches the deck. */
function announce(){
  if(!state.tower) return;
  const c = census(state.wShown);
  el.live.textContent =
    'Free play. Week ' + pad3(state.wShown) + ' of ' + H + ', ' +
    (state.scen === 'redesign' ? 'full redesign' : 'baseline') + ' rules, ' +
    'independence discount ' + state.lam.toFixed(2) + ', ' +
    'guard ' + (state.guard ? 'on' : 'off') + '. ' +
    c.used + ' of ' + DATA.scenarios[state.scen].evals.length +
    ' evaluations have informed a decision.';
}

/* =====================================================================
   scroll director
   ===================================================================== */
const SCROLL_VH = reduce ? 360 : 660;
el.wrap.style.height = SCROLL_VH + 'vh';

let towerEntered = false;
function scrollProgress(){
  const r = el.wrap.getBoundingClientRect();
  const span = Math.max(1, el.wrap.offsetHeight - window.innerHeight);
  return clamp(-r.top / span, 0, 1);
}

function director(){
  if(state.tower) return;
  const s = scrollProgress();

  if(s >= TOWER_S){ enterTower(); return; }

  let i = 0;
  for(let k = 0; k < ACTS.length; k++){ if(s >= ACTS[k].s0) i = k; }
  const a = ACTS[i];
  const u = clamp((s - a.s0) / Math.max(1e-6, a.s1 - a.s0), 0, 1);
  const eu = ease(u);

  state.act = i;
  state.actU = eu;
  state.exAlpha = a.ex ? clamp((u - .12) * 3.2, 0, 1) : 0;

  const scenChanged = state.scen !== a.scen;
  const lam = lerp(a.lam[0], a.lam[1], eu);
  const guard = a.guard(u);
  if(scenChanged || Math.abs(lam - state.lam) > 1e-4 || guard !== state.guard){
    state.scen = a.scen; state.lam = lam; state.guard = guard;
    rebuild();
  }
  state.w = lerp(a.w[0], a.w[1], eu);

  el.cue.style.opacity = s > .04 ? '0' : '1';
}

function enterTower(){
  if(state.tower) return;
  state.tower = true;
  if(!towerEntered){
    towerEntered = true;
    const a = ACTS[ACTS.length - 1];
    state.scen = a.scen; state.lam = a.lam[1]; state.guard = true; state.w = a.w[1];
    rebuild();
  }
  state.act = -1; lastAct = -2; state.exAlpha = 0;
  ACTS.forEach((_, i) => document.getElementById('act-' + i).classList.remove('on'));
  el.deck.classList.add('on');
  el.cue.style.opacity = '0';
  el.jump.textContent = 'Back to the top';
  announce();
}
function leaveTower(){
  if(!state.tower) return;
  state.tower = false; setPlaying(false);
  el.deck.classList.remove('on');
  el.jump.textContent = 'Skip to free play';
  lastAct = -1;
}

/* Free play is a mode, not a scroll position. Leaving it throws away whatever
   the viewer has dialled in, so it takes a deliberate scroll back up the page,
   not the incidental nudge that a resize or a focus jump produces. */
const TOWER_EXIT = TOWER_S - .05;
window.addEventListener('scroll', () => {
  const s = scrollProgress();
  if(s < TOWER_EXIT) leaveTower();
  director();
}, { passive:true });

/* =====================================================================
   the tower: free play
   ===================================================================== */
function setPlaying(p){
  state.playing = p;
  el.playIcon.innerHTML = p ? '<path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/>'
                            : '<path d="M4 2.5v11l9-5.5z"/>';
  el.play.setAttribute('aria-label', p ? 'Pause' : 'Play');
}
el.play.addEventListener('click', () => {
  if(!state.tower) return;
  if(state.w >= H - 1) state.w = 0;
  setPlaying(!state.playing);
  if(!state.playing) announce();
});
el.lam.addEventListener('input', e => {
  state.lam = parseFloat(e.target.value); rebuild(); hud(); announce();
});
el.guard.addEventListener('click', () => { state.guard = !state.guard; rebuild(); hud(); announce(); });
el.scrub.addEventListener('input', e => {
  state.w = parseFloat(e.target.value); state.wShown = state.w; setPlaying(false); hud(); announce();
});
document.getElementById('sc-baseline').addEventListener('click', () => {
  state.scen = 'baseline'; rebuild(); hud(); announce();
});
document.getElementById('sc-redesign').addEventListener('click', () => {
  state.scen = 'redesign'; rebuild(); hud(); announce();
});
el.jump.addEventListener('click', () => {
  if(state.tower){ window.scrollTo({ top:0, behavior: reduce ? 'auto' : 'smooth' }); return; }
  const span = el.wrap.offsetHeight - window.innerHeight;
  /* land solidly inside the tower band, not on its very edge, so a smooth
     scroll that undershoots does not drop straight back into act five */
  window.scrollTo({ top: el.wrap.offsetTop + span * (TOWER_S + (1 - TOWER_S) * .55),
                    behavior: reduce ? 'auto' : 'smooth' });
});

window.addEventListener('keydown', e => {
  if(!state.tower) return;
  const tag = (e.target.tagName || '').toLowerCase();
  if(tag === 'input' && e.key !== 'g') return;
  if(e.key === ' '){ e.preventDefault(); el.play.click(); }
  else if(e.key === 'ArrowRight'){ e.preventDefault(); state.w = clamp(state.w + (e.shiftKey?10:1), 0, H-1); state.wShown = state.w; setPlaying(false); hud(); announce(); }
  else if(e.key === 'ArrowLeft'){ e.preventDefault(); state.w = clamp(state.w - (e.shiftKey?10:1), 0, H-1); state.wShown = state.w; setPlaying(false); hud(); announce(); }
  else if(e.key === 'g' || e.key === 'G'){ state.guard = !state.guard; rebuild(); hud(); announce(); }
});

/* =====================================================================
   loop
   ===================================================================== */
let last = null;
function frame(now){
  if(last == null) last = now;
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  T += dt;

  if(state.tower && state.playing){
    state.w += dt * 11;
    if(state.w >= H - 1){ state.w = H - 1; setPlaying(false); }
    state.wShown = state.w;
  } else {
    /* ease the shown week toward the scroll target so the field never snaps.
       Act three opens by rewinding the sim clock from week 207 to week 0: at
       the ordinary rate that gap closes in a couple of frames and reads as a
       cut, not a rewind, so a large backward jump eases much more slowly and
       stays visible as the counter spinning down (see drawGrade's scanlines).
       The decay is expressed as a per-second time constant, not a fixed
       per-frame fraction: a fraction tuned by eye at 60fps would complete
       the whole rewind in half the wall-clock time on a 120Hz display, and
       measurement here showed it collapsing to well under 300ms on an
       uncapped headless run, too fast to read as anything but a cut. The
       constants below are chosen so that at a reference 60fps this reduces
       to exactly the .045 / .18 per-frame fractions the rewind was tuned
       against, but the wall-clock duration now holds regardless of the
       display's refresh rate. */
    const gap = state.w - state.wShown;
    const rate = reduce ? 1e6 : (gap < -40 ? 2.8 : 12);
    state.wShown += gap * (1 - Math.exp(-rate * dt));
    if(Math.abs(gap) < .02) state.wShown = state.w;
  }

  aimCamera();
  stepCamera(dt);
  POOL.update(dt);
  draw();
  hud();
  requestAnimationFrame(frame);
}

/* =====================================================================
   boot
   ===================================================================== */
function boot(){
  layout();
  director();
  state.wShown = state.w;
  CAM.x = CAM.tx = W / 2; CAM.y = CAM.ty = (L.top + L.bot) / 2; CAM.z = CAM.tz = 1;
  aimCamera(); CAM.x = CAM.tx; CAM.y = CAM.ty; CAM.z = CAM.tz;
  requestAnimationFrame(frame);
}

let rt = null;
window.addEventListener('resize', () => {
  clearTimeout(rt);
  rt = setTimeout(() => { layout(); aimCamera(); }, 90);
});

if(document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layout(); });
boot();
