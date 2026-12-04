import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { stampSource, publishedStates, checkPublished } from '../../scripts/stamp-ids.mjs';
import { PUBLISHED } from '../../scripts/feed-bootstrap.mjs';
import { build } from '../../scripts/build-data.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = 'const R = (g, m, st, s, y, t, x = {}) => ({ g: [].concat(g), m, st, s, y, t, ...x });\n' +
  'export const records = [\n  // JNIM\n  R("jnim", "kfr", "raise", "mt37", 2025, "A."),\n  R("jas", "tax", "raise", "mt38", 2024, "B.", { step: "take" }),\n];\n';
test('stampSource puts the id first in the helper and in every record, in order', () => {
  const { text, count } = stampSource(SRC);
  assert.equal(count, 2);
  assert.ok(text.includes('const R = (id, g, m, st, s, y, t, x = {}) => ({ id, g: [].concat(g), m, st, s, y, t, ...x });'));
  assert.ok(text.includes('\n  R("R001", "jnim", "kfr"'));
  assert.ok(text.includes('\n  R("R002", "jas", "tax"'));
});
test('stampSource refuses a different helper and a stamped file', () => {
  assert.throws(() => stampSource(SRC.replace('x = {}', 'x')), /helper/);
  assert.throws(() => stampSource(stampSource(SRC).text), /already stamped/);
});
test('every published record keeps its id, groups and method', () => {
  const pub = JSON.parse(execFileSync('git', ['show', 'origin/main:./data.json'], { cwd: APP, encoding: 'utf8', maxBuffer: 1 << 26 }));
  const built = build();
  const by = new Map([...built.records, ...built.withdrawn].map(r => [r.id, r]));
  for (const r of pub.records) { const x = by.get(r.id); assert.ok(x, r.id); assert.deepEqual([x.g, x.m], [r.g, r.m], r.id); }
});
test('the stamp is checked against every published state and the ref', () => {
  const states = publishedStates(APP, 'origin/main');
  assert.deepEqual(states.map(s => s.label), [...PUBLISHED.map(p => p.commit + ' (' + p.version + ')'), 'origin/main']);
  const built = build();
  checkPublished([...built.records, ...built.withdrawn], states);
});
test('a stamp after a record inserted mid-list stops on the first id that moved', () => {
  const states = publishedStates(APP, 'origin/main');
  const recs = build().records.map(r => ({ ...r })), at = 10;
  const odd = recs.find(r => JSON.stringify([r.g, r.m]) !== JSON.stringify([recs[at].g, recs[at].m]));
  recs.splice(at, 0, { ...odd });
  recs.forEach((r, i) => { r.id = 'R' + String(i + 1).padStart(3, '0'); });
  assert.throws(() => checkPublished(recs, states), /^Error: published R011 is .+ in 10f9102 \(2026-12-03\) but stamped is /);
});
