/* ---------- wallets: the listed wallets on Signals ----------
   The section stands hidden in the page. It asks the feed's manifest whether the feed holds the wallet files, and only
   then fetches the register and the measures. A manifest that lists none, a file that fails to load or parse, or a register
   of the wrong shape leaves the section hidden, and the rest of the page goes on. Every string from the files reaches
   the page through a text node, never as markup, inside an element marked data-from-file: those are OFAC's names and
   wording, which the copy rules of the tracker do not govern, and the browser tests pass them over. */
import { $, word, jump } from './util.js';
import { D, G } from './state.js';
import { ROOT, asset, hrefFor } from './links.js';
import { units, groupRows, walletRows, decimalsOf, daysWords, stamp, day } from './wallet-format.js';

// An element with its attributes and children. A child that is a string becomes a text node; null, false and '' are skipped.
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v; else e.setAttribute(k, String(v));
  }
  for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false && k !== '') e.append(k);
  return e;
}
const text = v => typeof v === 'string' ? v : '';
// words of the files, marked as theirs
const F = v => { const s = text(v); return s ? h('span', { 'data-from-file': '' }, s) : null; };
// a link from the files opens apart, and only when it starts with https (walletRows has dropped any other)
const out = (href, label, ...more) => href ? h('a', { href, target: '_blank', rel: 'noopener' }, label, ...more) : null;
const own = (file, label) => h('a', { href: ROOT + file }, label);
const small = (...kids) => h('span', { class: 'wal-sm' }, ...kids);
const line = (...kids) => h('span', { class: 'wal-ln' }, ...kids);
// a date that stays on one line: a state word may wrap before it, never inside it
const nw = s => s ? h('span', { class: 'wal-nw' }, s) : null;
const dated = (word, date) => date ? [word + ' ', nw(date)] : word;
// a time of the files, its day and its hour each kept whole
const when = s => { const t = stamp(s); if (!t) return 'Not checked yet'; const [d, hm] = t.split(', '); return [nw(d + ','), ' ', nw(hm)]; };

const CHAINS = { tron: 'Tron', evm: 'EVM', bitcoin: 'Bitcoin', monero: 'Monero', unknown: 'an unknown chain' };
const chainName = c => Object.hasOwn(CHAINS, c) ? CHAINS[c] : F(c);
// a group the tracker knows takes its name from the tracker's data; any other is named by the id the file gives
const groupName = r => Object.hasOwn(G, r.group) ? r.name : F(r.name);
const UNTRACED = {
  privacy_coin: 'Not traced. A privacy coin hides its transfers.',
  format_mismatch: 'Not traced. The address does not fit the chain of the asset OFAC lists it under.',
  not_covered_yet: 'Not traced yet. The tracker does not read this chain yet.'
};

/* ---------- the shape the view needs; anything else fails closed ---------- */
const isStr = v => typeof v === 'string';
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
function registerOk(r) {
  return isObj(r) && isObj(r.about) && Array.isArray(r.wallets) && r.wallets.every(w => isObj(w) && isStr(w.id) && isStr(w.address) && isStr(w.chain)
    && isStr(w.status) && isStr(w.group) && isObj(w.listing) && isStr(w.listing.entry_ref) && isStr(w.listing.entry_name) && (w.freezes === undefined || Array.isArray(w.freezes)));
}
function metricsOk(m) {
  return isObj(m) && isObj(m.about) && Array.isArray(m.about.assets) && Array.isArray(m.wallets) && Array.isArray(m.entries)
    && m.wallets.every(x => isObj(x) && isStr(x.id) && Array.isArray(x.flows) && Array.isArray(x.withheld))
    && m.entries.every(e => isObj(e) && isStr(e.group) && isStr(e.entry_ref) && isStr(e.entry_name) && Array.isArray(e.flows) && Array.isArray(e.withheld));
}

/* ---------- the section ---------- */
function build(register, metrics) {
  const rows = groupRows(register, metrics, D.groups);
  const usd = decimalsOf(metrics, 'USDT');
  const fig = {
    dollars: s => { const v = usd === null ? null : units(s, usd, 2); return v === null ? 'Not available' : '$' + v; },
    // any other asset of the files is shown in its own units, under its own code
    of: (asset, s) => { const d = decimalsOf(metrics, asset), v = d === null ? null : units(s, d, 2); return v === null ? 'Not available' : v + ' ' + asset; }
  };
  return h('div', { class: 'wrap' },
    head(register, rows),
    h('h3', null, 'By group'),
    byGroup(rows, metrics, fig, register),
    metrics ? null : h('p', { class: 'wal-note' }, 'Figures from chain data are not available.'),
    h('h3', null, 'By address'),
    rows.map(r => byAddress(r, walletRows(register, metrics, r.group), metrics, fig)),
    method(),
    h('p', { class: 'vh', role: 'status' }));
}

