// Which version a build is, and the files of the feed. Pure: nothing passed in is mutated, every result is built new,
// so the same plan and data always give the same bytes.
import { createHash } from 'node:crypto';
import { createModel } from '../src/app/model.js';
import { toCSV } from '../src/app/csv.js';
import { HOME, citeText } from '../src/app/cite.js';
import { toTracker, contentHash } from './feed-shape.mjs';
import { diffTrackers, recordChanged } from './feed-diff.mjs';

const ID = /^(\d{4}-\d{2}-\d{2})(?:\.(\d+))?$/;

export function parseVersion(v) {
  const m = ID.exec(String(v));
  return m ? { date: m[1], n: m[2] ? +m[2] : 1 } : null;
}
export function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  return x.date < y.date ? -1 : x.date > y.date ? 1 : x.n - y.n;
}
// the day's own id when it is free, else .2, .3 after the highest used that day
export function nextVersion(today, used) {
  const sameDay = used.map(parseVersion).filter(p => p && p.date === today);
  return sameDay.length ? `${today}.${Math.max(...sameDay.map(p => p.n)) + 1}` : today;
}

const versionsOf = base => (base?.changes || []).map(c => c.version);

// The wallet files the engine exports, as the feed names them. The three data files are published content: a change to
// one makes a new version. The three schemas change with the format, as schema.json does, and make no version.
export const WALLET_DATA = ['wallets.json', 'wallet_metrics.json', 'wallet_changes.json'];
export const WALLET_SCHEMAS = ['wallets.schema.json', 'wallet_metrics.schema.json', 'wallet_changes.schema.json'];
export const WALLET_FILES = [...WALLET_DATA, ...WALLET_SCHEMAS];

const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
// A text file as Pages serves it: git stores the feed sources with LF, so a CRLF an editor saved never reaches a hash.
export const lf = text => text.replace(/\r\n/g, '\n');

// True when the wallet data files are the ones a manifest hashed. A manifest with no wallet files and no wallet
// files to publish count as the same.
function sameWallets(manifest, wallets) {
  return WALLET_DATA.every(f => (manifest?.files?.[f]?.sha256 ?? null) === (wallets ? sha(lf(wallets[f])) : null));
}

