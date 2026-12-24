/* ---------- files: the panel beside the matrix on Sources, and the drawer of the instrument overlay ---------- */
import { $, $$, esc, fmtDate, safeUrl, copyText, narrow, bringUp } from './util.js';
import { R_LABEL, MECH_LABEL, STEP_LABEL, GRADE_LABEL, FLAG, NEXT } from './strings.js';
import { S, D, G, M, stage, live, cellInfo, cellName, srcOf, outcomeOf, mechOf, recordsOf, reachRanked } from './state.js';
import { dot, coinSVG } from './marks.js';
import { hubOf, selLabel } from './map2d.js';
import { formatHash } from './router.js';
import { PAGE, hrefFor } from './links.js';

const yoursTag = r => r.yours ? `<span class="teamtag">yours</span>` : '';
const CH_ORDER = ['move', 'store', 'manage', 'obscure', 'use', 'raise'];

const nextLine = r => outcomeOf(r).map(s => `<p class="src num"><span class="gr ${esc(s.grade)}" title="${esc(GRADE_LABEL[s.grade] || '')}">${esc(s.grade)}</span> ${NEXT}: <a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.org)}, ${esc(s.title)}</a>, ${esc(fmtDate(s.date))}.</p>`).join('');
// one record as it is printed in a file; also marks a record shown under its second mechanism
export function recHTML(r, also) {
  const s = srcOf(r), u = safeUrl(s.url), g = s.grade || 'C';
  const flag = FLAG[r.flag] ? ` <span class="flag">${FLAG[r.flag]}</span>` : '';
  const srcTxt = `${esc(s.org)}${s.title ? ', ' + esc(s.title) : ''}`;
  return `<div class="rec">${r.fig ? `<span class="fig num">${esc(r.fig)}</span>` : ''}<p>${esc(r.t)}${flag}</p>` +
    `<p class="src num"><span class="gr ${esc(g)}" title="${esc(GRADE_LABEL[g] || '')}">${esc(g)}</span> ${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${srcTxt}</a>` : srcTxt}${s.date ? ', ' + esc(fmtDate(s.date)) : ''}. Covers ${esc(r.per || String(r.y || ''))}. ${esc(r.id)}${also ? `<span class="teamtag">also</span>` : ''}${yoursTag(r)}</p>${nextLine(r)}</div>`;
}
// A list of records in a file. A long one opens with its first dozen; the rest wait under a line that says how many.
const LONG = 20, FIRST = 12;
export function recList(rs, also = () => false) {
  const html = list => list.map(r => recHTML(r, also(r))).join('');
  if (rs.length <= LONG) return html(rs);
  return html(rs.slice(0, FIRST)) + `<details class="morerecs"><summary>Show the other ${rs.length - FIRST} records</summary>${html(rs.slice(FIRST))}</details>`;
}
const none = `<p class="none">No record in this edition.</p>`;
function fileCell(gid, mid) {
  const g = G[gid], m = M[mid], c = cellInfo(gid, mid);
  if (!c) return `<p class="kicker">${esc(g.n)}</p><h2 class="t">${esc(cellName(gid, mid))}</h2><p class="basis">No source in this edition records this.</p>`;
  const recs = c.recs, mo = r => mechOf(r, gid);
  // records filed under mechanism k, with those that name it as their second mechanism
  const inMech = k => recs.filter(r => mo(r) === k || (r.also === k && mo(r) !== k));
  const block = k => {
    const rs = inMech(k), isLink = c.reach >= 1 && c.link === 'move' && k === 'move';
    return `<div class="stage${isLink ? ' link' : ''}"><div class="stagehead"><h3>${MECH_LABEL[k]}</h3>${isLink ? `<span class="tag">A programme can reach this</span>` : ''}</div>` +
      (rs.length ? recList(rs, r => mo(r) !== k) : none) + `</div>`;
  };
  let h = `<p class="kicker">${esc(g.full)}. ${esc(g.th)}.</p><h2 class="t">${esc(cellName(gid, mid))}</h2>`;
  h += `<div class="meta"><span class="tag solid">${esc(c.wLabel)}</span><span class="tag">${esc(R_LABEL[c.reach])}</span><span class="tag num">${recs.length} ${recs.length === 1 ? 'record' : 'records'}, newest ${c.newest || 'undated'}</span></div>`;
  h += `<p class="basis">${esc(c.basis)}</p>`;
  if (m.kind !== 'channel') {
    // a way of raising money: Raise, in two steps, then every other mechanism that has a record
    const raise = recs.filter(r => mo(r) === 'raise');
    h += `<div class="stage"><div class="stagehead"><h3>${MECH_LABEL.raise}</h3></div>` + recList(raise.filter(r => !STEP_LABEL[r.step]));
    for (const st of ['take', 'convert']) {
      const rs = raise.filter(r => r.step === st), isLink = c.reach >= 1 && c.link === st;
      h += `<div class="stage${isLink ? ' link' : ''}"><div class="stagehead"><h3>${STEP_LABEL[st]}</h3>${isLink ? `<span class="tag">A programme can reach this step</span>` : ''}</div>` +
        (m[st] ? `<p class="how">${esc(m[st])}</p>` : '') + (rs.length ? recList(rs) : none) + `</div>`;
    }
    h += `</div>`;
    const empty = [];
    for (const k of ['use', 'move', 'store', 'manage', 'obscure']) { if (inMech(k).length) h += block(k); else empty.push(MECH_LABEL[k].toLowerCase()); }
    if (empty.length) h += `<div class="stage"><p class="none">No record in this edition for: ${empty.join(', ')}.</p></div>`;
  } else {
    // a way of moving money: one block per mechanism on record
    const ks = CH_ORDER.filter(k => inMech(k).length);
    h += (ks.length ? ks : ['move']).map(block).join('');
  }
  const resp = recs.filter(r => mo(r) === 'response');
  if (resp.length) h += `<div class="stage"><div class="stagehead"><h3>What has been tried</h3></div>${recList(resp)}</div>`;
  h += `<div class="reachbox"><div class="stagehead"><h3>Community reach</h3><span class="tag${c.reach === 3 ? ' solid' : ''}">${esc(R_LABEL[c.reach])}</span></div><dl>`;
  if (c.lever) h += `<div><dt>${c.reach >= 1 ? 'Lever' : 'Why'}</dt><dd>${esc(c.lever)}</dd></div>`;
  if (c.precedent && c.reach >= 1) h += `<div><dt>Precedent</dt><dd>${esc(c.precedent)}</dd></div>`;
  if (c.indicator && c.reach >= 1) h += `<div><dt>What to count</dt><dd>${esc(c.indicator)}</dd></div>`;
  if (c.note) h += `<div><dt>Caution</dt><dd>${esc(c.note)}</dd></div>`;
  // on Places the file already stands beside its globe or map, so it offers no link to them
  const toPlaces = PAGE === 'places' ? '' : `<a class="btn" href="${esc(hrefFor({ type: 'cell', g: gid, m: mid }, 'places'))}">${live() ? 'Show on the globe' : 'Show on the map'}</a>`;
  h += `</dl></div><div class="actions">${toPlaces}<button type="button" class="btn" data-brief="${c.key}">Copy brief</button><button type="button" class="btn" data-group="${gid}">All of ${esc(g.n)}</button></div>`;
  return h;
}
function mlistRow(c, label) {
  return `<button type="button" data-open="${c.g}:${c.m}">${dot(c.w, c.mode, { size: 30, out: c.out })}<span>${esc(label)}<span class="w"> ${esc(c.wLabel.toLowerCase())}</span></span>${c.reach >= 1 ? `<span class="tag${c.reach === 3 ? ' solid' : ''}">${esc(R_LABEL[c.reach])}</span>` : ''}</button>`;
}
function fileGroup(gid) {
  const g = G[gid];
  const cs = D.methods.map(m => cellInfo(gid, m.id)).filter(Boolean).sort((a, b) => (M[a.m].kind === 'channel') - (M[b.m].kind === 'channel') || b.w - a.w);
  const scale = recordsOf(gid, '_scale'), spend = recordsOf(gid, '_spend');
  const gaps = D.gaps.filter(x => x.cells.some(k => k.startsWith(gid + ':')));
  let h = `<p class="kicker">${esc(g.aff)}. ${esc(g.th)}.</p><h2 class="t">${esc(g.full)}</h2><div style="display:flex;gap:14px;align-items:center;margin-bottom:6px"><div style="width:96px;flex:none">${coinSVG(g, 112)}</div><p class="basis" style="margin:0">${cs.filter(c => M[c.m].kind === 'source' && c.w).length} ways of raising money and ${cs.filter(c => M[c.m].kind === 'channel').length} ways of moving it are on record.</p></div>`;
  if (scale.length) h += `<div class="stage"><div class="stagehead"><h3>Scale</h3></div>${recList(scale)}</div>`;
  h += `<div class="stage"><div class="stagehead"><h3>Sources and channels</h3></div><div class="mlist">${cs.map(c => mlistRow(c, M[c.m].n)).join('')}</div></div>`;
  if (spend.length) h += `<div class="stage"><div class="stagehead"><h3>What the money buys</h3></div>${recList(spend)}</div>`;
  if (gaps.length) h += `<div class="stage"><div class="stagehead"><h3>Blind spots</h3></div>${gaps.map(x => `<div class="rec"><p>${esc(x.t)}</p><p class="src">${esc(x.d)}</p></div>`).join('')}</div>`;
  return h;
}
function fileMethod(mid) {
  const m = M[mid];
  const cs = D.groups.map(g => cellInfo(g.id, mid)).filter(Boolean).sort((a, b) => b.w - a.w);
  let h = `<p class="kicker">${m.kind === 'channel' ? 'A way of moving money' : 'A way of raising money'}</p><h2 class="t">${esc(m.n)}</h2>`;
  if (m.take) h += `<div class="stage"><div class="stagehead"><h3>Take</h3></div><p class="how">${esc(m.take)}</p></div><div class="stage"><div class="stagehead"><h3>Convert</h3></div><p class="how">${esc(m.convert)}</p></div>`;
  h += `<div class="stage"><div class="stagehead"><h3>Who uses it</h3></div><div class="mlist">${cs.map(c => mlistRow(c, G[c.g].n)).join('') || '<p class="none">No group on record.</p>'}</div></div>`;
  if (m.lever) h += `<div class="reachbox"><div class="stagehead"><h3>Community reach, by default</h3><span class="tag">${esc(R_LABEL[m.level || 0])}</span></div><dl><div><dt>${m.level ? 'Lever' : 'Why'}</dt><dd>${esc(m.lever)}</dd></div>${m.indicator ? `<div><dt>What to count</dt><dd>${esc(m.indicator)}</dd></div>` : ''}</dl></div>`;
  return h;
}
function fileHub(id) {
  const h = hubOf(id); if (!h) return '';
  const links = h.cells.map(k => cellInfo(...k.split(':'))).filter(Boolean), fl = D.flows.filter(f => f.a === id || f.b === id);
  return `<p class="kicker">${esc(h.cc)}</p><h2 class="t">${esc(h.n)}</h2><p class="basis">${esc(h.d)}</p>` +
    `<div class="stage"><div class="stagehead"><h3>Links documented here</h3></div><div class="mlist">${links.map(c => mlistRow(c, cellName(c.g, c.m))).join('')}</div></div>` +
    (fl.length ? `<div class="stage"><div class="stagehead"><h3>Movements on record</h3></div>${fl.map(f => { const o = f.a === id ? f.b : f.a, name = typeof o === 'string' ? (hubOf(o) || {}).n : (f.a === id ? f.end : f.start); return `<div class="rec"><p>${esc(f.t)}</p><p class="src">${f.a === id ? 'To' : 'From'} ${esc(name || 'an unnamed place')}.</p></div>`; }).join('')}</div>` : '');
}
function overviewHTML() {
  return `<p class="kicker">Start here</p><h2 class="t">Where a programme can reach the money</h2>` +
    `<p class="basis">In these links the money passes through civilian hands in a place the state still holds. Pick one, or pick ${PAGE === 'sources' ? '' : 'a place, '}a group or a method.</p>` +
    `<div class="mlist">${reachRanked().slice(0, 6).map(c => mlistRow(c, cellName(c.g, c.m))).join('')}</div>` +
    `<p class="basis" style="margin:16px 0 0">${PAGE === 'sources' ? 'Each column is one way a group raises or moves money, and its height is the weight. Thin columns stand on older or weaker evidence. A lit base marks money within reach.' : 'Rings mark where value is taken, squares where it is sold or cashed, diamonds where it moves. Lines of light are movements a source records.'}</p>`;
}
const fileHTML = () => { const s = S.sel; return s.type === 'cell' ? fileCell(s.g, s.m) : s.type === 'group' ? fileGroup(s.g) : s.type === 'method' ? fileMethod(s.m) : s.type === 'hub' ? fileHub(s.h) : ''; };
// keep: true holds the panel's scroll, as when records added in this browser change a file that is open
export function renderFile(keep) {
  const el = $('#file'); if (!el) return;
  const top = el.scrollTop;
  el.innerHTML = fileHTML() || `<p class="kicker">No file open</p><h2 class="t">Pick a dot</h2><p class="basis">Each dot opens the file for one group and one way of raising or moving money: what is taken, how it becomes cash, how it travels and what it buys.</p>`;
  el.scrollTop = keep === true ? top : 0;
}
export function renderDrawer(keep) {
  const dr = $('#stageFile'); if (!dr) return;
  const top = dr.scrollTop, html = fileHTML();
  dr.innerHTML = html ? `<button type="button" class="linkish dclose" data-clear="1">Close</button>` + html : overviewHTML();
  dr.scrollTop = keep === true ? top : 0;
}
// the text Copy brief puts on the clipboard
function brief(key) {
  const [g, m] = key.split(':'), c = cellInfo(g, m);
  const lines = [`${cellName(g, m)} (${G[g].full})`, `${c.wLabel}. ${c.basis}`, ''];
  c.recs.forEach(r => { const s = srcOf(r); lines.push(`${r.fig ? r.fig + '. ' : ''}${r.t} [${s.org}, ${s.title}, ${fmtDate(s.date)}${s.url ? ', ' + s.url : ''}${outcomeOf(r).map(o => `; ${NEXT.toLowerCase()}: ${o.org}, ${o.title}, ${fmtDate(o.date)}, ${o.url}`).join('')}]`); });
  lines.push('', `Community reach: ${R_LABEL[c.reach]}.`);
  if (c.lever) lines.push(c.lever);
  if (c.reach >= 1 && c.precedent) lines.push(`Precedent: ${c.precedent}`);
  if (c.reach >= 1 && c.indicator) lines.push(`What to count: ${c.indicator}`);
  if (c.note) lines.push(`Caution: ${c.note}`);
  return lines.join('\n');
}

/* ---------- selection, on the two pages that hold one ---------- */
// what each part of the page does when the selection changes: fn(sel, opts)
const hooks = [];
export const onSelect = fn => { hooks.push(fn); };
// a selection made by the visitor gets its own history entry; one read from the address (opts.fromHash) does not
function pushSel(sel) {
  const h = formatHash(sel);
  if (h === location.hash || (!h && !location.hash)) return;
  try { history.pushState(null, '', h || location.pathname + location.search); S.hash = location.hash; } catch (e) { /* history refused */ }
}
export function select(sel, opts = {}) {
  S.sel = sel; S.hubOpen = null;
  if (!opts.fromHash) pushSel(sel);
  for (const fn of hooks) fn(sel, opts);
  $('#sr').textContent = sel.type === 'none' ? 'File closed' : 'Opened ' + selLabel();
}
// data-open holds "group:method" for a file, or "group" for a group
export const openSel = v => { const [g, m] = String(v).split(':'); return m ? { type: 'cell', g, m } : { type: 'group', g }; };

/* ---------- the file panel on Sources ---------- */
export const filePart = {
  render() { renderFile(); },
  bind() {
    // opts.scroll: a pick made away from the file on a narrow screen brings the file up
    onSelect((sel, opts) => { renderFile(); if (opts.scroll) bringUp($('#file')); });
    document.addEventListener('click', e => {
      const t = e.target.closest('#file button'); if (!t) return;
      const d = t.dataset;
      if (d.open) return select(openSel(d.open), { scroll: narrow() });
      if (d.group) return select({ type: 'group', g: d.group }, { scroll: narrow() });
      if (d.brief) return copyText(brief(d.brief), 'Brief copied.', t.closest('.actions'));
    });
  }
};

/* ---------- the instrument overlay on Sources and Places: group rail, method chips, drawer, zoom and ticker ---------- */
export const hudPart = {
  render() { renderDrawer(); },
  bind() {
    onSelect(sel => {
      const hasG = sel.type === 'group' || sel.type === 'cell', hasM = sel.type === 'method' || sel.type === 'cell';
      renderDrawer();
      $$('#rail [data-rg]').forEach(b => b.setAttribute('aria-current', String(hasG && sel.g === b.dataset.rg)));
      $$('#chips [data-cm]').forEach(b => b.setAttribute('aria-pressed', String(hasM && sel.m === b.dataset.cm)));
      $('#hud').classList.toggle('has-sel', sel.type !== 'none');
      if (stage) stage.setSelection(sel);
    });
    document.addEventListener('click', e => {
      const t = e.target.closest('.hud button'); if (!t) return;
      const d = t.dataset, s = S.sel;
      if (d.rg) { const m = s.type === 'method' || s.type === 'cell' ? s.m : null; if ((s.type === 'group' || s.type === 'cell') && s.g === d.rg) return select(m ? { type: 'method', m } : { type: 'none' }); return select(m && D.cells[d.rg + ':' + m] ? { type: 'cell', g: d.rg, m } : { type: 'group', g: d.rg }); }
      if (d.cm) { const g = s.type === 'group' || s.type === 'cell' ? s.g : null; if ((s.type === 'method' || s.type === 'cell') && s.m === d.cm) return select(g ? { type: 'group', g } : { type: 'none' }); return select(g && D.cells[g + ':' + d.cm] ? { type: 'cell', g, m: d.cm } : { type: 'method', m: d.cm }); }
      if (d.clear) return select({ type: 'none' });
      if (t.id === 'zoomIn') return stage && stage.zoom(1);
      if (t.id === 'zoomOut') return stage && stage.zoom(-1);
      if (t.id === 'zoomReset') { if (stage) stage.reset(); return select({ type: 'none' }); }
      // a file in the drawer, or a ticker item that names one; a ticker item that names another page is a link
      if (d.open) return select(openSel(d.open));
      if (d.group) return select({ type: 'group', g: d.group });
      if (d.brief) return copyText(brief(d.brief), 'Brief copied.', t.closest('.actions'));
    });
  }
};
