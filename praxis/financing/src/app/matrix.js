/* ---------- the matrix on Sources: groups by methods, its legend, and the selection it opens ---------- */
import { $, $$, esc, jump, narrow, revealOnce, word } from './util.js';
import { R_LABEL, MODE_LABEL } from './strings.js';
import { S, D, SRC, CH, allRecs, cellInfo, cellName } from './state.js';
import { dot, coinSVG } from './marks.js';
import { select, onSelect } from './files.js';

// The name a screen reader gives a column head holds the short name the head shows: the full name where the short one
// is a word of it, otherwise the short name and then the full one.
const headName = m => m.n.toLowerCase().split(/[^a-z0-9]+/).includes(m.short.toLowerCase()) ? m.n : m.short + ': ' + m.n;
export function colHead(m) {
  const cur = S.sel.type === 'method' && S.sel.m === m.id;
  return `<div class="colhead"><button type="button" data-method="${m.id}" data-tip="${esc(m.n)}" aria-label="${esc(headName(m))}"${cur ? ' aria-current="true"' : ''}>${esc(m.short)}</button></div>`;
}
export function cellHTML(g, m) {
  const c = cellInfo(g.id, m.id);
  if (!c) return `<div class="cell empty" aria-hidden="true"></div>`;
  const cls = ['cell', 'r' + c.reach]; if (S.reachOnly && c.reach < 1) cls.push('dim');
  const cur = S.sel.type === 'cell' && S.sel.g === g.id && S.sel.m === m.id;
  const tip = `${cellName(g.id, m.id)}. ${c.wLabel}. ${R_LABEL[c.reach]}.`;
  return `<button type="button" class="${cls.join(' ')}" style="--i:${D.groups.indexOf(g) + D.methods.indexOf(m)}" data-g="${g.id}" data-m="${m.id}" data-tip="${esc(tip)}" aria-label="${esc(tip)}"${cur ? ' aria-current="true"' : ''}>${dot(c.w, c.mode, { out: c.out })}</button>`;
}
export function renderMatrix() {
  const pane = $('#matrixPane');
  const groups = D.groups.filter(g => S.region === 'all' || g.reg === S.region);
  if (S.view === 'coins') {
    pane.innerHTML = `<div class="coinkey">${coinSVG(null, 170, true)}<p>Each coin is one group. The outer ring holds the ${word(SRC.length)} ways of raising money, in the order shown. The five squares inside are the ways of moving it: cash, hawala, mobile money, crypto and banks, clockwise from the top.</p></div>` +
      `<div class="coins">` + groups.map(g => {
        const n = allRecs().filter(r => r.g.includes(g.id)).length, cur = S.sel.g === g.id;
        return `<button type="button" class="coin" data-group="${g.id}"${cur ? ' aria-current="true"' : ''}>${coinSVG(g, 112)}<span class="cn">${esc(g.n)}</span><span class="cs num">${n} records</span></button>`;
      }).join('') + `</div>`;
    return;
  }
  let h = `<div class="mx-scroll"><div class="mx"><div class="corner"></div><div class="span">Raises money by</div><div></div><div class="span ch">Moves it by</div>`;
  h += `<div class="corner"></div>` + SRC.map(colHead).join('') + `<div></div>` + CH.map(colHead).join('');
  let last = null;
  for (const g of groups) {
    if (g.reg !== last) { h += `<div class="region"><span>${g.reg === 'africa' ? 'Africa' : 'Asia'}</span></div>`; last = g.reg; }
    const cur = S.sel.type === 'group' && S.sel.g === g.id;
    h += `<button type="button" class="rowhead" data-group="${g.id}"${cur ? ' aria-current="true"' : ''}>${esc(g.n)}</button>`;
    h += SRC.map(m => cellHTML(g, m)).join('') + `<div></div>` + CH.map(m => cellHTML(g, m)).join('');
  }
  pane.innerHTML = h + `</div></div>`;
}
export function markCurrent() {
  // the selection can come from the address, so its ids are escaped before they reach a selector
  const s = S.sel, pane = $('#matrixPane'), hasG = s.type === 'group' || s.type === 'cell', ce = CSS.escape;
  $$('[aria-current]', pane).forEach(e => e.removeAttribute('aria-current'));
  const q = S.view === 'coins' ? (hasG ? `.coin[data-group="${ce(s.g)}"]` : '') : s.type === 'cell' ? `.cell[data-g="${ce(s.g)}"][data-m="${ce(s.m)}"]` : s.type === 'group' ? `.rowhead[data-group="${ce(s.g)}"]` : s.type === 'method' ? `.colhead [data-method="${ce(s.m)}"]` : '';
  const el = q && $(q, pane); if (el) el.setAttribute('aria-current', 'true');
}
// legend parts, shared with the mechanisms grid
export const legendItem = (svg, t) => `<span class="it">${svg}${esc(t)}</span>`;
export const legendGroup = (name, items) => `<div class="grp"><b>${esc(name)}</b><div class="its">${items.join('')}</div></div>`;
export const evidenceItems = () => ['solid', 'screen', 'ring'].map(k => legendItem(dot(3, k, { size: 24 }), MODE_LABEL[k].toLowerCase()));
export function renderLegend() {
  const it = legendItem, grp = legendGroup;
  $('#legend').innerHTML =
    grp('Weight', [it(dot(1, 'solid', { size: 24 }), 'reported'), it(dot(2, 'solid', { size: 24 }), 'regular'), it(dot(3, 'solid', { size: 24 }), 'major'), it(dot(4, 'solid', { size: 24 }), 'main source')]) +
    grp('Evidence', [...evidenceItems(), it(dot(0, '', { size: 24, out: true }), 'pays out to other groups')]) +
    grp('Community reach', [it(`<span class="cell r3">${dot(2, 'solid', { size: 24 })}</span>`, 'working precedent'), it(`<span class="cell r2">${dot(2, 'solid', { size: 24 })}</span>`, 'direct lever, untested'), it(`<span class="cell r1">${dot(2, 'solid', { size: 24 })}</span>`, 'indirect')]);
}
// Arrow keys step through a grid of dots by group and column, over the gaps. find(group, column) returns the dot or null.
export function gridStep(e, g, col, cols, find) {
  const dg = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0, dm = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  let gi = D.groups.findIndex(x => x.id === g), mi = cols.indexOf(col);
  for (let n = 0; n < 20; n++) {
    gi += dg; mi += dm; if (gi < 0 || gi >= D.groups.length || mi < 0 || mi >= cols.length) return;
    const el = find(D.groups[gi].id, cols[mi]);
    if (el) { e.preventDefault(); el.focus(); return; }
  }
}

