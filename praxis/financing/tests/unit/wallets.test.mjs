// The pure side of the Wallets view on Signals: amounts in base units, the median, and the rows of the two tables.
// Every wallet file read here is a fictitious fixture: entry 999999, wallets W901 onward, group "test". The tracker's
// own group list comes from data.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { units, median, groupRows, walletRows, decimalsOf, daysWords, stamp, day } from '../../src/app/wallet-format.js';

const fixture = f => JSON.parse(fs.readFileSync(new URL('../fixtures/wallets/' + f, import.meta.url), 'utf8'));
const register = () => fixture('wallets.fictitious.json');
const measures = () => fixture('wallet_metrics.fictitious.json');
const GROUPS = JSON.parse(fs.readFileSync(new URL('../../data.json', import.meta.url), 'utf8')).groups;

test('units groups thousands and keeps exact digits', () => {
  // past what a JSON number holds exactly: the string keeps every digit
  assert.equal(units('123456789012345678901', 6, 2), '123,456,789,012,345.67');
  assert.equal(units('2000000000', 6, 2), '2,000.00');
  assert.equal(units('7800000000', 6), '7,800.00');
  assert.equal(units('90000000', 6, 2), '90.00');
  assert.equal(units('5', 6, 2), '0.00');
  assert.equal(units('0', 6, 2), '0.00');
  assert.equal(units('000123', 2, 2), '1.23');
  assert.equal(units('1999999', 6, 0), '1');
  assert.equal(units('999', 0, 2), '999.00');
  assert.equal(units('1234', 2, 4), '12.3400');
  // the digits past the places are dropped, never rounded up
  assert.equal(units('1999999', 6, 2), '1.99');
  // anything but a string of digits has no figure
  for (const bad of ['', '-5', '1.5', '1e9', ' 12', 12, null, undefined]) assert.equal(units(bad, 6, 2), null, String(bad));
  assert.equal(units('12', -1, 2), null);
  assert.equal(units('12', 1.5, 2), null);
});

test('median of an even list', () => {
  assert.equal(median([3, -3, 9, 1]), 2);
  assert.equal(median([-3, 1]), -1);
  assert.equal(median([-3, 2]), -0.5);
  assert.equal(median([5]), 5);
  assert.equal(median([4, 1, 7]), 4);
  // a wallet Tether never froze has no days, and is left out
  assert.equal(median([null, 6, undefined, NaN, 2]), 4);
  assert.equal(median([]), null);
  assert.equal(median([null]), null);
});

test('group rows count addresses by chain', () => {
  const rows = groupRows(register(), measures(), GROUPS);
  assert.equal(rows.length, 1);
  // a corrected address and the one that replaces it are one listing; a delisted address was listed and still counts.
  // The figures stand under each OFAC entry of the group, in the order of the measures file.
  assert.deepEqual(rows[0], {
    group: 'test', name: 'test', chains: { tron: 5, monero: 1 },
    entries: [
      { ref: '999999', name: 'FICTITIOUS ENTRY FOR TESTS', usdt: { total_in: '7800000000', out_before_listing: '2300000000', frozen: '2500000000' }, withheld: ['TRX'], link: null, median_days: -1 },
      // this entry moved no USDT, and Tether never froze its wallet; OFAC links it to the entry before it
      { ref: '999998', name: 'FICTITIOUS LINKED ENTRY FOR TESTS', usdt: { total_in: '0', out_before_listing: '0', frozen: '0' }, withheld: [], link: { relation: 'Providing support to', target: 'FICTITIOUS ENTRY FOR TESTS' }, median_days: null }
    ],
    services: []
  });
});

// The engine leaves out only the transfers within one entry, so a sum over two entries of a group would count twice any
// money that went from a wallet of one to a wallet of the other.
test('a group of two OFAC entries has a row for each, and nothing is summed across them', () => {
  const m = measures();
  m.entries[1].flows.unshift({ ...m.entries[0].flows[0], total_in: '1000000', out_before_listing: '1000000', balance_at_freeze: null });
  const [row] = groupRows(register(), m, GROUPS);
  assert.deepEqual(row.entries.map(e => [e.ref, e.usdt]), [
    ['999999', { total_in: '7800000000', out_before_listing: '2300000000', frozen: '2500000000' }],
    ['999998', { total_in: '1000000', out_before_listing: '1000000', frozen: '0' }]]);
  assert.equal(JSON.stringify(row).includes('7801000000'), false);
  assert.equal(JSON.stringify(row).includes('2301000000'), false);
  assert.equal('usdt' in row || 'median_days' in row, false);
});

