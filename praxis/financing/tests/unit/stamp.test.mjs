import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { stampSource } from '../../scripts/stamp-ids.mjs';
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
