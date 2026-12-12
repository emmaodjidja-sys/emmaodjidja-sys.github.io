/* The Wallets view on Signals, its pure side: amounts in base units, the median, dates, and the rows of its two tables.
   Nothing here touches the document. The files and their fields are described in section 10 of the feed guide. */
import { fmtDate, safeUrl } from './util.js';

const DIGITS = /^\d+$/;
const isDigits = s => typeof s === 'string' && DIGITS.test(s);

// An amount in base units as whole units: grouped thousands and `places` decimals, worked on the digits of the string
// so no float touches it. The digits past `places` are dropped, never rounded up, so a figure never shows more than the
// file holds. Anything but a string of digits, or a count of decimals that is no whole number, gives null.
export function units(str, decimals, places = 2) {
  if (!isDigits(str) || !Number.isInteger(decimals) || decimals < 0 || !Number.isInteger(places) || places < 0) return null;
  const padded = str.replace(/^0+/, '').padStart(decimals + 1, '0');
  const whole = padded.slice(0, padded.length - decimals), frac = padded.slice(padded.length - decimals);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return places ? grouped + '.' + (frac + '0'.repeat(places)).slice(0, places) : grouped;
}

// The middle value of the finite numbers given, the mean of the two middle ones for an even count, or null for none.
export function median(numbers) {
  const v = (numbers || []).filter(Number.isFinite).sort((a, b) => a - b), n = v.length;
  if (!n) return null;
  return n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
}

// The decimals the measures file gives for an asset, or null when it gives none.
export function decimalsOf(metrics, asset) {
  const a = ((metrics && metrics.about && metrics.about.assets) || []).find(x => x && x.asset === asset);
  return a && Number.isInteger(a.decimals) && a.decimals >= 0 ? a.decimals : null;
}

// Whole days from the listing to the freeze, in words: a negative count means Tether froze the address first.
export function daysWords(d) {
  if (!Number.isFinite(d)) return '';
  if (d === 0) return 'on the listing day';
  const n = Math.abs(d);
  return `${n} ${n === 1 ? 'day' : 'days'} ${d < 0 ? 'before' : 'after'} listing`;
}

// A time of the files, YYYY-MM-DDTHH:MM:SSZ, as a day and an hour in UTC. Anything else gives an empty string.
export function stamp(s) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):\d{2}Z$/.exec(typeof s === 'string' ? s : '');
  return m ? `${fmtDate(m[1])}, ${m[2]}:${m[3]} UTC` : '';
}
// The day of a day or a time of the files. Anything else gives an empty string.
export function day(s) {
  const m = /^\d{4}-\d{2}-\d{2}/.exec(typeof s === 'string' ? s : '');
  return m ? fmtDate(m[0]) : '';
}

// The sums of one asset's figures over a list of flows. Null when a figure given is no string of digits.
function sums(flows, asset, fields) {
  const out = Object.fromEntries(fields.map(([k]) => [k, 0n]));
  for (const f of flows) {
    if (!f || f.asset !== asset) continue;
    for (const [k, from] of fields) {
      const v = f[from];
      if (v === null || v === undefined) continue;
      if (!isDigits(v)) return null;
      out[k] += BigInt(v);
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.toString()]));
}
const str = v => typeof v === 'string' ? v : '';
// the assets a measures item withholds, in its order
const withheldOf = m => (m && Array.isArray(m.withheld) ? m.withheld : []).filter(x => x && typeof x.asset === 'string').map(x => x.asset);
const USDT_FIELDS = [['total_in', 'total_in'], ['out_before_listing', 'out_before_listing'], ['frozen', 'balance_at_freeze']];

