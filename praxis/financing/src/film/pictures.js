// The pictures of the film that are not plates: the map, the matrix and the line of gold, each as dots for the pool
// and as the lines drawn over them. They are built once, from the same files the site draws its own from.
import { fixedPicture, sitesPicture, clamp, mix, ease, easeOut, rnd } from './engine.js';
import { SIZE } from './timeline.js';

const HALF = SIZE / 2;

/* ---------- the world ---------- */
// world.json as the site reads it: rings of longitude and latitude in tenths of a degree.
export function prepWorld(list) {
  return list.map(c => ({
    n: c.n, b: c.b,
    rings: c.r.map(a => {
      const n = a.length / 2, xs = new Float32Array(n), ys = new Float32Array(n); let x0 = 999, y0 = 999, x1 = -999, y1 = -999;
      for (let i = 0; i < n; i++) { const x = a[2 * i] / 10, y = a[2 * i + 1] / 10; xs[i] = x; ys[i] = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      return { xs, ys, n, b: [x0, y0, x1, y1] };
    })
  }));
}
// whether a point lies in one country
function within(c, lon, lat) {
  const b = c.b; if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) return false;
  for (const r of c.rings) {
    const rb = r.b; if (lon < rb[0] || lon > rb[2] || lat < rb[1] || lat > rb[3]) continue;
    let inside = false; const xs = r.xs, ys = r.ys;
    for (let i = 0, j = r.n - 1; i < r.n; j = i++) { if (((ys[i] > lat) !== (ys[j] > lat)) && (lon < (xs[j] - xs[i]) * (lat - ys[i]) / (ys[j] - ys[i]) + xs[i])) inside = !inside; }
    if (inside) return true;
  }
  return false;
}
function landAt(world, lon, lat) {
  for (const c of world) if (within(c, lon, lat)) return true;
  return false;
}

// A map that fills the frame. view: { lon, lat, k }: the point at the centre and the pixels to one degree of latitude.
// hubs: the places of the evidence base, each with the weight w of its heaviest link. Every point of land is a dot,
// and a place with documented activity swells the dots around it, as the map on Places does. view.swell scales that.
export function makeMap(world, hubs, view, pitch = 10) {
  const kx = Math.cos(view.lat * Math.PI / 180), k = view.k;
  const xy = (lon, lat) => [HALF + (lon - view.lon) * kx * k, HALF - (lat - view.lat) * k];
  const ll = (x, y) => [view.lon + (x - HALF) / (kx * k), view.lat - (y - HALF) / k];
  const pts = hubs.map(h => { const p = xy(h.lon, h.lat); return { x: p[0], y: p[1], w: h.w }; });
  const sig = pitch * 2.5, s2 = 2 * sig * sig, r0 = pitch * .16, rmax = pitch * .47, sites = [];
  for (let y = pitch / 2; y < SIZE; y += pitch) for (let x = pitch / 2; x < SIZE; x += pitch) {
    const p = ll(x, y); if (!landAt(world, p[0], p[1])) continue;
    let I = 0;
    for (const h of pts) { const dx = x - h.x, dy = y - h.y, d2 = dx * dx + dy * dy; if (d2 > s2 * 5) continue; I += (view.swell || 1) * (h.w / 4) * Math.exp(-d2 / s2); }
    sites.push([x, y, r0 + (rmax - r0) * (1 - Math.exp(-1.7 * I))]);
  }
  // the borders of every country the frame shows, and one country's alone when asked
  const edge = 60, trace = (path, c) => {
    for (const r of c.rings) {
      const a = xy(r.b[0], r.b[3]), b = xy(r.b[2], r.b[1]);
      if (b[0] < -edge || a[0] > SIZE + edge || b[1] < -edge || a[1] > SIZE + edge) continue;
      for (let i = 0; i < r.n; i++) { const p = xy(r.xs[i], r.ys[i]); if (i) path.lineTo(p[0], p[1]); else path.moveTo(p[0], p[1]); }
      path.closePath();
    }
  };
  const borders = new Path2D(); for (const c of world) trace(borders, c);
  const outline = name => { const path = new Path2D(); for (const c of world) if (c.n === name) trace(path, c); return path; };
  // the middle of each country: that of its largest piece
  const middles = world.map(c => {
    const r = c.rings.reduce((a, b) => (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) > (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]) ? b : a);
    let sx = 0, sy = 0; for (let i = 0; i < r.n; i++) { sx += r.xs[i]; sy += r.ys[i]; }
    const p = xy(sx / r.n, sy / r.n);
    return { c, x: p[0], y: p[1] };
  });
  // The name of each country whose middle a view of the map shows, where it can stand. view: the map z times as large,
  // with its point (fx, fy) at (tx, ty) of the frame. room(n): the width and height the name takes as it is set.
  // keepOut: the rects of the frame given to other type. safe: how far type keeps from every edge.
  // A name stands on its own country with a little air round it, clear of the other type, as near the middle of the
  // country as there is room. A country with no room has no name: none is ever cut by an edge or left half under type.
  // Each name is { n, x, y, mx, my, w, h }: its middle in the frame, and the point of the map it stands on.
  const STEP = 6, AIR = 9;
  const names = ({ z = 1, fx = 0, fy = 0, tx = 0, ty = 0 } = {}, room, keepOut = [], safe = SIZE * .1) => {
    const out = [];
    for (const m of middles) {
      const gx = tx + (m.x - fx) * z, gy = ty + (m.y - fy) * z;
      if (gx < 0 || gx > SIZE || gy < 0 || gy > SIZE) continue;
      const { w, h } = room(m.c.n), hw = w / 2 + AIR, hh = h / 2 + AIR;
      const on = (x, y) => { const p = ll(fx + (x - tx) / z, fy + (y - ty) / z); return within(m.c, p[0], p[1]); };
      let best = null, near = Infinity;
      for (let y = safe + h / 2; y <= SIZE - safe - h / 2; y += STEP) for (let x = safe + w / 2; x <= SIZE - safe - w / 2; x += STEP) {
        const d = (x - gx) * (x - gx) + (y - gy) * (y - gy);
        if (d >= near || !on(x, y)) continue;
        if (keepOut.some(r => x + hw > r.x && x - hw < r.x + r.w && y + hh > r.y && y - hh < r.y + r.h)) continue;
        let clear = true;
        for (let i = -2; i <= 2 && clear; i++) for (let j = -1; j <= 1 && clear; j++) clear = on(x + i * hw / 2, y + j * hh);
        if (clear) { best = [x, y]; near = d; }
      }
      if (best) out.push({ n: m.c.n, x: best[0], y: best[1], mx: fx + (best[0] - tx) / z, my: fy + (best[1] - ty) / z, w, h });
    }
    return out;
  };
  return { xy, ll, picture: sitesPicture(sites), borders, outline, names };
}