test('a group the tracker knows takes its name from the tracker, in the order of its list', () => {
  const r = register(), m = measures();
  for (const w of r.wallets) w.group = w.id === 'W906' ? 'jnim' : 'iskp';
  for (const e of m.entries) e.group = e.entry_ref === '999998' ? 'jnim' : 'iskp';
  const rows = groupRows(r, m, GROUPS);
  assert.deepEqual(rows.map(x => [x.group, x.name, x.chains, x.entries.map(e => e.ref)]), [['jnim', 'JNIM', { tron: 1 }, ['999998']], ['iskp', 'ISIL-K', { tron: 4, monero: 1 }, ['999999']]]);
  assert.deepEqual(rows[0].entries[0].usdt, { total_in: '0', out_before_listing: '0', frozen: '0' });
  assert.deepEqual([rows[0].entries[0].median_days, rows[1].entries[0].median_days], [null, -1]);
});

test('a missing metrics file gives rows with no figures', () => {
  const rows = groupRows(register(), null, GROUPS);
  assert.deepEqual(rows, [{ group: 'test', name: 'test', chains: { tron: 5, monero: 1 }, entries: null, services: [] }]);
  // a group with no traceable wallet has no measured entry
  const r = register();
  r.wallets.push({ ...r.wallets[1], id: 'W950', group: 'other', status: 'listed', replaced_by: null });
  assert.deepEqual(groupRows(r, measures(), GROUPS).find(x => x.group === 'other').entries, []);
});

test('a USDT amount that is not a string of digits leaves its entry with no figures', () => {
  const m = measures();
  m.entries[0].flows[0].total_in = '78e8';
  const [row] = groupRows(register(), m, GROUPS);
  assert.deepEqual(row.entries.map(e => [e.ref, e.usdt === null, e.median_days]), [['999999', true, -1], ['999998', false, null]]);
});

test('wallet rows keep the order of the register and read the listing, the freeze and the flows', () => {
  const rows = walletRows(register(), measures(), 'test');
  assert.deepEqual(rows.map(w => w.id), ['W901', 'W902', 'W903', 'W904', 'W905', 'W906', 'W907']);
  const [w1, w2, , w4, , w6, w7] = rows;
  assert.equal(w1.address, 'TEST0ADDRESS0000000000000000000001');
  assert.equal(w1.chain, 'tron');
  assert.deepEqual(w1.tether, { state: 'frozen', since: '2026-06-28T12:00:00Z' });
  assert.equal(w1.days, -3);
  assert.deepEqual(w1.usdt, { total_in: '5000000000', out_before_listing: '3000000000', frozen: '2000000000' });
  assert.deepEqual(w1.trx, { total_in: '90000000', out_before_listing: '80000000', frozen: null });
  assert.deepEqual(w1.entry, { ref: '999999', name: 'FICTITIOUS ENTRY FOR TESTS', programmes: ['SDGT'], url: 'https://example.invalid/entry/999999', listed_on: '2026-07-01', exact: true, action: 'https://example.invalid/action/20260701' });
  assert.equal(w1.link, null);
  assert.equal(w1.explorer, '');
  assert.equal(w1.measured, true);
  assert.equal(w1.checked, '2026-12-10T02:17:00Z');
  assert.deepEqual([w2.status, w2.since, w2.replaced_by, w2.traceable, w2.reason, w2.tether, w2.measured], ['corrected', '2026-09-09', 'W907', false, 'privacy_coin', null, false]);
  assert.deepEqual(w4.tether, { state: 'released', since: '2026-08-01T00:00:00Z' });
  // F comes from the measures: for a released address the register holds only the release
  assert.deepEqual([w4.days, w4.frozen_at, w1.frozen_at, rows[2].frozen_at], [1, '2026-07-02T08:00:00Z', '2026-06-28T12:00:00Z', null]);
  assert.deepEqual([w6.status, w6.entry.exact, w6.entry.action, w6.trx.total_in, w6.usdt], ['delisted', false, '', '50000000', null]);
  assert.deepEqual(w6.link, { relation: 'Providing support to', target: 'FICTITIOUS ENTRY FOR TESTS' });
  assert.equal(w7.replaces, 'W902');
  assert.deepEqual(walletRows(register(), measures(), 'nobody'), []);
});

