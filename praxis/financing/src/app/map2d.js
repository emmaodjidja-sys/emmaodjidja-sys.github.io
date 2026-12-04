/* ---------- the map on Places, with its views and place cards ---------- */
import { $, esc, tone, jump } from './util.js';
import { S, D, G, M, WORLD, live, cellInfo, cellName } from './state.js';
import { select, onSelect } from './files.js';
import { hrefFor } from './links.js';

export const VIEWS = [
  ['all', 'Africa and Asia', [-20, -31, 130, 45]], ['sahel', 'Sahel and the coast', [-13, 3.5, 17, 21.5]], ['chad', 'Lake Chad and Nigeria', [1, 5, 18, 16.5]],
  ['horn', 'Horn and Yemen', [35, -5, 57, 19]], ['lakes', 'Great Lakes to Mozambique', [14, -29, 52, 6]], ['west', 'Iraq to Afghanistan', [36, 24, 76, 42]], ['sea', 'South-East Asia', [94, -11, 128, 13]]
];
const maskCache = {};
export function prepWorld() {
  for (const c of WORLD.c) {
    c.rings = c.r.map(a => {
      const n = a.length / 2, xs = new Float32Array(n), ys = new Float32Array(n); let x0 = 999, y0 = 999, x1 = -999, y1 = -999;
      for (let i = 0; i < n; i++) { const x = a[2 * i] / WORLD.q, y = a[2 * i + 1] / WORLD.q; xs[i] = x; ys[i] = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      return { xs, ys, n, b: [x0, y0, x1, y1] };
    });
    delete c.r;
  }
}
function landAt(lon, lat) {
  for (const c of WORLD.c) {
    const b = c.b; if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue;
    for (const r of c.rings) {
      const rb = r.b; if (lon < rb[0] || lon > rb[2] || lat < rb[1] || lat > rb[3]) continue;
      let inside = false; const xs = r.xs, ys = r.ys;
      for (let i = 0, j = r.n - 1; i < r.n; j = i++) { if (((ys[i] > lat) !== (ys[j] > lat)) && (lon < (xs[j] - xs[i]) * (lat - ys[i]) / (ys[j] - ys[i]) + xs[i])) inside = !inside; }
      if (inside) return true;
    }
  }
  return false;
}
function projection(b, Wd, Hd) {
  const [x0, y0, x1, y1] = b, kx = Math.cos((y0 + y1) / 2 * Math.PI / 180), sw = (x1 - x0) * kx, sh = y1 - y0, pad = 14;
  const k = Math.min((Wd - 2 * pad) / sw, (Hd - 2 * pad) / sh), ox = (Wd - sw * k) / 2, oy = (Hd - sh * k) / 2;
  return { xy: (lon, lat) => [ox + (lon - x0) * kx * k, oy + (y1 - lat) * k], ll: (x, y) => [x0 + (x - ox) / (kx * k), y1 - (y - oy) / k] };
}
export const hubOf = id => D.hubs.find(x => x.id === id);
export const selMatch = s => s.type === 'none' ? () => false : s.type === 'hub' ? (key => { const h = hubOf(s.h); return !!h && h.cells.includes(key); }) : key => { const [g, m] = key.split(':'); return s.type === 'cell' ? (g === s.g && m === s.m) : s.type === 'group' ? g === s.g : m === s.m; };
export const selLabel = () => { const s = S.sel; return s.type === 'cell' ? cellName(s.g, s.m) : s.type === 'group' ? G[s.g].n : s.type === 'method' ? M[s.m].n : s.type === 'hub' ? (hubOf(s.h) || {}).n || '' : 'the overview'; };
let meas;
const textW = (t, f) => { meas = meas || document.createElement('canvas').getContext('2d'); meas.font = f; return meas.measureText(t).width; };
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const near = (p, r) => Math.hypot(Math.max(r[0] - p.x, 0, p.x - r[2]), Math.max(r[1] - p.y, 0, p.y - r[3]));
export function drawMap() {
  const box = $('#mapBox'); if (!box || !WORLD) return;
  const Wd = box.clientWidth, Hd = box.clientHeight; if (!Wd || !Hd) return;
  const view = VIEWS.find(v => v[0] === S.map) || VIEWS[0], P = projection(view[2], Wd, Hd), pitch = Wd < 620 ? 7 : 9, zoomed = view[0] !== 'all';
  const cv = $('#mapCanvas'), dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(Wd * dpr); cv.height = Math.round(Hd * dpr);
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = tone(box, 'ink-4'); ctx.fillRect(0, 0, Wd, Hd);
  const mk = [view[0], Wd, Hd, pitch].join('|');
  let mask = maskCache[mk];
  if (!mask) {
    if (Object.keys(maskCache).length > 10) for (const k of Object.keys(maskCache)) delete maskCache[k];
    mask = [];
    for (let y = pitch / 2; y < Hd; y += pitch) for (let x = pitch / 2; x < Wd; x += pitch) { const ll = P.ll(x, y); if (landAt(ll[0], ll[1])) mask.push(x, y); }
    maskCache[mk] = mask;
  }
  const inSel = selMatch(S.sel);
  const hubs = D.hubs.map(h => { const p = P.xy(h.lon, h.lat), w = Math.max(...h.cells.map(k => { const c = cellInfo(...k.split(':')); return c ? (c.w || 2) : 1; })); return { h, x: p[0], y: p[1], tx: p[0], ty: p[1], on: h.cells.some(inSel), w }; });
  const anySel = hubs.some(h => h.on), gap = zoomed ? 18 : 10;
  box.classList.toggle('wide', !zoomed);
  // marks that would overlap are nudged apart; the dot field below keeps the true positions
  for (let pass = 0; pass < 8; pass++) for (let i = 0; i < hubs.length; i++) for (let j = i + 1; j < hubs.length; j++) {
    const a = hubs[i], b = hubs[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d >= gap) continue;
    if (d < .01) { dx = 1; dy = 0; d = 1; }
    const push = (gap - d) / 2; a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push;
  }

  // the screen: every land point is a dot, and documented activity swells it
  const sig = pitch * 2.5, s2 = 2 * sig * sig, r0 = pitch * .15, rmax = pitch * .47, buckets = Array.from({ length: 9 }, () => []);
  for (let i = 0; i < mask.length; i += 2) {
    const x = mask[i], y = mask[i + 1]; let I = 0;
    for (const h of hubs) { const dx = x - h.tx, dy = y - h.ty, d2 = dx * dx + dy * dy; if (d2 > s2 * 5) continue; I += (h.w / 4) * (anySel && !h.on ? .5 : 1) * Math.exp(-d2 / s2); }
    const t = 1 - Math.exp(-1.7 * I); buckets[Math.min(8, Math.round(t * 8))].push(x, y, r0 + (rmax - r0) * t);
  }
  ctx.fillStyle = tone(box, 'paper');
  buckets.forEach((b, bi) => { if (!b.length) return; ctx.globalAlpha = .46 + .54 * (bi / 8); ctx.beginPath(); for (let i = 0; i < b.length; i += 3) { ctx.moveTo(b[i] + b[i + 2], b[i + 1]); ctx.arc(b[i], b[i + 1], b[i + 2], 0, 6.2832); } ctx.fill(); });
  ctx.globalAlpha = 1;

  // place names: every place is named by its own name where the name fits, lit places first, then the busiest; a lit place
  // keeps its name in a zoomed view even when nothing fits. Flow ends come after. A place left unnamed shows it on hover.
  const vis = hubs.filter(h => h.x > 4 && h.x < Wd - 4 && h.y > 4 && h.y < Hd - 4), placed = [], notes = [], off = zoomed ? 14 : 12;
  const free = (r, me) => r[0] > 2 && r[2] < Wd - 2 && r[1] > 2 && r[3] < Hd - 2 && !placed.some(q => hit(q, r)) && !vis.some(o => o !== me && (o.on || !anySel) && hit([o.x - 10, o.y - 10, o.x + 10, o.y + 10], r));
  for (const h of vis.slice().sort((a, b) => (b.on - a.on) || (b.w - a.w) || (b.h.cells.length - a.h.cells.length))) {
    const w = textW(h.h.n, '600 12.5px Archivo') + 15;
    const cands = [['', [h.x + off, h.y - 10, h.x + off + w, h.y + 10]], [' left', [h.x - off - w, h.y - 10, h.x - off, h.y + 10]], [' up', [h.x - w / 2, h.y - off - 20, h.x + w / 2, h.y - off]], [' dn', [h.x - w / 2, h.y + off, h.x + w / 2, h.y + off + 20]],
      [' upr', [h.x + 6, h.y - off - 20, h.x + 6 + w, h.y - off]], [' upl', [h.x - 6 - w, h.y - off - 20, h.x - 6, h.y - off]], [' dnr', [h.x + 6, h.y + off, h.x + 6 + w, h.y + off + 20]], [' dnl', [h.x - 6 - w, h.y + off, h.x - 6, h.y + off + 20]]];
    // a name goes beside its own place: no other place may lie nearer to it, and the corners are tried only when zoomed in
    const beside = r => { const d = near(h, r); return !vis.some(o => o !== h && near(o, r) < d); };
    const pick = cands.slice(0, zoomed ? 8 : 4).find(c => free(c[1], h) && beside(c[1])) || (zoomed && anySel && h.on && Wd >= 560 ? cands[0] : null);
    h.lab = !!pick; h.pos = pick ? pick[0] : h.x > Wd * .72 ? ' left' : '';
    if (pick) placed.push(pick[1]);
  }
  const pt = v => { if (typeof v !== 'string') return P.xy(v[1], v[0]); const h = hubs.find(x => x.h.id === v); return h ? [h.x, h.y] : [0, 0]; };
  const note = (text, x, y, cls) => {
    const w = textW(text, '500 12px Archivo') + 13;
    for (const [dx, dy] of [[-w / 2, -9], [8, -9], [-w - 8, -9], [-w / 2, -31], [-w / 2, 13], [-w / 2, -53], [-w / 2, 35]]) {
      const r = [x + dx, y + dy, x + dx + w, y + dy + 18];
      if (!free(r) || vis.some(h => hit([h.x - 11, h.y - 11, h.x + 11, h.y + 11], r))) continue;
      placed.push(r); notes.push(`<span class="clabel${cls}" style="left:${r[0].toFixed(0)}px;top:${r[1].toFixed(0)}px">${esc(text)}</span>`); return;
    }
  };
  if (zoomed) for (const f of D.flows) if (f.end && (!anySel || inSel(f.cell))) { const b = pt(f.b); note(f.end, b[0], b[1], ' end'); }
  $('#mapLabels').innerHTML = notes.join('');

  // flows
  $('#mapFlows').setAttribute('viewBox', `0 0 ${Wd} ${Hd}`);
  $('#mapFlows').innerHTML = D.flows.map(f => {
    const a = pt(f.a), b = pt(f.b), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); if (len < 6) return '';
    const cx = (a[0] + b[0]) / 2 - dy * .16, cy = (a[1] + b[1]) / 2 + dx * .16, on = !anySel || inSel(f.cell);
    return `<path class="flow${on ? '' : ' off'}" d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}"/>`;
  }).join('');

  // places. A redraw (a pick, a resize, the faces coming in) replaces the buttons, so a place or the card's Close that
  // held the focus has it again afterwards.
  const had = document.activeElement, mine = had && $('#mapHubs').contains(had) ? (had.dataset.hub ? `[data-hub="${CSS.escape(had.dataset.hub)}"]` : had.matches('.hubcard .x') ? '.hubcard .x' : null) : null;
  $('#mapHubs').innerHTML =vis.slice().sort((a, b) => a.on - b.on).map(h =>
    `<button type="button" class="hub ${h.h.kind}${anySel ? (h.on ? ' on' : ' off') : ''}${h.lab ? ' lab' : ''}${h.pos}" style="left:${h.x.toFixed(1)}px;top:${h.y.toFixed(1)}px" data-hub="${h.h.id}" aria-label="${esc(h.h.n === h.h.cc ? h.h.n : h.h.n + ', ' + h.h.cc)}"><i></i><b>${esc(h.h.n)}</b></button>`).join('') + hubCardHTML(hubs, Wd, Hd);
  if (mine) { const b = $('#mapHubs ' + mine); if (b) b.focus(); }
  const label = esc(selLabel());
  $('#mapScope').innerHTML = S.sel.type === 'none' ? 'Every place on record is lit.' : !anySel ? `No place is on record for <b>${label}</b>. All places are lit.`
    : vis.some(h => h.on) ? `Lit for <b>${label}</b>. Other places stay faint.`
    : `No place for <b>${label}</b> falls in this view. <button type="button" class="linkish" data-mapview="all">Show Africa and Asia</button>`;
}
function hubCardHTML(hubs, Wd, Hd) {
  if (!S.hubOpen) return '';
  const hh = hubs.find(x => x.h.id === S.hubOpen); if (!hh) return '';
  const h = hh.h, left = Math.max(8, Math.min(Wd - 308, hh.x + 18)), top = Math.max(8, Math.min(Hd - 190, hh.y - 30));
  return `<div class="hubcard" style="left:${left}px;top:${top}px" role="dialog" aria-label="${esc(h.n)}"><button type="button" class="x" data-hubclose="1">Close</button><h2>${esc(h.n)}</h2><p>${esc(h.cc)}. ${esc(h.d)}</p><div class="opens">${h.cells.map(k => { const [g, m] = k.split(':'); return `<a href="${esc(hrefFor({ type: 'cell', g, m }, 'sources'))}">Open ${esc(cellName(g, m))}</a>`; }).join('')}</div></div>`;
}
export function bestView(sel) {
  const f = typeof sel === 'string' ? (k => k === sel) : selMatch(sel), hs = D.hubs.filter(h => h.cells.some(f));
  return hs.length ? viewFor(hs) : null;
}
export function viewFor(hs) {
  let best = 'all', area = Infinity;
  for (const v of VIEWS.slice(1)) { const b = v[2], a = (b[2] - b[0]) * (b[3] - b[1]); if (a < area && hs.every(h => h.lon >= b[0] && h.lon <= b[2] && h.lat >= b[1] && h.lat <= b[3])) { best = v[0]; area = a; } }
  return best;
}
export function renderMapTools() {
  $('#segMap').innerHTML = VIEWS.map(v => `<button type="button" data-mapview="${v[0]}" aria-pressed="${S.map === v[0]}">${esc(v[1])}</button>`).join('');
}
// back: the card was closed from the keyboard or its Close button, so the focus goes back to the place it belongs to
const closeCard = back => {
  const id = S.hubOpen; S.hubOpen = null; drawMap();
  if (back) { const b = $(`#mapHubs [data-hub="${CSS.escape(id)}"]`); if (b) b.focus(); }
};

