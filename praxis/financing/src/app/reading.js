/* ---------- the overview: the cover's figures and This edition ---------- */
import { $, esc, MONTHS, word, monthsWord, fmtDate, pct } from './util.js';
import { R_LABEL, VERB } from './strings.js';
import { X, D, M, SRC, cellInfo, cellName, srcOf, reachRanked } from './state.js';
import { goldCalc } from './gold.js';
import { hrefFor, pageHref } from './links.js';
import { citesOf } from './model.js';

// sources that stand behind at least one record: the opening and the lede give the same number
const sourcesBehindRecords = () => new Set(D.records.flatMap(citesOf)).size;

export function renderOpening() {
  const figs = [['Records', D.records.length], ['Sources', sourcesBehindRecords()], ['Groups', D.groups.length]];
  $('#openFigs').innerHTML = figs.map(([label, n]) => `<div><dt>${esc(label)}</dt><dd>${esc(n)}</dd></div>`).join('');
  $('#openEdition').textContent = `Edition of ${fmtDate(D.edition)}`;
}
export function renderReading() {
  const nSrc = sourcesBehindRecords(), ed = D.edition.split('-'), nT = X.yours().length;
  const cells = Object.keys(D.cells).map(k => cellInfo(...k.split(':'))).filter(c => c && c.w > 0);
  const direct = cells.filter(c => c.reach >= 2).length, indirect = cells.filter(c => c.reach === 1).length;
  const top = SRC.map(m => [m.id, D.groups.filter(g => { const c = cellInfo(g.id, m.id); return c && c.w > 0; }).length]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const gs = goldCalc();
  $('#lede').innerHTML = `The edition of ${+ed[2]} ${MONTHS[+ed[1] - 1]} ${ed[0]} holds <a href="${esc(pageHref('ledger'))}">${D.records.length} records</a> from ${nSrc} sources on ${D.groups.length} armed groups in Africa and Asia. ` +
    (nT ? `This browser holds ${nT} more. ` : '') +
    `Among the groups, ${word(top[0][1])} ${VERB[top[0][0]]}, ${word(top[1][1])} ${VERB[top[1][0]]} and ${word(top[2][1])} ${VERB[top[2][0]]}. ` +
    `Of <a href="${esc(pageHref('sources'))}">${cells.length} documented links</a> between a group and a method, this edition rates ${word(direct)} within direct reach of a community programme and ${word(indirect)} within indirect reach. ` +
    `Gold ${gs.now >= 0 ? 'rose' : 'fell'} ${pct(gs.now)} in ${monthsWord(gs.k)}. The <a href="${esc(pageHref('signals'))}">gold price window</a> is ${gs.open ? 'open' : 'closed'}.`;
  $('#reachList').innerHTML = reachRanked().slice(0, 6).map((c, i) =>
    `<li><a href="${esc(hrefFor({ type: 'cell', g: c.g, m: c.m }))}"><span class="rk num">${i + 1}</span><span><span class="nm">${esc(cellName(c.g, c.m))}</span><span class="why">${esc(c.wLabel)}. ${esc(firstSentence(c.lever))}</span></span><span class="tag${c.reach === 3 ? ' solid' : ''}">${esc(R_LABEL[c.reach])}</span></a></li>`).join('');
  const bigs = D.records.filter(r => r.big).sort((a, b) => b.big.v - a.big.v).slice(0, 6);
  $('#bigList').innerHTML = bigs.map(r => { const sr = srcOf(r); return `<li><a href="${esc(hrefFor(M[r.m] ? { type: 'cell', g: r.g[0], m: r.m } : { type: 'group', g: r.g[0] }))}"><span class="rk num">${esc(r.big.fig)}</span><span><span class="nm">${esc(r.big.lab)}</span><span class="why">${esc(sr.org)}, ${esc(fmtDate(sr.date))}.${r.flag === 'contested' ? ' Estimates differ.' : ''}</span></span></a></li>`; }).join('');
}
export const firstSentence = t => { const i = (t || '').indexOf('. '); return i > 0 ? t.slice(0, i + 1) : (t || ''); };

export const overviewPart = { render() { renderOpening(); renderReading(); } };
