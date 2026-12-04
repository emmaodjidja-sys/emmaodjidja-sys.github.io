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

// the tracker and change entry of version V against base
function makeVersion(data, base, V, notes) {
  const prev = base?.tracker ?? null, previous = prev ? prev.about.version : null;
  const draft = toTracker(data, { version: V, previous });
  const tracker = toTracker(data, { version: V, previous, ...historyFor(V, draft, prev) });
  const entry = { version: V, previous, date: V.slice(0, 10), note: notes[V] ?? null, ...diffTrackers(prev, tracker) };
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

export function planFeed({ data, base, pending = null, today, release = false, version = null, notes = {} }) {
  if (version) return { status: 'new', version, ...makeVersion(data, base, version, notes) };
  if (base) assertNoneMissing(data, base);
  const V = nextVersion(today, versionsOf(base));
  const next = makeVersion(data, base, V, notes);
  if (base && contentHash(next.tracker) === contentHash(base.tracker)) {
    return { status: 'unchanged', version: base.tracker.about.version, tracker: base.tracker, changes: base.changes };
  }
  const fits = pending && pending.tracker.about.previous === (base?.tracker.about.version ?? null) && contentHash(pending.tracker) === contentHash(next.tracker);
  if (fits && !release) return { status: 'kept', version: pending.tracker.about.version, ...withNote(pending, notes) };
  if (fits && pending.tracker.about.version === V) return { status: 'kept', version: V, ...withNote(pending, notes) };
  if (fits) return { status: 'released', version: V, ...redate(pending, V, notes) };
  return { status: 'new', version: V, ...next };
}

const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
// A text file as Pages serves it: git stores the feed sources with LF, so a CRLF an editor saved never reaches a hash.
export const lf = text => text.replace(/\r\n/g, '\n');

export function feedFiles({ plan, data, guide, schema }) {
  const { tracker, changes, version } = plan, a = tracker.about;
  const trackerText = JSON.stringify(tracker);
  const files = {
    'tracker.json': trackerText,
    [`versions/${version}.json`]: trackerText,
    'changes.json': JSON.stringify(changes, null, 2) + '\n',
    'records.csv': toCSV(data.records, createModel(data)),
    'schema.json': lf(schema),
    'guide.md': lf(guide)
  };
  const manifest = {
    version, previous: a.previous, published: a.published, edition: a.edition, format: a.format, licence: a.licence, licence_url: a.licence_url,
    cite: a.cite, home: a.home, counts: a.counts,
    files: Object.fromEntries(Object.entries(files).map(([path, text]) => [path, { sha256: sha(text), bytes: Buffer.byteLength(text, 'utf8') }])),
    links: {
      tracker: HOME + 'feed/tracker.json', version_file: HOME + `feed/versions/${version}.json`, changes: HOME + 'feed/changes.json',
      csv: HOME + 'feed/records.csv', schema: HOME + 'feed/schema.json', guide: HOME + 'feed/guide.md', llms: HOME + 'llms.txt', page: HOME
    }
  };
  return { ...files, 'manifest.json': JSON.stringify(manifest, null, 2) + '\n' };
}