function head(register, rows) {
  const a = register.about, counted = register.wallets.filter(w => w.status !== 'corrected'), n = counted.length;
  const forWhom = rows.length === 1 ? groupName(rows[0]) : `${word(rows.length)} groups`;
  const entries = new Set(counted.map(w => w.listing.entry_ref)).size;
  const reads = counted.map(w => (w.freezes || []).find(f => f && f.token === 'USDT')).filter(Boolean);
  const froze = reads.filter(f => f.state === 'frozen' || f.state === 'released').length, released = reads.filter(f => f.state === 'released').length;
  const said = ['OFAC has listed ' + word(n) + (n === 1 ? ' address' : ' addresses') + ' on ' + word(entries) + (entries === 1 ? ' entry that' : ' entries that') + ' the tracker files under ', forWhom, '.',
    reads.length ? (froze ? ' Tether froze ' + word(froze) + ' of them' + (released ? ' and later released ' + word(released) : '') + '.' : ' Tether has frozen none of them.') : null];
  const issued = day(a.ofac_snapshot && a.ofac_snapshot.date_of_issue), upto = stamp(a.as_of), method = /^\d+\.\d+\.\d+$/.test(text(a.method_version)) ? a.method_version : '';
  const asof = [issued && "OFAC's list of " + issued + '.', upto && 'Chain data to ' + upto + (method ? ', method ' + method : '') + '.'].filter(Boolean).join(' ');
  return h('div', { class: 'wal-head' },
    h('h2', { class: 'sec' }, 'Listed wallets'),
    h('p', { class: 'sub lead' }, "Crypto addresses that OFAC, the US Treasury's sanctions office, has listed on entries that the tracker files under the groups it follows, and what public chain data shows of each address."),
    h('p', { class: 'status num' }, said),
    asof && h('p', { class: 'wal-asof num' }, asof));
}

// One body of rows for each group. Its name, its count of addresses and its cash-out services stand once, across the rows
// of its OFAC entries; the figures stand under each entry, and are never added up across entries, since the totals of an
// entry leave out only the transfers between its own wallets.
function byGroup(rows, metrics, fig, register) {
  const figs = !!metrics, two = figs ? 2 : null;
  const cols = h('colgroup', null, ...(figs ? [1, 1, 1, 1, 3, 1] : [1, 1, 1]).map(span => h('col', { span: span > 1 ? span : null })));
  const thead = h('thead', null,
    h('tr', null,
      h('th', { scope: 'col', rowspan: two }, 'Group'),
      h('th', { scope: 'col', rowspan: two }, 'Listed addresses'),
      h('th', { scope: 'col', rowspan: two }, 'Cash-out services'),
      figs && h('th', { scope: 'col', rowspan: two }, 'OFAC entry'),
      figs && h('th', { scope: 'colgroup', colspan: 3, class: 'wal-span' }, 'In USDT, taken as one dollar each'),
      figs && h('th', { scope: 'col', rowspan: two }, 'Listing to freeze, median')),
    figs && h('tr', null, ['Total in', 'Out before listing', 'Frozen'].map(t => h('th', { scope: 'col', class: 'n' }, t))));
  const bodies = rows.map(r => {
    const g = Object.hasOwn(G, r.group) ? G[r.group] : null, total = Object.values(r.chains).reduce((s, k) => s + k, 0);
    const delisted = register.wallets.filter(w => w.group === r.group && w.status === 'delisted').length;
    const spread = [Object.entries(r.chains).map(([c, k], i) => [i ? ', ' : '', k + ' on ', chainName(c)]), '.', delisted ? ` ${delisted} since delisted.` : null];
    // a group with no traced address has one row, which says so across the columns of the figures
    const entries = figs ? (r.entries.length ? r.entries : [null]) : [null], span = entries.length > 1 ? entries.length : null;
    const group = [
      h('th', { scope: figs ? 'rowgroup' : 'row', rowspan: span }, g ? h('a', { href: hrefFor({ type: 'group', g: r.group }) }, r.name) : F(r.name), g && g.full !== g.n ? small(g.full) : null),
      h('td', { 'data-label': 'Listed addresses', rowspan: span }, h('span', { class: 'wal-big' }, String(total)), small(spread)),
      h('td', { 'data-label': 'Cash-out services', rowspan: span, class: 'wal-svc' }, r.services.length ? r.services.join(', ') : 'None labelled yet.')];
    return h('tbody', null, entries.map((e, i) => h('tr', null, i === 0 && group, figs && entryCells(e, fig))));
  });
  const caption = figs ? 'Addresses OFAC has listed, by group, and what moved through them, by OFAC entry. Amounts are in USDT, taken as one dollar each.' : 'Addresses OFAC has listed, by group.';
  return h('div', { class: 'wal-scroll' }, h('table', { class: 'wal-t wal-g num' }, h('caption', null, caption), cols, thead, bodies));
}
// The cells of one OFAC entry: its name and reference, then its USDT figures and its median days from listing to freeze.
// A figure the file gives in a form the page cannot read is not available; only a group with nothing traced is not traced.
function entryCells(e, fig) {
  if (!e) return h('td', { colspan: 5, 'data-label': 'Chain data' }, 'Not traced. The tracker can trace none of its addresses.');
  return [
    // an entry OFAC links to the group shows OFAC's words for the link, so the filing under the group is plain
    h('th', { scope: 'row', class: 'wal-e', 'data-label': 'OFAC entry' }, line(F(e.name)), small('Entry ', F(e.ref)), e.link && small(F(e.link.relation), ' ', F(e.link.target))),
    [['Total in', 'total_in'], ['Out before listing', 'out_before_listing'], ['Frozen', 'frozen']].map(([label, k]) =>
      h('td', { class: 'n', 'data-label': label + ', USDT as dollars' }, e.withheld.includes('USDT') ? 'USDT withheld' : e.usdt ? fig.dollars(e.usdt[k]) : 'Not available')),
    h('td', { 'data-label': 'Listing to freeze, median' }, e.median_days === null ? 'No address frozen' : nw(daysWords(e.median_days)))];
}

