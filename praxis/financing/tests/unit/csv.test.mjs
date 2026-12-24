import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createModel } from '../../src/app/model.js';
import { toCSV } from '../../src/app/csv.js';
import { RECORDS } from '../counts.mjs';
const X = createModel(JSON.parse(fs.readFileSync(new URL('../../data.json', import.meta.url), 'utf8')));

test('header, row count and quoting', () => {
  const rows = X.ledgerRows({ q: '', g: '', m: '', gr: '', mech: '', src: '' });
  const lines = toCSV(rows, X).split('\r\n');
  assert.equal(lines.length, RECORDS + 1);
  assert.equal(lines[0], '"No","Groups","Method","Mechanism","Step","Also","Statement","Figure","Covers","Source","Title","Published","Grade","URL","Flag","Origin","Case","Outcome sources"');
  assert.ok(lines[1].startsWith('"R001","JNIM","Kidnapping for ransom","Raise","Take"'));
  assert.ok(toCSV([{ id: 'Y-1', g: ['jnim'], m: 'gold', st: 'raise', step: 'take', t: 'He said "pay"', yours: true, src: { org: 'O', title: 'T', date: '', grade: 'C', url: '' } }], X).includes('"He said ""pay"""'));
});
test('an edition cell a spreadsheet would read as a formula is neutralised too', () => {
  const r16 = X.ledgerRows({ q: '', g: '', m: '', gr: '', mech: '', src: 'gcerf' }).find(r => r.fig === '+1/3');
  const out = toCSV([r16], X);
  assert.ok(out.includes('"\'+1/3"')); assert.equal(out.includes(',"+1/3"'), false);
});
test('in your own rows a cell that starts with =, +, - or @ is neutralised for spreadsheets', () => {
  const out = toCSV([{ id: 'Y-2', g: ['jnim'], m: 'gold', st: 'raise', step: 'take', t: '=HYPERLINK("x")', yours: true, src: { org: '+O', title: '@T', date: '', grade: 'C', url: '' } }], X);
  assert.ok(out.includes('"\'=HYPERLINK(""x"")"')); assert.ok(out.includes('"\'+O"')); assert.ok(out.includes('"\'@T"'));
});
test('in your own rows a cell that starts with a tab or a carriage return is neutralised too', () => {
  const out = toCSV([{ id: 'Y-3', g: ['jnim'], m: 'gold', st: 'raise', step: 'take', t: '\t=1+1', yours: true, src: { org: '\r=2', title: 'T', date: '', grade: 'C', url: '' } }], X);
  assert.ok(out.includes('"\'\t=1+1"')); assert.ok(out.includes('"\'\r=2"'));
});
test('the case column says yes for a single case and stays empty for the rest', () => {
  const all = X.ledgerRows({ q: '', g: '', m: '', gr: '', mech: '', src: '' }), a = all.find(r => r.case === true && !r.s2), b = all.find(r => r.case !== true && !r.s2);
  const lines = toCSV([a, b], X).trim().split('\r\n');
  assert.ok(lines[1].endsWith(',"yes",""')); assert.ok(lines[2].endsWith(',"",""'));
});
test('the last column names each source for what happened next in a case', () => {
  const r = X.ledgerRows({ src: 'rbrot8698' }); assert.deepEqual(r.map(x => x.id), ['R1222']);
  const line = toCSV(r, X).split('\r\n')[1];
  assert.ok(line.endsWith(',"Rotterdam District Court (Rechtbank Rotterdam), 2025-07-02, https://uitspraken.rechtspraak.nl/details?id=ECLI:NL:RBROT:2025:8698; Rotterdam District Court (Rechtbank Rotterdam), 2025-07-02, https://uitspraken.rechtspraak.nl/details?id=ECLI:NL:RBROT:2025:8699"'));
});