// A picture seen closer: every dot moved by a view that is z times as large and keeps the point (fx, fy) at (tx, ty).
export const zoomed = (P, z, fx, fy, tx, ty) => {
  const sites = []; for (let j = 0; j < P.n; j++) sites.push([tx + (P.x[j] - fx) * z, ty + (P.y[j] - fy) * z, P.r[j] * z]);
  return fixedPicture(sites);
};

/* ---------- the matrix ---------- */
const TICK = 1.35, SCREEN_PITCH = 5.2, SCREEN_DOT = 1.7;
// Groups down, methods across, one mark for each documented link, sized by its weight as the site's marks are.
// A link of older evidence is a ring, one of mixed evidence a screen of dots, one of strong evidence a solid dot.
export function makeMatrix(F) {
  const groups = F.model.groups, cols = [...F.model.src, ...F.model.ch], nSrc = F.model.src.length;
  const X0 = 366, Y0 = 342, CW = 39, RH = 37, GAPX = 16, GAPY = 32;
  const rowY = [], breaks = []; let y = Y0;
  groups.forEach((g, r) => { if (r && g.reg !== groups[r - 1].reg) { breaks.push({ r, y: y + GAPY / 2, reg: g.reg }); y += GAPY; } rowY.push(y + RH / 2); y += RH; });
  const colX = cols.map((m, c) => X0 + (c + .5) * CW + (c >= nSrc ? GAPX : 0));
  const R = [0, 3.4, 6.4, 9.8, 13.4].map(v => v * CW / 40);
  const cells = [], sites = [];
  groups.forEach((g, r) => cols.forEach((m, c) => {
    const key = g.id + ':' + m.id, info = F.model.cells[key], w = info && info.w > 0 ? info.w : 0, mode = w ? info.mode : 'none';
    const cell = { i: cells.length, key, r, c, x: colX[c], y: rowY[r], w, mode, R: R[w] };
    cells.push(cell);
    if (!w) sites.push({ cell: cell.i, x: cell.x, y: cell.y, full: TICK, faint: TICK, kind: 0 });
    else if (mode === 'ring') sites.push({ cell: cell.i, x: cell.x, y: cell.y, full: 0, faint: TICK, kind: 1 });
    else if (mode === 'screen') {
      const span = Math.ceil(cell.R / SCREEN_PITCH);
      for (let iy = -span; iy <= span; iy++) for (let ix = -span; ix <= span; ix++) {
        const dx = ix * SCREEN_PITCH, dy = iy * SCREEN_PITCH;
        if (Math.hypot(dx, dy) > cell.R - 1.4 && (ix || iy)) continue;
        sites.push({ cell: cell.i, x: cell.x + dx, y: cell.y + dy, full: SCREEN_DOT, faint: ix || iy ? 0 : TICK, kind: 1 });
      }
    } else sites.push({ cell: cell.i, x: cell.x, y: cell.y, full: cell.R, faint: TICK, kind: 1 });
  }));
  sites.sort((a, b) => b.full - a.full || a.cell - b.cell);
  // lit: one number from 0 to 1 for each cell. field: how much of the faint grid shows.
  const radius = (s, lit, field) => s.kind ? mix(s.faint * field, s.full, lit[s.cell]) : s.faint * field;
  const picture = (lit, field = 1) => fixedPicture(sites.map(s => [s.x, s.y, radius(s, lit, field)]));
  const apply = (dots, lit, field = 1) => { for (let j = 0; j < sites.length; j++) dots.r[j] = radius(sites[j], lit, field); };
  const all = v => new Float32Array(cells.length).fill(v);
  return {
    groups, cols, nSrc, cells, rowY, colX, breaks, X0, Y0, CW, RH, right: colX[colX.length - 1] + CW / 2, bottom: y,
    live: cells.filter(c => c.w > 0), cell: key => cells.find(c => c.key === key), picture, apply, all
  };
}

