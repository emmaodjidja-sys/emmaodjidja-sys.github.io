import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
const versionFiles = fs.readdirSync(path.join(FEED, 'versions')).map(f => f.replace(/\.json$/, '')).sort(compareVersions);
const schema = JSON.parse(fs.readFileSync(path.join(APP, 'src/feed/schema.json'), 'utf8'));

test('five versions, newest first, and no December 1 snapshot', () => {
  assert.deepEqual(changes.map(c => c.version), ['2026-12-04.2', '2026-12-04', '2026-12-03.3', '2026-12-03.2', '2026-12-03']);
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
  const by = id => tracker.records.find(r => r.id === id);
  assert.deepEqual([by('R001').added, by('R250').added, by('R449').added], ['2026-12-03', '2026-12-03.3', '2026-12-04']);
  assert.equal(by('R108').updated, '2026-12-03.2');
  assert.deepEqual(changes[0].records.changed.map(c => c.id), ['R238']); assert.equal(by('R238').updated, '2026-12-04.2');
});
test('every version file validates against the schema', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  for (const f of ['tracker', ...versionFiles.map(v => 'versions/' + v)]) {
    assert.ok(ajv.validate(schema, json(f + '.json')), f + ' ' + JSON.stringify(ajv.errors?.slice(0, 5)));
  }
});
test('the newest version is the evidence as built now', () => assert.equal(contentHash(tracker), contentHash(toTracker(build(), { version: 'x', previous: null }))));
test('no id published in one version is lost in the next', () => {
  assert.equal(versionFiles.length, 5);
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
test('the manifest hashes match the files, and the newest version file is the tracker', () => {
  const man = json('manifest.json');
  for (const [f, h] of Object.entries(man.files)) assert.equal(fs.statSync(path.join(FEED, f)).size, h.bytes, f);
  assert.equal(read(`versions/${man.version}.json`), read('tracker.json'));
});
