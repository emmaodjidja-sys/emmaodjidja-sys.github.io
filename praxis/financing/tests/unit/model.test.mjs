import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createModel, inMech } from '../../src/app/model.js';
import { COLUMNS } from '../../src/app/strings.js';
import { RECORDS, SOURCES, CITED } from '../counts.mjs';
const D = JSON.parse(fs.readFileSync(new URL('../../data.json', import.meta.url), 'utf8'));
const X = createModel(D);

test('cell info matches the handoff rules', () => {
  const c = X.cellInfo('jnim', 'herd');
  assert.equal(c.w, 3); assert.equal(c.reach, 3); assert.equal(c.mode, 'solid'); assert.equal(c.recs.length, D.records.filter(r => r.m === 'herd' && r.g.includes('jnim')).length);
  assert.equal(X.cellInfo('ji', 'ch_bank').mode, 'ring');
  assert.equal(X.cellInfo('etim', 'toll'), null);
});
// one cell's ink from the records given: source a is official, source c is press
const src = { a: { org: 'O', title: 'T', date: '2025', grade: 'A', url: '' }, c: { org: 'P', title: 'T', date: '2025', grade: 'C', url: '' } };
const rec = (id, y, s, flag) => ({ id, g: ['g'], m: 'gift', st: 'raise', t: id, y, s, ...(flag ? { flag } : {}) });
const mode = recs => createModel({ groups: [{ id: 'g', n: 'G' }], methods: [{ id: 'gift', n: 'Donations', kind: 'source' }], sources: src,
  records: recs, cells: { 'g:gift': { w: 1 } }, movements: [] }).cellInfo('g', 'gift').mode;