/* ---------- the line of gold ---------- */
// The monthly price as a line with a halftone under it, dense at the line and thin at the foot.
export function makeGold(F) {
  const v = F.gold.monthly, n = v.length, X0 = 132, X1 = 800, BASE = 806, TOP = 318, P = 9;
  const vmax = Math.ceil(Math.max(...v) / 500) * 500;
  const px = i => X0 + (X1 - X0) * i / (n - 1), py = val => BASE - (BASE - TOP) * val / vmax;
  const valueAt = i => { const c = clamp(i, 0, n - 1), a = Math.floor(c), b = Math.min(n - 1, a + 1); return mix(v[a], v[b], c - a); };
  const point = i => [px(clamp(i, 0, n - 1)), py(valueAt(i))];
  // the height the view follows: the series with its months of noise smoothed away
  const calm = i => { let s = 0, k = 0; for (let d = -9; d <= 9; d++) { s += valueAt(i + d); k++; } return py(s / k); };
  const sites = [];
  for (let x = X0 + P / 2; x <= X1; x += P) {
    const top = py(valueAt((x - X0) / (X1 - X0) * (n - 1))), depth = BASE - top;
    for (let gy = BASE - P / 2; gy > top + 2.5; gy -= P) sites.push([x, gy, mix(1.15, P * .47, Math.pow(1 - (gy - top) / depth, 1.35))]);
  }
  const full = sitesPicture(sites);
  const VIEW = { z: 2.25, x: 668, y: 566 };  // while the line is drawn the view is this close, with the head of the line here
  // cam: { z, wx, wy, cx, cy }: the point (wx, wy) of the chart stands at (cx, cy) of the frame, z times as large
  const camera = (head, open) => {
    const p = point(head), q = ease(clamp(open));
    return { z: mix(VIEW.z, 1, q), wx: mix(p[0], HALF, q), wy: mix(calm(head), HALF, q), cx: mix(VIEW.x, HALF, q), cy: mix(VIEW.y, HALF, q) };
  };
  const place = (cam, x, y) => [cam.cx + (x - cam.wx) * cam.z, cam.cy + (y - cam.wy) * cam.z];
  // The dots at one moment. A dot the line has not reached lies small on the foot of the chart and rises as it passes.
  const apply = (dots, head, open) => {
    const cam = camera(head, open), hx = point(head)[0];
    for (let j = 0; j < full.n; j++) {
      const up = easeOut(clamp((hx - full.x[j]) / 46 - .25 * rnd(j, 51)));
      dots.x[j] = cam.cx + (full.x[j] - cam.wx) * cam.z;
      dots.y[j] = cam.cy + (mix(BASE, full.y[j], up) - cam.wy) * cam.z;
      dots.r[j] = mix(1.05, full.r[j], up) * cam.z;
    }
    return cam;
  };
  const still = (head, open) => { const d = { x: new Float32Array(full.n), y: new Float32Array(full.n), r: new Float32Array(full.n) }; apply(d, head, open); return fixedPicture(Array.from(d.x, (x, j) => [x, d.y[j], d.r[j]])); };
  return { n, point, camera, place, apply, start: still(0, 0), full: still(n - 1, 1), BASE, X0, X1 };
}
