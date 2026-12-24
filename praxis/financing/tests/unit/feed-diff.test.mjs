import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from '../../scripts/build-data.mjs';
import { toTracker } from '../../scripts/feed-shape.mjs';
import { diffTrackers, recordChanged, RECORD_FIELDS } from '../../scripts/feed-diff.mjs';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const show = c => JSON.parse(execFileSync('git', ['show', c + ':./data.json'], { cwd: APP, encoding: 'utf8', maxBuffer: 1 << 26 }));
const pub = c => toTracker(show(c), { version: c, previous: null });
const raw = (c, id) => show(c).records.find(r => r.id === id);
const current = () => toTracker(structuredClone(build()), { version: '2026-12-04', previous: null });

test('the corrections changed 41 records and added one source', () => {
  const d = diffTrackers(pub('10f9102'), pub('8c7ba34'));
  assert.deepEqual(d.summary.records, { total: 249, added: 0, changed: 41, withdrawn: 0 });
  assert.deepEqual(d.sources.added, ['ofacisil22']); assert.equal(d.sources.changed.length, 3);
  const r108 = d.records.changed.find(c => c.id === 'R108');
  assert.equal(r108.fields.statement.old, raw('10f9102', 'R108').t); assert.equal(r108.fields.statement.new, raw('8c7ba34', 'R108').t);
});
test('the sweep added R250 to R448 and removed uk26', () => {
  const d = diffTrackers(pub('8c7ba34'), pub('57f86ab'));
  assert.equal(d.records.added.length, 199); assert.deepEqual([d.records.added[0], d.records.added.at(-1)], ['R250', 'R448']);
  assert.deepEqual(d.sources.removed.map(s => s.id), ['uk26']);
});
test('a first publication lists every record as added', () => {
  const t = pub('10f9102'), d = diffTrackers(null, t);
  assert.equal(d.records.added.length, 249);
  assert.equal(d.sources.added.length, t.sources.length);
  assert.equal(d.group_methods.added.length, t.group_methods.length);
  assert.equal(d.places.added.length, t.places.length);
  assert.equal(d.movements.added.length, t.movements.length);
  assert.equal(d.gaps.added.length, t.gaps.length);
  assert.equal(d.records.changed.length + d.sources.removed.length, 0);
});
test('the same tracker twice gives empty lists', () => {
  const t = current(), d = diffTrackers(t, structuredClone(t));
  for (const k of ['records', 'sources', 'group_methods', 'places', 'movements', 'gaps']) {
    for (const [list, rows] of Object.entries(d[k])) assert.equal(rows.length, 0, k + '.' + list);
    assert.equal(d.summary[k].added + d.summary[k].changed, 0, k);
  }
  assert.equal(d.summary.records.withdrawn, 0);
  assert.equal(d.summary.records.total, t.records.length);
});
test('a grade change comes first among changed sources', () => {
  const a = current(), b = structuredClone(a);
  assert.ok(b.sources.length > 3);
  b.sources[0].title += ' (revised)';
  b.sources[2].grade = b.sources[2].grade === 'A' ? 'B' : 'A';
  const d = diffTrackers(a, b);
  assert.deepEqual(d.sources.changed.map(c => c.id), [b.sources[2].id, b.sources[0].id]);
  assert.deepEqual(Object.keys(d.sources.changed[0].fields), ['grade']);
});
test('a withdrawn record is listed with its reason and never as changed', () => {
  const a = current(), b = structuredClone(a), gone = b.records.shift();
  b.withdrawn.push({ id: gone.id, reason: 'Superseded by a later report.', withdrawn_in: '2026-12-05', statement: gone.statement, groups: gone.groups, method: gone.method, source: gone.source });
  const d = diffTrackers(a, b);
  assert.deepEqual(d.records.withdrawn, [{ id: gone.id, reason: 'Superseded by a later report.' }]);
  assert.equal(d.records.changed.some(c => c.id === gone.id), false);
  assert.equal(d.records.added.includes(gone.id), false);
  assert.deepEqual(d.summary.records, { total: a.records.length - 1, added: 0, changed: 0, withdrawn: 1 });
});
test('a place rename changes no record and one place', () => {
  const a = current(), b = structuredClone(a), p = b.places[0];
  p.name += ' (renamed)';
  for (const r of b.records) if (r.place && r.place.id === p.id) r.place.name = p.name;
  const d = diffTrackers(a, b);
  assert.equal(d.records.changed.length, 0);
  assert.deepEqual(d.places.changed.map(c => c.id), [p.id]);
});
test('movements and gaps are matched by key and compared', () => {
  const a = current(), b = structuredClone(a), m = b.movements[0], g = b.gaps[0];
  m.statement += ' Updated.'; g.detail += ' Updated.';
  const d = diffTrackers(a, b);
  assert.deepEqual(d.movements.changed.map(c => c.key), [m.date + '|' + m.source]);
  assert.deepEqual(d.gaps.changed.map(c => c.title), [g.title]);
});
test('diffTrackers leaves both inputs untouched and lists the compared record fields', () => {
  const a = current(), b = structuredClone(a); b.records[0].statement += ' x';
  const before = JSON.stringify([a, b]);
  diffTrackers(a, b);
  assert.equal(JSON.stringify([a, b]), before);
  assert.ok(RECORD_FIELDS.includes('place') && RECORD_FIELDS.includes('source') && RECORD_FIELDS.includes('named') && RECORD_FIELDS.includes('case') && RECORD_FIELDS.includes('outcome_sources') && RECORD_FIELDS.length === 17);
});
test('a record whose place matches change is listed as changed', () => {
  const a = current(), b = structuredClone(a), r = b.records.find(x => x.named.length);
  r.named = [...r.named, { place: 'Sahel', word: 'Sahel' }];
  const d = diffTrackers(a, b);
  assert.deepEqual(d.records.changed.map(c => [c.id, Object.keys(c.fields)]), [[r.id, ['named']]]);
  assert.equal(recordChanged(a.records.find(x => x.id === r.id), r), true);
});
test('a change to a section outside the six kinds and about is named in other, in tracker order', () => {
  const a = current(), b = structuredClone(a);
  b.limits.how_to_read[0].text += ' More.'; b.groups[0].name += ' (renamed)'; b.place_names[0].words.push('Extra');
  b.about.counts.records += 1;
  const d = diffTrackers(a, b);
  assert.deepEqual(d.other, ['groups', 'place_names', 'limits']);
  assert.deepEqual([d.summary.records.changed, d.summary.places.changed], [0, 0]);
  assert.deepEqual(diffTrackers(a, structuredClone(a)).other, []);
});
test('other ignores the version that withdrew a record and names a withdrawn entry whose text changed', () => {
  const a = current(), gone = a.records.shift();
  a.withdrawn.push({ id: gone.id, reason: 'Superseded by a later report.', withdrawn_in: '2026-12-05', statement: gone.statement, groups: gone.groups, method: gone.method, source: gone.source });
  const b = structuredClone(a); b.withdrawn[0].withdrawn_in = '2026-12-06';
  assert.deepEqual(diffTrackers(a, b).other, []);
  b.withdrawn[0].reason = 'Repeats a later record.';
  assert.deepEqual(diffTrackers(a, b).other, ['withdrawn']);
});
test('adding one record leaves other empty, since counts and the assessment lists follow the rows', () => {
  const data = structuredClone(build()), r = data.records.find(x => x.id === 'R001');
  data.records.push({ ...r, id: 'R' + String(data.records.length + data.withdrawn.length + 1).padStart(3, '0'), t: 'A further statement for the test.' });
  const a = current(), b = toTracker(data, { version: '2026-12-04', previous: null });
  const d = diffTrackers(a, b);
  assert.equal(d.summary.records.added, 1);
  assert.notDeepEqual(b.groups.find(g => g.id === 'jnim').records, a.groups.find(g => g.id === 'jnim').records);
  assert.deepEqual(d.other, []);
  const lists = structuredClone(a); lists.limits.press_or_single = []; lists.limits.nothing_newer_than_2023 = []; lists.methods[0].records += 1;
  assert.deepEqual(diffTrackers(a, lists).other, []);
});
test('a first publication names every other section in other', () => {
  assert.deepEqual(diffTrackers(null, current()).other, ['scales', 'groups', 'methods', 'mechanisms', 'mechanism_source', 'place_names', 'withdrawn', 'flows', 'limits']);
});
test('a key used twice in either list stops the comparison and names the key', () => {
  const a = current(), m = a.movements[0], g = a.gaps[0];
  const twiceMv = structuredClone(a); twiceMv.movements.push(structuredClone(m));
  assert.throws(() => diffTrackers(a, twiceMv), e => e.message.includes(m.date + '|' + m.source) && /movements/.test(e.message));
  assert.throws(() => diffTrackers(twiceMv, a), e => e.message.includes(m.date + '|' + m.source));
  const twiceGap = structuredClone(a); twiceGap.gaps.push(structuredClone(g));
  assert.throws(() => diffTrackers(twiceGap, a), e => e.message.includes(g.title) && /gaps/.test(e.message));
});
test('a version from before the single-case field reads as no single case', () => {
  const b = current(), a = structuredClone(b); a.records.forEach(r => { delete r.case; });
  assert.deepEqual(diffTrackers(a, b).records.changed.map(c => c.id), b.records.filter(r => r.case).map(r => r.id));
  for (const c of diffTrackers(a, b).records.changed) assert.deepEqual(c.fields, { case: { old: false, new: true } });
});
test('a version from before outcome sources reads as none', () => {
  const b = current(), a = structuredClone(b); a.records.forEach(r => { delete r.outcome_sources; });
  assert.deepEqual(diffTrackers(a, b).records.changed.map(c => c.id), b.records.filter(r => r.outcome_sources.length).map(r => r.id));
});
