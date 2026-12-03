/* ---------- limits, how to cite, and the footer of every page ---------- */
import { $, esc, safeUrl, fmtDate, MONTHS, copyText } from './util.js';
import { X, D, live, cellInfo, cellName } from './state.js';
import { hrefFor } from './links.js';

const HOME = 'https://www.emmanuelneneodjidja.org/praxis/financing/';
// the line a reader pastes into a reference list, dated from the edition
export const citeLine = () => { const ed = D.edition.split('-'); return `PRAXIS. Terrorism Financing Tracker, edition of ${+ed[2]} ${MONTHS[+ed[1] - 1]} ${ed[0]}. ${HOME}`; };

export function renderLimits() {
  const cells = Object.keys(D.cells).map(k => cellInfo(...k.split(':'))).filter(c => c && c.w > 0);
  const weak = cells.filter(c => c.mode === 'screen'), old = cells.filter(c => c.mode === 'ring');
  const names = a => a.map(c => `<a class="linkish" href="${esc(hrefFor({ type: 'cell', g: c.g, m: c.m }))}">${esc(cellName(c.g, c.m))}</a>`).join(', ');
  $('#gaps').innerHTML = D.gaps.map(g => `<li><b>${esc(g.t)}</b><span>${esc(g.d)}</span></li>`).join('') +
    (weak.length ? `<li><b class="num">${weak.length} links lean on press or a single account.</b><span>${names(weak)}.</span></li>` : '') +
    (old.length ? `<li><b class="num">${old.length} links have no evidence newer than 2023.</b><span>${names(old)}.</span></li>` : '');
  const how = [
    ['Scope', 'Groups the UN Monitoring Team reports on in Africa and Asia, with what FATF, UN panels and field researchers add. Each record is one statement from one source.'],
    ['Dot size', 'Four weights: reported, regular, major, main. Each is this edition\'s reading of the sources and each file states its basis. None is a dollar amount.'],
    ['Dot ink', 'Solid: an official or research source, 2024 or later. Screened: press or a single account. Ring: nothing newer than 2023.'],
    ['Community reach', 'Four levels: out of reach, indirect, direct lever untested, working precedent. Reach is this edition\'s assessment, and each file writes out its caution.'],
    ['Mechanisms', 'Every record is filed under one of six mechanisms, and some under a second. A mechanism with no record says so.'],
    ['Source grades', 'A: UN bodies, FATF, governments. B: research organisations. C: press, or one unconfirmed account. Where a report was read through press coverage, its source line says so.'],
    // the scene's mode is decided as the page starts, before the evidence is fetched; the stage itself comes later
    live() ? ['The globe', 'Rings mark where value is taken, squares where it is sold or cashed, diamonds where it moves. Dots swell around places the sources name and do not measure money. Lines of light are movements a record states. The globe draws no borders.']
      : ['The map', 'Dots swell around places the sources name. They show where evidence exists and do not measure money. Marks that would overlap are nudged apart, and the map draws no borders.'],
    ...(live() ? [['The columns', 'The table, stood up. Height is weight. Sparse or hollow columns stand on press reports or on evidence older than 2024. A lit base marks money within reach.']] : []),
    ['Your records', 'Anyone can add a record in the ledger. It is saved in this browser only, is marked as yours, and leaves the weights unchanged.']
  ];
  $('#how').innerHTML = how.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
  $('#citeLine').textContent = citeLine();
}
export function renderFoot() {
  // each source is cited by a link to its publisher's own page
  const link = id => { if (!X.hasSource(id)) return ''; const sr = D.sources[id], u = safeUrl(sr.url); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(sr.org)}</a>` : ''; };
  $('#footSources').insertAdjacentHTML('beforeend', ['mt38', 'fatf', 'poe25', 'bow', 'acled', 'unicri'].map(link).join(''));
  $('#footEdition').textContent = `Edition of ${fmtDate(D.edition)}`;
}

export const limitsPart = {
  render() { renderLimits(); },
  bind() { document.addEventListener('click', e => { const t = e.target.closest('#citeBtn'); if (t) copyText(citeLine(), 'Citation copied.', t.closest('.cite')); }); }
};
