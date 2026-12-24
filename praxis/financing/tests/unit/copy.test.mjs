import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BANNED, hits, literals, comments, withoutAddresses } from '../../scripts/copy-rules.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
test('every pattern fires on a sample it must catch', () => {
  for (const s of ['it sits', 'rather than', 'carries', 'stretched thin', 'the clearest', 'a \u2014 b', 'a \u2013 b', 'a \u2192 b', 'genuinely', 'honestly', 'straightforward', 'big, not small']) {
    assert.ok(hits(s).length > 0, s);
  }
  assert.deepEqual(hits('Raise, use, move, store, manage, obscure.'), []);
});
test('literals reads strings and skips comments', () => {
  assert.deepEqual(literals('const a = "x y"; // "no"\n/* "no" */ const b = `z`;'), ['x y', 'z']);
});

// A headline is quoted as its publisher printed it. Each one that breaks a rule is listed here word for word, so the
// rules still hold for every other title and for everything the tracker writes itself.
const HEADLINES = ['Denmark high court rules Dane in IS was spy, not jihadist'];
// only as the whole title of a source, or as the title inside its citation line
const inCite = (t, h) => t.split('"cite":"').map((p, i) => i ? p.slice(0, p.indexOf('"')).replace(`. ${h}. `, '. ') + p.slice(p.indexOf('"')) : p).join('"cite":"');
const ours = s => HEADLINES.reduce((t, h) => inCite(t.replaceAll(`"title":${JSON.stringify(h)}`, '"title":""'), h), withoutAddresses(s));
test('a listed headline is a real source title that breaks a rule, and only that title is let through', () => {
  const titles = Object.values(JSON.parse(fs.readFileSync(path.join(APP, 'data.json'), 'utf8')).sources).map(s => s.title);
  for (const h of HEADLINES) { assert.ok(titles.includes(h), h); assert.ok(hits(h).length > 0, h); }
  assert.deepEqual(hits(ours(`{"title":${JSON.stringify(HEADLINES[0])}}`)), []);
  assert.equal(hits(ours(`{"statement":${JSON.stringify(HEADLINES[0])}}`)).length, 1);
  assert.equal(hits(ours('{"title":"A spy, not a jihadist"}')).length, 1);
  assert.deepEqual(hits(ours(`{"cite":"AFP. ${HEADLINES[0]}. 2 September 2025. "}`)), []);
  assert.equal(hits(ours('{"cite":"AFP. A spy, not a jihadist. 2 September 2025. "}')).length, 1);
});
test('data strings obey the copy rules', () => {
  const all = fs.readFileSync(path.join(APP, 'data.json'), 'utf8');
  assert.deepEqual(hits(ours(all)), []);
});
test('a web address is left out of the copy rules, and the words around it are not', () => {
  assert.deepEqual(hits(withoutAddresses('"url":"https://x.org/five-for-carrying-out","t":"Paid"')), []);
  assert.equal(hits(withoutAddresses('"url":"https://x.org/a","t":"It carries cash"')).length, 1);
  assert.equal(hits(withoutAddresses('https://x.org/a carries cash')).length, 1);
});
// the layout, the partials and the eight pages built from them
const PAGE_FILES = [...fs.readdirSync(path.join(APP, 'src/pages')).map(f => 'src/pages/' + f),
  'index.html', ...['sources', 'places', 'mechanisms', 'signals', 'ledger', 'limits', 'elsewhere'].map(p => p + '/index.html')];
