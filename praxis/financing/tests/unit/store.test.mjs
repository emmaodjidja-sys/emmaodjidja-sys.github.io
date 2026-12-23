import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createModel } from '../../src/app/model.js';
import { cleanRec, createStore, KEY } from '../../src/app/store.js';
const X = createModel(JSON.parse(fs.readFileSync(new URL('../../data.json', import.meta.url), 'utf8')));
const mem = (init = {}) => { const m = { ...init }; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, _m: m }; };
const good = { g: ['jnim'], m: 'gold', st: 'raise', t: 'A statement.', org: 'Org', title: 'Title', date: '2027-02', url: 'https://example.org/a', grade: 'B', y: 2027 };

test('clean keeps good input and drops bad', () => {
  const c = cleanRec(good, X); assert.equal(c.st, 'raise'); assert.equal(c.step, 'take'); assert.equal(c.url, 'https://example.org/a');
  assert.equal(cleanRec({ ...good, g: ['nope'] }, X), null);
  assert.equal(cleanRec({ ...good, t: '   ' }, X), null);
  assert.equal(cleanRec({ ...good, url: 'javascript:alert(1)' }, X).url, '');
  assert.equal(cleanRec({ ...good, st: 'take' }, X).st, 'raise');
  assert.equal(cleanRec({ ...good, t: 'x'.repeat(900) }, X).t.length, 600);
  assert.equal(cleanRec(null, X), null); assert.equal(cleanRec('str', X), null);
});
test('add, list, remove, and survive a reload', () => {
  const s = mem(), a = createStore(s, X);
  const r = a.add(cleanRec(good, X)); assert.equal(r.where, 'browser'); assert.match(r.rec.id, /^Y-/);
  assert.equal(createStore(s, X).list().length, 1);
  a.remove(r.rec.id); assert.equal(createStore(s, X).list().length, 0);
});
test('storage that throws falls back to memory', () => {
  const s = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); }, removeItem() {} };
  const a = createStore(s, X); assert.deepEqual(a.list(), []);
  assert.equal(a.add(cleanRec(good, X)).where, 'memory'); assert.equal(a.list().length, 1);
  assert.equal(createStore(null, X).add(cleanRec(good, X)).where, 'memory');
});
test('corrupt stored JSON is ignored', () => {
  for (const junk of ['{', '"str"', '{"a":1}', '[1,2,null,"x"]']) assert.deepEqual(createStore(mem({ [KEY]: junk }), X).list(), []);
});
test('import cleans, caps and reports', () => {
  const a = createStore(mem(), X);
  assert.deepEqual(a.importJSON('not json'), { added: 0, rejected: 0, reason: 'not-json' });
  assert.deepEqual(a.importJSON('{"a":1}'), { added: 0, rejected: 0, reason: 'not-a-list' });
  const evil = { ...good, t: '<img src=x onerror=alert(1)>', org: '<b>o</b>', url: 'javascript:1' };
  const r = a.importJSON(JSON.stringify([good, evil, { junk: 1 }, 5]));
  assert.equal(r.added, 2); assert.equal(r.rejected, 2);
  assert.equal(a.list().find(x => x.t.startsWith('<img')).src.url, '');
  const many = JSON.stringify(Array.from({ length: 10000 }, () => good));
  const b = createStore(mem(), X).importJSON(many); assert.equal(b.added, 500); assert.equal(b.reason, 'capped');
});
const PROTO = ['constructor', 'toString', 'valueOf', '__proto__', 'hasOwnProperty'];
test('Object prototype names are never accepted as ids or vocabulary', () => {
  for (const k of PROTO) {
    assert.equal(cleanRec({ ...good, g: [k] }, X), null, 'g ' + k);
    assert.equal(cleanRec({ ...good, m: k }, X), null, 'm ' + k);
    assert.equal(cleanRec({ ...good, st: k }, X).st, 'raise', 'st ' + k);
    assert.equal(cleanRec({ ...good, step: k }, X).step, 'take', 'step ' + k);
    const c = cleanRec({ ...good, st: 'store', also: k, stg: { jnim: k } }, X);
    assert.equal(c.st, 'store'); assert.equal(Object.hasOwn(c, 'also'), false); assert.equal(Object.hasOwn(c, 'stg'), false); assert.equal(Object.hasOwn(c, 'step'), false);
  }
  assert.deepEqual(cleanRec({ ...good, g: ['constructor', 'jnim'] }, X).g, ['jnim']);
});
test('import rejects or cleans rows that use prototype names', () => {
  const a = createStore(mem(), X);
  const rows = PROTO.flatMap(k => [{ ...good, g: [k] }, { ...good, m: k }, { ...good, st: k, step: k }]);
  assert.deepEqual(a.importJSON(JSON.stringify(rows)), { added: PROTO.length, rejected: PROTO.length * 2, where: 'browser' });
  assert.ok(a.list().every(r => r.st === 'raise' && r.step === 'take' && r.g[0] === 'jnim' && r.m === 'gold'));
});
test('junk rows saved by an older build are dropped on load', () => {
  const junk = [{ ...good, _id: 'AAAA', st: 'valueOf' }, { ...good, _id: 'BBBB', g: ['constructor'] }, { ...good, _id: 'CCCC', m: 'toString' }, { ...good, _id: 'DDDD' }];
  const l = createStore(mem({ [KEY]: JSON.stringify(junk) }), X).list();
  assert.deepEqual(l.map(r => [r.id, r.st]), [['Y-AAAA', 'raise'], ['Y-DDDD', 'raise']]);
});
test('dates must be strings', () => {
  assert.equal(cleanRec({ ...good, date: ['2027'] }, X).date, '');
  assert.equal(cleanRec({ ...good, date: 2027 }, X).date, '');
});
test('an import into a browser that blocks storage says so', () => {
  const s = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); }, removeItem() {} };
  assert.equal(createStore(s, X).importJSON(JSON.stringify([good])).where, 'memory');
});
test('export round trips', () => {
  const a = createStore(mem(), X); a.add(cleanRec(good, X));
  const b = createStore(mem(), X); assert.equal(b.importJSON(a.exportJSON()).added, 1); assert.equal(b.list()[0].t, 'A statement.');
});
test('a single case is kept through cleaning, storing and a reload, and anything but true is dropped', () => {
  assert.equal(cleanRec({ ...good, case: true }, X).case, true);
  for (const v of [false, 'yes', 1, undefined]) assert.equal('case' in cleanRec({ ...good, case: v }, X), false, String(v));
  const s = mem(); createStore(s, X).add(cleanRec({ ...good, case: true }, X));
  assert.equal(createStore(s, X).list()[0].case, true);
});