export const matrixPart = {
  render() { renderMatrix(); renderLegend(); revealOnce($('#matrixPane'), 2400); },
  bind() {
    onSelect(() => markCurrent());
    document.addEventListener('click', e => {
      const t = e.target.closest('#matrix button'); if (!t || t.closest('#file')) return;
      const d = t.dataset, scroll = narrow();
      if (t.matches('.cell[data-g]')) return select({ type: 'cell', g: d.g, m: d.m }, { scroll });
      if (d.group) return select({ type: 'group', g: d.group }, { scroll });
      if (d.method) return select({ type: 'method', m: d.method }, { scroll });
      if (d.region) { S.region = d.region; $$('#segRegion button').forEach(b => b.setAttribute('aria-pressed', b.dataset.region === S.region)); return renderMatrix(); }
      if (d.view) { S.view = d.view; $$('#segView button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === S.view)); return renderMatrix(); }
    });
    $('#reachOnly').addEventListener('change', e => { S.reachOnly = e.target.checked; renderMatrix(); });
    document.addEventListener('keydown', e => {
      const c = e.target.closest && e.target.closest('#matrixPane .mx .cell'); if (!c || !e.key.startsWith('Arrow')) return;
      gridStep(e, c.dataset.g, c.dataset.m, D.methods.map(m => m.id), (g, m) => $(`#matrixPane .cell[data-g="${g}"][data-m="${m}"]`));
    });
  },
  // a file, a group or a method from the address; on a narrow screen the reader lands on the file under the matrix
  apply(r, how) {
    if (r.type === 'none') { if (how.fromPop && !location.hash && S.sel.type !== 'none') select({ type: 'none' }, { fromHash: true }); return; }
    if (!['cell', 'group', 'method'].includes(r.type)) return;
    select(r.type === 'cell' ? { type: 'cell', g: r.g, m: r.m } : r.type === 'group' ? { type: 'group', g: r.g } : { type: 'method', m: r.m }, { fromHash: true });
    jump($(narrow() ? '#file' : '#matrix'));
  }
};
