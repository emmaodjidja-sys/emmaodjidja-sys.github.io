/* ---------- what else exists: the nearest neighbouring resources ---------- */
import { $, esc, fmtDate, safeUrl, word, MONTHS } from './util.js';
import { D } from './state.js';

const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

export function renderNeighbours() {
  const list = D.neighbours, open = list.filter(n => n.open).length, d = D.neighboursChecked.split('-');
  const lede = `Each entry says what a resource covers, how it differs from this tracker, and whether its data can be downloaded. ` +
    `${cap(word(open))} of the ${word(list.length)} publish open data. Facts as read on ${+d[2]} ${MONTHS[+d[1] - 1]} ${d[0]}.`;
  const checked = `Checked ${fmtDate(D.neighboursChecked)}`;
  $('#nbList').innerHTML = `<p class="lede num">${esc(lede)}</p>` + list.map(n => {
    const links = n.links.map(l => { const u = safeUrl(l.u); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l.t)}</a>` : ''; }).join('');
    return `<div class="nb"><p class="org">${esc(n.org)}</p><h2>${esc(n.name)}</h2><p class="covers">${esc(n.covers)}</p>` +
      `<dl><div><dt>How it differs</dt><dd>${esc(n.differs)}</dd></div><div><dt>Data</dt><dd><span class="tag${n.open ? ' solid' : ''}">${esc(n.data)}</span></dd></div></dl>` +
      `<p class="links">${links}</p><p class="checked num">${esc(checked)}</p></div>`;
  }).join('');
}

export const neighboursPart = { render() { renderNeighbours(); } };