test('a wallet whose TRX is withheld has no TRX figure, and keeps its USDT figures', () => {
  const rows = walletRows(register(), measures(), 'test');
  const w5 = rows.find(w => w.id === 'W905'), w1 = rows.find(w => w.id === 'W901');
  assert.deepEqual(w5.withheld, ['TRX']);
  assert.equal(w5.trx, null);
  assert.deepEqual(w5.usdt, { total_in: '2000000000', out_before_listing: '0', frozen: null });
  assert.deepEqual(w1.withheld, []);
  // a withheld asset shows no figure even when a file gives one
  const m = measures();
  m.wallets.find(w => w.id === 'W905').flows.push({ ...m.wallets.find(w => w.id === 'W901').flows.find(f => f.asset === 'TRX') });
  assert.equal(walletRows(register(), m, 'test').find(w => w.id === 'W905').trx, null);
  // without the measures nothing is withheld, since nothing is measured
  assert.deepEqual(walletRows(register(), null, 'test').map(w => w.withheld), rows.map(() => []));
});

test('wallet rows keep only links that start with https', () => {
  const r = register();
  Object.assign(r.wallets[0], { explorer_url: 'https://example.invalid/address/TEST0' });
  Object.assign(r.wallets[2], { explorer_url: 'javascript:alert(1)' });
  Object.assign(r.wallets[2].listing, { entry_url: 'http://example.invalid/entry', action_url: 'data:text/html,x' });
  const rows = walletRows(r, null, 'test');
  assert.equal(rows[0].explorer, 'https://example.invalid/address/TEST0');
  assert.deepEqual([rows[2].explorer, rows[2].entry.url, rows[2].entry.action], ['', '', '']);
  // without the measures a row has no flows and no days
  assert.deepEqual([rows[0].usdt, rows[0].trx, rows[0].days, rows[0].measured], [null, null, null, false]);
});

test('decimals come from the assets of the measures file', () => {
  assert.equal(decimalsOf(measures(), 'USDT'), 6);
  assert.equal(decimalsOf(measures(), 'TRX'), 6);
  const m = measures(); m.about.assets[0].decimals = 18;
  assert.equal(decimalsOf(m, 'USDT'), 18);
  assert.equal(decimalsOf(m, 'USDC'), null);
  assert.equal(decimalsOf(null, 'USDT'), null);
  m.about.assets[0].decimals = '6';
  assert.equal(decimalsOf(m, 'USDT'), null);
});

test('days from listing to freeze read as words before or after the listing', () => {
  assert.equal(daysWords(-3), '3 days before listing');
  assert.equal(daysWords(-1), '1 day before listing');
  assert.equal(daysWords(1), '1 day after listing');
  assert.equal(daysWords(-0.5), '0.5 days before listing');
  assert.equal(daysWords(0), 'on the listing day');
  assert.equal(daysWords(null), '');
});

test('times and days are written out in UTC', () => {
  assert.equal(stamp('2026-12-10T02:17:00Z'), '10 Dec 2026, 02:17 UTC');
  assert.equal(stamp('2026-12-10'), '');
  assert.equal(stamp('<b>x</b>'), '');
  assert.equal(day('2026-07-01'), '1 Jul 2026');
  assert.equal(day('2026-06-28T12:00:00Z'), '28 Jun 2026');
  assert.equal(day('soon'), '');
  assert.equal(day(null), '');
});

test('an entry that withholds USDT has no USDT sum, and a wallet lists its assets USDT, TRX, then the rest', () => {
  const m = measures(), usdt = { asset: 'USDT', reason: 'inflow_not_listed' };
  m.entries[0].withheld = [usdt];
  const [row] = groupRows(register(), m, GROUPS);
  assert.equal(row.entries[0].usdt, null);
  assert.deepEqual(row.entries[0].withheld, ['USDT']);
  assert.notEqual(row.entries[1].usdt, null);
  const w = measures().wallets.find(x => x.id === 'W901');
  w.withheld = [{ asset: 'ZZZ', reason: 'inflow_not_listed' }, usdt];
  m.wallets = [w];
  const [w1] = walletRows(register(), m, 'test');
  assert.deepEqual(w1.shown.map(a => [a.asset, a.withheld, a.flow === null]), [['USDT', true, true], ['TRX', false, false], ['ZZZ', true, true]]);
  assert.equal(w1.usdt, null);
});
