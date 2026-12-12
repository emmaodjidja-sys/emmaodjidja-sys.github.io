import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import Ajv2020 from 'ajv/dist/2020.js';
import { build } from '../../scripts/build-data.mjs';
import { toTracker, contentHash } from '../../scripts/feed-shape.mjs';
import { compareVersions } from '../../scripts/feed-version.mjs';

const APP = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const FEED = path.join(APP, 'feed');
const read = f => fs.readFileSync(path.join(FEED, f), 'utf8');
const json = f => JSON.parse(read(f));
const changes = json('changes.json');
const tracker = json('tracker.json');
// the tracker's version files; the copies of the wallet files beside them have names of their own
const versionFiles = fs.readdirSync(path.join(FEED, 'versions')).filter(f => /^\d{4}-\d{2}-\d{2}(\.\d+)?\.json$/.test(f)).map(f => f.replace(/\.json$/, '')).sort(compareVersions);
const schema = JSON.parse(fs.readFileSync(path.join(APP, 'src/feed/schema.json'), 'utf8'));
// the five versions the bootstrap wrote from the published states, newest first. Later versions go above them.
const BOOTSTRAP = ['2026-12-04.2', '2026-12-04', '2026-12-03.3', '2026-12-03.2', '2026-12-03'];
const sha = text => createHash('sha256').update(text).digest('hex');