function byAddress(group, rows, metrics, fig) {
  const figs = !!metrics;
  const heads = ['Address', '', 'OFAC listing', 'Status', 'Tether freeze', ...(figs ? ['In', 'Out before listing'] : []), 'Last checked'];
  // a phone hides the column heads, so each cell of a figure states the dollar assumption in its own label
  const LABEL = { In: 'In, USDT as dollars', 'Out before listing': 'Out before listing, USDT as dollars' };
  const thead = h('thead', null, h('tr', null, heads.map(t => t
    ? h('th', { scope: 'col', class: t === 'In' || t === 'Out before listing' ? 'n' : null }, t)
    : h('th', { scope: 'col' }, h('span', { class: 'vh' }, 'Copy, or open in an explorer')))));
  const tbody = h('tbody', null, rows.map(w => h('tr', null,
    h('th', { scope: 'row' },
      h('span', { class: 'addr', 'data-from-file': '' }, text(w.address)),
      small(F(w.id), ', ', chainName(w.chain), w.assets.length ? [', listed under ', F(w.assets.filter(isStr).join(', '))] : null)),
    // a corrected address is no address to use, so it has nothing to copy; its explorer page may still be read
    h('td', { class: 'wal-act' },
      w.status === 'corrected' ? null : h('button', { type: 'button', class: 'btn wal-copy', 'data-copy': w.id }, h('span', null, 'Copy'), h('span', { class: 'vh' }, ' address ', F(w.id))),
      out(w.explorer, 'Explorer', h('span', { class: 'vh' }, ' for address ', F(w.id)))),
    h('td', { 'data-label': 'OFAC listing' }, listing(w)),
    h('td', { 'data-label': 'Status' }, status(w)),
    w.traceable
      ? [h('td', { 'data-label': 'Tether freeze' }, freeze(w)),
        figs && h('td', { class: 'n', 'data-label': LABEL.In }, flows(w, 'total_in', fig)),
        figs && h('td', { class: 'n', 'data-label': LABEL['Out before listing'] }, flows(w, 'out_before_listing', fig)),
        h('td', { 'data-label': 'Last checked' }, when(w.checked))]
      : h('td', { colspan: figs ? 4 : 2, 'data-label': 'Chain data' }, Object.hasOwn(UNTRACED, w.reason) ? UNTRACED[w.reason] : 'Not traced.'))));
  const caption = ['The addresses OFAC has listed for ', groupName(group), ', in the order of their ids.', figs ? ' Amounts in USDT are in dollars, taken as one dollar each, and TRX is shown as TRX.' : null];
  const table = h('div', { class: 'wal-scroll' }, h('table', { class: 'wal-t wal-a num' }, h('caption', null, caption), thead, tbody));
  // the corrected rows are named apart, so the count of the fold is the count of the group's row
  const fixed = rows.filter(w => w.status === 'corrected').length, listed = rows.length - fixed;
  const said = [`Show the ${listed} listed ${listed === 1 ? 'address' : 'addresses'} of `, groupName(group), fixed ? ` and ${fixed} ${fixed === 1 ? 'address' : 'addresses'} OFAC corrected` : null];
  return rows.length > 10 ? h('details', { class: 'wal-fold' }, h('summary', null, said), table) : table;
}

