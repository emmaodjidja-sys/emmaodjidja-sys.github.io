// The wallet files of the engine join the feed on the tracker's one version line. These tests build against a fake
// origin/main, as tests/unit/feed-build.test.mjs does, with the files in tests/fixtures/wallets as the wallet sources.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from '../../scripts/build-data.mjs';
import { buildDataAndFeed as buildHeld } from '../../scripts/build-feed.mjs';
import { holdMetrics, holdEvents, holdSchema } from '../../scripts/feed-hold.mjs';
import { feedFiles } from '../../scripts/feed-version.mjs';
import { contentHash } from '../../scripts/feed-shape.mjs';
import { HOME } from '../../src/app/cite.js';

// the fixtures use the engine's whole format, TRX and reactivated events included, so these builds leave nothing out
const buildDataAndFeed = o => buildHeld({ hold: false, ...o });

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FIX = path.join(APP, 'tests/fixtures/wallets');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'financing-wallets-'));
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const json = (...p) => JSON.parse(read(...p));
const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
const text = o => JSON.stringify(o, null, 2) + '\n';
const DATA = build();
const edited = () => { const d = structuredClone(DATA); d.records[0].t = 'An edited statement for the test.'; return d; };

const CURRENT = json(APP, 'feed/manifest.json').version;
const dayAfter = n => { const d = new Date(CURRENT.slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const [D1, D2, D3] = [dayAfter(1), dayAfter(2), dayAfter(3)];

// each wallet file of the feed and the fixture it is copied from
// every fixture is fictitious: entry 999999, wallets W901 onward, addresses holding a 0 so that they fit no chain
const DATA_FIXTURE = { 'wallets.json': 'wallets.fictitious.json', 'wallet_metrics.json': 'wallet_metrics.fictitious.json', 'wallet_changes.json': 'wallet_changes.fictitious.json' };
const SCHEMAS = ['wallets.schema.json', 'wallet_metrics.schema.json', 'wallet_changes.schema.json'];
const fixture = f => read(FIX, f);
const register = () => JSON.parse(fixture(DATA_FIXTURE['wallets.json']));
const measures = () => JSON.parse(fixture(DATA_FIXTURE['wallet_metrics.json']));
const events = () => JSON.parse(fixture(DATA_FIXTURE['wallet_changes.json']));

// a git that answers like a remote: it publishes feedDir as origin/main:feed, the folder of versions included
const remote = feedDir => args => {
  if (args[0] === 'fetch' || args[0] === 'rev-parse') return '';
  if (args[0] === 'ls-tree') {
    const at = args.at(-1);
    if (at === 'feed/versions/') return fs.readdirSync(path.join(feedDir, 'versions')).map(f => `feed/versions/${f}\n`).join('');
    return fs.existsSync(path.join(feedDir, at.replace(/^feed\//, ''))) ? at + '\n' : '';
  }
  const m = /^origin\/main:\.\/feed\/(.+)$/.exec(args[1] || '');
  if (args[0] === 'show' && m && fs.existsSync(path.join(feedDir, m[1]))) return read(feedDir, m[1]);
  throw new Error('fatal: path does not exist');
};
// The committed feed without its wallet files: the same version, evidence and history, the wallet files, their copies and
// the wallets of each change entry left out. While the committed feed holds no wallet files it is that feed byte for
// byte, which the first test checks, so every test starts from a feed with no wallets whether or not the committed one has them.
const TRACKER_VERSION = /^\d{4}-\d{2}-\d{2}(\.\d+)?\.json$/;
function feedWithoutWallets() {
  const dir = tmp(), tracker = json(APP, 'feed/tracker.json');
  const changes = json(APP, 'feed/changes.json').map(({ wallets, ...entry }) => entry);
  const files = feedFiles({ plan: { tracker, changes, version: tracker.about.version }, data: DATA, guide: read(APP, 'src/feed/guide.md'), schema: read(APP, 'src/feed/schema.json') });
  for (const f of fs.readdirSync(path.join(APP, 'feed/versions')).filter(f => TRACKER_VERSION.test(f))) files[`versions/${f}`] ??= read(APP, 'feed/versions', f);
  fs.mkdirSync(path.join(dir, 'feed/versions'), { recursive: true });
  for (const [rel, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, 'feed', rel), t);
  return dir;
}
const BASE = feedWithoutWallets();
// a working copy of the app: the feed sources, and the feed of `from`
function workingCopy(from = BASE) {
  const dir = tmp();
  fs.cpSync(path.join(APP, 'src/feed'), path.join(dir, 'src/feed'), { recursive: true });
  fs.cpSync(path.join(from, 'feed'), path.join(dir, 'feed'), { recursive: true });
  return dir;
}
// the six wallet sources in src/wallets: the fixtures as they are, or the objects given in their place
function putWallets(dir, { wallets, metrics, changes } = {}) {
  const at = path.join(dir, 'src/wallets');
  fs.mkdirSync(path.join(at, 'schemas'), { recursive: true });
  for (const [f, given] of [['wallets.json', wallets], ['wallet_metrics.json', metrics], ['wallet_changes.json', changes]]) {
    fs.writeFileSync(path.join(at, f), given ? text(given) : fixture(DATA_FIXTURE[f]));
  }
  for (const s of SCHEMAS) fs.writeFileSync(path.join(at, 'schemas', s), fixture(s));
}
const source = (dir, f) => read(dir, 'src/wallets', SCHEMAS.includes(f) ? 'schemas' : '', f);
const filesOf = dir => fs.readdirSync(path.join(dir, 'feed'), { recursive: true }).map(f => f.split(path.sep).join('/'))
  .filter(f => fs.statSync(path.join(dir, 'feed', f)).isFile()).sort();
const snap = dir => Object.fromEntries(filesOf(dir).map(f => [f, read(dir, 'feed', f)]));

// origin/main once a version on D1 has published the wallet files over the committed feed
async function publishedWithWallets(given) {
  const origin = workingCopy();
  putWallets(origin, given);
  assert.deepEqual(await buildDataAndFeed({ app: origin, data: DATA, today: D1, git: remote(path.join(BASE, 'feed')) }), { status: 'new', version: D1 });
  return origin;
}

test('no wallet sources leave every feed file as it was', async () => {
  // while the committed feed holds no wallet files, the base these tests build on is that feed byte for byte
  if (!('wallets' in json(APP, 'feed/manifest.json'))) {
    assert.deepEqual(filesOf(BASE), filesOf(APP));
    for (const f of filesOf(APP)) assert.ok(fs.readFileSync(path.join(BASE, 'feed', f)).equals(fs.readFileSync(path.join(APP, 'feed', f))), f);
  }
  for (const empty of [false, true]) {
    const dir = workingCopy();
    if (empty) fs.mkdirSync(path.join(dir, 'src/wallets/schemas'), { recursive: true });
    const r = await buildDataAndFeed({ app: dir, data: DATA, git: remote(path.join(BASE, 'feed')) });
    assert.deepEqual(r, { status: 'unchanged', version: CURRENT });
    assert.deepEqual(filesOf(dir), filesOf(BASE));
    for (const f of filesOf(BASE)) assert.ok(fs.readFileSync(path.join(dir, 'feed', f)).equals(fs.readFileSync(path.join(BASE, 'feed', f))), f);
    assert.ok(fs.readFileSync(path.join(dir, 'llms.txt')).equals(fs.readFileSync(path.join(APP, 'llms.txt'))));
    assert.ok(fs.readFileSync(path.join(dir, 'data.json')).equals(fs.readFileSync(path.join(APP, 'data.json'))));
    assert.equal('wallets' in json(dir, 'feed/manifest.json'), false);
    assert.ok(json(dir, 'feed/changes.json').every(c => !('wallets' in c)));
  }
});

test('a wallet change alone makes a new version', async () => {
  const origin = await publishedWithWallets(), git = remote(path.join(origin, 'feed'));
  const dir = workingCopy(origin);
  putWallets(dir);
  assert.deepEqual(await buildDataAndFeed({ app: dir, data: DATA, today: D2, git }), { status: 'unchanged', version: D1 });
  assert.deepEqual(snap(dir), snap(origin));

  const w = register(), i = w.wallets.findIndex(x => x.id === 'W903');
  w.wallets[i] = { ...w.wallets[i], status: 'delisted', status_since: D2 };
  w.about.counts = { ...w.about.counts, listed: w.about.counts.listed - 1, delisted: w.about.counts.delisted + 1 };
  putWallets(dir, { wallets: w });
  assert.deepEqual(await buildDataAndFeed({ app: dir, data: DATA, today: D2, git }), { status: 'new', version: D2 });
  const [entry, before] = json(dir, 'feed/changes.json');
  assert.deepEqual([entry.version, entry.previous, before.version], [D2, D1, D1]);
  assert.deepEqual(entry.summary.records, { total: DATA.records.length, added: 0, changed: 0, withdrawn: 0 });
  assert.equal(contentHash(json(dir, 'feed/tracker.json')), contentHash(json(origin, 'feed/tracker.json')));
  assert.equal(json(dir, 'feed/tracker.json').about.version, D2);
  assert.equal(read(dir, 'feed/wallets.json'), text(w));
  // the copies of the version before stay as origin published them, beside the new version's own
  for (const f of ['wallets', 'wallet_metrics']) assert.equal(read(dir, `feed/versions/${D1}.${f}.json`), read(origin, `feed/versions/${D1}.${f}.json`), f);
  assert.equal(read(dir, `feed/versions/${D2}.wallets.json`), text(w));
  assert.equal(read(dir, `feed/versions/${D2}.wallet_metrics.json`), fixture(DATA_FIXTURE['wallet_metrics.json']));
  assert.ok(fs.existsSync(path.join(dir, `feed/versions/${D1}.json`)) && fs.existsSync(path.join(dir, `feed/versions/${D2}.json`)));
});

test('the manifest hashes the wallet files and counts them', async () => {
  const dir = workingCopy();
  putWallets(dir);
  // a source saved with CRLF is published and hashed with LF
  const crlf = path.join(dir, 'src/wallets/wallet_changes.json');
  fs.writeFileSync(crlf, read(crlf).replace(/\n/g, '\r\n'));
  assert.deepEqual(await buildDataAndFeed({ app: dir, data: DATA, today: D1, git: remote(path.join(BASE, 'feed')) }), { status: 'new', version: D1 });
  const m = json(dir, 'feed/manifest.json');
  const want = {
    'wallets.json': fixture(DATA_FIXTURE['wallets.json']), 'wallet_metrics.json': fixture(DATA_FIXTURE['wallet_metrics.json']),
    'wallet_changes.json': fixture(DATA_FIXTURE['wallet_changes.json']),
    [`versions/${D1}.wallets.json`]: fixture(DATA_FIXTURE['wallets.json']), [`versions/${D1}.wallet_metrics.json`]: fixture(DATA_FIXTURE['wallet_metrics.json']),
    ...Object.fromEntries(SCHEMAS.map(s => [s, fixture(s)]))
  };
  for (const [f, t] of Object.entries(want)) {
    assert.equal(read(dir, 'feed', f), t, f);
    assert.deepEqual(m.files[f], { sha256: sha(t), bytes: Buffer.byteLength(t, 'utf8') }, f);
  }
  assert.deepEqual(Object.keys(m.files), ['tracker.json', `versions/${D1}.json`, 'changes.json', 'records.csv', 'schema.json', 'guide.md', ...Object.keys(want)]);
  for (const [f, e] of Object.entries(m.files)) assert.equal(e.sha256, sha(read(dir, 'feed', f)), f);
  const reg = register();
  assert.deepEqual(m.wallets, { as_of: reg.about.as_of, method_version: measures().about.method_version, counts: reg.about.counts });
  assert.deepEqual(Object.keys(m), ['version', 'previous', 'published', 'edition', 'format', 'licence', 'licence_url', 'cite', 'home', 'counts', 'wallets', 'files', 'links']);
  assert.deepEqual(Object.entries(m.links).slice(-6), [
    ['wallets', HOME + 'feed/wallets.json'], ['wallet_metrics', HOME + 'feed/wallet_metrics.json'], ['wallet_changes', HOME + 'feed/wallet_changes.json'],
    ['wallets_schema', HOME + 'feed/wallets.schema.json'], ['wallet_metrics_schema', HOME + 'feed/wallet_metrics.schema.json'], ['wallet_changes_schema', HOME + 'feed/wallet_changes.schema.json']
  ]);
});

test('a release keeps the wallet files byte for byte', async () => {
  const git = remote(path.join(BASE, 'feed'));
  const dir = workingCopy();
  putWallets(dir);
  await buildDataAndFeed({ app: dir, data: DATA, today: D1, git });
  const first = snap(dir);
  assert.deepEqual(await buildDataAndFeed({ app: dir, data: DATA, today: D3, git }), { status: 'kept', version: D1 });
  assert.deepEqual(snap(dir), first);

  assert.deepEqual(await buildDataAndFeed({ app: dir, data: DATA, today: D3, release: true, git }), { status: 'released', version: D3 });
  for (const f of ['wallets.json', 'wallet_metrics.json', 'wallet_changes.json', ...SCHEMAS]) {
    assert.equal(read(dir, 'feed', f), first[f], f);
    assert.equal(read(dir, 'feed', f), source(dir, f), f);
  }
  for (const f of ['wallets', 'wallet_metrics']) {
    assert.equal(read(dir, `feed/versions/${D3}.${f}.json`), first[`versions/${D1}.${f}.json`], f);
    assert.equal(fs.existsSync(path.join(dir, `feed/versions/${D1}.${f}.json`)), false, f);
  }
  assert.deepEqual(json(dir, 'feed/changes.json')[0].wallets, JSON.parse(first['changes.json'])[0].wallets);
  const m = json(dir, 'feed/manifest.json');
  for (const [f, e] of Object.entries(m.files)) assert.equal(e.sha256, sha(read(dir, 'feed', f)), f);

  // a wallet file that moves after the pending version was built makes the next build new, released or not
  const moved = workingCopy();
  putWallets(moved);
  await buildDataAndFeed({ app: moved, data: DATA, today: D1, git });
  const w = register();
  w.wallets.find(x => x.id === 'W903').last_checked = `${D2}T02:17:00Z`;
  putWallets(moved, { wallets: w });
  assert.deepEqual(await buildDataAndFeed({ app: moved, data: DATA, today: D2, git }), { status: 'new', version: D2 });
  assert.deepEqual(await buildDataAndFeed({ app: moved, data: DATA, today: D3, release: true, git }), { status: 'released', version: D3 });
  assert.equal(read(moved, `feed/versions/${D3}.wallets.json`), text(w));
  assert.equal(fs.existsSync(path.join(moved, `feed/versions/${D1}.wallets.json`)), false);
});

test('the change entry lists added and changed wallets and new events', async () => {
  // before: W907 not yet listed, W902 still listed as first written, and neither event of its correction in the log
  const before = register();
  before.wallets = before.wallets.filter(w => w.id !== 'W907');
  Object.assign(before.wallets.find(w => w.id === 'W902'), { status: 'listed', status_since: '2026-07-01', replaced_by: null });
  before.about.counts = { ...before.about.counts, wallets: before.wallets.length, listed: before.wallets.filter(w => w.status === 'listed').length, corrected: 0 };
  const beforeLog = events().filter(e => e.id !== 'E914' && e.id !== 'E915');
  const metBefore = measures();
  const origin = await publishedWithWallets({ wallets: before, metrics: metBefore, changes: beforeLog });
  const first = json(origin, 'feed/changes.json')[0];
  assert.deepEqual(first.wallets, { added: before.wallets.map(w => w.id), changed: [], events: beforeLog.map(e => e.id) });

  // after: the full register, W901's figures moved, and only check times moved for W905 and W903
  const after = register();
  after.wallets.find(w => w.id === 'W905').last_checked = `${D2}T02:17:00Z`;
  const metAfter = structuredClone(metBefore), moved = metAfter.wallets.find(m => m.id === 'W901'), checked = metAfter.wallets.find(m => m.id === 'W903');
  moved.flows[0] = { ...moved.flows[0], total_in: '6000000000', transfers_in: 13 };
  Object.assign(checked.window, { to: `${D2}T02:00:00Z`, to_block: 950 });
  checked.provenance = { ...checked.provenance, retrieved: `${D2}T02:17:00Z`, inputs_sha256: '1'.repeat(64) };
  const dir = workingCopy(origin);
  putWallets(dir, { wallets: after, metrics: metAfter, changes: events() });
  assert.deepEqual(await buildDataAndFeed({ app: dir, data: DATA, today: D2, git: remote(path.join(origin, 'feed')) }), { status: 'new', version: D2 });
  const [entry, prior] = json(dir, 'feed/changes.json');
  assert.deepEqual(entry.wallets, { added: ['W907'], changed: ['W901', 'W902'], events: ['E915', 'E914'] });
  assert.deepEqual(Object.keys(entry).at(-1), 'wallets');
  assert.deepEqual(prior, first);

  // an entry that changes no wallet file has no wallets key, and the entries before it stay as they were
  const plain = workingCopy(origin);
  putWallets(plain, { wallets: before, metrics: metBefore, changes: beforeLog });
  assert.deepEqual(await buildDataAndFeed({ app: plain, data: edited(), today: D2, git: remote(path.join(origin, 'feed')) }), { status: 'new', version: D2 });
  const log = json(plain, 'feed/changes.json');
  assert.equal('wallets' in log[0], false);
  assert.deepEqual(log[1], first);
  assert.deepEqual(log.slice(1), json(origin, 'feed/changes.json'));
});

test('a wallet schema changes with the format and keeps the version, as schema.json does', async () => {
  const origin = await publishedWithWallets(), git = remote(path.join(origin, 'feed'));
  const dir = workingCopy(origin);
  putWallets(dir);
  const p = path.join(dir, 'src/wallets/schemas/wallets.schema.json'), s = JSON.parse(read(p));
  s.description += ' Reworded.';
  fs.writeFileSync(p, text(s));
  assert.deepEqual(await buildDataAndFeed({ app: dir, data: DATA, today: D2, git }), { status: 'unchanged', version: D1 });
  assert.equal(read(dir, 'feed/wallets.schema.json'), text(s));
  assert.equal(json(dir, 'feed/manifest.json').files['wallets.schema.json'].sha256, sha(text(s)));
  assert.equal(read(dir, 'feed/changes.json'), read(origin, 'feed/changes.json'));
});

test('the build stops on a partial set of wallet files, a file its schema refuses, and a published id that is gone', async () => {
  const git = remote(path.join(BASE, 'feed'));
  const part = workingCopy();
  putWallets(part);
  fs.rmSync(path.join(part, 'src/wallets/wallet_changes.json'));
  await assert.rejects(buildDataAndFeed({ app: part, data: DATA, today: D1, git }), /src\/wallets lacks wallet_changes\.json/);

  const bad = workingCopy(), w = register();
  w.wallets[0].status = 'gone';
  putWallets(bad, { wallets: w });
  await assert.rejects(buildDataAndFeed({ app: bad, data: DATA, today: D1, git }), /src\/wallets\/wallets\.json does not match its schema/);

  const origin = await publishedWithWallets(), later = remote(path.join(origin, 'feed'));
  const lostWallet = workingCopy(origin), fewer = register();
  fewer.wallets = fewer.wallets.filter(x => x.id !== 'W907');
  putWallets(lostWallet, { wallets: fewer });
  await assert.rejects(buildDataAndFeed({ app: lostWallet, data: DATA, today: D2, git: later }), new RegExp(`W907 was published in ${D1} and is missing from wallets\\.json`));
  const lostEvent = workingCopy(origin);
  putWallets(lostEvent, { changes: events().filter(e => e.id !== 'E915') });
  await assert.rejects(buildDataAndFeed({ app: lostEvent, data: DATA, today: D2, git: later }), new RegExp(`E915 was published in ${D1} and is missing from wallet_changes\\.json`));
  await assert.rejects(buildDataAndFeed({ app: workingCopy(origin), data: DATA, today: D2, git: later }), new RegExp(`${D1} published the wallet files and src/wallets has none`));
});

test('the guide names every field of the wallet files and states their rules', () => {
  const guide = read(APP, 'src/feed/guide.md'), llms = read(APP, 'src/feed/llms.txt');
  const fields = new Set();
  const walk = n => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== 'object') return;
    if (n.properties) for (const k of Object.keys(n.properties)) fields.add(k);
    Object.values(n).forEach(walk);
  };
  for (const s of SCHEMAS) walk(JSON.parse(fixture(s)));
  assert.ok(fields.size > 80);
  for (const f of fields) assert.ok(guide.includes('`' + f + '`'), f);
  for (const v of ['listed', 'delisted', 'corrected', 'amended', 'frozen', 'released', 'destroyed', 'outflow', 'reactivated', 'none', 'privacy_coin', 'format_mismatch',
    'not_covered_yet', 'ofac_action', 'lists_history', 'snapshot', 'usdt_contract', 'chain', 'entry', 'linked', 'day', 'second']) assert.ok(guide.includes('`' + v + '`'), v);
  for (const s of ['The tracker publishes only addresses an authority has listed, never addresses it infers.', 'FAQ 562', 'https://ofac.treasury.gov/faqs/562',
    'is a floor', 'strings of digits in base units', '`decimals` in `about.assets`', 'one USDT is one US dollar', 'start of the listing day in UTC',
    'negative when Tether froze', 'never exceeds 1', 'staked TRX', 'voting rewards', 'hold no transaction hash', 'versions/<version>.wallets.json',
    'versions/<version>.wallet_metrics.json', 'left out of the totals, the listing and freeze splits, the intra-cluster flows and the transfer counts, and are counted in `excluded`',
    'Balances and the share denominator include the zero-value and lookalike transfers, and never spam.']) assert.ok(guide.includes(s), s);
  assert.equal(guide.includes('left out of every flow'), false);
  assert.ok(guide.indexOf('## 10. Listed wallets') > 0 && guide.indexOf('## 10. Listed wallets') < guide.indexOf('## 11. Search API and MCP'));
  for (const f of ['wallets.json', 'wallet_metrics.json', 'wallet_changes.json']) assert.ok(llms.includes(f), f);
  assert.ok(llms.includes('(' + HOME + 'feed/wallets.json)'));
});

test('every wallet fixture is fictitious', () => {
  const fixtures = fs.readdirSync(FIX).filter(f => !f.endsWith('.schema.json'));
  assert.deepEqual(fixtures.sort(), Object.values(DATA_FIXTURE).sort());
  const w = register(), m = measures(), e = events();
  assert.match(w.about.title, /^FICTITIOUS TEST DATA/);
  assert.match(m.about.units, /^FICTITIOUS TEST DATA/);
  const refs = [...w.wallets.flatMap(x => [x.listing.entry_ref, x.group_link.target_ref]), ...m.entries.map(x => x.entry_ref), ...e.map(x => x.entry_ref)].filter(Boolean);
  for (const r of refs) assert.match(r, /^99999\d$/);
  for (const x of [...w.wallets.map(x => x.listing.entry_name), ...m.entries.map(x => x.entry_name)]) assert.match(x, /^FICTITIOUS /);
  for (const x of w.wallets) {
    assert.match(x.id, /^W9\d\d$/);
    assert.equal(x.group, 'test');
    for (const a of [x.address, x.listed_as]) assert.ok(a.startsWith('TEST0') && a.includes('0'), a);
  }
  // a 0 is outside base58, so no fixture string has the shape of a Tron, Bitcoin or Monero address, and none is an EVM address
  for (const f of fixtures) assert.equal(/\b[13T][1-9A-HJ-NP-Za-km-z]{25,43}\b|\b[48][1-9A-HJ-NP-Za-km-z]{94}\b|\b0x[0-9a-fA-F]{40}\b/.test(fixture(f)), false, f);
});

// The last gate before a public push: the files hold addresses only where an authority listed them, and contracts only
// as the counted assets. Any other string shaped like an address (a counterparty, a cash-out, a hand-typed one) fails.
const B58 = '[1-9A-HJ-NP-Za-km-z]', EDGE = ['(?<![A-Za-z0-9])', '(?![A-Za-z0-9])'];
const SHAPES = {
  tron: new RegExp(`${EDGE[0]}T${B58}{33}${EDGE[1]}`, 'g'),
  evm: new RegExp(`${EDGE[0]}0x[0-9a-fA-F]{40}${EDGE[1]}`, 'g'),
  monero: new RegExp(`${EDGE[0]}[48]${B58}{94}${EDGE[1]}`, 'g'),
  bitcoin: new RegExp(`${EDGE[0]}(?:[13]${B58}{25,34}|bc1[ac-hj-np-z02-9]{11,71})${EDGE[1]}`, 'g')
};
test('every address-shaped string in the built wallet files is a listed address or a counted contract', () => {
  const feed = path.join(APP, 'feed'), versions = path.join(feed, 'versions');
  const names = ['wallets.json', 'wallet_metrics.json', 'wallet_changes.json'].filter(f => fs.existsSync(path.join(feed, f))).map(f => path.join(feed, f));
  if (fs.existsSync(versions)) for (const f of fs.readdirSync(versions)) if (/\.(wallets|wallet_metrics)\.json$/.test(f)) names.push(path.join(versions, f));
  if (!names.length) return;
  const allowed = new Set();
  for (const f of names) {
    const j = JSON.parse(read(f));
    // the register's wallets each hold their own address; the measures' about.assets hold the contracts
    for (const w of Array.isArray(j.wallets) ? j.wallets : []) if (w && w.listing && typeof w.address === 'string') allowed.add(w.address);
    for (const a of (j.about && j.about.assets) || []) if (a && typeof a.contract === 'string') allowed.add(a.contract);
  }
  assert.ok(allowed.size > 0, 'the wallet files list no address');
  const strays = [];
  for (const f of names) {
    const raw = read(f);
    for (const [shape, re] of Object.entries(SHAPES)) for (const m of raw.matchAll(re)) {
      // a run of digits is no Bitcoin address; one with a letter in it is shaped like one
      if (shape === 'bitcoin' && !/[A-Za-z]/.test(m[0])) continue;
      if (!allowed.has(m[0])) strays.push(`${path.relative(feed, f)}: ${shape} ${m[0].slice(0, 6)}...${m[0].slice(-4)}`);
    }
  }
  assert.deepEqual(strays, []);
});

test('the address guard sees a string shaped like an address, and passes a hash', () => {
  const sample = { tron: 'T' + 'Q'.repeat(33), evm: '0x' + 'a'.repeat(40), monero: '4' + 'A'.repeat(94), bitcoin: '1' + 'A'.repeat(30) };
  for (const [shape, a] of Object.entries(sample)) assert.equal([...`{"x": "${a}"}`.matchAll(SHAPES[shape])].length, 1, shape);
  for (const re of Object.values(SHAPES)) assert.equal([...`{"tx": "${'a1'.repeat(32)}"}`.matchAll(re)].length, 0);
});

// ---------- what the tracker leaves out: TRX figures and reactivated events ----------
const heldWallets = () => ({ metrics: JSON.parse(holdMetrics(fixture(DATA_FIXTURE['wallet_metrics.json']))), changes: JSON.parse(holdEvents(fixture(DATA_FIXTURE['wallet_changes.json']))) });
const putHeld = dir => {
  putWallets(dir, heldWallets());
  const p = path.join(dir, 'src/wallets/schemas/wallet_metrics.schema.json');
  fs.writeFileSync(p, holdSchema(read(p)));
};
const trxIn = m => [...m.wallets, ...m.entries].flatMap(x => x.flows).filter(f => f.asset === 'TRX').length;

test('the build stops while src/wallets holds TRX figures or reactivated events', async () => {
  assert.ok(trxIn(measures()) > 0 && events().some(e => e.type === 'reactivated'), 'the fixtures must hold both for this to prove anything');
  const dir = workingCopy(), git = remote(path.join(BASE, 'feed'));
  putWallets(dir);
  await assert.rejects(buildHeld({ app: dir, data: DATA, today: D1, git }), /TRX figures and reactivated events.*feed-hold/);
});
test('the first build that leaves them out clears the saved copies and the log, and keeps the rest', async () => {
  const origin = await publishedWithWallets(), gone = events().filter(e => e.type === 'reactivated').map(e => e.id);
  assert.ok(json(origin, 'feed/changes.json')[0].wallets.events.some(id => gone.includes(id)));
  const dir = workingCopy(origin);
  putHeld(dir);
  assert.deepEqual(await buildHeld({ app: dir, data: DATA, today: D2, git: remote(path.join(origin, 'feed')) }), { status: 'new', version: D2 });
  for (const f of ['wallet_metrics.json', `versions/${D1}.wallet_metrics.json`, `versions/${D2}.wallet_metrics.json`]) {
    const m = json(dir, 'feed', f);
    assert.equal(trxIn(m), 0, f);
    assert.deepEqual(m.wallets.map(w => w.flows), measures().wallets.map(w => w.flows.filter(x => x.asset !== 'TRX')), f);
  }
  assert.deepEqual(json(dir, 'feed/wallet_changes.json'), events().filter(e => e.type !== 'reactivated'));
  const [entry, before] = json(dir, 'feed/changes.json'), was = json(origin, 'feed/changes.json')[0];
  assert.deepEqual([entry.wallets.added, entry.wallets.events], [[], []]);
  assert.deepEqual(before, { ...was, wallets: { ...was.wallets, events: was.wallets.events.filter(id => !gone.includes(id)) } });
  assert.equal(read(dir, `feed/versions/${D1}.wallets.json`), read(origin, `feed/versions/${D1}.wallets.json`));
  // once that is published, a later build changes nothing
  const next = workingCopy(dir);
  putHeld(next);
  assert.deepEqual(await buildHeld({ app: next, data: DATA, today: D3, git: remote(path.join(dir, 'feed')) }), { status: 'unchanged', version: D2 });
  assert.deepEqual(snap(next), snap(dir));
});
test('no wallet file of the committed feed or its sources holds a TRX figure or a reactivated event', () => {
  const metrics = [path.join(APP, 'src/wallets/wallet_metrics.json'), path.join(APP, 'feed/wallet_metrics.json'),
    ...fs.readdirSync(path.join(APP, 'feed/versions')).filter(f => f.endsWith('.wallet_metrics.json')).map(f => path.join(APP, 'feed/versions', f))];
  assert.ok(metrics.length > 20);
  for (const f of metrics) assert.equal(trxIn(json(f)), 0, f);
  const log = [path.join(APP, 'src/wallets/wallet_changes.json'), path.join(APP, 'feed/wallet_changes.json')];
  for (const f of log) assert.equal(json(f).some(e => e.type === 'reactivated'), false, f);
  const known = new Set(json(log[1]).map(e => e.id));
  for (const c of json(APP, 'feed/changes.json')) for (const id of c.wallets?.events || []) assert.ok(known.has(id), id);
});