export const mapPart = {
  render() {
    prepWorld();
    S.map = bestView(S.sel) || 'all'; renderMapTools(); drawMap();
    // the place names are measured in the page's own faces
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawMap);
  },
  bind() {
    // a selection shows the places it names, in the view that holds them, unless the reader picked the view (opts.keepMap)
    onSelect((sel, opts) => { if (!opts.keepMap) { const v = bestView(sel); if (v && v !== S.map) { S.map = v; renderMapTools(); } } drawMap(); });
    document.addEventListener('click', e => {
      const t = e.target.closest('#map button');
      if (!t) { if (S.hubOpen && !e.target.closest('.hubcard')) closeCard(); return; }
      const d = t.dataset;
      // the view buttons are drawn again, so the one pressed takes the focus back
      if (d.mapview) { S.map = d.mapview; S.hubOpen = null; renderMapTools(); const b = $(`#segMap [data-mapview="${CSS.escape(d.mapview)}"]`); if (b) b.focus(); return drawMap(); }
      // the redraw replaces the place's button, so the card that opens takes the focus
      if (d.hub) { const h = D.hubs.find(x => x.id === d.hub); if (!h) return; if (S.map === 'all') { S.map = viewFor([h]); renderMapTools(); } S.hubOpen = d.hub; drawMap(); const x = $('.hubcard .x'); if (x) x.focus(); return; }
      if (d.hubclose) return closeCard(true);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.hubOpen) closeCard(true); });
    let rt; const redraw = () => { clearTimeout(rt); rt = setTimeout(drawMap, 120); };
    if ('ResizeObserver' in window) new ResizeObserver(redraw).observe($('#mapBox')); else addEventListener('resize', redraw);
  },
  // a place, a file, a group or a method from the address, as a selection on the map
  apply(r, how) {
    if (r.type === 'none') { if (how.fromPop && !location.hash && S.sel.type !== 'none') select({ type: 'none' }, { fromHash: true }); return; }
    if (!['hub', 'cell', 'group', 'method'].includes(r.type)) return;
    select(r.type === 'hub' ? { type: 'hub', h: r.h } : r.type === 'cell' ? { type: 'cell', g: r.g, m: r.m } : r.type === 'group' ? { type: 'group', g: r.g } : { type: 'method', m: r.m }, { fromHash: true });
    // in the live scene the globe in the opener shows the selection, so the page stays at its top; should the page turn
    // static before the globe stands, scene.js lands on the map then
    if (!live()) jump($('#map'));
  }
};