function listing(w) {
  const e = w.entry, listed = day(e.listed_on);
  const said = ['Entry ', F(e.ref), e.programmes.length ? [', ', F(e.programmes.filter(isStr).join(', '))] : null, '.',
    w.link ? [' ', F(w.link.relation), ' ', F(w.link.target), '.'] : null,
    listed ? [' Listed ', nw(listed), e.exact ? '' : ' or earlier', '.'] : null];
  return [line(F(e.name)), small(said), (e.url || e.action) && h('span', { class: 'wal-lk' }, out(e.url, 'OFAC entry'), out(e.action, 'OFAC action'))];
}
function status(w) {
  const since = day(w.since);
  if (w.status === 'delisted') return line(dated('delisted', since));
  if (w.status === 'corrected') return [line(dated('corrected', since)), w.replaced_by && small('Replaced by ', F(w.replaced_by), '.')];
  return [line(F(w.status)), w.replaces && small('Corrects ', F(w.replaces), '.')];
}
// The state of the Tether freeze and its day, then F, the first freeze, beside the days counted from it. The days stand
// only with F's day: a state that is a freeze of that same day already shows it, any other state (a release, or a freeze
// made again later) names F. Without F the measures give no days to show.
function freeze(w) {
  const t = w.tether;
  if (!t) return 'not read';
  const dot = state => h('span', { class: 'wal-dot ' + state, 'aria-hidden': 'true' });
  const since = day(t.since), f = day(w.frozen_at), days = f && w.days !== null ? nw(daysWords(w.days)) : null;
  const first = same => !f ? null : same ? days && small(days) : small(dated('first frozen', f), days ? [', ', days] : null);
  if (t.state === 'frozen') return [line(dot('frozen'), dated('frozen', since)), first(f === since)];
  if (t.state === 'released') return [line(dot('released'), dated('released', since)), first(false)];
  return t.state === 'none' ? 'not frozen' : F(t.state);
}
// what a wallet moved of each counted asset: USDT in dollars, any other asset in its own units
function flows(w, key, fig) {
  if (!w.measured) return 'Not measured';
  // a withheld asset, whichever it is, shows the word and never a figure; USDT is in dollars and any other asset in its own units
  const lines = w.shown.map(a => a.withheld ? line(a.asset + ' withheld') : a.flow && line(a.asset === 'USDT' ? fig.dollars(a.flow[key]) : fig.of(a.asset, a.flow[key])));
  return lines.some(Boolean) ? lines.filter(Boolean) : 'None counted';
}

