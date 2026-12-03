/* ---------- six mechanisms: the count, the definitions, and groups by mechanisms ---------- */
import { $, $$, esc, safeUrl, jump, narrow, bringUp } from './util.js';
import { MECH_LABEL, MODE_LABEL } from './strings.js';
import { S, X, D, G } from './state.js';
import { MECHS } from './model.js';
import { dot } from './marks.js';
import { legendItem, legendGroup, evidenceItems, gridStep } from './matrix.js';
import { recHTML } from './files.js';
import { formatHash } from './router.js';
import { hrefFor } from './links.js';

export const MECH_COLS = MECHS.concat('response');
const count = n => `${n} ${n === 1 ? 'record' : 'records'}`;
const squareName = (g, k) => `${G[g].n}, ${MECH_LABEL[k].toLowerCase()}`;

export function renderMechLede() {
  const c = X.mechCounts();
  $('#mechLede').textContent = `Of ${c.total} records, ${c.raise} are filed under raise and ${c.move} under move. Store, manage and obscure appear in ${c.thin}, as a main or second mechanism.`;
}
function square(g, k, recs) {
  const sq = X.mechSquare(recs);
  if (!sq.n) return `<div class="cell empty" data-mg="${g.id}" data-mm="${k}" aria-hidden="true"></div>`;
  const cur = S.mech && S.mech.g === g.id && S.mech.m === k, label = `${squareName(g.id, k)}. ${count(sq.n)}.`;
  return `<button type="button" class="cell" data-mg="${g.id}" data-mm="${k}" data-tip="${esc(label)}" aria-label="${esc(label)}"${cur ? ' aria-current="true"' : ''}>${dot(sq.w, sq.mode)}<span class="ct num" aria-hidden="true">${sq.n}</span></button>`;
}
export function renderMechGrid() {
  const grid = X.mechGrid(), head = k => `<div class="mhead"><span>${MECH_LABEL[k]}</span></div>`;
  let h = `<div class="mx-scroll"><div class="mx mech"><div class="corner sp"></div><div class="span sp">Records filed under</div><div class="sp"></div><div class="span one sp">What has been tried</div>`;
  h += `<div class="corner"></div>` + MECHS.map(head).join('') + `<div></div>` + head('response');
  let last = null;
  for (const g of D.groups) {
    if (g.reg !== last) { h += `<div class="region"><span>${g.reg === 'africa' ? 'Africa' : 'Asia'}</span></div>`; last = g.reg; }
    h += `<div class="rowhead">${esc(g.n)}</div>` + MECHS.map(k => square(g, k, grid[g.id][k])).join('') + `<div></div>` + square(g, 'response', grid[g.id].response);
  }
  $('#mechGrid').innerHTML = h + `</div></div>`;
}
export function renderMechLegend() {
  const d = w => dot(w, 'solid', { size: 24 });
  $('#mechLegend').innerHTML =
    legendGroup('Records', [legendItem(d(1), '1'), legendItem(d(2), '2 to 3'), legendItem(d(3), '4 to 7'), legendItem(d(4), '8 or more')]) +
    legendGroup('Evidence', evidenceItems());
}
export function renderMechFile() {
  const el = $('#mechFile'), s = S.mech;
  if (!s) {
    el.innerHTML = `<p class="kicker">No square open</p><h2 class="t">Pick a square</h2><p class="basis">Each square holds the records filed for one group under one mechanism, as its main or its second.</p>`;
    return;
  }
  const g = G[s.g], recs = X.mechGrid()[s.g][s.m], sq = X.mechSquare(recs), def = D.mechanisms.find(m => m.id === s.m);
  let h = `<p class="kicker">${esc(g.full)}</p><h2 class="t">${esc(squareName(s.g, s.m))}</h2>`;
  h += `<div class="meta"><span class="tag solid num">${count(sq.n)}</span>${sq.n ? `<span class="tag">${esc(MODE_LABEL[sq.mode])}</span>` : ''}</div>`;
  if (def) h += `<p class="basis">${esc(def.d)}</p>`;
  h += `<div class="stage">` + (recs.length ? recs.map(r => recHTML(r, X.mechOf(r, s.g) !== s.m)).join('') : `<p class="none">No record in this edition.</p>`) + `</div>`;
  h += `<div class="actions"><a class="btn" href="${esc(hrefFor({ type: 'filter', f: { g: s.g, mech: s.m } }))}">Open in the ledger</a><a class="btn" href="${esc(hrefFor({ type: 'group', g: s.g }))}">All of ${esc(g.n)}</a></div>`;
  el.innerHTML = h; el.scrollTop = 0;
}
export function renderMechanisms() {
  renderMechLede();
  $('#mechDefs').innerHTML = D.mechanisms.map(m => `<div><dt>${esc(m.n)}</dt><dd>${esc(m.d)}</dd></div>`).join('');
  const u = safeUrl(D.frame.u);
  $('#mechFrame').innerHTML = `<p>${esc(D.frame.t)}</p>` + (u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(D.frame.label)}</a>` : '');
  renderMechGrid(); renderMechLegend(); renderMechFile();
}
// opens the square for one group and one mechanism; ids from the page are checked against the edition.
// A square the reader picks is written into the address, in place of the one before.
export function pickMech(g, m, opts = {}) {
  if (!X.hasGroup(g) || !X.isMech(m)) return;
  S.mech = { g, m };
  for (const b of $$('#mechGrid [aria-current]')) b.removeAttribute('aria-current');
  const cell = $(`#mechGrid button.cell[data-mg="${CSS.escape(g)}"][data-mm="${CSS.escape(m)}"]`); if (cell) cell.setAttribute('aria-current', 'true');
  renderMechFile();
  $('#sr').textContent = 'Opened ' + squareName(g, m);
  if (opts.write) { try { history.replaceState(null, '', formatHash({ type: 'square', g, mech: m })); S.hash = location.hash; } catch (e) { /* history refused */ } }
  if (opts.scroll) bringUp($('#mechFile'));
}

export const mechPart = {
  render() { renderMechanisms(); },
  bind() {
    document.addEventListener('click', e => { const t = e.target.closest('#mechGrid button.cell'); if (t) pickMech(t.dataset.mg, t.dataset.mm, { write: true, scroll: narrow() }); });
    document.addEventListener('keydown', e => {
      const c = e.target.closest && e.target.closest('#mechGrid .cell'); if (!c || !e.key.startsWith('Arrow')) return;
      gridStep(e, c.dataset.mg, c.dataset.mm, MECH_COLS, (g, k) => $(`#mechGrid button.cell[data-mg="${g}"][data-mm="${k}"]`));
    });
  },
  // a square from the address: the panel is opened and brought up, beside the grid or under it
  apply(r) {
    if (r.type !== 'square') return;
    pickMech(r.g, r.mech);
    jump($(narrow() ? '#mechFile' : '#mechGrid'));
  }
};
