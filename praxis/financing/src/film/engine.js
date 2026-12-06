// The film's drawing kit: one pool of halftone dots that every picture is made of, and the type set over them.
// Everything here is a function of the time it is given, so a frame drawn twice is the same frame.
import { coverLayout, dotSize, clearScale, rankOrder } from '../shared/plate-layout.js';
import { SIZE } from './timeline.js';

export const N = 27600;         // dots in the pool: the cells of a plate that a square frame shows, with a few to spare
export const SAFE = SIZE * .1;  // type keeps this far from every edge
export const TAU = Math.PI * 2;
const EDGE = .4, BRIGHT = .96;  // a dot's soft edge and its ink, as the page prints a still (src/app/plate2d.js)

/* ---------- numbers ---------- */
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const ease = k => k * k * (3 - 2 * k);
export const easeOut = k => 1 - Math.pow(1 - k, 3);
export const easeInOut = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
export const snap = k => k >= 1 ? 1 : 1 - Math.pow(2, -9 * k);
// 0 before t0, 1 from t0 + d on
export const ramp = (t, t0, d) => clamp((t - t0) / d);
// in over `inn` from t0, out over `out` up to t1; t1 of Infinity never leaves
export const span = (t, t0, t1 = Infinity, inn = .45, out = .4) => Math.min(ease(ramp(t, t0, inn)), t1 === Infinity ? 1 : 1 - ease(ramp(t, t1 - out, out)));
// a number in [0, 1) that is fixed for a dot and a channel
export function rnd(i, k) {
  let x = Math.imul(i + 1, 0x9E3779B1) ^ Math.imul(k + 7, 0x85EBCA6B);
  x ^= x >>> 15; x = Math.imul(x, 0x2C1B3C6D); x ^= x >>> 12; x = Math.imul(x, 0x297A2D39); x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}

