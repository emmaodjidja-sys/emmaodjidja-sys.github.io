/* ---------- movements: what moved, on Signals ---------- */
import { $, esc, MON, safeUrl } from './util.js';
import { S, D, cellName } from './state.js';
import { hrefFor } from './links.js';

export function renderMoves() {
  const list = S.movesAll ? D.movements : D.movements.slice(0, 7);
  $('#moves').innerHTML = list.map(mv => {
    const p = mv.d.split('-'), s = D.sources[mv.s], top = p.length === 3 ? `${+p[2]} ${MON[+p[1] - 1]}` : MON[+p[1] - 1];
    return `<li><div class="d num">${top}<small>${p[0]}</small></div><div><p>${esc(mv.t)}</p><div class="lk"><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.org)}</a>${mv.cells.map(k => { const [g, m] = k.split(':'); return `<a class="linkish" href="${esc(hrefFor({ type: 'cell', g, m }))}">${esc(cellName(g, m))}</a>`; }).join('')}</div></div></li>`;
  }).join('') + (D.movements.length > 7 ? `<li class="more" style="display:block"><button type="button" class="btn" id="movesMore">${S.movesAll ? 'Show fewer' : `Show all ${D.movements.length}`}</button></li>` : '');
}

export const movesPart = {
  render() { renderMoves(); },
  bind() { document.addEventListener('click', e => { if (e.target.closest('#movesMore')) { S.movesAll = !S.movesAll; renderMoves(); } }); }
};