test('the five bootstrap versions close the log, newest first, and no December 1 snapshot', () => {
  assert.deepEqual(changes.slice(-5).map(c => c.version), BOOTSTRAP);
  for (const v of BOOTSTRAP) assert.ok(versionFiles.includes(v), v + ' has no version file');
  assert.equal(fs.readdirSync(path.join(FEED, 'versions')).some(f => f.startsWith('2026-12-01')), false);
});
test('the log opens with the first publication on 3 December, 249 records', () => {
  const first = changes.at(-1);
  assert.equal(first.previous, null); assert.equal(first.summary.records.added, 249);
  const v1 = json('versions/2026-12-03.json');
  assert.ok(v1.records.every(r => r.added === '2026-12-03'));
});
test('the corrections are the next version, with their 41 records old and new', () => {
  const e = changes.find(c => c.version === '2026-12-03.2');
  assert.equal(e.records.changed.length, 41); assert.ok(e.records.changed.every(c => Object.keys(c.fields).length > 0));
});
test('the later versions change what the published states changed', () => {
  const by = v => changes.find(c => c.version === v);
  assert.ok(by('2026-12-03.2').sources.added.some(s => s.id === 'ofacisil22' || s === 'ofacisil22'));
  assert.equal(by('2026-12-03.3').summary.records.added, 199);
  assert.ok(by('2026-12-03.3').sources.removed.some(s => s.id === 'uk26' || s === 'uk26'));
  assert.equal(by('2026-12-04').summary.records.added, 19); assert.equal(by('2026-12-04').records.changed.length, 0);
});
test('added and updated follow the version that first published or last changed each record', () => {
  const v = json('versions/2026-12-04.2.json'), by = id => v.records.find(r => r.id === id);
  assert.deepEqual([by('R001').added, by('R250').added, by('R449').added], ['2026-12-03', '2026-12-03.3', '2026-12-04']);
  assert.equal(by('R108').updated, '2026-12-03.2');
  assert.deepEqual(changes.find(c => c.version === '2026-12-04.2').records.changed.map(c => c.id), ['R238']); assert.equal(by('R238').updated, '2026-12-04.2');
});
test('other names the sections outside the six kinds that each bootstrap version changed', () => {
  const by = v => changes.find(c => c.version === v).other;
  assert.deepEqual(by('2026-12-03'), ['scales', 'groups', 'methods', 'mechanisms', 'mechanism_source', 'place_names', 'withdrawn', 'flows', 'limits']);
  assert.deepEqual(by('2026-12-03.2'), []);
  assert.deepEqual([by('2026-12-03.3'), by('2026-12-04')], [[], []]);
  assert.deepEqual(by('2026-12-04.2'), ['place_names']);
});
// the rule as the guide and scales.evidence state it, read from the published fields alone
const inkOf = recs => {
  const newest = Math.max(...recs.map(r => r.evidence_year));
  const strong = recs.some(r => r.grade !== 'C' && r.caution !== 'single' && r.caution !== 'contested' && r.evidence_year >= 2024);
  return { newest, ink: newest <= 2023 ? 'ring' : strong ? 'solid' : 'screen' };
};
test('every version file inks each assessment by the documented rule', () => {
  for (const v of versionFiles) {
    const t = json(`versions/${v}.json`), byId = new Map(t.records.map(r => [r.id, r]));
    for (const c of t.group_methods) {
      const { newest, ink } = inkOf(c.records.map(id => byId.get(id)));
      assert.equal(c.evidence, ink, `${v} ${c.id}`); assert.equal(c.newest_evidence_year, newest, `${v} ${c.id}`);
    }
    assert.deepEqual(t.limits.press_or_single, t.group_methods.filter(c => c.weight > 0 && c.evidence === 'screen').map(c => c.id), v);
  }
  // ETIM's donations rest on a 2025 single account and a 2009 listing, so they stay screened when the 2009 record arrives
  const by = v => changes.find(c => c.version === v);
  assert.deepEqual(by('2026-12-04').group_methods.changed, []);
  assert.ok(json('versions/2026-12-04.2.json').limits.press_or_single.includes('etim:gift'));
  assert.equal(by('2026-12-03.3').group_methods.changed.find(c => c.id === 'ttp:net').fields.evidence.old, 'screen');
});
test('no version file publishes a method precedent', () => {
  for (const v of versionFiles) assert.ok(json(`versions/${v}.json`).methods.every(m => m.precedent === null), v);
});
test('every version file validates against the schema', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  for (const f of ['tracker', ...versionFiles.map(v => 'versions/' + v)]) {
    assert.ok(ajv.validate(schema, json(f + '.json')), f + ' ' + JSON.stringify(ajv.errors?.slice(0, 5)));
  }
});
test('the newest version is the evidence as built now', () => assert.equal(contentHash(tracker), contentHash(toTracker(build(), { version: 'x', previous: null }))));
test('no id published in one version is lost in the next', () => {
  assert.ok(versionFiles.length >= BOOTSTRAP.length);
  const ids = t => new Set([...t.records, ...(t.withdrawn || [])].map(r => r.id));
  for (let i = 1; i < versionFiles.length; i++) {
    const prev = json(`versions/${versionFiles[i - 1]}.json`), now = ids(json(`versions/${versionFiles[i]}.json`));
    for (const id of ids(prev)) assert.ok(now.has(id), `${id} in ${versionFiles[i - 1]} is missing from ${versionFiles[i]}`);
  }
});
test('the guide names the first version of the history', () => {
  const m = /history starts at version `([^`]+)`/.exec(read('guide.md'));
  assert.ok(m); assert.equal(m[1], changes.at(-1).version);
});
test('no record changes its groups or method between any two versions', () => {
  const first = new Map();
  for (const v of versionFiles) {
    const t = json(`versions/${v}.json`);
    for (const r of [...t.records, ...(t.withdrawn || [])]) {
      const gm = JSON.stringify([r.groups, r.method]);
      if (!first.has(r.id)) first.set(r.id, { v, gm });
      else assert.equal(gm, first.get(r.id).gm, `${r.id} is ${first.get(r.id).gm} in ${first.get(r.id).v} and ${gm} in ${v}`);
    }
  }
  assert.ok(first.size >= 467);
});
test('the manifest hashes match the files, and the newest version file is the tracker', () => {
  const man = json('manifest.json');
  for (const [f, h] of Object.entries(man.files)) {
    const bytes = fs.readFileSync(path.join(FEED, f));
    assert.equal(bytes.length, h.bytes, f); assert.equal(sha(bytes), h.sha256, f);
  }
  assert.equal(read(`versions/${man.version}.json`), read('tracker.json'));
});
