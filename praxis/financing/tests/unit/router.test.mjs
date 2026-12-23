import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createModel } from '../../src/app/model.js';
import { parseHash, formatHash } from '../../src/app/router.js';
const X = createModel(JSON.parse(fs.readFileSync(new URL('../../data.json', import.meta.url), 'utf8')));

test('parses each kind', () => {
  assert.deepEqual(parseHash('#file/jnim:gold', X), { type: 'cell', g: 'jnim', m: 'gold' });
  assert.deepEqual(parseHash('#group/iskp', X), { type: 'group', g: 'iskp' });
  assert.deepEqual(parseHash('#method/kfr', X), { type: 'method', m: 'kfr' });
  assert.deepEqual(parseHash('#place/bamako', X), { type: 'hub', h: 'bamako' });
  assert.deepEqual(parseHash('#record/R042', X), { type: 'record', id: 'R042' });
  assert.deepEqual(parseHash('#source/mt38', X), { type: 'source', s: 'mt38' });
  assert.deepEqual(parseHash('#ledger', X), { type: 'chapter', id: 'ledger' });
});
test('unknown or malformed hashes are none', () => {
  for (const h of ['', '#', '#file/nope:gold', '#file/jnim', '#file/jnim:', '#record/R9999', '#group/', '#place/x', '#source/zz', '#nochapter', '#%E0%A4%A', '#file/jnim:gold:extra', '#file/<script>'])
    assert.deepEqual(parseHash(h, X), { type: 'none' }, h);
});
test('Object prototype names never parse', () => {
  for (const h of ['#file/jnim:toString', '#file/constructor:gold', '#group/constructor', '#method/__proto__', '#place/toString', '#record/constructor', '#source/valueOf', '#group/hasOwnProperty', '#method/valueOf', '#constructor'])
    assert.deepEqual(parseHash(h, X), { type: 'none' }, h);
});
test('format is the inverse', () => {
  for (const h of ['#file/jnim:gold', '#group/iskp', '#method/kfr', '#place/bamako', '#record/R042', '#source/mt38']) assert.equal(formatHash(parseHash(h, X)), h);
  assert.equal(formatHash({ type: 'none' }), '');
});

test('a filter address round trips and writes its keys in a fixed order', () => {
  assert.deepEqual(parseHash('#filter/g=jnim&mech=obscure', X), { type: 'filter', f: { g: 'jnim', mech: 'obscure' } });
  assert.equal(formatHash(parseHash('#filter/g=jnim&mech=obscure', X)), '#filter/g=jnim&mech=obscure');
  assert.equal(formatHash({ type: 'filter', f: { q: 'gold', src: 'fatf', gr: 'A', mech: 'move', m: 'gold', g: 'jnim' } }), '#filter/g=jnim&m=gold&mech=move&gr=A&src=fatf&q=gold');
  assert.equal(formatHash({ type: 'filter', f: { g: '', q: '' } }), '');
  assert.equal(formatHash({ type: 'filter', f: {} }), '');
  const all = '#filter/g=iswap&m=kfr&mech=raise&gr=B&src=mt38&q=lake%20chad';
  assert.equal(formatHash(parseHash(all, X)), all);
});
test('a filter address keeps only known keys and values', () => {
  assert.deepEqual(parseHash('#filter/g=%3Cscript%3E&zz=1&gr=Z&q=%20gold%20mine%20', X), { type: 'filter', f: { q: 'gold mine' } });
  assert.deepEqual(parseHash('#filter/q=a%26b%3Dc', X), { type: 'filter', f: { q: 'a&b=c' } });
  assert.equal(formatHash(parseHash('#filter/q=a%26b%3Dc', X)), '#filter/q=a%26b%3Dc');
  for (const h of ['#filter/q=%E0%A4%A', '#filter/', '#filter', '#filter/zz=1', '#filter/g=nope&gr=D', '#filter/q=%20%20'])
    assert.deepEqual(parseHash(h, X), { type: 'none' }, h);
  assert.equal(parseHash('#filter/q=' + 'a'.repeat(200), X).f.q, 'a'.repeat(80));
  for (const v of ['constructor', '__proto__', 'toString'])
    for (const k of ['g', 'm', 'mech', 'src']) assert.deepEqual(parseHash(`#filter/${k}=${v}`, X), { type: 'none' }, k + '=' + v);
  // a pair that does not decode is dropped and the rest stay
  assert.deepEqual(parseHash('#filter/q=%E0%A4%A&g=jnim', X), { type: 'filter', f: { g: 'jnim' } });
});
test('a source filter is kept only for a source a record cites, as the ledger offers no other', () => {
  for (const s of ['uguide', 'nmft', 'goldbod', 'bfban', 'av']) assert.deepEqual(parseHash(`#filter/src=${s}`, X), { type: 'none' }, s);
  assert.deepEqual(parseHash('#filter/src=uguide&g=jnim', X), { type: 'filter', f: { g: 'jnim' } });
  assert.deepEqual(parseHash('#filter/src=mt38', X), { type: 'filter', f: { src: 'mt38' } });
});
test('a filter address keeps the two method options the ledger offers beside the methods', () => {
  for (const m of ['_scale', '_spend']) {
    assert.deepEqual(parseHash(`#filter/m=${m}`, X), { type: 'filter', f: { m } }, m);
    assert.equal(formatHash(parseHash(`#filter/g=jnim&m=${m}`, X)), `#filter/g=jnim&m=${m}`, m);
  }
  assert.deepEqual(parseHash('#filter/m=_other', X), { type: 'none' });
});
test('a square address names a group and a mechanism', () => {
  assert.deepEqual(parseHash('#square/jnim:obscure', X), { type: 'square', g: 'jnim', mech: 'obscure' });
  assert.equal(formatHash(parseHash('#square/jnim:obscure', X)), '#square/jnim:obscure');
  for (const h of ['#square/jnim:nope', '#square/nope:raise', '#square/jnim', '#square/jnim:obscure:x', '#square/constructor:raise', '#square/jnim:__proto__'])
    assert.deepEqual(parseHash(h, X), { type: 'none' }, h);
});
test('the kind filter has an address, and an unknown kind is dropped', () => {
  for (const h of ['#filter/kind=case', '#filter/kind=pattern', '#filter/g=jnim&kind=case']) assert.equal(formatHash(parseHash(h, X)), h);
  assert.equal(JSON.stringify(parseHash('#filter/g=jnim&kind=toString', X)).includes('toString'), false);
});
