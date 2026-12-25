// Every figure the film shows or says, read from the evidence base. No document access: the film page draws from
// what this returns, and the build runs the same function to check the film against data.json and gold.json.
// A record that no longer says what the film says stops the build with a list of what differs.
import { createModel } from '../app/model.js';
import { FLAG, GRADE_LABEL } from '../app/strings.js';
import { MON, MONTHS, fmtDate, money } from '../app/util.js';
import { NARRATION, LEDGER_SAID, TABLE_SAID, EDITION_SAID, plainText, numberWords } from './script.js';

const ADDRESS = 'emmanuelneneodjidja.org/praxis/financing';
const HEARD = { herd: 'A cattle market', gold: 'A gold buyer', ch_momo: 'A phone', gift: 'A charity box' };
const up = s => String(s).toUpperCase();
const monthOf = name => MON.indexOf(String(name).slice(0, 3));

export function filmFacts(D, gold) {
  const bad = [], need = (ok, msg) => { if (!ok) bad.push(msg); return !!ok; };
  const X = createModel(D);
  const rec = id => { const r = D.records.find(x => x.id === id); need(r, `record ${id} is not in the ledger`); return r || { g: [], t: '', big: {} }; };
  const src = r => D.sources[r.s] || { org: '', date: '', grade: '' };
  const cite = (r, org = src(r).org) => `${org}, ${fmtDate(src(r).date)}`;
  const hub = id => { const h = D.hubs.find(x => x.id === id); need(h, `place ${id} is not on the map`); return h || { n: '', cc: '', d: '', lat: 0, lon: 0 }; };
  const flow = (a, b) => need(D.flows.some(f => f.a === a && f.b === b), `no movement from ${a} to ${b}`);
  const grab = (r, re, what) => { const m = String(r.t).match(re); need(m, `${r.id || 'a record'} no longer gives ${what}`); return m || []; };

  /* scene 1 and 2: the ransom, the offensive and the share passed on */
  const r2 = rec('R002'), r4 = rec('R004'), r5 = rec('R005');
  const per = String(r2.per || '').split(' '), paidMonth = monthOf(per[0]), paidYear = +per[1];
  need(paidMonth >= 0 && paidYear, 'R002 has no month and year');
  need(r2.big && /^\$\d+M$/.test(r2.big.fig || '') && r2.big.v === +r2.big.fig.slice(1, -1) * 1e6, 'R002 has no whole figure in millions');
  need(src(r2).grade === 'A', 'R002 is no longer from an official source');
  const began = grab(r4, new RegExp(`(\\d{1,2}) (${MONTHS.join('|')}) (\\d{4})`), 'the day the offensive began');
  const monthsLater = (+began[3] - paidYear) * 12 + MONTHS.indexOf(began[2]) - paidMonth;
  need(/Mali/.test(r4.t), 'R004 no longer names Mali');
  need(/likely/.test(r5.t), 'R005 no longer says "likely"');
  const bamako = hub('bamako'), yemen = hub('yemen');
  flow('bamako', 'yemen');
  need(yemen.cc === 'Yemen' && bamako.cc === 'Mali', 'the two ends of the passed share are no longer in Mali and Yemen');

  /* scene 3: the matrix */
  const rows = D.groups.filter(g => !TABLE_SAID.sinceGroups.includes(g.id)), groups = rows.length, continents = new Set(rows.map(g => g.reg)).size, move = X.CH.length;
  // the film keeps the counts of the table it was recorded with (TABLE_SAID in script.js), as it keeps the ledger's
  const { raise, links, indirect, taxers, since } = TABLE_SAID, drawn = X.SRC.filter(m => !since.includes(m.id));
  const atLeast = (now, then, what) => need(now >= then, `the data holds ${now} ${what}, fewer than the ${then} the film gives`);
  need(groups === TABLE_SAID.groups, `the data holds ${groups} groups besides ${TABLE_SAID.sinceGroups.join(', ')}, and the film says ${TABLE_SAID.groups}. Name a group added since the recording in TABLE_SAID, or record the voice again`);
  need(drawn.length === raise, `the data holds ${drawn.length} ways to raise money besides ${since.join(', ')}, and the film says ${raise}. Name a method added since the recording in TABLE_SAID, or record the voice again`);

  /* scene 4: tax, the stolen herd and the three markets */
  const live = (g, m) => { const c = X.cellInfo(g, m); return !!c && c.w > 0; };
  atLeast(D.groups.filter(g => live(g.id, 'tax')).length, taxers, 'groups that collect taxes');
  const r21 = rec('R021'), r19 = rec('R019'), swbf = hub('swbf');
  need(r21.fig === '1/2 price' && /half the usual price/.test(r21.t), 'R021 no longer gives half price');
  need(r21.flag === 'single', 'R021 is no longer flagged as a single account');
  need(/^\d+%$/.test(r19.fig || '') && swbf.d.includes(r19.fig) && /presumed stolen/.test(swbf.d) && swbf.d.includes(String(r19.y)), 'R019 and its place no longer agree on the livestock gone');
  need(/Clingendael/.test(r19.t), 'R019 no longer cites Clingendael');
  const markets = ['hamile', 'bawku', 'cink'];
  for (const m of markets) flow('swbf', m);

  /* scene 5: the two largest yearly figures */
  const r36 = rec('R036'), r61 = rec('R061');
  need(r36.flag === 'contested', 'R036 is no longer flagged as contested');
  need(r36.big && r36.big.fig === '$' + r36.big.v / 1e6 + 'M+' && /a year/.test(r36.fig || ''), 'R036 has no yearly figure in millions');
  need(src(r36).grade === 'C' && /press/i.test(r36.big ? r36.big.lab : ''), 'R036 is no longer a press estimate');
  // the gap note gives the two ends in its own terms and hedges each: a daily figure at the low end, the yearly press
  // estimate at the high one. The film shows the note's own words and works out no figure of its own.
  const range = (D.gaps.find(g => (g.cells || []).includes('iswap:tax')) || { t: '' }).t.match(/run from (up to \$[\d,]+ a day[^.]*?) to (more than \$(\d+) million a year)/);
  need(range && +range[3] * 1e6 === (r36.big || {}).v, 'the gap note on ISWAP no longer ends its range at the figure of R036');
  need(r61.big && r61.big.fig === '$' + r61.big.v / 1e6 + 'M+' && String(r61.y) === String(r61.per), 'R061 has no figure in millions for one year');
  need(src(r61).grade === 'A', 'R061 is no longer from an official source');

  /* scene 6: gold */
  const r16 = rec('R016'), v = gold.monthly, n = v.length, imax = v.indexOf(Math.max(...v));
  const [gy, gm] = gold.start.split('-').map(Number), goldAt = i => { const t = gm - 1 + i; return `${MON[t % 12]} ${gy + Math.floor(t / 12)}`; };
  const rise = grab(r16, /(\d+)% rise/, 'the rise in the gold price');
  need(/about a third/.test(r16.t) && /events/.test(r16.t) && /Mali/.test(r16.t) && /goes with/.test(r16.t) && r16.fig === '+1/3', 'R016 no longer ties a rise in gold to about a third more events in Mali');
  need(n > 24 && imax > 0 && imax < n - 1, 'the gold series has no peak between its ends');
  // the price series is credited to the one who supplies it, which the data names apart from the graded sources
  const credit = D.goldCredit || {};
  need(credit.org, 'the gold price has no credit: the data names nobody under goldCredit');

  /* scene 7: the links and the ones within reach */
  const cells = Object.keys(D.cells).map(k => X.cellInfo(...k.split(':'))).filter(c => c && c.w > 0);
  const direct = X.reachRanked().filter(c => c.w > 0);
  atLeast(cells.length, links, 'links');
  atLeast(cells.filter(c => c.reach === 1).length, indirect, 'links within indirect reach');
  need(direct.length === cells.filter(c => c.reach >= 2).length, 'the links within direct reach are not all documented links');
  need(direct.every(c => Object.hasOwn(HEARD, c.m)), 'a link within direct reach has no line in the narration');
  need(Object.keys(HEARD).every(m => direct.some(c => c.m === m)), 'a line of the narration names a lever with no link within direct reach');

  /* scene 8: Cinkassé */
  const r23 = rec('R023'), r24 = rec('R024'), cink = hub('cink');
  const brokers = grab(r23, /with (\d+) brokers in place of more than (\d+)/, 'the brokers before and after');
  need(/a receipt for every sale/.test(r23.t), 'R023 no longer gives a receipt for every sale');
  need(cink.n === 'Cinkassé' && cink.cc === 'Togo', 'Cinkassé is no longer placed in Togo');
  const before = grab(r24, /against ([\d,]+) in all of (\d{4})/, 'the sales of the year before');
  const span = grab(r24, new RegExp(`from (${MONTHS.join('|')}) to (${MONTHS.join('|')}) (\\d{4})`), 'the months of its count');
  const months = MONTHS.indexOf(span[2]) - MONTHS.indexOf(span[1]) + 1, sold = +String(r24.fig || '').replace(/,/g, ''), soldBefore = +String(before[1] || '').replace(/,/g, '');
  need(sold > soldBefore && soldBefore > 0, 'R024 no longer shows sales going up');
  need(+brokers[1] / +brokers[2] >= .4 && +brokers[1] / +brokers[2] <= .6, 'the brokers were no longer cut by about half');

  /* scene 9 and 10: the gap, and the size of the ledger */
  const gap = D.gaps[0] || { t: '' };
  need(gap.t === "No programme has measured its effect on an armed group's income.", 'the first gap note has changed');
  const records = D.records.length, used = [...new Set(D.records.map(r => r.s))];
  need(used.every(id => Object.hasOwn(D.sources, id) && Object.hasOwn(GRADE_LABEL, D.sources[id].grade)), 'a source behind a record has no grade');
  // The film counts the ledger as it stood when its last line was read (LEDGER_SAID in script.js). Records are added
  // between readings, so a larger ledger passes; the build stops only when the data holds fewer than the film says.
  const said = LEDGER_SAID;
  need(records >= said.records && used.length >= said.sources, `the ledger holds ${records} records and ${used.length} sources behind them, fewer than the ${said.records} and ${said.sources} the film says`);

  // the frames that cite the tracker name the edition their figures come from (EDITION_SAID in script.js)
  need(D.edition >= EDITION_SAID, `the data is the edition of ${D.edition}, older than the film's, ${EDITION_SAID}`);
  const edition = fmtDate(EDITION_SAID);
  const F = {
    version: D.version, edition,
    ransom: { when: `${MONTHS[paidMonth]} ${paidYear}`, fig: r2.big.fig, millions: r2.big.v / 1e6, source: cite(r2) },
    offensive: { day: began[0], monthsLater, source: cite(r4), from: bamako, to: yemen, country: bamako.cc },
    matrix: { groups, continents, raise, move },
    tax: { taxers, groups, line: `${taxers} of ${groups} groups collect taxes`, source: `This edition, ${edition}` },
    herd: { price: 'Half price', priceSource: `${cite(r21)}. ${FLAG.single}`, gone: swbf.d, goneSource: `${src(r19).org}, citing Clingendael, ${fmtDate(src(r19).date)}`, from: swbf, markets: markets.map(hub) },
    iswap: { fig: r36.big.fig, label: r36.big.lab, note: `Press estimate. ${FLAG.contested}`, range: range ? `Estimates run from ${range[1]} to ${range[2]}` : '', source: cite(r36), millions: r36.big.v / 1e6 },
    shabaab: { fig: r61.big.fig, label: r61.big.lab, year: String(r61.y), source: cite(r61, src(r61).org.split(' pursuant')[0]), millions: r61.big.v / 1e6 },
    gold: {
      monthly: v, first: money(v[0]), firstAt: goldAt(0), peak: money(v[imax]), peakAt: goldAt(imax), peakIndex: imax, last: money(v[n - 1]), lastAt: goldAt(n - 1),
      line: `+${rise[1]}% gold, about ${r16.fig} events`, where: 'Mali', lineSource: cite(r16), source: `${credit.org}, to ${fmtDate(gold.asof)}`, unit: 'US dollars per ounce', rise: +rise[1]
    },
    reach: { links, direct: direct.map(c => ({ key: c.key, g: c.g, m: c.m, name: X.cellName(c.g, c.m), heard: HEARD[c.m] })), indirect, source: `This edition's assessment, ${edition}` },
    cink: { place: cink, brokersBefore: +brokers[2], brokersAfter: +brokers[1], brokers: `Brokers: ${brokers[2]}+ to ${brokers[1]}`, soldBefore, sold, before: `${before[1]} animals in ${before[2]}`, after: `${r24.fig} in ${numberWords(months)} months of ${span[3]}`, source: cite(r23) },
    gap: { line: 'Nobody has yet measured what that cost the men with guns.', note: gap.t },
    ledger: { records: said.records, sources: said.sources, held: { records, sources: used.length }, title: 'Terrorism Financing Tracker', brand: 'PRAXIS.', address: ADDRESS },
    model: { groups: rows, src: drawn, ch: X.CH, cells: Object.fromEntries(Object.keys(D.cells).map(k => { const c = X.cellInfo(...k.split(':')); return [k, c ? { w: c.w, mode: c.mode, reach: c.reach, out: c.out } : null]; }).filter(([, c]) => c)) }
  };

  // What the voice says, as the data would say it today. Each phrase must stand in the narration.
  const say = numberWords;
  F.spoken = [
    F.ransom.when, `${say(F.ransom.millions)} million dollars`, `${say(monthsLater)} months later`, 'un monitors say', 'they believe', 'toward yemen', 'offensive in mali',
    `${say(groups)} groups`, `${say(continents)} continents`, `${say(raise)} ways to raise money`, `${say(move)} ways to move it`,
    'half price', 'one estimate', `above ${say(F.iswap.millions)} million dollars a year`, `more than ${say(F.shabaab.millions)} million in twelve months`,
    `${say(+rise[1])} per cent`, 'jihadist events', 'about a third', 'in mali',
    ...direct.map(c => HEARD[c.m]), 'by half', 'a receipt on every sale', 'trade went up', 'in cinkassé, togo', F.gap.line,
    `${say(said.records)} records`, `${say(said.sources)} sources`, 'every one graded'
  ].map(s => s.toLowerCase());
  const heard = plainText(NARRATION).toLowerCase();
  for (const phrase of F.spoken) need(heard.includes(phrase), `the narration does not say "${phrase}", which is what the data gives today. Change the script and record the voice again`);

  if (bad.length) throw new Error('The film and the data differ:\n  ' + bad.join('\n  '));

  // The figures as one flat list. The film manifest keeps the list its picture was rendered from, and the build
  // compares the two, so a film rendered from an older edition stops the build.
  F.figures = {
    version: F.version, edition, records: said.records, sources: said.sources, groups, continents, ways_to_raise: raise, ways_to_move: move, taxers,
    links, direct: direct.map(c => c.key).join(' '), indirect,
    ransom: `${F.ransom.fig} ${F.ransom.when} ${F.ransom.source}`, offensive: `${F.offensive.day} ${F.offensive.source}`,
    herd: `${F.herd.price} ${F.herd.priceSource} | ${F.herd.gone} ${F.herd.goneSource}`,
    iswap: `${F.iswap.fig} ${F.iswap.note} ${F.iswap.range} ${F.iswap.source}`, shabaab: `${F.shabaab.fig} ${F.shabaab.year} ${F.shabaab.source}`,
    gold: `${F.gold.first} ${F.gold.firstAt} | ${F.gold.peak} ${F.gold.peakAt} | ${F.gold.last} ${F.gold.lastAt} | ${F.gold.line} ${F.gold.lineSource} | ${F.gold.source}`,
    cink: `${F.cink.brokers} | ${F.cink.before} | ${F.cink.after} | ${F.cink.source}`
  };
  return F;
}

