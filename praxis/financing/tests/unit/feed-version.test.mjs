import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { build } from '../../scripts/build-data.mjs';
import { contentOf } from '../../scripts/feed-shape.mjs';
import { parseVersion, compareVersions, nextVersion, planFeed, feedFiles } from '../../scripts/feed-version.mjs';
import { HOME } from '../../src/app/cite.js';

const edited = () => { const d = structuredClone(build()); d.records.find(r => r.id === 'R001').t += ' Checked again.'; return d; };
const other = () => { const d = structuredClone(build()); d.records.find(r => r.id === 'R002').t += ' Another change.'; return d; };
const B = planFeed({ data: structuredClone(build()), base: null, version: '2026-12-04' });
const base = { tracker: B.tracker, changes: B.changes };
const files = (plan, data) => feedFiles({ plan, data, guide: 'g', schema: 's' });

test('version ids: the date, then .2 and .3 on the same day, in date order', () => {
  assert.equal(nextVersion('2026-12-05', ['2026-12-03', '2026-12-04']), '2026-12-05');
  assert.equal(nextVersion('2026-12-04', ['2026-12-04']), '2026-12-04.2');
  assert.equal(nextVersion('2026-12-04', ['2026-12-04', '2026-12-04.2']), '2026-12-04.3');
  assert.deepEqual(['2026-12-03.10', '2026-12-03.2', '2026-12-03'].sort(compareVersions), ['2026-12-03', '2026-12-03.2', '2026-12-03.10']);
  assert.deepEqual(parseVersion('2026-12-03.2'), { date: '2026-12-03', n: 2 });
  assert.equal(parseVersion('nonsense'), null);
});
test('a first publication has no previous version and every record dated by it', () => {
  assert.equal(B.status, 'new'); assert.equal(B.changes[0].previous, null);
  assert.ok(B.tracker.records.every(r => r.added === '2026-12-04' && r.updated === '2026-12-04'));
});
test('no change keeps the published version', () => {
  const p = planFeed({ data: structuredClone(build()), base, today: '2026-12-09' });
  assert.equal(p.status, 'unchanged'); assert.equal(p.version, '2026-12-04');
  assert.equal(p.tracker, base.tracker); assert.equal(p.changes, base.changes);
});
test('a change makes one pending version, and a rebuild on a later day keeps it byte for byte', () => {
  const a = planFeed({ data: edited(), base, today: '2026-12-05' });
  assert.deepEqual([a.status, a.version, a.changes[0].previous], ['new', '2026-12-05', '2026-12-04']);
  const b = planFeed({ data: edited(), base, pending: a, today: '2026-12-07' });
  assert.equal(b.status, 'kept');
  assert.deepEqual(files(b, edited()), files(a, edited()));
});
test('a note written under a kept version reaches its entry and nothing else moves', () => {
  const a = planFeed({ data: edited(), base, today: '2026-12-05' });
  const b = planFeed({ data: edited(), base, pending: a, today: '2026-12-07', notes: { '2026-12-05': 'Checked by the owner.' } });
  assert.equal(b.status, 'kept'); assert.equal(b.changes[0].note, 'Checked by the owner.');
  assert.deepEqual(b.tracker, a.tracker);
  assert.deepEqual({ ...b.changes[0], note: null }, a.changes[0]);
  assert.deepEqual(b.changes.slice(1), a.changes.slice(1));
});
test('only the edited record is dated by the new version', () => {
  const a = planFeed({ data: edited(), base, today: '2026-12-05' });
  const r1 = a.tracker.records.find(r => r.id === 'R001'), r2 = a.tracker.records.find(r => r.id === 'R002');
  assert.deepEqual([r1.added, r1.updated], ['2026-12-04', '2026-12-05']);
  assert.deepEqual([r2.added, r2.updated], ['2026-12-04', '2026-12-04']);
});
test('release re-dates the pending version and changes nothing else', () => {
  const a = planFeed({ data: edited(), base, today: '2026-12-05' });
  const snapshot = JSON.stringify(a);
  const r = planFeed({ data: edited(), base, pending: a, today: '2026-12-08', release: true });
  assert.equal(JSON.stringify(a), snapshot);
  assert.deepEqual([r.status, r.version], ['released', '2026-12-08']);
  assert.deepEqual(contentOf(r.tracker), contentOf(a.tracker));
  assert.equal(r.tracker.records.find(x => x.id === 'R001').updated, '2026-12-08');
  assert.equal(r.tracker.records.find(x => x.id === 'R002').updated, '2026-12-04');
  assert.deepEqual([r.tracker.about.version, r.tracker.about.published, r.tracker.about.previous], ['2026-12-08', '2026-12-08', '2026-12-04']);
  assert.deepEqual({ ...r.changes[0], version: 0, date: 0 }, { ...a.changes[0], version: 0, date: 0 });
  assert.deepEqual([r.changes[0].version, r.changes[0].date], ['2026-12-08', '2026-12-08']);
});
test('release on the day of the pending version keeps it', () => {
  const a = planFeed({ data: edited(), base, today: '2026-12-05' });
  const r = planFeed({ data: edited(), base, pending: a, today: '2026-12-05', release: true });
  assert.deepEqual([r.status, r.version], ['kept', '2026-12-05']);
});
test('a pending version made against an older base is planned again', () => {
  const a = planFeed({ data: edited(), base, today: '2026-12-05' });
  const moved = planFeed({ data: other(), base, today: '2026-12-05' }); // someone else published 2026-12-05 first
  const p = planFeed({ data: edited(), base: moved, pending: a, today: '2026-12-05' });
  assert.deepEqual([p.status, p.version, p.changes[0].previous], ['new', '2026-12-05.2', '2026-12-05']);
});
test('deleting a published id stops the build', () => {
  const d = structuredClone(build()); d.records = d.records.filter(r => r.id !== 'R120');
  assert.throws(() => planFeed({ data: d, base, today: '2026-12-05' }), /R120 was published in 2026-12-04 and is missing\. Withdraw it/);
  assert.throws(() => planFeed({ data: d, base, today: '2026-12-05' }), /in place of deleting it\. If origin\/main has records this branch lacks, pull origin\/main first\.$/);
});
test('the guide and the schema are written and hashed with LF line ends whatever the editor saved', () => {
  const data = edited(), plan = planFeed({ data, base, today: '2026-12-05' });
  const f = feedFiles({ plan, data, guide: '# G\r\n\r\nText.\r\n', schema: '{\r\n  "a": 1\r\n}\r\n' }), m = JSON.parse(f['manifest.json']);
  assert.equal(f['guide.md'], '# G\n\nText.\n'); assert.equal(f['schema.json'], '{\n  "a": 1\n}\n');
  assert.equal(m.files['guide.md'].sha256, createHash('sha256').update('# G\n\nText.\n', 'utf8').digest('hex'));
  assert.equal(m.files['schema.json'].bytes, Buffer.byteLength('{\n  "a": 1\n}\n'));
});
test('a withdrawn record keeps its address and is logged', () => {
  const d = structuredClone(build()), r = d.records.find(x => x.id === 'R006');
  d.records = d.records.filter(x => x.id !== 'R006'); d.withdrawn = [...(d.withdrawn || []), { ...r, withdrawn: 'Superseded by a later report.' }];
  const a = planFeed({ data: d, base, today: '2026-12-05' });
  assert.equal(a.tracker.withdrawn.at(-1).id, 'R006'); assert.equal(a.tracker.withdrawn.at(-1).reason, 'Superseded by a later report.');
  assert.equal(a.tracker.withdrawn.at(-1).withdrawn_in, '2026-12-05');
  assert.deepEqual(a.changes[0].records.withdrawn, [{ id: 'R006', reason: 'Superseded by a later report.' }]);
  const later = planFeed({ data: d, base: a, today: '2026-12-06' });
  assert.equal(later.status, 'unchanged');
  const again = planFeed({ data: other_of(d), base: a, today: '2026-12-06' });
  assert.equal(again.tracker.withdrawn.at(-1).withdrawn_in, '2026-12-05');
});
function other_of(d) { const c = structuredClone(d); c.records.find(r => r.id === 'R002').t += ' More.'; return c; }
test('the manifest names the other six files with their sha256 and size', () => {
  const data = edited(), plan = planFeed({ data, base, today: '2026-12-05' }), f = files(plan, data), m = JSON.parse(f['manifest.json']);
  assert.deepEqual(Object.keys(m.files).sort(), ['changes.json', 'guide.md', 'records.csv', 'schema.json', 'tracker.json', 'versions/2026-12-05.json']);
  for (const [path, e] of Object.entries(m.files)) {
    assert.equal(e.sha256, createHash('sha256').update(f[path], 'utf8').digest('hex'), path);
    assert.equal(e.bytes, Buffer.byteLength(f[path], 'utf8'), path);
  }
  assert.equal(f['tracker.json'], f['versions/2026-12-05.json']);
  assert.equal(m.version, '2026-12-05'); assert.equal(m.previous, '2026-12-04');
  assert.equal(m.links.version_file, HOME + 'feed/versions/2026-12-05.json'); assert.equal(m.links.llms, HOME + 'llms.txt'); assert.equal(m.links.page, HOME);
  assert.deepEqual(feedFiles({ plan, data, guide: 'g', schema: 's' }), f);
});
test('a note under the version id goes into its entry', () => {
  const a = planFeed({ data: edited(), base, today: '2026-12-05', notes: { '2026-12-05': 'Checked by the owner.' } });
  assert.equal(a.changes[0].note, 'Checked by the owner.');
  assert.equal(planFeed({ data: edited(), base, today: '2026-12-05' }).changes[0].note, null);
});