// The view of a wallet that a change is read from. The check times move on every run and change nothing.
const registerView = w => { const { last_checked, ...rest } = w; return rest; };
const measuresView = m => { const { window, provenance, ...rest } = m; return { ...rest, window: { from: window.from, from_block: window.from_block } }; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The wallets and events version V adds or changes against the wallet files of the version before it, in file order.
// A wallet id or an event id is never removed once published, so one that is gone stops the comparison and names it.
export function walletChanges(prev, next, prevVersion) {
  if (!next) throw new Error(`Version ${prevVersion} published the wallet files and src/wallets has none. A published wallet file is never removed: copy the engine's export back into src/wallets.`);
  const parse = t => t && { register: JSON.parse(t['wallets.json']).wallets, measures: JSON.parse(t['wallet_metrics.json']).wallets, events: JSON.parse(t['wallet_changes.json']) };
  const was = parse(prev), now = parse(next);
  const ids = rows => new Set(rows.map(r => r.id));
  if (was) {
    const kept = { wallets: ids(now.register), events: ids(now.events) };
    for (const w of was.register) if (!kept.wallets.has(w.id)) throw new Error(`${w.id} was published in ${prevVersion} and is missing from wallets.json. A wallet keeps its id for good: a listing that ends is marked delisted or corrected.`);
    for (const e of was.events) if (!kept.events.has(e.id)) throw new Error(`${e.id} was published in ${prevVersion} and is missing from wallet_changes.json. An event keeps its id for good.`);
  }
  const byId = rows => new Map((rows || []).map(r => [r.id, r]));
  const before = byId(was?.register), measuredBefore = byId(was?.measures), measured = byId(now.measures);
  const view = (m, id) => m.has(id) ? measuresView(m.get(id)) : null;
  const known = ids(was?.events || []);
  return {
    added: now.register.filter(w => !before.has(w.id)).map(w => w.id),
    changed: now.register.filter(w => before.has(w.id) && (!same(registerView(before.get(w.id)), registerView(w)) || !same(view(measuredBefore, w.id), view(measured, w.id)))).map(w => w.id),
    events: now.events.filter(e => !known.has(e.id)).map(e => e.id)
  };
}

// added / updated / withdrawn_in for version V, given the tracker published before it
function historyFor(V, draft, prev) {
  const was = new Map((prev?.records || []).map(r => [r.id, r]));
  const wasWithdrawn = new Map((prev?.withdrawn || []).map(w => [w.id, w]));
  const added = {}, updated = {}, withdrawnIn = {};
  for (const r of draft.records) {
    const old = was.get(r.id);
    added[r.id] = old ? old.added : V;
    updated[r.id] = old && !recordChanged(old, r) ? old.updated : V;
  }
  for (const w of draft.withdrawn) withdrawnIn[w.id] = wasWithdrawn.get(w.id)?.withdrawn_in ?? V;
  return { added, updated, withdrawnIn };
}

// the tracker and change entry of version V against base. The entry lists the wallets only when a wallet file changed.
function makeVersion(data, base, V, notes, wallets) {
  const prev = base?.tracker ?? null, previous = prev ? prev.about.version : null;
  const draft = toTracker(data, { version: V, previous });
  const tracker = toTracker(data, { version: V, previous, ...historyFor(V, draft, prev) });
  const moved = sameWallets(base?.manifest, wallets) ? {} : { wallets: walletChanges(base?.wallets ?? null, wallets, previous) };
  const entry = { version: V, previous, date: V.slice(0, 10), note: notes[V] ?? null, ...diffTrackers(prev, tracker), ...moved };
  return { tracker, changes: [entry, ...(base?.changes || [])] };
}

function assertNoneMissing(data, base) {
  const have = new Set([...data.records, ...(data.withdrawn || [])].map(r => r.id));
  for (const r of [...base.tracker.records, ...base.tracker.withdrawn]) {
    if (!have.has(r.id)) throw new Error(`${r.id} was published in ${base.tracker.about.version} and is missing. Withdraw it with withdrawn: "<reason>" in place of deleting it. If origin/main has records this branch lacks, pull origin/main first.`);
  }
}

// the pending entry with the note for its version, nothing else touched
function withNote(pending, notes) {
  const [first, ...rest] = pending.changes;
  return { tracker: pending.tracker, changes: [{ ...first, note: notes[pending.tracker.about.version] ?? null }, ...rest] };
}

// the pending entry under a new id: only the dated fields change
function redate(pending, V, notes) {
  const old = pending.tracker.about.version, swap = v => v === old ? V : v;
  const t = pending.tracker;
  const tracker = {
    ...t,
    about: { ...t.about, version: V, published: V.slice(0, 10), cite: citeText({ edition: t.about.edition, version: V }) },
    records: t.records.map(r => ({ ...r, added: swap(r.added), updated: swap(r.updated) })),
    withdrawn: t.withdrawn.map(w => ({ ...w, withdrawn_in: swap(w.withdrawn_in) }))
  };
  const [first, ...rest] = pending.changes;
  return { tracker, changes: [{ ...first, version: V, date: V.slice(0, 10), note: notes[V] ?? null }, ...rest] };
}

// base and pending may hold `manifest`, the manifest they were published with, and base may hold `wallets`, the texts
// of its wallet data files. `wallets` is the texts of the six wallet files to publish, or null when there are none.
export function planFeed({ data, base, pending = null, today, release = false, version = null, notes = {}, wallets = null }) {
  if (version) return { status: 'new', version, ...makeVersion(data, base, version, notes, wallets) };
  if (base) assertNoneMissing(data, base);
  const V = nextVersion(today, versionsOf(base));
  const next = makeVersion(data, base, V, notes, wallets);
  if (base && contentHash(next.tracker) === contentHash(base.tracker) && sameWallets(base.manifest, wallets)) {
    return { status: 'unchanged', version: base.tracker.about.version, tracker: base.tracker, changes: base.changes };
  }
  const fits = pending && pending.tracker.about.previous === (base?.tracker.about.version ?? null) && contentHash(pending.tracker) === contentHash(next.tracker)
    && sameWallets(pending.manifest, wallets);
  if (fits && !release) return { status: 'kept', version: pending.tracker.about.version, ...withNote(pending, notes) };
  if (fits && pending.tracker.about.version === V) return { status: 'kept', version: V, ...withNote(pending, notes) };
  if (fits) return { status: 'released', version: V, ...redate(pending, V, notes) };
  return { status: 'new', version: V, ...next };
}

// The wallet files as the feed publishes them: the three data files, the current version's copies of the register and
// the measures (the change log keeps every event, so it needs no copy), then the schemas. Each is the source after LF.
function walletFeed(wallets, version) {
  const t = Object.fromEntries(WALLET_FILES.map(f => [f, lf(wallets[f])]));
  return {
    'wallets.json': t['wallets.json'], 'wallet_metrics.json': t['wallet_metrics.json'], 'wallet_changes.json': t['wallet_changes.json'],
    [`versions/${version}.wallets.json`]: t['wallets.json'], [`versions/${version}.wallet_metrics.json`]: t['wallet_metrics.json'],
    ...Object.fromEntries(WALLET_SCHEMAS.map(f => [f, t[f]]))
  };
}
// What the manifest says of the wallet files: their time, their method and their counts, as the files give them.
function walletAbout(wallets) {
  const register = JSON.parse(wallets['wallets.json']).about, measures = JSON.parse(wallets['wallet_metrics.json']).about;
  return { as_of: register.as_of, method_version: measures.method_version, counts: register.counts };
}
const walletLinks = () => ({
  wallets: HOME + 'feed/wallets.json', wallet_metrics: HOME + 'feed/wallet_metrics.json', wallet_changes: HOME + 'feed/wallet_changes.json',
  wallets_schema: HOME + 'feed/wallets.schema.json', wallet_metrics_schema: HOME + 'feed/wallet_metrics.schema.json', wallet_changes_schema: HOME + 'feed/wallet_changes.schema.json'
});

export function feedFiles({ plan, data, guide, schema, wallets = null }) {
  const { tracker, changes, version } = plan, a = tracker.about;
  const trackerText = JSON.stringify(tracker);
  const files = {
    'tracker.json': trackerText,
    [`versions/${version}.json`]: trackerText,
    'changes.json': JSON.stringify(changes, null, 2) + '\n',
    'records.csv': toCSV(data.records, createModel(data)),
    'schema.json': lf(schema),
    'guide.md': lf(guide),
    ...(wallets ? walletFeed(wallets, version) : {})
  };
  const manifest = {
    version, previous: a.previous, published: a.published, edition: a.edition, format: a.format, licence: a.licence, licence_url: a.licence_url,
    cite: a.cite, home: a.home, counts: a.counts,
    ...(wallets ? { wallets: walletAbout(wallets) } : {}),
    files: Object.fromEntries(Object.entries(files).map(([path, text]) => [path, { sha256: sha(text), bytes: Buffer.byteLength(text, 'utf8') }])),
    links: {
      tracker: HOME + 'feed/tracker.json', version_file: HOME + `feed/versions/${version}.json`, changes: HOME + 'feed/changes.json',
      csv: HOME + 'feed/records.csv', schema: HOME + 'feed/schema.json', guide: HOME + 'feed/guide.md', llms: HOME + 'llms.txt', page: HOME,
      ...(wallets ? walletLinks() : {})
    }
  };
  return { ...files, 'manifest.json': JSON.stringify(manifest, null, 2) + '\n' };
}
