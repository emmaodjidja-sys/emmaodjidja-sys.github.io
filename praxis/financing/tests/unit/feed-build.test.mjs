// The build writes data.json and the feed against the feed published on origin/main, which these tests answer from an injected git.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from '../../scripts/build-data.mjs';
import { buildDataAndFeed } from '../../scripts/build-feed.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'financing-feed-'));
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const json = (...p) => JSON.parse(read(...p));

// a git that answers like a remote: with `feedDir` it publishes that folder as origin/main:feed, without it no feed exists there
const remote = (feedDir, calls = []) => (args) => {
  calls.push(args.join(' '));
  if (args[0] === 'fetch' || args[0] === 'rev-parse') return '';
  if (args[0] === 'ls-tree') {
    if (!feedDir) return '';
    if (args.at(-1) === 'feed/versions/') return fs.readdirSync(path.join(feedDir, 'versions')).map(f => `feed/versions/${f}\n`).join('');
    return fs.existsSync(path.join(feedDir, 'manifest.json')) ? 'feed/manifest.json' : '';
  }
  const m = /^origin\/main:\.\/feed\/(.+)$/.exec(args[1] || '');
  if (args[0] === 'show' && m && feedDir && fs.existsSync(path.join(feedDir, m[1]))) return read(feedDir, m[1]);
  throw new Error('fatal: path does not exist');
};
// a working copy of the app: the sources the build reads, the wallet files among them when there are any, and the committed feed
function workingCopy() {
  const dir = tmp();
  fs.cpSync(path.join(APP, 'src/feed'), path.join(dir, 'src/feed'), { recursive: true });
  if (fs.existsSync(path.join(APP, 'src/wallets'))) fs.cpSync(path.join(APP, 'src/wallets'), path.join(dir, 'src/wallets'), { recursive: true });
  fs.cpSync(path.join(APP, 'feed'), path.join(dir, 'feed'), { recursive: true });
  return dir;
}
const edited = (text = 'An edited statement for the test.') => { const d = structuredClone(build()); d.records[0].t = text; return d; };
// the version on disk now, and the days after it that these tests build on, so a later release leaves them valid
const CURRENT = json(APP, 'feed/manifest.json').version;
const dayAfter = n => { const d = new Date(CURRENT.slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const [D1, D2, D3] = [dayAfter(1), dayAfter(2), dayAfter(3)];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// the tracker's version files; the copies of the wallet files beside them have names of their own
const versionFiles = dir => fs.readdirSync(path.join(dir, 'feed/versions')).filter(f => /^\d{4}-\d{2}-\d{2}(\.\d+)?\.json$/.test(f)).map(f => f.replace(/\.json$/, '')).sort();

test('origin/main that cannot be read stops the build with how to fetch', async () => {
  await assert.rejects(buildDataAndFeed({ app: APP, out: tmp(), git: () => { throw new Error('fatal'); } }), /Run git fetch origin, then build again/);
});
test('a release fetches origin first and stops if it cannot', async () => {
  const calls = [];
  await assert.rejects(buildDataAndFeed({ app: APP, out: tmp(), release: true, git: a => { calls.push(a.join(' ')); throw new Error('offline'); } }), /Could not fetch origin/);
  assert.equal(calls[0], 'fetch origin main');
});
test('in disk mode a change to the evidence stops the build', async () => {
  await assert.rejects(buildDataAndFeed({ app: APP, out: tmp(), data: edited(), today: D1, git: remote(null) }), /origin\/main has no feed yet/);
});
test('with no feed on origin or on disk the build says to run the bootstrap', async () => {
  const dir = tmp();
  fs.cpSync(path.join(APP, 'src/feed'), path.join(dir, 'src/feed'), { recursive: true });
  await assert.rejects(buildDataAndFeed({ app: dir, git: remote(null) }), /No feed is published yet and none is on disk\. Run node scripts\/feed-bootstrap\.mjs\./);
});
test('in disk mode unchanged evidence writes the committed feed, llms.txt and data.json with the version', async () => {
  const out = tmp();
  const r = await buildDataAndFeed({ app: APP, out, git: remote(null) });
  assert.deepEqual(r, { status: 'unchanged', version: CURRENT });
  for (const f of fs.readdirSync(path.join(APP, 'feed'), { recursive: true })) {
    if (fs.statSync(path.join(APP, 'feed', f)).isFile()) assert.ok(fs.readFileSync(path.join(out, 'feed', f)).equals(fs.readFileSync(path.join(APP, 'feed', f))), f);
  }
  assert.equal(read(out, 'llms.txt'), read(APP, 'src/feed/llms.txt'));
  assert.equal(json(out, 'data.json').version, CURRENT);
});
test('in published mode an edit makes a pending version and data.json names it', async () => {
  const dir = workingCopy();
  const r = await buildDataAndFeed({ app: dir, data: edited(), today: D1, git: remote(path.join(APP, 'feed')) });
  assert.deepEqual(r, { status: 'new', version: D1 });
  assert.equal(json(dir, 'data.json').version, json(dir, 'feed/manifest.json').version);
  assert.equal(json(dir, 'feed/changes.json')[0].previous, CURRENT);
  assert.ok(fs.existsSync(path.join(dir, `feed/versions/${D1}.json`)));
});
test('a pending version is kept byte for byte on a later day until the release', async () => {
  const dir = workingCopy(), git = remote(path.join(APP, 'feed'));
  await buildDataAndFeed({ app: dir, data: edited(), today: D1, git });
  const snap = () => Object.fromEntries(fs.readdirSync(path.join(dir, 'feed'), { recursive: true }).filter(f => fs.statSync(path.join(dir, 'feed', f)).isFile()).map(f => [f, read(dir, 'feed', f)]));
  const first = snap();
  const r = await buildDataAndFeed({ app: dir, data: edited(), today: D3, git });
  assert.deepEqual(r, { status: 'kept', version: D1 });
  assert.deepEqual(snap(), first);
});
test('a release gives the pending version the push day and removes its old version file', async () => {
  const dir = workingCopy(), git = remote(path.join(APP, 'feed'));
  await buildDataAndFeed({ app: dir, data: edited(), today: D1, git });
  const r = await buildDataAndFeed({ app: dir, data: edited(), today: D3, release: true, git });
  assert.deepEqual(r, { status: 'released', version: D3 });
  const log = json(dir, 'feed/changes.json').map(c => c.version).sort();
  assert.deepEqual(versionFiles(dir), log);
  assert.ok(!fs.existsSync(path.join(dir, `feed/versions/${D1}.json`)));
  assert.equal(json(dir, 'data.json').version, D3);
  assert.equal(json(dir, 'feed/tracker.json').about.version, D3);
});
test('a release fetches before it reads and says unchanged when nothing is pending', async () => {
  const calls = [], dir = workingCopy();
  const r = await buildDataAndFeed({ app: dir, release: true, git: remote(path.join(APP, 'feed'), calls) });
  assert.equal(calls[0], 'fetch origin main');
  assert.deepEqual(r, { status: 'unchanged', version: CURRENT });
});
test('a release stops when a note is under the old id and none under the new one', async () => {
  const dir = workingCopy(), git = remote(path.join(APP, 'feed'));
  await buildDataAndFeed({ app: dir, data: edited(), today: D1, git, notes: { [D1]: 'A note.' } });
  await assert.rejects(
    buildDataAndFeed({ app: dir, data: edited(), today: D3, release: true, git, notes: { [D1]: 'A note.' } }),
    new RegExp(esc(`notes.mjs has a note under ${D1}. Move it to ${D3}, then run the release again.`))
  );
  const r = await buildDataAndFeed({ app: dir, data: edited(), today: D3, release: true, git, notes: { [D3]: 'A note.' } });
  assert.equal(r.status, 'released');
  assert.equal(json(dir, 'feed/changes.json')[0].note, 'A note.');
});
test('a git error other than a missing feed stops the build', async () => {
  const dir = workingCopy(), ok = remote(path.join(APP, 'feed'));
  const git = (args, cwd) => { if (args[0] === 'show' && args[1].endsWith('feed/tracker.json')) throw new Error('fatal: unable to read 1234abcd'); return ok(args, cwd); };
  await assert.rejects(buildDataAndFeed({ app: dir, data: edited(), today: D1, git }), /unable to read/);
  await assert.rejects(buildDataAndFeed({ app: dir, release: true, today: D3, git: (a, c) => { if (a[0] === 'ls-tree') throw new Error('fatal: bad object'); return ok(a, c); } }), /bad object/);
});
// origin moved to the first day after the current version (evidence x) while the working copy holds a pending version of the second (evidence y)
async function movedBase(notes = {}) {
  const origin = workingCopy(), dir = workingCopy();
  await buildDataAndFeed({ app: origin, data: edited('Evidence x.'), today: D1, git: remote(path.join(APP, 'feed')) });
  await buildDataAndFeed({ app: dir, data: edited('Evidence y.'), today: D2, git: remote(path.join(APP, 'feed')), notes });
  return { dir, git: remote(path.join(origin, 'feed')) };
}
test('a base that moved under a pending version gives a new version after the new base', async () => {
  const { dir, git } = await movedBase();
  const r = await buildDataAndFeed({ app: dir, data: edited('Evidence y.'), today: D3, git });
  assert.deepEqual(r, { status: 'new', version: D3 });
  assert.equal(json(dir, 'feed/changes.json')[0].previous, D1);
  assert.ok(!fs.existsSync(path.join(dir, `feed/versions/${D2}.json`)));
  assert.deepEqual(versionFiles(dir), json(dir, 'feed/changes.json').map(c => c.version).sort());
});
test('a release stops on a note under the old pending id even when the base moved', async () => {
  const { dir, git } = await movedBase({ [D2]: 'Owner note.' });
  await assert.rejects(
    buildDataAndFeed({ app: dir, data: edited('Evidence y.'), today: D3, release: true, git, notes: { [D2]: 'Owner note.' } }),
    new RegExp(esc(`notes.mjs has a note under ${D2}. Move it to ${D3}`))
  );
});
test('a feed JSON on disk that does not parse stops the build, names the file and says to take origin/main\'s copy', async () => {
  const conflicted = '<<<<<<< HEAD\n{}\n=======\n{}\n>>>>>>> branch\n';
  for (const rel of ['feed/tracker.json', 'feed/changes.json']) {
    const dir = workingCopy();
    fs.writeFileSync(path.join(dir, rel), conflicted);
    await assert.rejects(buildDataAndFeed({ app: dir, git: remote(path.join(APP, 'feed')) }),
      e => e.message.startsWith(rel + ' is not valid JSON') && e.message.includes("Take origin/main's copy") && e.message.includes('node scripts/build.mjs'), rel);
    await assert.rejects(buildDataAndFeed({ app: dir, git: remote(null) }), e => e.message.startsWith(rel + ' is not valid JSON'), rel + ' in disk mode');
  }
});
test('a guide, schema or llms.txt saved with CRLF is written and hashed with LF', async () => {
  const dir = workingCopy();
  for (const f of ['guide.md', 'schema.json', 'llms.txt']) {
    const p = path.join(dir, 'src/feed', f);
    fs.writeFileSync(p, read(p).replace(/\n/g, '\r\n'));
  }
  const r = await buildDataAndFeed({ app: dir, git: remote(path.join(APP, 'feed')) });
  assert.equal(r.status, 'unchanged');
  for (const f of ['feed/guide.md', 'feed/schema.json', 'feed/manifest.json', 'llms.txt']) assert.equal(read(dir, f), read(APP, f), f);
});
test('records.csv keeps its CRLF rows through git', () => {
  assert.equal(execFileSync('git', ['check-attr', 'text', 'feed/records.csv'], { cwd: APP, encoding: 'utf8' }).trim(), 'feed/records.csv: text: unset');
  assert.ok(fs.readFileSync(path.join(APP, 'feed/records.csv'), 'latin1').includes('\r\n'));
});