function method() {
  const defs = [
    ['L, the listing time', 'The start of the day OFAC listed the address, at midnight UTC. OFAC publishes during the US working day, so a transfer earlier on the listing day counts as after L.'],
    ['F, the freeze time', 'The first time Tether froze the address in the USDT contract on Tron.'],
    ['Days from L to F', 'Whole days. A count is negative when Tether froze the address before the listing day, which starts at L, and day 0 can fall hours before OFAC published. The tables say before or after the listing.'],
    ['Left out', "Zero-value transfers, transfers from lookalike addresses made to catch a payment, and tokens from any contract but USDT's. Only USDT and TRX on Tron are counted. The totals of an OFAC entry leave out transfers between its own wallets, so the tables never add up the totals of two entries."],
    ['Frozen', 'The USDT balance at the moment Tether froze the address, counted even when Tether later released it.'],
    ['A share', 'In the files, the counted outflow before L, or before F, over all the value of that asset that entered the address. It never exceeds 1.'],
    ['Dollars', 'One USDT is taken as one US dollar. No other asset is given in dollars.'],
    ['Withheld', "The data source does not list some transfers into an address, such as TRX sent to the address inside other parties' contract calls, so the TRX history does not reconcile with the chain and the tracker withholds the TRX figures. USDT is listed in full and stays published."]
  ];
  return [h('h3', null, 'How to read the figures'),
    h('div', { class: 'wal-method two' },
      h('dl', { class: 'how' }, defs.map(([t, d]) => [h('dt', null, t), h('dd', null, d)])),
      h('div', { class: 'read' },
        h('p', { class: 'wal-rule' }, 'OFAC says its address listings are ', out('https://ofac.treasury.gov/faqs/562', 'not likely to be exhaustive'), ', so every count and total here is a floor.'),
        h('p', { class: 'wal-rule' }, 'The tracker publishes only addresses an authority has listed, never addresses it infers.'),
        h('p', null, "Every figure is the tracker's own measure of public chain data. OFAC lists the addresses and gives no figure."),
        h('p', { class: 'q' }, 'Section 10 of the ', own('feed/guide.md', 'field guide'), ' defines every field. The files: ',
          own('feed/wallets.json', 'wallets.json'), ' for the register, ', own('feed/wallet_metrics.json', 'wallet_metrics.json'), ' for the measures and ',
          own('feed/wallet_changes.json', 'wallet_changes.json'), ' for the dated events.'),
        h('p', { class: 'wal-proof-link' }, 'The definitions behind these figures are proved in Lean, and a port of them in Rust is verified by an outside service. ',
          own('limits/#proofs', 'How the measures are proved and tested'), '.')))];
}

/* ---------- loading, and the copy button ---------- */
async function feedJSON(name) {
  const r = await fetch(asset('feed/' + name));
  if (!r.ok) throw new Error(name + ' answered ' + r.status);
  return r.json();
}
async function load(sec) {
  const manifest = await feedJSON('manifest.json'), listed = isObj(manifest) && isObj(manifest.files) ? manifest.files : {};
  if (!Object.hasOwn(listed, 'wallets.json')) return 'absent';
  // the copies of this version are the pair that never changes, so the register and the measures always come from one run
  const v = manifest.version;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}(\.\d+)?$/.test(v)) throw new Error('the manifest names no version to read the wallet files of');
  const [register, metrics] = await Promise.all([feedJSON(`versions/${v}.wallets.json`),
    Object.hasOwn(listed, 'wallet_metrics.json') ? feedJSON(`versions/${v}.wallet_metrics.json`).catch(() => null) : null]);
  if (!registerOk(register)) throw new Error('wallets.json has a shape the page cannot read');
  if (!register.wallets.length) return 'absent';
  // the whole section is built apart and put in at once, so a failure never leaves half of it in the page
  sec.replaceChildren(build(register, metricsOk(metrics) ? metrics : null));
  sec.hidden = false;
  return 'shown';
}

const timers = new WeakMap();
async function copy(btn, sec) {
  const row = btn.closest('tr'), addr = row && row.querySelector('.addr'), face = btn.firstChild, said = sec.querySelector('[role="status"]'), id = btn.dataset.copy;
  if (!addr || !face) return;
  try {
    await navigator.clipboard.writeText(addr.textContent);
    face.textContent = 'Copied';
    said.replaceChildren('Address ', F(id), ' copied.');
  } catch (e) {
    // the clipboard is closed to the page: the address is selected, to copy by hand
    const r = document.createRange(), s = getSelection();
    r.selectNodeContents(addr); s.removeAllRanges(); s.addRange(r);
    face.textContent = 'Selected';
    said.replaceChildren('Address ', F(id), ' is selected, to copy by hand.');
  }
  clearTimeout(timers.get(btn));
  timers.set(btn, setTimeout(() => { face.textContent = 'Copy'; }, 1600));
}

let started = false;
export const walletsPart = {
  render() {
    const sec = $('#wallets');
    if (!sec || started) return;
    started = true;
    sec.addEventListener('click', e => { const b = e.target.closest('button[data-copy]'); if (b) copy(b, sec); });
    load(sec).then(state => {
      sec.dataset.state = state;
      if (state === 'shown' && location.hash === '#wallets') jump(sec);
    }).catch(e => {
      sec.replaceChildren(); sec.hidden = true; sec.dataset.state = 'failed';
      console.warn('The listed wallets did not load.', e);
    });
  }
};
