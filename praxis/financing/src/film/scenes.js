// The ten scenes. makeFilm builds every picture once and returns draw(t), which paints the frame for the second t.
// Nothing here keeps time of its own: the same t gives the same frame, so the film can be stepped and rendered.
import { Dots, SAFE, TAU, clamp, mix, ease, easeOut, easeInOut, ramp, span, css, mixRgb, inks, platePicture, loosePicture, type, figures, wrap, widthOf } from './engine.js';
import { SIZE } from './timeline.js';
import { prepWorld, makeMap, makeMatrix, makeGold, zoomed } from './pictures.js';

const up = s => String(s).toUpperCase();
const RIGHT = SIZE - SAFE;
// the kinds of type: figures and titles in Bodoni, labels and sources in the mono face, sentences in Archivo
const ST = {
  src: { face: 'mono', size: 24, weight: 500, track: .08 },
  tag: { face: 'mono', size: 36, weight: 500, track: .13 },
  place: { face: 'mono', size: 20, weight: 600, track: .1 },
  line: { face: 'text', size: 40, weight: 600 },
  fig: { face: 'display', size: 224, weight: 600, track: -.012 }
};

// ctx: a 2D context of SIZE by SIZE. F: the facts. C: the cues. D: the evidence base, for the places on the map.
// world: world.json. plates: plates.json. tones: { id: Uint8Array } for plates 16, 08, 03 and 09.
export function makeFilm({ ctx, F, C, D, world, plates, tones }) {
  const meta = id => ({ ...plates.plates[id], w: plates.w, h: plates.h });
  const look = (id, extra = {}) => ({ ...inks(plates.plates[id].palette, plates.plates[id].gain == null ? 1 : plates.plates[id].gain), dots: 1, ...extra });
  const LOOK = { cover: look('16'), black: look('08'), faint: look('08', { dots: .5 }), navy: look('20'), teal: look('03'), red: look('09'), umber: look('01') };
  const NIGHT = [2, 3, 7];

  /* ---------- the pictures ---------- */
  const P16 = platePicture(tones['16'], meta('16')), P08 = platePicture(tones['08'], meta('08'));
  const P03 = platePicture(tones['03'], meta('03')), P09 = platePicture(tones['09'], meta('09'));
  const loose1 = loosePicture(7500, 11), loose2 = loosePicture(5200, 23, { r0: .9, r1: 2.1 });
  const W = prepWorld(world);
  const hubs = D.hubs.map(h => ({ lon: h.lon, lat: h.lat, w: Math.max(...h.cells.map(k => { const c = F.model.cells[k]; return c ? (c.w || 2) : 1; })) }));
  const mapA = makeMap(W, hubs, { lon: 19.5, lat: 12, k: 14.3, swell: .5 }), mapB = makeMap(W, hubs, { lon: -1.6, lat: 11, k: 100, swell: .8 });
  const MX = makeMatrix(F), GD = makeGold(F);
  const at = (map, h) => map.xy(h.lon, h.lat);
  const bamako = at(mapA, F.offensive.from), yemen = at(mapA, F.offensive.to), mali = mapA.outline(F.offensive.country);
  const swbf = at(mapB, F.herd.from), markets = F.herd.markets.map(h => ({ h, p: at(mapB, h) }));
  const cink = at(mapB, F.cink.place), togo = mapB.outline(F.cink.place.cc);
  // scene 8 closes on Cinkassé: the map ends z times as large with the town at (x, y), d seconds after t0
  const PUSH = { z: 2.3, x: 600, y: 322, t0: C.s8 + 1.0, d: 3.1 };
  const CLOSE = { z: PUSH.z, fx: cink[0], fy: cink[1], tx: PUSH.x, ty: PUSH.y };
  const mapClose = zoomed(mapB.picture, PUSH.z, cink[0], cink[1], PUSH.x, PUSH.y);

  /* ---------- the matrix through time ---------- */
  const lit = new Float32Array(MX.cells.length);
  const five = F.reach.direct.map(d => MX.cell(d.key));
  const litFive = MX.all(0); for (const c of five) litFive[c.i] = 1;
  // scene 3: the columns of ways to raise money light one after another, then the ways to move it
  const colLit = (t, c) => c < MX.nSrc ? ease(ramp(t, C.ten + c * .085, .4)) : ease(ramp(t, C.five + (c - MX.nSrc) * .12, .4));
  function matrixRise(t) { for (const c of MX.cells) lit[c.i] = colLit(t, c.c); return 1; }
  // scene 7: every link lit, all dark together, then the five within direct reach, one by one
  const day = t => 1 - ease(ramp(t, C.beyond, .45));
  const FIELD = .62;
  function matrixReach(t) {
    const d = day(t);
    for (const c of MX.cells) lit[c.i] = d;
    five.forEach((c, i) => { lit[c.i] = Math.max(d, ease(ramp(t, C.returns[i], .55))); });
    return Math.max(d, FIELD * ease(ramp(t, C.almost + .15, 1.7)));
  }
  // scene 8: the view closes on Cinkassé
  const pushView = t => { const q = easeInOut(ramp(t, PUSH.t0, PUSH.d)); return { z: mix(1, PUSH.z, q), x: mix(cink[0], PUSH.x, q), y: mix(cink[1], PUSH.y, q) }; };
  // the line of gold: how far it has come, and how far the view has opened
  const head = t => C.ride(t) * (GD.n - 1), opened = t => ramp(t, C.rideEnd + .05, C.pullEnd - C.rideEnd - .05);

  /* ---------- what the dots do ---------- */
  const STEPS = [
    { t0: .3, t1: 1.95, to: loose1, look: LOOK.black, amp: 130 },
    { t0: C.fifty - .1, t1: C.fifty + .85, to: P08, how: 'snap', look: LOOK.black, stagger: .22, amp: 26 },
    { t0: C.s2 - .15, t1: C.s2 + 1.25, to: mapA.picture, how: 'fall', look: LOOK.black },
    { t0: C.s3 - .15, t1: C.s3 + 1.15, to: MX.picture(MX.all(0)), look: LOOK.navy, live: (d, t) => MX.apply(d, lit, matrixRise(t)) },
    { t0: C.s4 - .15, t1: C.s4 + 1.2, from: MX.picture(MX.all(1)), to: P03, look: LOOK.teal },
    { t0: C.market - .3, t1: C.market + .7, to: mapB.picture, how: 'fall', look: LOOK.teal },
    { t0: C.s5 - .15, t1: C.s5 + 1.2, to: P09, look: LOOK.red },
    { t0: C.s6 - .6, t1: C.s6 + .5, to: GD.start, look: LOOK.umber, live: (d, t) => GD.apply(d, head(t), opened(t)) },
    { t0: C.s7 - .15, t1: C.s7 + 1.05, from: GD.full, to: MX.picture(MX.all(1)), look: LOOK.navy, live: (d, t) => MX.apply(d, lit, matrixReach(t)) },
    {
      t0: C.s8 - .15, t1: C.s8 + 1.1, from: MX.picture(litFive, FIELD), to: mapB.picture, how: 'fall', look: LOOK.teal,
      live: (d, t) => { const v = pushView(t), P = mapB.picture; for (let j = 0; j < P.n; j++) { d.x[j] = v.x + (P.x[j] - cink[0]) * v.z; d.y[j] = v.y + (P.y[j] - cink[1]) * v.z; d.r[j] = P.r[j] * v.z; } }
    },
    { t0: C.s9 - .3, t1: C.s9 + .9, from: mapClose, to: loose2, look: LOOK.faint },
    { t0: C.s10 - .1, t1: C.s10 + 1.5, to: P16, look: LOOK.cover, stagger: .5 }
  ];
  for (let i = 1; i < STEPS.length; i++) if (STEPS[i].t0 < STEPS[i - 1].t1) throw new Error(`the pictures of the film overlap at ${STEPS[i].t0.toFixed(2)} s: the take leaves too little time`);

  // the inks at one moment: those of the picture the dots are in, or on their way between two
  function lookAt(t) {
    let from = LOOK.cover, step = null;
    for (const s of STEPS) { if (t >= s.t0) { if (step) from = step.look; step = s; } else break; }
    if (!step) return from;
    const k = ease(ramp(t, step.t0, step.t1 - step.t0)), to = step.look, L = {};
    for (const key of ['ground', 'dot', 'paper', 'soft', 'rim']) L[key] = mixRgb(from[key], to[key], k);
    L.dots = mix(from.dots, to.dots, k);
    return L;
  }

  /* ---------- drawing helpers ---------- */
  let L = LOOK.cover;
  // one line of type. It is set smaller when it would leave the middle of the frame, so a longer name in a later
  // edition still fits.
  function txt(str, x, y, style, alpha, o = {}) {
    if (alpha <= .003 || !str) return 0;
    let s = { ...style, ...o }; const room = o.align === 'right' ? x - SAFE : o.align === 'center' ? 2 * Math.min(x - SAFE, RIGHT - x) : RIGHT - x;
    if (!o.free) { const w = widthOf(ctx, str, s); if (w > room + 1) s = { ...s, size: s.size * room / w }; }
    return type(ctx, str, x, y, { ...s, colour: o.soft ? L.soft : L.paper, alpha });
  }
  const src = (str, x, y, alpha, o = {}) => txt(up(str), x, y, ST.src, alpha, { soft: true, ...o });
  // fades in over d from t0, and leaves before `gone`
  const show = (t, t0, gone = Infinity, d = .45) => span(t, t0, gone, d, .32);
  const rise = (t, t0, by = 16) => (1 - easeOut(ramp(t, t0, .55))) * by;
  // how long each figure stands with its source, for the check that none is shown for less than two seconds
  const holds = [], hold = (name, from, to) => holds.push({ name, seconds: to - .32 - from });
  // a name on the map, on a slab of the ground so the dots do not run through it; it keeps to the middle of the frame
  function slabBox(str, x, y, align = 'left', style = ST.place) {
    const w = widthOf(ctx, str, style), padX = 10;
    const left = clamp(align === 'right' ? x - w : align === 'center' ? x - w / 2 : x, SAFE, RIGHT - w);
    return { left, x: left - padX, y: y - style.size - 3, w: w + 2 * padX, h: style.size + 12 };
  }
  function slab(str, x, y, alpha, align = 'left', style = ST.place) {
    if (alpha <= .003) return;
    const b = slabBox(str, x, y, align, style);
    ctx.fillStyle = css(L.ground, .86 * alpha);
    ctx.fillRect(b.x, b.y, b.w, b.h);
    type(ctx, str, b.left, y, { ...style, colour: L.paper, alpha });
  }
  /* the names of the countries on the close map: quieter than a place, with no slab. Each stands where
     pictures.js finds room for it, and the dots give way under it, so none runs through a letter. */
  const NAME_ST = { ...ST.place, weight: 500 };
  const nameRoom = n => ({ w: widthOf(ctx, up(n), NAME_ST), h: NAME_ST.size });
  const grow = (r, by) => ({ x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by });
  // a box of type on a map takes this much more than its rect: the veil over the borders is soft for this far
  const VEIL = 48;
  // x, y: the middle of the name in the frame
  const nameClear = (n, x, y, k) => ({ rect: { x: x - n.w / 2 - 6, y: y - n.h / 2 - 3, w: n.w + 12, h: n.h + 6 }, k, feather: 15 });
  const nameType = (n, x, y, alpha) => txt(up(n.n), x, y + NAME_ST.size * .36, NAME_ST, alpha, { align: 'center', soft: true, free: true });
  const disc = (x, y, r, alpha, colour = L.paper) => { if (alpha <= .003 || r <= 0) return; ctx.fillStyle = css(colour, alpha); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
  const ring = (x, y, r, alpha, width = 2.4, colour = L.paper) => { if (alpha <= .003 || r <= 0) return; ctx.strokeStyle = css(colour, alpha); ctx.lineWidth = width; ctx.setLineDash([]); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); };
  // a place: a point on a clear ground, so it stands out of the dots around it. open: a ring, for a place only believed
  const point = (x, y, r, alpha, open = false) => { disc(x, y, r + 6, alpha * .92, L.ground); if (open) ring(x, y, r, alpha, 2.8); else disc(x, y, r, alpha); };
  // rings that leave a point, one after another
  const pulses = (t, t0, x, y, { count = 3, gap = .38, life = 1.5, r0 = 9, r1 = 92 } = {}) => {
    for (let i = 0; i < count; i++) { const u = (t - t0 - i * gap) / life; if (u > 0 && u < 1) ring(x, y, mix(r0, r1, easeOut(u)), (1 - u) * .9, 2.6); }
  };
  // the part of the curve from a to b that is drawn at progress u; the curve bows as the flows on the map do
  function flow(a, b, u, { dash = null, width = 3, alpha = 1 } = {}) {
    if (u <= 0 || alpha <= .003) return null;
    const dx = b[0] - a[0], dy = b[1] - a[1], c = [(a[0] + b[0]) / 2 - dy * .16, (a[1] + b[1]) / 2 + dx * .16];
    const q = [mix(a[0], c[0], u), mix(a[1], c[1], u)], r = [mix(c[0], b[0], u), mix(c[1], b[1], u)], end = [mix(q[0], r[0], u), mix(q[1], r[1], u)];
    const path = () => { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(q[0], q[1], end[0], end[1]); ctx.stroke(); };
    ctx.lineCap = 'butt'; ctx.setLineDash([]);
    ctx.strokeStyle = css(L.ground, .78 * alpha); ctx.lineWidth = width + 7; path();
    ctx.strokeStyle = css(L.paper, alpha); ctx.lineWidth = width; ctx.setLineDash(dash || []); path(); ctx.setLineDash([]);
    return { end, mid: [(a[0] + 2 * c[0] + b[0]) / 4, (a[1] + 2 * c[1] + b[1]) / 4] };
  }
  const borders = (path, alpha, width = 1, colour = L.soft) => { if (alpha <= .003) return; ctx.strokeStyle = css(colour, alpha); ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.setLineDash([]); ctx.stroke(path); };
  // where type stands on a map, the borders give way as the dots do: the ground is laid over them with a soft edge
  function veil(box, k) {
    if (k <= .003) return;
    ctx.save(); ctx.filter = 'blur(26px)'; ctx.fillStyle = css(L.ground, k);
    ctx.fillRect(box.x - 22, box.y - 22, box.w + 44, box.h + 44); ctx.restore();
  }

  /* ---------- the scenes: what gives way to type, what lies under the dots, what lies over them ---------- */
  const SCENES = [];
  const scene = (n, def) => SCENES.push({ a: (n > 1 ? C['s' + n] : 0) - .7, b: n < 10 ? C['s' + (n + 1)] + .4 : C.end + 1, clears: () => [], under: () => {}, over: () => {}, ...def });

  /* 1: the ransom */
  {
    const gone = C.s2 - .2, BOX = { x: 70, y: 704, w: 650, h: 250 };
    hold('ransom', C.fifty + .3, gone);
    scene(1, {
      clears: t => [{ rect: BOX, k: show(t, C.fifty - .1, gone, .5) }],
      over(t) {
        txt(up(F.ransom.when), SAFE, 170, ST.tag, show(t, C.sept, gone, .6));
        // one hostage: one dot that keeps its place. One ransom: a ring closes round it.
        const one = ease(ramp(t, C.hostage, .35)) * (1 - ease(ramp(t, C.fifty - .12, .3)));
        disc(540, 520, 9 * one, one);
        ring(540, 520, mix(64, 24, easeOut(ramp(t, C.ransom, .6))), one * ease(ramp(t, C.ransom, .3)), 2.2);
        const n = Math.round(F.ransom.millions * easeOut(ramp(t, C.fifty, 1.05)));
        figures(ctx, `$${n}M`, SAFE - 8, 874, { ...ST.fig, size: 218, colour: L.paper, alpha: show(t, C.fifty - .04, gone, .22) });
        src(F.ransom.source, SAFE, 932, show(t, C.fifty + .3, gone));
      }
    });
  }

  /* 2: the offensive, and the share passed on */
  {
    const gone = C.s3 - .2, BOX = { x: 40, y: 806, w: 600, h: 180 };
    hold('offensive', C.offensive, gone);
    scene(2, {
      clears: t => [{ rect: BOX, k: show(t, C.monitors - .2, gone, .5) }],
      under(t) {
        const a = show(t, C.s2 + .5, gone, .8);
        borders(mapA.borders, .2 * a);
        borders(mali, .9 * a * ease(ramp(t, C.offensive - .1, .5)), 2.6, L.paper);
        veil(BOX, show(t, C.monitors - .2, gone, .5));
      },
      over(t) {
        const a = show(t, C.s2 + .9, gone);
        // the share that likely moved on: a broken line, since the monitors only believe it
        const drawn = easeInOut(ramp(t, C.share, C.yemen - C.share)), f = flow(bamako, yemen, drawn, { dash: [15, 12], width: 3.4, alpha: show(t, C.share, gone, .2) });
        point(bamako[0], bamako[1], 7.5, a);
        slab(up(F.offensive.from.n), bamako[0] - 16, bamako[1] + 42, a, 'left');
        pulses(t, C.offensive, bamako[0], bamako[1]);
        if (f) slab('LIKELY PASSED ON', f.mid[0], f.mid[1] + 54, show(t, C.believe, gone), 'center', { ...ST.place, size: 24 });
        const there = show(t, C.yemen - .15, gone, .35);
        point(yemen[0], yemen[1], 8, there, true);
        slab(up(F.offensive.to.n), yemen[0] + 14, yemen[1] - 28, there, 'right');
        txt(up(F.offensive.day), SAFE, 884, ST.tag, show(t, C.offensive, gone), { rise: rise(t, C.offensive) });
        src(F.offensive.source, SAFE, 934, show(t, C.monitors, gone));
      }
    });
  }

  /* the matrix, for scenes 3 and 7 */
  const NAME = { face: 'text', size: 20, weight: 500, stretch: 'condensed' };
  // rows: the share of each group's name that shows. heads: the same for each method. marks: how bright the rings are.
  function matrixType(rows, heads, regions, marks) {
    MX.groups.forEach((g, r) => txt(g.n, MX.X0 - 18, MX.rowY[r] + 7, NAME, rows(r), { align: 'right' }));
    MX.cols.forEach((m, c) => {
      const a = heads(c); if (a <= .003) return;
      ctx.save(); ctx.translate(MX.colX[c] - 4, MX.Y0 - 12); ctx.rotate(-52 * Math.PI / 180);
      txt(m.short, 0, 0, { ...NAME, size: 19 }, a, { soft: true, free: true }); ctx.restore();
    });
    if (regions > .003) {
      txt(up(MX.groups[0].reg), MX.X0 - 18, MX.Y0 - 14, { ...ST.place, size: 17 }, regions, { align: 'right', soft: true });
      for (const b of MX.breaks) txt(up(b.reg), MX.X0 - 18, b.y + 6, { ...ST.place, size: 17 }, regions, { align: 'right', soft: true });
    }
    // a ring for a link of older evidence, and a fine line round a screened one
    for (const c of MX.live) {
      const a = lit[c.i] * marks; if (a <= .003) continue;
      if (c.mode === 'ring') ring(c.x, c.y, c.R - .9, a, 1.9, L.dot);
      else if (c.mode === 'screen') ring(c.x, c.y, c.R - .4, a * .8, 1.1, L.dot);
    }
  }

  /* 3: sixteen groups, ten ways to raise, five ways to move */
  {
    const gone = C.s4 - .2, M = F.matrix;
    scene(3, {
      over(t) {
        const out = show(t, 0, gone);
        matrixType(r => ease(ramp(t, C.sixteen + r * .05, .4)) * out, c => colLit(t, c) * out, show(t, C.continents, gone), out);
        txt(`${M.groups} GROUPS`, SAFE, 152, ST.tag, show(t, C.sixteen, gone), { rise: rise(t, C.sixteen) });
        txt(`${M.raise} WAYS TO RAISE`, SAFE, 204, ST.tag, show(t, C.ten, gone), { rise: rise(t, C.ten) });
        txt(`${M.move} WAYS TO MOVE`, SAFE, 256, ST.tag, show(t, C.five, gone), { rise: rise(t, C.five) });
      }
    });
  }

  /* 4: what looks ordinary */
  {
    // the frieze stands at the foot of its plate, so the type stands above it. On the map the price stays there, and
    // what became of the herds stands at the foot.
    const gone = C.s5 - .2, cut = C.market + .55, drawn = Math.max(cut + .1, C.border - .15), TOP = { x: 40, y: 112, w: 860, h: 226 }, BOX = { x: 40, y: 760, w: 860, h: 230 };
    const mapOn = t => show(t, cut - .1, gone, .5), namesOn = t => show(t, cut, gone, .6);
    hold('taxes', C.tax + .25, C.half - .1); hold('half price', C.half + .25, gone); hold('livestock gone', cut + .5, gone);
    // where the place the herds leave and the three markets are named
    const from = [up(F.herd.from.n), swbf[0] - 150, swbf[1] + 48];
    const named = markets.map((k, i) => { const last = i === markets.length - 1; return [up(k.h.n), last ? k.p[0] + 18 : k.p[0] + 8, last ? k.p[1] + 32 : k.p[1] - 22, last ? 'left' : i ? 'right' : 'center']; });
    // what a line to a market covers: its two ends and the middle of its bow
    const flowBox = (a, b) => {
      const xs = [a[0], b[0], (a[0] + b[0]) / 2 - (b[1] - a[1]) * .08], ys = [a[1], b[1], (a[1] + b[1]) / 2 + (b[0] - a[0]) * .08], x = Math.min(...xs), y = Math.min(...ys);
      return grow({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }, 14);
    };
    // the countries are named where the type, the places and the lines leave them room
    const names = mapB.names({}, nameRoom, [grow(TOP, VEIL), grow(BOX, VEIL), ...[from, ...named].map(s => grow(slabBox(...s), 6)), ...markets.map(k => flowBox(swbf, k.p))]);
    let lines = null;
    scene(4, {
      clears: t => [{ rect: TOP, k: show(t, C.tax - .25, gone, .5) }, { rect: BOX, k: mapOn(t) }, ...names.map(n => nameClear(n, n.x, n.y, namesOn(t)))],
      under(t) {
        const a = namesOn(t);
        borders(mapB.borders, .62 * a, 1.5);
        for (const n of names) nameType(n, n.x, n.y, .78 * a);
        veil(TOP, mapOn(t)); veil(BOX, mapOn(t));
      },
      over(t) {
        // the three markets across the border
        const m = show(t, cut, gone, .4);
        markets.forEach((k, i) => flow(swbf, k.p, easeInOut(ramp(t, drawn + i * .16, .8)), { width: 3, alpha: m }));
        point(swbf[0], swbf[1], 8, m);
        slab(...from.slice(0, 3), m);
        markets.forEach((k, i) => {
          const a = show(t, drawn + .6 + i * .16, gone, .3), [str, x, y, align] = named[i];
          point(k.p[0], k.p[1], 6, a);
          slab(str, x, y, a, align);
        });
        // one line at a time, each with its source
        txt(F.tax.line, SAFE, 232, { ...ST.line, size: 46 }, show(t, C.tax, C.half - .1), { rise: rise(t, C.tax) });
        src(F.tax.source, SAFE, 290, show(t, C.tax + .25, C.half - .1));
        txt(F.herd.price, SAFE - 4, 240, { ...ST.fig, size: 120 }, show(t, C.half, gone), { rise: rise(t, C.half) });
        src(F.herd.priceSource, SAFE, 298, show(t, C.half + .25, gone));
        const style = { ...ST.line, size: 38, weight: 500 };
        lines = lines || wrap(ctx, F.herd.gone, style, 760);
        lines.forEach((line, i) => txt(line, SAFE, 884 - (lines.length - 1 - i) * 48, style, show(t, cut + .3, gone), { rise: rise(t, cut + .3) }));
        src(F.herd.goneSource, SAFE, 936, show(t, cut + .5, gone));
      }
    });
  }

  /* 5: the two largest yearly figures */
  {
    // the colonnade runs down to the right of its plate, so the figures stand at the head of the frame
    const gone = C.s6 - .65, BOX = { x: 30, y: 100, w: 1020, h: 440 }, swap = C.somalia - .1, label = { ...ST.src, size: 23 };
    // the range is the gap note's own sentence, and takes a second line when it is longer than the frame is wide
    let range = null;
    hold('ISWAP', C.m191 + .45, swap); hold('Al-Shabaab', C.m150 + .2, gone);
    scene(5, {
      clears: t => [{ rect: BOX, k: show(t, C.s5 + .5, gone, .6) }],
      over(t) {
        txt(up(F.iswap.label), SAFE, 156, label, show(t, C.s5 + 1.2, swap), { soft: true });
        txt(F.iswap.fig, SAFE - 8, 356, ST.fig, show(t, C.m191, swap, .2), { rise: rise(t, C.m191, 10) });
        txt(F.iswap.note, SAFE, 414, { ...ST.line, size: 36, weight: 500 }, show(t, C.m191 + .2, swap));
        range = range || wrap(ctx, up(F.iswap.range), { ...ST.src, size: 22 }, RIGHT - SAFE);
        range.forEach((line, i) => src(line, SAFE, 456 + i * 28, show(t, C.m191 + .45, swap), { size: 22 }));
        src(F.iswap.source, SAFE, 492 + (range.length - 1) * 24, show(t, C.m191 + .45, swap), { size: 22 });
        txt(up(F.shabaab.label), SAFE, 156, label, show(t, C.somalia + .1, gone), { soft: true });
        txt(F.shabaab.fig, SAFE - 8, 356, ST.fig, show(t, C.m150, gone, .2), { rise: rise(t, C.m150, 10) });
        src(F.shabaab.source, SAFE, 414, show(t, C.m150 + .2, gone));
      }
    });
  }

  /* 6: gold */
  {
    const gone = C.s7 - .2, G = F.gold, FIG = { face: 'display', weight: 600, track: -.01 }, DATE = { ...ST.place, size: 20, weight: 500 };
    hold('gold prices', C.pullEnd, gone); hold('gold and events', C.goldLine + .3, gone);
    scene(6, {
      over(t) {
        const h = head(t), cam = GD.camera(h, opened(t)), on = show(t, C.rideStart - .25, gone, .3), z = cam.z;
        const P = i => GD.place(cam, ...GD.point(i));
        // the foot of the chart, then the line as far as it has come
        const foot = GD.place(cam, GD.X0, GD.BASE), footEnd = GD.place(cam, GD.X1, GD.BASE);
        ctx.strokeStyle = css(L.soft, .3 * on); ctx.lineWidth = 1.2; ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(foot[0], foot[1]); ctx.lineTo(footEnd[0], footEnd[1]); ctx.stroke();
        ctx.strokeStyle = css(L.paper, on); ctx.lineWidth = 2.6 * Math.sqrt(z) + .6; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i <= Math.floor(h); i++) { const p = P(i); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
        const tip = P(h); ctx.lineTo(tip[0], tip[1]); ctx.stroke(); ctx.lineCap = 'butt';
        disc(tip[0], tip[1], 5 + 2.2 * z, on);
        // the three prices, each where it stands on the line
        const first = P(0), a0 = show(t, C.rideStart - .1, gone, .3);
        txt(up(G.firstAt), first[0], first[1] - 84, DATE, a0, { soft: true, free: true });
        txt(G.first, first[0] - 2, first[1] - 30, { ...FIG, size: 48 }, a0, { free: true });
        const top = P(G.peakIndex), a1 = show(t, C.peak - .05, gone, .2);
        txt(up(G.peakAt), top[0], top[1] - 104, DATE, a1, { soft: true, align: 'center', free: true });
        txt(G.peak, top[0], top[1] - 34, { ...FIG, size: 78 }, a1, { align: 'center', rise: rise(t, C.peak, 10), free: true });
        const last = P(GD.n - 1), a2 = show(t, C.rideEnd - .1, gone, .3);
        txt(G.last, last[0] + 20, last[1] + 14, { ...FIG, size: 46 }, a2, { free: true });
        txt(up(G.lastAt), last[0] + 21, last[1] + 44, DATE, a2, { soft: true, free: true });
        src(`${G.unit}. ${G.source}`, SAFE, 150, show(t, C.s6 + .5, gone), { size: 20 });
        // what the price goes with
        txt(`${G.line}. ${G.where}.`, SAFE, 898, { ...FIG, size: 48, weight: 500 }, show(t, C.goldLine, gone), { rise: rise(t, C.goldLine) });
        src(G.lineSource, SAFE, 946, show(t, C.goldLine + .3, gone));
      }
    });
  }

  /* 7: every link, the dark, and the five within direct reach */
  {
    const gone = C.s8 - .2, R = F.reach, levers = C.levers.map(lv => ({ ...lv, cells: R.direct.filter(d => d.heard === lv.heard) }));
    const rowLit = r => Math.max(0, ...five.filter(c => c.r === r).map(c => lit[c.i]));
    hold('links', C.links, C.beyond + .32); hold('direct reach', C.reach + .2, gone);
    scene(7, {
      over(t) {
        const d = day(t), settled = show(t, C.s7 + .55, gone), back = ease(ramp(t, C.almost, .6));
        matrixType(r => settled * Math.max(d, rowLit(r)), () => settled * d * .9, settled * d, settled);
        txt(`${R.links} LINKS`, SAFE, 160, ST.tag, show(t, C.links - .05, gone, .25) * d);
        src(R.source, SAFE, 210, Math.max(show(t, C.links, gone, .25) * d, show(t, C.reach + .2, gone)));
        txt(`${R.direct.length} WITHIN DIRECT REACH`, SAFE, 160, ST.tag, show(t, C.reach, gone) * back, { rise: rise(t, C.reach) });
        // each of the five keeps a fine ring once it is back, so it reads as a link and no stray dot
        five.forEach((c, i) => ring(c.x, c.y, c.R + 8, .5 * settled * ease(ramp(t, C.returns[i] + .2, .6)), 1.5));
        // each lever as it is named: its link on the matrix, and the name of the link
        levers.forEach((lv, k) => {
          const until = k + 1 < levers.length ? levers[k + 1].t0 - .05 : gone, a = show(t, lv.t0, until, .3);
          lv.cells.forEach((cellOf, i) => {
            const c = MX.cell(cellOf.key), many = lv.cells.length > 1;
            pulses(t, lv.t0, c.x, c.y, { count: 2, gap: .3, life: 1.1, r0: c.R + 8, r1: c.R + 40 });
            ring(c.x, c.y, c.R + 8, a, 2.2);
            txt(cellOf.name, SAFE, many ? 264 + i * 40 : 278, { ...ST.line, size: many ? 30 : 36 }, a);
          });
        });
      }
    });
  }

  /* 8: Cinkassé */
  {
    const gone = C.s9 - .35, K = F.cink, BOX = { x: 30, y: 620, w: 860, h: 370 }, num = n => n.toLocaleString('en-US');
    const boxOn = t => show(t, C.brokers - .5, gone, .6);
    hold('brokers', C.brokers + .3, C.trade - .12); hold('animals sold', C.trade, gone);
    // the town is named up and to the right of its point, clear of the border that runs east from it
    const town = up(`${K.place.n}, ${K.place.cc}`), townAt = v => [v.x + 20, v.y - 22], townOn = t => show(t, C.s8 + .9, gone);
    // The countries are named for the view the push ends on, and come in as it settles, riding the map to their places.
    // The town's own country is named with the town.
    const names = mapB.names(CLOSE, nameRoom, [grow(BOX, VEIL), grow(slabBox(town, ...townAt(PUSH)), 8), { x: PUSH.x - 18, y: PUSH.y - 18, w: 36, h: 36 }]).filter(n => n.n !== K.place.cc);
    const namesOn = t => show(t, PUSH.t0 + PUSH.d * .55, gone, PUSH.d * .45);
    const nameAt = (n, v) => [v.x + (n.mx - cink[0]) * v.z, v.y + (n.my - cink[1]) * v.z];
    scene(8, {
      // close in, the dots are large enough to show through the slab of the town's name, so they give way under it too
      clears: t => { const v = pushView(t), k = namesOn(t); return [{ rect: BOX, k: boxOn(t) }, { rect: slabBox(town, ...townAt(v)), k: townOn(t), feather: 10 }, ...names.map(n => nameClear(n, ...nameAt(n, v), k))]; },
      under(t) {
        const v = pushView(t), a = show(t, C.s8 + .6, gone, .6);
        ctx.save(); ctx.translate(v.x, v.y); ctx.scale(v.z, v.z); ctx.translate(-cink[0], -cink[1]);
        borders(mapB.borders, .62 * a, 1.5 / v.z); borders(togo, .8 * a, 2.2 / v.z, L.paper);
        ctx.restore();
        for (const n of names) nameType(n, ...nameAt(n, v), .78 * namesOn(t));
        veil(BOX, boxOn(t));
      },
      over(t) {
        const v = pushView(t), a = townOn(t);
        point(v.x, v.y, 8, a);
        pulses(t, C.s8 + 1.3, v.x, v.y, { count: 2, r1: 70 });
        slab(town, ...townAt(v), a);
        // the brokers, then the animals sold
        const one = show(t, C.brokers, C.trade - .12, .25), two = show(t, C.trade, gone, .25);
        const brokers = Math.round(mix(K.brokersBefore, K.brokersAfter, easeInOut(ramp(t, C.brokers + .15, 1.5))));
        figures(ctx, String(brokers), SAFE - 6, 806, { ...ST.fig, size: 190, colour: L.paper, alpha: one });
        txt(K.brokers, SAFE, 872, ST.line, one);
        const sold = Math.round(mix(K.soldBefore, K.sold, easeInOut(ramp(t, C.trade + .1, 1.5))) / 100) * 100;
        figures(ctx, num(sold), SAFE - 6, 806, { ...ST.fig, size: 190, colour: L.paper, alpha: two });
        txt(K.before, SAFE, 860, { ...ST.line, size: 34, weight: 500 }, two, { soft: true });
        txt(K.after, SAFE, 904, { ...ST.line, size: 34 }, two);
        src(K.source, SAFE, 950, show(t, C.brokers + .3, gone));
      }
    });
  }

  /* 9: what nobody has measured */
  {
    const gone = C.s10 - .15, style = { face: 'display', size: 68, weight: 500, track: -.005 }, words = C.gapWords;
    let set = null;
    scene(9, {
      over(t) {
        if (!set) {
          // each word where it stands in the wrapped line, so the sentence can come in as it is spoken
          set = []; const all = wrap(ctx, F.gap.line, style, 800), space = widthOf(ctx, 'a a', style) - 2 * widthOf(ctx, 'a', style); let k = 0;
          all.forEach((line, i) => { let x = 132; for (const w of line.split(' ')) { set.push({ w, x, y: 500 - (all.length - 1) * 46 + i * 92, t0: words[k] ? words[k].t0 : C.nobody }); x += widthOf(ctx, w, style) + space; k++; } });
        }
        const out = show(t, 0, gone);
        for (const s of set) txt(s.w, s.x, s.y, style, ease(ramp(t, s.t0 - .06, .4)) * out, { rise: rise(t, s.t0 - .06, 8) });
      }
    });
  }

  /* 10: the ledger, and the cover it came from */
  {
    const gone = C.typeOut, BOX = { x: 476, y: 364, w: 640, h: 560 }, X = 546, G = F.ledger, title = G.title.split(' '), foot = 602 + (title.length - 1) * 86;
    hold('ledger', C.sources, gone);
    scene(10, {
      clears: t => [{ rect: BOX, k: span(t, C.s10 + .2, gone + .5, .9, 1.0) }],
      over(t) {
        txt(`${G.records} RECORDS`, X, 436, ST.tag, show(t, C.records, gone), { rise: rise(t, C.records) });
        txt(`${G.sources} SOURCES`, X, 488, ST.tag, show(t, C.sources, gone), { rise: rise(t, C.sources) });
        const a = show(t, C.title, gone, .6);
        title.forEach((w, i) => txt(w, X - 4, 602 + i * 86, { face: 'display', size: 86, weight: 600, track: -.012 }, a, { rise: rise(t, C.title + i * .08, 14) }));
        txt(G.brand, X, foot + 64, { face: 'text', size: 30, weight: 800, track: .04 }, show(t, C.title + .5, gone));
        txt(G.address, X, foot + 108, { ...ST.src, size: 20, track: .01 }, show(t, C.title + .7, gone), { soft: true });
      }
    });
  }

  /* ---------- one frame ---------- */
  const dots = new Dots();
  function draw(t) {
    t = clamp(t, 0, C.end);
    L = lookAt(t);
    // scene 7 goes dark: the ground with the links
    const dark = t > C.beyond && t < C.s8 ? (1 - day(t)) * (1 - ease(ramp(t, C.almost, 2.2))) : 0;
    if (dark > 0) L = { ...L, ground: mixRgb(L.ground, NIGHT, dark) };
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.setLineDash([]);
    ctx.fillStyle = css(L.ground); ctx.fillRect(0, 0, SIZE, SIZE);
    const now = SCENES.filter(s => t >= s.a && t < s.b);
    for (const s of now) s.under(t);
    dots.at(t, P16, STEPS, now.flatMap(s => s.clears(t)));
    dots.draw(ctx, L.dot, { alpha: L.dots });
    for (const s of now) s.over(t);
  }
  return { draw, steps: STEPS.map(s => [s.t0, s.t1]), holds };
}