// One row for each group that has a wallet in the register, in the order of the tracker's group list, then any group
// the tracker does not know in the order the register first names it; such a group is named by its id.
// chains counts each listing once: a corrected address is left out, since the address that replaces it is its listing.
// entries holds the figures of each OFAC entry of the group the measures file has, in its order: the USDT totals of the
// entry and the median days from listing to freeze over its wallets Tether froze. The totals of an entry leave out the
// transfers between its own wallets, and nothing more, so a sum over two entries would count twice what went from one to
// the other: the figures are never summed across entries. usdt is null when a figure is no string of digits, and when the entry withholds USDT
// (withheld names the assets it withholds). link is OFAC's relation and target for an entry OFAC links to the group, or null. entries is
// null without the measures file, and empty for a group with no measured entry. Counts of addresses are safe to sum.
// Cash-out services come from labelled lists in a later phase; until then a group has none.
export function groupRows(register, metrics, groups = []) {
  const wallets = register.wallets, known = new Map(groups.map(g => [g.id, g]));
  const ids = [...new Set(wallets.map(w => w.group))];
  const order = [...groups.map(g => g.id).filter(id => ids.includes(id)), ...ids.filter(id => !known.has(id))];
  const days = new Map(((metrics && metrics.wallets) || []).map(m => [m.id, m.days_listing_to_freeze]));
  return order.map(id => {
    const mine = wallets.filter(w => w.group === id), chains = new Map();
    for (const w of mine) if (w.status !== 'corrected') chains.set(w.chain, (chains.get(w.chain) || 0) + 1);
    const entries = metrics ? (metrics.entries || []).filter(e => e && e.group === id).map(e => {
      const withheld = withheldOf(e);
      // an entry that withholds USDT has no USDT sum, whatever its flows hold
      const linked = mine.find(w => w.listing && w.listing.entry_ref === e.entry_ref && w.group_link && w.group_link.kind === 'linked');
      return {
        ref: typeof e.entry_ref === 'string' ? e.entry_ref : '',
        name: typeof e.entry_name === 'string' ? e.entry_name : '',
        usdt: withheld.includes('USDT') ? null : sums(Array.isArray(e.flows) ? e.flows : [], 'USDT', USDT_FIELDS),
        withheld,
        link: linked ? { relation: str(linked.group_link.relation), target: str(linked.group_link.target_name) } : null,
        median_days: median((Array.isArray(e.wallets) ? e.wallets : []).map(w => days.get(w)))
      };
    }) : null;
    return { group: id, name: known.has(id) ? known.get(id).n : id, chains: Object.fromEntries(chains), entries, services: [] };
  });
}

const rank = a => a === 'USDT' ? 0 : a === 'TRX' ? 1 : 2;

// One row for each wallet of a group, in the order of the register. Links keep only an https address. A row has flows,
// withheld (the assets whose figures the file withholds), days, frozen_at (F) and measured: true only when the measures file has the wallet.
export function walletRows(register, metrics, groupId) {
  const measured = new Map(((metrics && metrics.wallets) || []).map(m => [m.id, m]));
  return register.wallets.filter(w => w.group === groupId).map(w => {
    const m = measured.get(w.id) || null, l = w.listing || {}, link = w.group_link || {};
    // the assets the measures file withholds for this wallet: they show no figure, whatever the file holds under flows
    const withheld = withheldOf(m);
    const freeze = (w.freezes || []).find(f => f && f.token === 'USDT') || null;
    const flow = asset => {
      const f = m && (m.flows || []).find(x => x && x.asset === asset);
      return f && !withheld.includes(asset) ? { total_in: f.total_in, out_before_listing: f.out_before_listing, frozen: f.balance_at_freeze } : null;
    };
    return {
      id: w.id, address: w.address, chain: w.chain, assets: w.asset_codes || [], explorer: safeUrl(w.explorer_url),
      status: w.status, since: w.status_since, replaces: w.replaces || null, replaced_by: w.replaced_by || null,
      entry: { ref: l.entry_ref, name: l.entry_name, programmes: l.programmes || [], url: safeUrl(l.entry_url), listed_on: l.listed_on, exact: l.listed_on_exact === true, action: safeUrl(l.action_url) },
      link: link.kind === 'linked' ? { relation: link.relation, target: link.target_name } : null,
      tether: freeze ? { state: freeze.state, since: freeze.since } : null,
      days: m && Number.isFinite(m.days_listing_to_freeze) ? m.days_listing_to_freeze : null,
      frozen_at: m && typeof m.freeze_time === 'string' ? m.freeze_time : null,
      usdt: flow('USDT'), trx: flow('TRX'), withheld, measured: !!m,
      // every asset the wallet has a figure or a withholding for, USDT then TRX then the rest by name: its figures in the
      // cells of the tables, a withheld one with no figure
      shown: [...new Set([...((m && m.flows) || []).map(x => x && x.asset), ...withheld])].filter(a => typeof a === 'string')
        .sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0)).map(a => ({ asset: a, withheld: withheld.includes(a), flow: flow(a) })),
      traceable: w.traceable === true, reason: w.untraceable_reason || null, checked: w.last_checked || null
    };
  });
}