/* ---------- colour ---------- */
const toLinear = c => c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4);
const toSRGB = c => c <= .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055;
export const rgb = hex => { const n = parseInt(String(hex).slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
export const css = (c, a = 1) => a >= 1 ? `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})` : `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${Math.max(0, a).toFixed(3)})`;
export const mixRgb = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
// a colour with its light scaled by k, in linear light
export const dim = (c, k) => c.map(v => 255 * Math.min(1, toSRGB(toLinear(v / 255) * k)));
// The inks of a picture: the ground, the dots, the type and the quieter type.
export const inks = (palette, gain = 1) => ({ ground: rgb(palette.ink4), dot: dim(rgb(palette.paper), BRIGHT * gain), paper: rgb(palette.paper), soft: rgb(palette.paperSoft), rim: rgb(palette.rim), ink: rgb(palette.ink) });

/* ---------- pictures as dots ---------- */
// A picture is { x, y, r, n }: the place and radius of its first n dots, largest tone first. drift makes them float.
const blank = () => ({ x: new Float32Array(N), y: new Float32Array(N), r: new Float32Array(N), n: 0, drift: 0 });

// A plate printed to cover the frame, by the page's own layout: the brightest cell is dot 0.
export function platePicture(tone, meta) {
  const P = blank(), L = coverLayout(SIZE, SIZE, meta.w, meta.h, meta.pos || [.5, .5]), { pitch } = L;
  for (const i of rankOrder(tone)) {
    const x = L.left + (i % meta.w + .5) * pitch, y = L.top + (Math.floor(i / meta.w) + .5) * pitch;
    if (x < -pitch || x > SIZE + pitch || y < -pitch || y > SIZE + pitch) continue;
    const rad = dotSize(tone[i] / 255, pitch) / 2 - EDGE;
    if (rad < .25) continue;
    if (P.n >= N) throw new Error('the plate needs more dots than the pool holds');
    P.x[P.n] = x; P.y[P.n] = y; P.r[P.n++] = rad;
  }
  return P;
}
// Dots let go of their picture: count of them, small, anywhere in the frame, floating.
export function loosePicture(count, seed, { r0 = 1.3, r1 = 2.9, drift = 1 } = {}) {
  const P = blank(); P.n = Math.min(N, count); P.drift = drift;
  for (let j = 0; j < P.n; j++) { P.x[j] = rnd(j, seed) * SIZE; P.y[j] = rnd(j, seed + 1) * SIZE; P.r[j] = mix(r0, r1, Math.pow(rnd(j, seed + 2), 2.2)); }
  return P;
}
// Any list of sites [x, y, r], in the order given. A picture drawn again with other radii keeps each dot in its place.
export function fixedPicture(sites) {
  if (sites.length > N) throw new Error(`a picture of ${sites.length} dots is more than the pool holds`);
  const P = blank(); P.n = sites.length;
  for (let j = 0; j < P.n; j++) { P.x[j] = sites[j][0]; P.y[j] = sites[j][1]; P.r[j] = sites[j][2]; }
  return P;
}
// Any list of sites [x, y, r], largest first, so the large dots of one picture become the large dots of the next.
export const sitesPicture = sites => fixedPicture(sites.slice().sort((a, b) => b[2] - a[2]));
export const EMPTY = blank();

// the share of a dot that is left beside a rect: none inside it, all of it `feather` pixels away, along the S curve
// the page's own clearScale follows
function closeScale(x, y, rect, feather) {
  const dx = Math.max(rect.x - x, 0, x - (rect.x + rect.w)), dy = Math.max(rect.y - y, 0, y - (rect.y + rect.h));
  const t = Math.min(1, Math.hypot(dx, dy) / feather);
  return t * t * (3 - 2 * t);
}

// The pool at one moment: where each dot is and how large.
export class Dots {
  constructor() { this.x = new Float32Array(N); this.y = new Float32Array(N); this.r = new Float32Array(N); this.n = 0; }
  // steps: [{ t0, t1, to, from, how, amp, stagger, live }] in order of time; first: the picture before the first step.
  // how: 'drift' eases out and in, 'snap' lands fast, 'fall' drops. from: the picture the dots leave, when the one
  // before has changed since it settled. live(dots, t): moves the settled dots of a picture that is alive.
  // clears: [{ rect, k, feather }], where dots give way to type by the share k. A rect with a feather of its own is a
  // small one, round a name on a map: the dots are whole again that many pixels from it, where the page's wide feather
  // would dim the map all round the name.
  at(t, first, steps, clears = []) {
    let from = first, step = null;
    for (const s of steps) { if (t >= s.t0) { if (step) from = step.to; step = s; } else break; }
    if (!step) this.rest(from, t);
    else if (t >= step.t1) { this.rest(step.to, t); if (step.live) step.live(this, t); }
    else this.between(step.from || from, step, t);
    for (const c of clears) {
      if (!(c.k > 0)) continue;
      const left = c.feather ? (x, y) => closeScale(x, y, c.rect, c.feather) : (x, y) => clearScale(x, y, c.rect);
      for (let j = 0; j < this.n; j++) if (this.r[j] > 0) this.r[j] *= 1 - c.k * (1 - left(this.x[j], this.y[j]));
    }
    return this;
  }
  rest(P, t) {
    this.n = P.n;
    for (let j = 0; j < P.n; j++) { this.x[j] = P.x[j] + (P.drift ? floatX(j, t, P.y[j]) * P.drift : 0); this.y[j] = P.y[j] + (P.drift ? floatY(j, t, P.x[j]) * P.drift : 0); this.r[j] = P.r[j]; }
  }
  between(A, step, t) {
    const B = step.to, u = (t - step.t0) / (step.t1 - step.t0), S = step.stagger == null ? .45 : step.stagger, amp = step.amp == null ? 70 : step.amp;
    const curve = step.how === 'snap' ? snap : step.how === 'fall' ? (k => k * k * (3 - 2 * k)) : easeInOut;
    this.n = Math.max(A.n, B.n);
    for (let j = 0; j < this.n; j++) {
      const inA = j < A.n, inB = j < B.n, ang = rnd(j, 31) * TAU, far = 60 + 150 * rnd(j, 32);
      // a dot with no place in one of the two pictures comes from, or leaves for, somewhere near its place in the other
      let ax, ay, bx, by;
      if (inA) { ax = A.x[j] + (A.drift ? floatX(j, t, A.y[j]) * A.drift : 0); ay = A.y[j] + (A.drift ? floatY(j, t, A.x[j]) * A.drift : 0); }
      if (inB) { bx = B.x[j] + (B.drift ? floatX(j, t, B.y[j]) * B.drift : 0); by = B.y[j] + (B.drift ? floatY(j, t, B.x[j]) * B.drift : 0); }
      if (!inA) { ax = bx + Math.cos(ang) * far; ay = by + Math.sin(ang) * far; }
      if (!inB) { bx = ax + Math.cos(ang) * far; by = ay + Math.sin(ang) * far + (step.how === 'fall' ? 140 : 0); }
      const uj = clamp(u * (1 + S) - S * rnd(j, 33)), e = curve(uj), w = Math.sin(Math.PI * uj);
      const side = (rnd(j, 34) - .5) * 2, swirl = Math.sin(t * (1.1 + rnd(j, 35)) + rnd(j, 36) * TAU);
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
      // off the straight line by a share of the distance, to one side, and a little loose in time
      const off = w * (amp * side + 18 * swirl) * Math.min(1, len / 240 + .25);
      this.x[j] = ax + dx * e - dy / len * off;
      this.y[j] = ay + dy * e + dx / len * off + (step.how === 'fall' ? w * 46 : 0);
      this.r[j] = mix(inA ? A.r[j] : 0, inB ? B.r[j] : 0, e) * (inA && inB ? 1 - .28 * w : 1);
    }
  }
  draw(ctx, colour, { alpha = 1 } = {}) {
    ctx.fillStyle = css(colour, alpha);
    for (let j0 = 0; j0 < this.n; j0 += 3000) {
      ctx.beginPath();
      for (let j = j0, end = Math.min(this.n, j0 + 3000); j < end; j++) {
        const r = this.r[j]; if (r < .3) continue;
        const x = this.x[j], y = this.y[j];
        if (x < -r || y < -r || x > SIZE + r || y > SIZE + r) continue;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
      }
      ctx.fill();
    }
  }
}
// how far a floating dot stands from its place at time t: a slow orbit of its own on a slower tide across the frame
const floatX = (j, t, y) => 20 * Math.sin(t * (.21 + .3 * rnd(j, 41)) + rnd(j, 42) * TAU) + 26 * Math.sin(t * .13 + y * .006 + 1.7);
const floatY = (j, t, x) => 20 * Math.cos(t * (.19 + .3 * rnd(j, 43)) + rnd(j, 44) * TAU) + 22 * Math.cos(t * .11 + x * .005 + .4);

/* ---------- type ---------- */
export const FACE = {
  display: '"Bodoni Moda","Bodoni 72",Didot,"Times New Roman",serif',
  text: 'Archivo,"Helvetica Neue",Arial,sans-serif',
  mono: '"JetBrains Mono",ui-monospace,Consolas,monospace'
};
const fontOf = o => `${o.weight || 500} ${o.size}px ${FACE[o.face || 'text']}`;
function setType(ctx, o) {
  ctx.font = fontOf(o);
  ctx.letterSpacing = ((o.track || 0) * o.size).toFixed(2) + 'px';
  ctx.fontStretch = o.stretch || 'normal';
  ctx.textBaseline = o.baseline || 'alphabetic';
}
// the width of a line as it will be set
export function widthOf(ctx, str, o) {
  if (o.face === 'display' && str.includes('+')) { const w = runsOf(ctx, str, o).reduce((sum, r) => sum + r.w, 0) - (o.track || 0) * o.size; ctx.letterSpacing = '0px'; return w; }
  setType(ctx, o); const w = ctx.measureText(str).width - (o.track || 0) * o.size; ctx.letterSpacing = '0px'; return w;
}
// Bodoni's hairlines are drawn for print. The film is shown at a third of its size on a phone, where they are lost and
// a 4 reads as a 1, so small Bodoni is set with a fine line of its own ink round each letter.
const inked = o => o.face === 'display' ? (o.size < 100 ? 1.5 : 2.2) : 0;
function put(ctx, str, x, y, o) {
  ctx.fillText(str, x, y);
  const w = inked(o); if (w) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.setLineDash([]); ctx.strokeText(str, x, y); }
}
// Sets one line. o: { face, size, weight, track (in ems), stretch, colour [r,g,b], alpha, align, rise (px it has still to climb) }.
export function type(ctx, str, x, y, o) {
  const a = o.alpha == null ? 1 : o.alpha; if (a <= .003 || !str) return 0;
  if (o.face === 'display' && str.includes('+')) return typePlus(ctx, str, x, y, o, a);
  setType(ctx, o);
  ctx.fillStyle = css(o.colour, a);
  const w = ctx.measureText(str).width - (o.track || 0) * o.size, left = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
  ctx.textAlign = 'left';
  put(ctx, str, left, y + (o.rise || 0), o);
  ctx.letterSpacing = '0px';
  return w;
}
// Bodoni's plus is two hairlines, and at the size of a phone the upright one is lost and the sign reads as a minus.
// A plus in a line of Bodoni is set in Archivo, whose strokes are even.
const plusOf = o => ({ ...o, face: 'text', weight: 400, size: o.size * .8, track: 0 });
const runsOf = (ctx, str, o) => str.split(/(\+)/).filter(Boolean).map(s => { const style = s === '+' ? plusOf(o) : o; setType(ctx, style); return { s, style, w: ctx.measureText(s).width }; });
function typePlus(ctx, str, x, y, o, a) {
  const runs = runsOf(ctx, str, o), w = runs.reduce((sum, r) => sum + r.w, 0) - (o.track || 0) * o.size;
  let at = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
  ctx.fillStyle = css(o.colour, a); ctx.textAlign = 'left';
  for (const r of runs) { setType(ctx, r.style); put(ctx, r.s, at, y + (o.rise || 0) - (r.s === '+' ? o.size * .045 : 0), r.style); at += r.w; }
  ctx.letterSpacing = '0px';
  return w;
}
// A line whose digits each take the width of the widest digit, so a number that counts does not shake.
export function figures(ctx, str, x, y, o) {
  const a = o.alpha == null ? 1 : o.alpha; if (a <= .003 || !str) return 0;
  setType(ctx, o);
  const slot = Math.max(...'0123456789'.split('').map(d => ctx.measureText(d).width)), gap = (o.track || 0) * o.size;
  const widths = [...str].map(c => /\d/.test(c) ? slot : ctx.measureText(c).width), total = widths.reduce((s, w) => s + w, 0) - gap;
  let at = o.align === 'right' ? x - total : o.align === 'center' ? x - total / 2 : x;
  ctx.fillStyle = css(o.colour, a); ctx.textAlign = 'center';
  [...str].forEach((c, i) => { put(ctx, c, at + (widths[i] - gap) / 2, y + (o.rise || 0), o); at += widths[i]; });
  ctx.textAlign = 'left'; ctx.letterSpacing = '0px';
  return total;
}
// Words broken into lines no wider than max.
export function wrap(ctx, str, o, max) {
  const out = []; let line = '';
  for (const word of String(str).split(/\s+/)) {
    const tryLine = line ? line + ' ' + word : word;
    if (line && widthOf(ctx, tryLine, o) > max) { out.push(line); line = word; } else line = tryLine;
  }
  if (line) out.push(line);
  return out;
}
// a whole number on its way from a to b
export const countTo = (t, t0, d, a, b) => Math.round(mix(a, b, easeOut(ramp(t, t0, d))));