test('the layout, the partials and the built pages obey the copy rules', () => {
  assert.ok(PAGE_FILES.length >= 17);
  for (const f of PAGE_FILES) assert.deepEqual(hits(fs.readFileSync(path.join(APP, f), 'utf8')), [], f);
});
test('every string literal in src/app obeys the copy rules', () => {
  const dir = path.join(APP, 'src/app');
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter(x => x.endsWith('.js')) : []) {
    for (const s of literals(fs.readFileSync(path.join(dir, f), 'utf8'))) assert.deepEqual(hits(s), [], f);
  }
});
// The film: what it says, what it sets on screen and what its sources say of themselves. The figures it shows come from
// the data and are checked there (tests/unit/film.test.mjs holds the narration, the captions and the type to the rules).
test('every string literal and comment in src/film obeys the copy rules', () => {
  const dir = path.join(APP, 'src/film'), files = fs.readdirSync(dir).filter(x => x.endsWith('.js'));
  assert.ok(files.length >= 7);
  const bad = [];
  for (const f of files) { const src = fs.readFileSync(path.join(dir, f), 'utf8'); for (const s of [...literals(src), ...comments(src)]) for (const h of hits(s)) bad.push(f + ': ' + h); }
  for (const h of hits(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'))) bad.push('index.html: ' + h);
  assert.deepEqual(bad, []);
});
test('comments and README obey the dash and arrow rules', () => {
  const files = ['README.md', 'FILM-BRIEF.md', ...['src/app', 'src/film', 'src/stage', 'src/shared', 'src/data', 'src/styles', 'scripts'].flatMap(d => fs.existsSync(path.join(APP, d)) ? fs.readdirSync(path.join(APP, d)).filter(x => /\.(js|mjs|css|md)$/.test(x)).map(x => d + '/' + x) : [])];
  for (const f of files) { if (!fs.existsSync(path.join(APP, f))) continue; const t = fs.readFileSync(path.join(APP, f), 'utf8'); assert.equal(/[\u2013\u2014\u2190-\u21ff]/.test(t), false, f); }
});
test('comments reads comments and skips strings', () => {
  assert.deepEqual(comments('const a = "// no"; // yes\n/* also */ const b = `/* no */`;'), [' yes', ' also ']);
});
// the name given to each test, suite or case: the first string passed to test, it or describe
const testNames = src => [...src.matchAll(/\b(?:test|it|describe)\s*\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)].map(m => m[2]);
test('comments and test names in tests and scripts obey the copy rules', () => {
  const files = ['tests/unit', 'tests/browser', 'scripts'].flatMap(d => fs.readdirSync(path.join(APP, d)).filter(x => /\.m?js$/.test(x)).map(x => d + '/' + x));
  assert.ok(files.length > 20);
  const bad = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(APP, f), 'utf8');
    for (const s of [...comments(src), ...testNames(src)]) for (const h of hits(s)) bad.push(`${f}: ${h}`);
  }
  assert.deepEqual(bad, []);
});
test('GCERF appears only as a cited source', () => {
  const D = JSON.parse(fs.readFileSync(path.join(APP, 'data.json'), 'utf8'));
  const strip = structuredClone(D); strip.sources.gcerf.org = '';
  for (const r of [...strip.records, ...(strip.withdrawn || []), ...strip.movements]) if (r.s === 'gcerf') r.t = '';
  assert.equal(JSON.stringify(strip).includes('GCERF'), false);
  for (const f of PAGE_FILES) assert.equal(/GCERF/.test(fs.readFileSync(path.join(APP, f), 'utf8')), false, f);
});

// The feed: its sources, and the files built from them once they exist (feed/*, llms.txt)
const exists = f => fs.existsSync(path.join(APP, f));
const feedSources = () => ['src/feed/guide.md', 'src/feed/llms.txt', 'src/feed/schema.json', 'src/data/notes.mjs'].filter(exists);
const feedBuilt = () => [...(exists('feed') ? walk(path.join(APP, 'feed')).map(f => path.relative(APP, f).split(path.sep).join('/')) : []), ...(exists('llms.txt') ? ['llms.txt'] : [])];
function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]); }

// The current state of the built feed: the history files keep what each version published, so only the files that
// change with each version, and the newest change entry, are held to the rules of today.
const CURRENT_FEED = ['feed/tracker.json', 'feed/manifest.json', 'feed/records.csv', 'feed/guide.md', 'llms.txt'];
function currentFeedTexts() {
  if (!exists('feed/changes.json')) return [];
  const newest = JSON.parse(fs.readFileSync(path.join(APP, 'feed/changes.json'), 'utf8'))[0];
  return [...CURRENT_FEED.filter(exists).map(f => [f, fs.readFileSync(path.join(APP, f), 'utf8')]), ['feed/changes.json[0]', JSON.stringify(newest)]];
}

test('the feed sources and the current built feed obey the copy rules', () => {
  assert.ok(feedSources().length >= 2);
  const bad = [];
  for (const f of feedSources()) {
    const text = fs.readFileSync(path.join(APP, f), 'utf8');
    for (const h of hits(f.endsWith('.mjs') ? [...literals(text), ...comments(text)].join('\n') : text)) bad.push(`${f}: ${h}`);
  }
  const current = currentFeedTexts();
  if (exists('feed/changes.json')) assert.equal(current.length, CURRENT_FEED.length + 1);
  for (const [f, text] of current) for (const h of hits(ours(text))) bad.push(`${f}: ${h}`);
  assert.deepEqual(bad, []);
});

