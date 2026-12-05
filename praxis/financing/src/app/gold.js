/* ---------- gold: the price window on Signals ---------- */
import { $, esc, MON, money, pct, monthsWord, fmtDate, safeUrl, revealOnce } from './util.js';
import { S, D, GOLD } from './state.js';

// pure: the price window for a monthly series under a rule { rise, months }
export function goldCalc(gold = GOLD, rule = S.rule) {
  const v = gold.monthly, n = v.length, k = rule.months, th = rule.rise / 100, fired = [];
  for (let i = k; i < n; i++) if (v[i] / v[i - k] - 1 >= th) fired.push(i);
  const now = v[n - 1] / v[n - 1 - k] - 1;
  return { v, n, k, th, fired, now, open: now >= th, implied: Math.pow(1.33, Math.log(1 + now) / Math.log(1.1)) - 1 };
}
export const goldLabel = i => { const [y, m] = GOLD.start.split('-').map(Number), t = (m - 1) + i; return `${MON[t % 12]} ${y + Math.floor(t / 12)}`; };
let goldW = 0;
export function renderGold() {
  const g = goldCalc(), v = g.v, n = g.n, span = monthsWord(g.k);
  $('#goldStatus').textContent = `${g.open ? 'Open' : 'Closed'}. Gold ${g.now >= 0 ? 'rose' : 'fell'} ${pct(g.now)} in ${span}.`;
  const box = $('#goldChart'), Wd = Math.max(300, Math.min(760, Math.round(box.clientWidth) || 680)), small = Wd < 480, Hd = small ? 236 : 300, ml = 46, mr = small ? 62 : 76, mt = 18, mb = 28, vmax = Math.max(...v);
  goldW = Wd;
  const y0 = Math.floor(Math.min(...v) * .9 / 500) * 500, y1 = Math.ceil(vmax * 1.06 / 500) * 500;
  const X = i => ml + (Wd - ml - mr) * i / (n - 1), Y = p => mt + (Hd - mt - mb) * (1 - (p - y0) / (y1 - y0)), [sy, sm] = GOLD.start.split('-').map(Number);
  let s = `<svg viewBox="0 0 ${Wd} ${Hd}" role="img" aria-label="Monthly gold price in US dollars per ounce, ${goldLabel(0)} to ${goldLabel(n - 1)}">`;
  s += `<text class="ax" x="${ml}" y="11">US dollars per ounce</text>`;
  for (let t = Math.ceil((y0 + 1) / 1000) * 1000; t < y1; t += 1000) s += `<line x1="${ml}" x2="${Wd - mr}" y1="${Y(t)}" y2="${Y(t)}" stroke="currentColor" stroke-opacity=".16"/><text class="ax" x="${ml - 8}" y="${Y(t) + 4}" text-anchor="end">${(t).toLocaleString('en-US')}</text>`;
  for (let i = 0; i < n; i++) { const t = sm - 1 + i, yr = sy + Math.floor(t / 12); if (t % 12 === 0 && yr % 2 === 0) s += `<text class="ax" x="${X(i)}" y="${Hd - 8}" text-anchor="middle">${yr}</text><line x1="${X(i)}" x2="${X(i)}" y1="${Hd - mb}" y2="${Hd - mb + 4}" stroke="currentColor" stroke-opacity=".4"/>`; }
  const path = v.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p).toFixed(1)}`).join('');
  s += `<path class="late" d="${path}L${X(n - 1)} ${Y(y0)}L${X(0)} ${Y(y0)}Z" fill="currentColor" fill-opacity=".07"/><path class="draw" pathLength="1" d="${path}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`;
  s += '<g class="late">' + g.fired.map(i => `<circle cx="${X(i).toFixed(1)}" cy="${Y(v[i]).toFixed(1)}" r="3.1" class="ring" fill="currentColor" stroke-width="1.2"/>`).join('') + '</g>';
  const imax = v.indexOf(vmax);
  if (imax < n - 4) s += `<text x="${X(imax) - 8}" y="${Y(vmax) - 4}" text-anchor="end" font-size="12" font-weight="600">${money(vmax)}, ${goldLabel(imax)}</text>`;
  s += `<circle cx="${X(n - 1)}" cy="${Y(v[n - 1])}" r="5" class="hole" stroke="currentColor" stroke-width="2.4"/><text x="${X(n - 1) + 10}" y="${Y(v[n - 1]) + 1}" font-size="12.5" font-weight="700">${money(v[n - 1])}</text><text class="ax" x="${X(n - 1) + 10}" y="${Y(v[n - 1]) + 16}">${goldLabel(n - 1)}</text>`;
  s += `<line id="gx" x1="0" x2="0" y1="${mt}" y2="${Hd - mb}" stroke="currentColor" stroke-width="1" visibility="hidden"/><circle id="gd" r="4" fill="currentColor" visibility="hidden"/><rect id="ghit" x="${ml}" y="${mt}" width="${Wd - ml - mr}" height="${Hd - mt - mb}" fill="transparent"/></svg><div class="tip num" id="gtip"></div>`;
  box.innerHTML = s;
  const hitbox = $('#ghit', box), tip = $('#gtip', box), gx = $('#gx', box), gd = $('#gd', box), svg = $('svg', box);
  const move = e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * Wd, i = Math.max(0, Math.min(n - 1, Math.round((px - ml) / (Wd - ml - mr) * (n - 1))));
    gx.setAttribute('x1', X(i)); gx.setAttribute('x2', X(i)); gx.setAttribute('visibility', 'visible'); gd.setAttribute('cx', X(i)); gd.setAttribute('cy', Y(v[i])); gd.setAttribute('visibility', 'visible');
    const ch = i >= g.k ? v[i] / v[i - g.k] - 1 : null;
    tip.textContent = `${goldLabel(i)}: ${money(v[i])}` + (ch == null ? '' : `. ${ch >= 0 ? 'Up' : 'Down'} ${pct(ch)} over ${span}` + (ch >= g.th ? ', window open.' : '.'));
    tip.style.display = 'block'; tip.style.left = Math.max(110, Math.min(r.width - 110, X(i) / Wd * r.width)) + 'px'; tip.style.top = (Y(v[i]) / Hd * r.height - 30) + 'px';
  };
  hitbox.addEventListener('pointermove', move); hitbox.addEventListener('pointerdown', move);
  hitbox.addEventListener('pointerleave', () => { tip.style.display = 'none'; gx.setAttribute('visibility', 'hidden'); gd.setAttribute('visibility', 'hidden'); });
  const last = g.fired.length ? goldLabel(g.fired[g.fired.length - 1]) : 'never', imp = g.implied;
  const rows = v.slice(-24).map((p, j) => { const i = n - 24 + j, ch = v[i] / v[i - g.k] - 1; return `<tr><td>${goldLabel(i)}</td><td>${money(p)}</td><td>${ch >= 0 ? 'Up' : 'Down'} ${pct(ch)}</td><td>${ch >= g.th ? 'Open' : 'Closed'}</td></tr>`; }).join('');
  const src = D.sources.gcerf, vendor = D.goldCredit, est = `GCERF's analysis for Mali ties a 10% rise in the gold price to about a third more jihadist events in gold-suitable areas.`;
  $('#goldRead').innerHTML =
    `<p>Under this rule the window was open in <b>${g.fired.length} of ${n - g.k} months</b> since ${goldLabel(g.k)}. Last open: ${last}. Dots on the line mark those months.</p>` +
    (g.now >= 0
      ? `<p>${est} Applied to the rise of the last ${span}, that points to about <b>${pct(imp, 0)} more</b> events there.</p>`
      : `<p>${est} Read in reverse for the fall of the last ${span}, the same estimate implies about <b>${pct(imp, 0)} fewer</b> events there. It treats a fall as the mirror of a rise, and that is an assumption.</p>`) +
    `<p class="q">Mali only. Burkina Faso reversed sign after 2022 and Ghana shows no effect. The estimate concerns events. Fatalities do not follow the price.</p>` +
    `<p class="q">Monthly spot gold in US dollars per ounce, <a href="${esc(safeUrl(vendor.url))}" target="_blank" rel="noopener">${esc(vendor.org)}</a>, to ${fmtDate(GOLD.asof)}. Estimate: <a href="${esc(safeUrl(src.url))}" target="_blank" rel="noopener">${esc(src.org)}, ${esc(src.title)}</a>.</p>` +
    `<details><summary>Show the last 24 months as a table</summary><div class="tablewrap" style="max-height:260px;margin-top:8px"><table><thead><tr><th>Month</th><th>Price</th><th>Change over ${span}</th><th>Window</th></tr></thead><tbody style="cursor:default">${rows}</tbody></table></div></details>`;
}

export const goldPart = {
  render() { renderGold(); revealOnce($('#goldChart'), 2600); },
  bind() {
    $('#ruleRise').addEventListener('change', e => { S.rule.rise = +e.target.value; renderGold(); });
    $('#ruleMonths').addEventListener('change', e => { S.rule.months = +e.target.value; renderGold(); });
  },
  // the chart is drawn again when the screen crosses its width
  resize() { const w = Math.round($('#goldChart').clientWidth); if (w && Math.abs(w - goldW) > 24 && (w < 760 || goldW < 760)) renderGold(); }
};