// Every string the film puts on screen, for the copy rules. Labels of the matrix and the map are names from the data.
export function screenStrings(F) {
  const o = F.offensive, h = F.herd, g = F.gold, c = F.cink, L = F.ledger;
  return [
    up(F.ransom.when), F.ransom.fig, up(F.ransom.source),
    up(o.day), 'LIKELY PASSED ON', up(o.source), up(o.from.n), up(o.to.n),
    `${F.matrix.groups} GROUPS`, `${F.matrix.raise} WAYS TO RAISE`, `${F.matrix.move} WAYS TO MOVE`, 'AFRICA', 'ASIA',
    F.tax.line, up(F.tax.source), h.price, up(h.priceSource), h.gone, up(h.goneSource), up(h.from.n), ...h.markets.map(m => up(m.n)),
    F.iswap.fig, up(F.iswap.label), F.iswap.note, up(F.iswap.range), up(F.iswap.source), F.shabaab.fig, up(F.shabaab.label), up(F.shabaab.source),
    g.first, up(g.firstAt), g.peak, up(g.peakAt), g.last, up(g.lastAt), `${g.line}. ${g.where}.`, up(g.lineSource), up(`${g.unit}. ${g.source}`),
    `${F.reach.links} LINKS`, `${F.reach.direct.length} WITHIN DIRECT REACH`, up(F.reach.source), ...F.reach.direct.map(d => d.name),
    c.brokers, c.before, c.after, up(c.source), up(`${c.place.n}, ${c.place.cc}`),
    F.gap.line, `${L.records} RECORDS`, `${L.sources} SOURCES`, L.title, L.brand, L.address
  ];
}