// GCERF may stay in a feed JSON file only as the org of its source and in statements of what it cites. Everything
// the source's own records, withdrawn entries and movements say, and the change entries for them, is blanked by structure.
const blankFor = (list, gcerf) => (list || []).forEach(x => { if (gcerf(x)) for (const k of ['statement', 'cite', 'org', 'title']) if (k in x) x[k] = ''; });
export function gcerfLeaks(json, citing = new Set()) {
  const j = structuredClone(json);
  const entries = Array.isArray(j) ? j : null;
  if (entries) {
    for (const e of entries) {
      for (const k of ['added', 'removed']) for (const m of e.movements?.[k] || []) if (m.source === 'gcerf') m.statement = '';
      for (const c of e.movements?.changed || []) if (String(c.key).endsWith('|gcerf')) c.fields = {};
      for (const c of e.records?.changed || []) if (c.source === 'gcerf' || citing.has(c.id)) c.fields = {};
      for (const w of e.records?.withdrawn || []) if (citing.has(w.id)) w.reason = '';
      for (const s of e.sources?.changed || []) if (s.id === 'gcerf') s.fields = {};
      for (const s of e.sources?.removed || []) if (s.id === 'gcerf') s.org = '';
    }
  } else if (j.sources) {
    blankFor(j.sources, s => s.id === 'gcerf');
    blankFor(j.records, r => r.source === 'gcerf');
    blankFor(j.withdrawn, r => r.source === 'gcerf');
    blankFor(j.movements, m => m.source === 'gcerf');
  }
  return JSON.stringify(j).includes('GCERF');
}
export function gcerfCitingIds(tracker) { return new Set([...tracker.records, ...tracker.withdrawn].filter(r => r.source === 'gcerf').map(r => r.id)); }
export function csvLeaks(csv, citing) {
  const rows = csv.split(/\r?\n(?="R\d+")/).filter(row => !citing.has((/^"?(R\d+)"?/.exec(row) || [])[1]));
  return rows.join('\n').includes('GCERF');
}

test('the GCERF guard passes a feed built in memory and catches a leak', async () => {
  const { build } = await import('../../scripts/build-data.mjs');
  const { toTracker } = await import('../../scripts/feed-shape.mjs');
  const { diffTrackers } = await import('../../scripts/feed-diff.mjs');
  const { toCSV } = await import('../../src/app/csv.js');
  const { createModel } = await import('../../src/app/model.js');
  const data = build(), T = toTracker(data, { version: '2026-12-04', previous: null }), citing = gcerfCitingIds(T);
  assert.ok(citing.size > 0 && JSON.stringify(T).includes('GCERF'));
  assert.equal(gcerfLeaks(T), false);
  assert.equal(gcerfLeaks([{ version: '2026-12-04', ...diffTrackers(null, T) }], citing), false);
  assert.equal(csvLeaks(toCSV(data.records, createModel(data)), citing), false);
  const leak = structuredClone(T); leak.places[0].description = 'GCERF says so';
  assert.equal(gcerfLeaks(leak), true);
  assert.equal(csvLeaks('"No","Source"\r\n"R999","GCERF"', citing), true);
});
test('GCERF stays out of the feed guide, llms.txt and every built feed file but as a cited source', () => {
  for (const f of ['src/feed/guide.md', 'src/feed/llms.txt', 'src/feed/schema.json', 'src/data/notes.mjs'].filter(exists)) assert.equal(/GCERF/.test(fs.readFileSync(path.join(APP, f), 'utf8')), false, f);
  const built = feedBuilt(); if (!built.length) return;
  const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
  const citing = new Set();
  for (const f of built.filter(x => /^feed\/(tracker|versions\/\d{4}-\d{2}-\d{2}(\.\d+)?)\.json$/.test(x))) for (const id of gcerfCitingIds(JSON.parse(read(f)))) citing.add(id);
  for (const f of built) {
    if (f === 'llms.txt' || f === 'feed/guide.md') assert.equal(/GCERF/.test(read(f)), false, f);
    else if (f === 'feed/records.csv') assert.equal(csvLeaks(read(f), citing), false, f);
    else if (f.endsWith('.json') && f !== 'feed/schema.json') assert.equal(gcerfLeaks(JSON.parse(read(f)), citing), false, f);
    else assert.equal(/GCERF/.test(read(f)), false, f);
  }
});
