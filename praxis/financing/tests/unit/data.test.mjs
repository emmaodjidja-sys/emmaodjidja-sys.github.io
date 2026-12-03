import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from '../../scripts/build-data.mjs';

const fx = JSON.parse(fs.readFileSync(new URL('../fixtures/statements.json', import.meta.url), 'utf8'));
const D = build({ write: false });
const SIX = ['raise', 'use', 'move', 'store', 'manage', 'obscure'];

test('counts are preserved', () => {
  assert.equal(D.records.length, 155);
  assert.equal(Object.keys(D.sources).length, 34);
  assert.equal(Object.keys(D.cells).length, 88);
  assert.equal(D.hubs.length, 32);
  assert.equal(D.flows.length, 28);
  assert.equal(D.movements.length, 17);
  assert.equal(D.gaps.length, 8);
  assert.equal(new Set(D.records.map(r => r.s)).size, 29);
});

test('every statement, group, method, source and year is unchanged', () => {
  D.records.forEach((r, i) => {
    const f = fx[i];
    assert.equal(r.id, f.id);
    assert.equal(r.t, f.t, r.id + ' text changed');
    assert.deepEqual(r.g, f.g); assert.equal(r.m, f.m); assert.equal(r.s, f.s); assert.equal(r.y, f.y);
  });
});

test('mechanism vocabulary and step rules', () => {
  for (const r of D.records) {
    assert.ok([...SIX, 'response'].includes(r.st), r.id + ' st ' + r.st);
    assert.equal(r.st === 'raise', r.step === 'take' || r.step === 'convert', r.id + ' step');
    if (r.also) { assert.ok(SIX.includes(r.also), r.id); assert.notEqual(r.also, r.st, r.id); }
    for (const v of Object.values(r.stg || {})) assert.ok(SIX.includes(v), r.id + ' stg');
  }
});

test('mechanical rules hold wherever no judgment applied', () => {
  const MAP = { take: 'raise', convert: 'raise', move: 'move', spend: 'use', response: 'response' };
  const judged = new Set(['R073', 'R085', 'R128', 'R138', 'R141']);
  D.records.forEach((r, i) => {
    if (judged.has(r.id)) return;
    assert.equal(r.st, MAP[fx[i].oldSt], r.id);
    if (r.st === 'raise') assert.equal(r.step, fx[i].oldSt, r.id);
  });
});

test('judged records hold the agreed coding', () => {
  const by = Object.fromEntries(D.records.map(r => [r.id, r]));
  assert.deepEqual([by.R073.st, by.R073.also], ['obscure', 'move']);
  assert.deepEqual([by.R085.st, by.R085.stg], ['manage', undefined]);
  assert.deepEqual([by.R128.st, by.R128.also], ['store', 'move']);
  assert.deepEqual([by.R138.st, by.R138.also], ['store', undefined]);
  assert.equal(by.R141.st, 'manage');
  assert.equal(by.R005.stg.aqap, 'raise');
});

test('exactly these 24 records name a second mechanism', () => {
  const expected = {
    R003: 'manage', R020: 'obscure', R038: 'manage', R043: 'manage', R067: 'manage', R072: 'obscure',
    R073: 'move', R074: 'store', R083: 'move', R090: 'manage', R098: 'use', R099: 'manage',
    R100: 'use', R110: 'move', R111: 'obscure', R113: 'obscure', R118: 'obscure', R123: 'use',
    R124: 'move', R128: 'move', R134: 'store', R137: 'obscure', R140: 'use', R146: 'obscure'
  };
  const actual = Object.fromEntries(D.records.filter(r => r.also).map(r => [r.id, r.also]));
  assert.deepEqual(actual, expected);
});

// the overview's lede names the three ways of raising money most groups use, each by its verb
test('every way of raising money a record or the method list names has a verb for the lede', async () => {
  const { VERB } = await import('../../src/app/strings.js');
  const kind = Object.fromEntries(D.methods.map(m => [m.id, m.kind]));
  const ids = new Set([...D.methods.filter(m => m.kind === 'source').map(m => m.id), ...D.records.map(r => r.m).filter(m => kind[m] === 'source')]);
  assert.ok(ids.size >= 10);
  for (const id of ids) assert.ok(typeof VERB[id] === 'string' && VERB[id].length > 0, id);
});

test('validator rejects bad input', async () => {
  const { validate } = await import('../../scripts/build-data.mjs');
  const bad = structuredClone(D); bad.records[0].st = 'take';
  assert.throws(() => validate(bad), /R001/);
  const bad2 = structuredClone(D); bad2.records[1].s = 'nope';
  assert.throws(() => validate(bad2), /bad source/);
  const bad3 = structuredClone(D); bad3.sources.mt38.url = 'http://x';
  assert.throws(() => validate(bad3), /url mt38/);
});

test('malformed input gives one aggregated error, never a TypeError', async () => {
  const { validate } = await import('../../scripts/build-data.mjs');
  const noKey = structuredClone(D); delete noKey.hubs; delete noKey.gaps;
  assert.throws(() => validate(noKey), e => e instanceof Error && !(e instanceof TypeError) && /missing key hubs\nmissing key gaps/.test(e.message));
  const dup = structuredClone(D); dup.records[1].id = dup.records[0].id;
  assert.throws(() => validate(dup), /duplicate record id R001/);
});

test('data.json lists the eight pages beside the chapters, and each chapter stands on one of them', async () => {
  const { PAGES, CHAPTER_PAGE } = await import('../../src/app/nav.js');
  assert.deepEqual(D.pages.map(p => p.id), PAGES);
  for (const p of D.pages) assert.equal(D.chapters.find(c => c.id === p.chapter).page, p.id, p.id);
  for (const c of D.chapters) if (c.page) assert.equal(CHAPTER_PAGE[c.id], c.page, c.id);
  const { validate } = await import('../../scripts/build-data.mjs');
  const bad = structuredClone(D); bad.pages[1].chapter = 'nope';
  assert.throws(() => validate(bad), /page sources names no chapter nope/);
});