test('ink is solid only when one official or research record is unflagged and from 2024 or later', () => {
  // the recent official record is a single account and the unflagged one is from 2009: screened
  assert.equal(mode([rec('R1', 2025, 'a', 'single'), rec('R2', 2009, 'a')]), 'screen');
  assert.equal(X.mechSquare([rec('R1', 2025, 'mt38', 'single'), rec('R2', 2009, 'mt38')]).mode, 'screen');
  assert.equal(mode([rec('R1', 2025, 'a', 'contested'), rec('R2', 2023, 'a')]), 'screen');
  assert.equal(mode([rec('R1', 2025, 'c'), rec('R2', 2009, 'a')]), 'screen');
  assert.equal(mode([rec('R1', 2024, 'a'), rec('R2', 2009, 'c')]), 'solid');
  assert.equal(mode([rec('R1', 2023, 'a')]), 'ring');
  // the live case: ETIM's donations hold a 2025 single account and a 2009 listing
  assert.equal(X.cellInfo('etim', 'gift').mode, 'screen');
});
// the live stage draws the screened ink as sparse columns and the ring as hollow ones; its note says when, as modeOf decides
test('the columns note names the three inks as modeOf decides them', () => {
  assert.match(COLUMNS, /Sparse columns stand on recent evidence that is all press, single accounts or contested; hollow ones have nothing newer than \d{4}\./);
  const yr = +/nothing newer than (\d{4})/.exec(COLUMNS)[1], recent = yr + 1;
  // full: one recent official or research record, unflagged, whatever else the cell holds
  assert.equal(mode([rec('R1', recent, 'a')]), 'solid');
  assert.equal(mode([rec('R1', recent, 'c'), rec('R2', recent, 'a', 'single'), rec('R3', recent, 'a')]), 'solid');
  // sparse: every recent record is press, a single account or contested, and an older official record leaves it so
  for (const r of [rec('R1', recent, 'c'), rec('R1', recent, 'a', 'single'), rec('R1', recent, 'a', 'contested')]) assert.equal(mode([r, rec('R2', yr, 'a')]), 'screen');
  assert.equal(mode([rec('R1', recent, 'c'), rec('R2', recent, 'a', 'single'), rec('R3', recent, 'a', 'contested')]), 'screen');
  // hollow: nothing newer than the year the note names, whatever the grade
  assert.equal(mode([rec('R1', yr, 'a')]), 'ring');
  assert.equal(mode([rec('R1', yr, 'c'), rec('R2', 2009, 'a', 'single')]), 'ring');
  // and the stage draws them so: a screened column skips alternate dots, a ring keeps every third band and its top
  const stage = fs.readFileSync(new URL('../../src/stage/stage.js', import.meta.url), 'utf8');
  assert.match(stage, /if \(ci\.mode === 'screen' && \(i \+ j\) % 2\) continue;/);
  assert.match(stage, /if \(ci\.mode === 'ring' && i % 3 && i !== nr\) continue;/);
});
test('mechanism grid counts main and second mechanisms once each', () => {
  const g = X.mechGrid();
  assert.ok(g.jnim.raise.length >= 20);
  assert.ok(g.shabaab.obscure.some(r => r.id === 'R073'));
  assert.ok(g.shabaab.move.some(r => r.id === 'R073'));
  assert.ok(g.aqap.raise.some(r => r.id === 'R005'));
  assert.ok(g.jnim.use.some(r => r.id === 'R005'));
  for (const gid of Object.keys(g)) for (const k of Object.keys(g[gid])) assert.equal(new Set(g[gid][k].map(r => r.id)).size, g[gid][k].length);
});
test('a record with a junk mechanism is ignored by the grid and the lookups', () => {
  const Y = createModel(D);
  const src = { org: 'O', title: 'T', date: '', grade: 'B', url: '' };
  Y.setYours([
    { id: 'Y-J1', yours: true, g: ['jnim'], m: 'gold', st: 'constructor', also: 'toString', t: 'x', y: 2027, src },
    { id: 'Y-J2', yours: true, g: ['jnim', 'constructor'], m: 'gold', st: 'use', stg: { jnim: '__proto__' }, t: 'y', y: 2027, src }
  ]);
  const g = Y.mechGrid();
  assert.equal(Object.hasOwn(g, 'constructor'), false);
  for (const k of Object.keys(g.jnim)) assert.ok(g.jnim[k].every(r => r.id !== 'Y-J1' && r.id !== 'Y-J2'), k);
  assert.equal(Y.cellInfo('jnim', 'toString'), null);
  assert.equal(Y.cellInfo('constructor', 'gold'), null);
  assert.equal(Y.methodName('toString'), 'toString');
  assert.equal(Y.ledgerRows({ mech: 'store' }).some(r => r.id.startsWith('Y-J')), false);
  assert.doesNotThrow(() => Y.mechCounts());
});
test('one predicate decides mechanism membership for counts and the ledger filter', () => {
  assert.ok(inMech({ st: 'use', stg: { aqap: 'raise' } }, 'raise'));
  assert.ok(inMech({ st: 'obscure', also: 'move' }, 'move'));
  assert.equal(inMech({ st: 'use' }, 'raise'), false);
  for (const k of ['raise', 'move']) assert.equal(X.mechCounts()[k], X.ledgerRows({ mech: k }).length, k);
});
test('every square of the grid holds the ledger rows for its group and mechanism', () => {
  const Y = createModel(D);
  const src = { org: 'O', title: 'T', date: '', grade: 'B', url: '' };
  // added records: one with a second mechanism, one filed apart for each of its two groups
  Y.setYours([
    { id: 'Y-A1', yours: true, g: ['jnim'], m: 'gold', st: 'raise', step: 'take', also: 'store', t: 'x', y: 2027, src },
    { id: 'Y-A2', yours: true, g: ['jnim', 'aqap'], m: 'net', st: 'use', stg: { aqap: 'raise' }, t: 'y', y: 2027, src }
  ]);
  const cols = ['raise', 'use', 'move', 'store', 'manage', 'obscure', 'response'];
  for (const model of [X, Y]) {
    const grid = model.mechGrid();
    assert.equal(Object.keys(grid).length, 17);
    let filled = 0;
    for (const g of D.groups) {
      assert.deepEqual(Object.keys(grid[g.id]).sort(), cols.slice().sort(), g.id);
      for (const k of cols) {
        assert.deepEqual(model.ledgerRows({ g: g.id, mech: k }).map(r => r.id), grid[g.id][k].map(r => r.id), `${g.id}:${k}`);
        if (grid[g.id][k].length) filled++;
      }
    }
    assert.ok(filled > 40, String(filled));
  }
  // money passed between affiliates is a use for the sender and a raise for the receiver, in the ledger as in the grid
  for (const [id, sender, receiver] of [['R005', 'jnim', 'aqap'], ['R075', 'shabaab', 'aqap'], ['R082', 'issom', 'ism'], ['R083', 'issom', 'adf']]) {
    assert.equal(X.ledgerRows({ g: sender, mech: 'raise' }).some(r => r.id === id), false, id);
    assert.ok(X.ledgerRows({ g: sender, mech: 'use' }).some(r => r.id === id), id);
    assert.ok(X.ledgerRows({ g: receiver, mech: 'raise' }).some(r => r.id === id), id);
    assert.equal(X.ledgerRows({ g: receiver, mech: 'use' }).some(r => r.id === id), false, id);
  }
  // with no group named, the same records still count under both mechanisms
  assert.ok(X.ledgerRows({ mech: 'raise' }).some(r => r.id === 'R005') && X.ledgerRows({ mech: 'use' }).some(r => r.id === 'R005'));
  assert.ok(Y.ledgerRows({ g: 'jnim', mech: 'store' }).some(r => r.id === 'Y-A1'));
  assert.equal(Y.ledgerRows({ g: 'jnim', mech: 'raise' }).some(r => r.id === 'Y-A2'), false);
  assert.ok(Y.ledgerRows({ g: 'aqap', mech: 'raise' }).some(r => r.id === 'Y-A2'));
});
test('square sizes step at 1, 2, 4 and 8', () => {
  const mk = n => Array.from({ length: n }, () => ({ y: 2025, s: 'mt38' }));
  assert.deepEqual([0, 1, 2, 3, 4, 7, 8, 20].map(n => X.mechSquare(mk(n)).w), [0, 1, 2, 2, 3, 3, 4, 4]);
});
test('counts add up', () => {
  const c = X.mechCounts(); assert.equal(c.total, RECORDS); assert.ok(c.raise > c.move && c.move > c.thin && c.thin > 0);
});
test('sources register lists every source and splits off the 4 behind movements only; what is left stands behind the withdrawn records', () => {
  const s = X.sourcesRegister(); assert.equal(s.length, SOURCES);
  assert.equal(s.filter(x => x.records > 0).length, CITED);
  assert.equal(s.filter(x => x.records === 0 && x.movements > 0).length, 4);
  const gone = new Set(X.D.withdrawn.flatMap(r => [r.s, ...(r.s2 || [])]));
  assert.deepEqual(s.filter(x => x.records === 0 && x.movements === 0).map(x => x.id).sort(), [...gone].filter(id => !s.find(x => x.id === id).records).sort());
  assert.equal(s.some(x => x.id === 'av'), false);
});
test('ledger filters', () => {
  assert.equal(X.ledgerRows({ q: '', g: '', m: '', gr: '', mech: '', src: '' }).length, RECORDS);
  assert.ok(X.ledgerRows({ q: 'ruby', g: '', m: '', gr: '', mech: '', src: '' }).length >= 1);
  assert.ok(X.ledgerRows({ q: '', g: 'iskp', m: '', gr: 'A', mech: '', src: '' }).every(r => r.g.includes('iskp')));
  assert.ok(X.ledgerRows({ q: '', g: '', m: '', gr: '', mech: 'store', src: '' }).some(r => r.id === 'R128'));
  assert.ok(X.ledgerRows({ q: '', g: '', m: '', gr: '', mech: '', src: 'mt38' }).every(r => r.s === 'mt38'));
});
test('the kind filter splits the ledger into single cases and the rest', () => {
  const none = { q: '', g: '', m: '', gr: '', mech: '', kind: '', src: '' };
  const one = X.ledgerRows({ ...none, kind: 'case' }), rest = X.ledgerRows({ ...none, kind: 'pattern' });
  assert.ok(one.length > 0 && one.every(r => r.case === true));
  assert.ok(rest.length > 0 && rest.every(r => r.case !== true));
  assert.equal(one.length + rest.length, X.ledgerRows(none).length);
  // a filter from before the kind existed has no such key and filters nothing
  const { kind, ...older } = none; assert.equal(X.ledgerRows(older).length, RECORDS);
});
