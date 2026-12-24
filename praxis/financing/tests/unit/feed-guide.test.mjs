import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from '../../scripts/build-data.mjs';
import { HOME } from '../../src/app/cite.js';
import { hits } from '../../scripts/copy-rules.mjs';
import { toTracker } from '../../scripts/feed-shape.mjs';
import { diffTrackers, RECORD_FIELDS } from '../../scripts/feed-diff.mjs';

const read = f => fs.readFileSync(new URL('../../src/feed/' + f, import.meta.url), 'utf8');
const guide = read('guide.md'), llms = read('llms.txt');
const T = toTracker(build(), { version: '2026-12-04', previous: null });
const change = diffTrackers(null, T);

// the one past version the guide names, for the records it re-sourced in place before the feed went public
const RESOURCED = ['2026-12-03.2', '2026-12-03.3'];
const history = JSON.parse(fs.readFileSync(new URL('../../feed/changes.json', import.meta.url), 'utf8'));

// OFAC FAQ 562 is a name and never a count: the count check reads each file with it taken out.
// So is the number of a record (R205): the check takes record numbers out as well.
const FAQ_562 = /https:\/\/ofac\.treasury\.gov\/faqs\/562(?!\d)|FAQ 562(?!\d)/g;
const RECORD_NO = /\bR\d{3,}\b/g;
// A year written as a year is no count either: the tracker held 2,023 records on the day the guide spoke of evidence from 2023.
const YEAR = /(?:\b(?:from|since|newer than)\s+|_than_|\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+)20\d\d(?!\d)(?!\s+(?:records|sources))/g;
const holdsCount = (text, n) => new RegExp('(?<![\\d.])' + n + '(?![\\d])').test(text.replace(FAQ_562, '').replace(RECORD_NO, '').replace(YEAR, ''));

const keysOf = rows => rows.flatMap(r => Object.keys(r));
test('the guide names every field of tracker.json', () => {
  const fields = [...Object.keys(T), ...Object.keys(T.about), ...Object.keys(T.about.counts), ...Object.keys(T.records[0]),
    ...Object.keys(T.group_methods[0]), ...Object.keys(T.sources[0]), ...Object.keys(T.places[0]), ...Object.keys(T.place_names[0]),
    ...Object.keys(T.groups[0]), ...Object.keys(T.methods[0]), ...Object.keys(T.mechanisms[0]), ...Object.keys(T.mechanism_source),
    ...Object.keys(T.scales), ...Object.keys(T.limits), ...Object.keys(T.movements[0]), ...Object.keys(T.flows[0]), ...Object.keys(T.gaps[0]),
    ...Object.keys(T.scales.weights[0]), ...Object.keys(T.scales.reach[0]), ...Object.keys(T.scales.grades[0]), ...Object.keys(T.scales.evidence[0]),
    ...Object.keys(T.limits.how_to_read[0]), ...keysOf(T.records.filter(r => r.headline).map(r => r.headline)), ...keysOf(T.records.map(r => r.place).filter(Boolean)),
    ...keysOf(T.records.flatMap(r => r.named)),
    'reason', 'withdrawn_in', 'place', 'word', 'old', 'new', 'summary', 'fields'];
  for (const f of new Set(fields)) assert.ok(guide.includes('`' + f + '`'), f);
});
test('the guide names the fields of the change log', () => {
  for (const f of ['version', 'previous', 'date', 'note', ...Object.keys(change)]) assert.ok(guide.includes('`' + f + '`'), f);
});
test('the guide names every file of the feed', () => {
  for (const f of ['manifest.json', 'tracker.json', 'changes.json', 'records.csv', 'schema.json', 'guide.md', 'llms.txt', 'versions/']) assert.ok(guide.includes(f), f);
});
test('the guide states the rules that keep the evidence intact', () => {
  for (const s of ['never a dollar amount', 'If-None-Match', 'ten minutes', 'query string', 'CC BY 4.0', 'tied_to_place', 'out of community reach',
    'Republic of the Congo', 'Lake Chad Basin', 'Gulf of Aden', 'Paga and Pô', 'date_precision', 'mechanism_for_group', '2026-12-03', '<version>',
    'never stands for', 'no address yet']) assert.ok(guide.includes(s), s);
});
test('neither file holds a count, a live version or the word GCERF', () => {
  for (const [name, text] of [['guide', guide], ['llms', llms]]) {
    assert.equal(/GCERF/i.test(text), false, name);
    assert.deepEqual(hits(text), [], name);
    assert.equal(/\b\d{4}-\d{2}-\d{2}\.\d\b/.test(RESOURCED.reduce((t, v) => t.split(v).join(''), text)), false, name + ' names a live version');
    for (const n of Object.values(T.about.counts)) if (n > 99) assert.equal(holdsCount(text, n), false, name + ' holds ' + n);
  }
});
test('the count check passes over OFAC FAQ 562 and still finds 562 anywhere else', () => {
  assert.ok(guide.includes('FAQ 562') && guide.includes('https://ofac.treasury.gov/faqs/562'));
  assert.equal(/(?<![\d.])562(?!\d)/.test(guide), true, 'the guide names the FAQ, so a plain search finds 562');
  assert.equal(holdsCount(guide, 562), false);
  assert.equal(holdsCount(guide + '\nThe tracker holds 562 records.\n', 562), true);
  assert.equal(holdsCount('Read https://ofac.treasury.gov/faqs/5620 next.', 5620), true);
  assert.equal(holdsCount('R205 was re-sourced in place.', 205), false);
  assert.equal(holdsCount('R205 is one of 205 sources.', 205), true);
});
test('the count check passes over a year written as a year and still finds the same number as a count', () => {
  for (const s of ['evidence from 2023 or earlier', 'over $1.4 million since 2023', 'the first on 11 May 2023', 'nothing newer than 2023', '`nothing_newer_than_2023`']) assert.equal(holdsCount(s, 2023), false, s);
  for (const s of ['The tracker holds 2023 records.', 'one of 2023 sources', 'chosen from 2023 records', '2023 in all']) assert.equal(holdsCount(s, 2023), true, s);
});
test('the guide leaves out the terms only the build knows', () => {
  for (const s of ['--release', 'The build stops', 'pending version', 'calls it a cell']) assert.equal(guide.includes(s), false, s);
  assert.equal(/\bcells?\b/i.test(guide), false, 'cell');
});
test('the guide names every summary text, and the reading notes and headline labels among them', () => {
  for (const s of ['`description`', '`basis`', '`lever`', '`precedent`', '`indicator`', '`note`', '`take`', '`convert`', '`statement`', '`title`', '`detail`',
    '`headline.label`', '`affiliation`', '`theatre`', '`limits.how_to_read`', '`mechanism_source.text`', 'attribute it to the tracker with `about.cite`']) assert.ok(guide.includes(s), s);
  for (const s of ['tracker\'s own summaries', 'headline labels', 'gap titles', '`about.cite`']) assert.ok(llms.includes(s), s);
});
test('the guide counts the headline amounts the page features', () => {
  assert.equal(T.records.filter(r => r.headline).length, 7);
  assert.ok(guide.includes('Set on seven records only'));
});
test('the guide names the records the past versions re-sourced in place', () => {
  const entry = v => {
    const e = history.find(c => c.version === v);
    assert.ok(e && history[0].version !== v, 'a past version, never the newest');
    return e.records.changed.filter(c => c.fields.source);
  };
  assert.deepEqual(entry(RESOURCED[0]).map(c => c.id), ['R203', 'R221', 'R226']);
  assert.deepEqual(entry(RESOURCED[0]).map(c => c.fields.source.old + ' to ' + c.fields.source.new), ['fincen to ofacisil22', 'mt1988 to mt35', 'ntfra26 to mt35']);
  assert.deepEqual(entry(RESOURCED[1]).map(c => c.id), ['R130', 'R205', 'R241']);
  assert.ok(guide.includes('six records were re-sourced in place: R203, R221 and R226 in version `' + RESOURCED[0] + '`, and R130, R205 and R241 in version `' + RESOURCED[1] + '`.'));
});
test('the guide lists every column of records.csv and the fields the change log compares', () => {
  const head = fs.readFileSync(new URL('../../feed/records.csv', import.meta.url), 'utf8').split('\r\n')[0].split(',').map(c => c.replace(/"/g, ''));
  assert.equal(head.length, 18);
  for (const c of head) assert.ok(guide.includes('| `' + c + '` |'), c);
  for (const f of RECORD_FIELDS) assert.ok(guide.includes('`' + f + '`'), f);
  for (const s of ['`date|source`', 'on or after that date', 'position in `changes.json`', '`sources.changed`', '`places.changed`']) assert.ok(guide.includes(s), s);
});
test('the guide cites R001 from its own source line', () => {
  const r = T.records.find(x => x.id === 'R001'), s = T.sources.find(x => x.id === r.source);
  assert.ok(guide.includes(s.cite));
  assert.ok(guide.includes('version <version>. ' + HOME));
});
test('llms.txt opens with its title and links the guide and the manifest by full address', () => {
  assert.equal(llms.split('\n')[0], '# Terrorism Financing Tracker');
  assert.ok(llms.includes('\n> How armed groups in Africa and Asia raise and move money'));
  for (const f of ['feed/guide.md', 'feed/manifest.json', 'feed/tracker.json', 'feed/changes.json', 'feed/records.csv']) assert.ok(llms.includes(HOME + f), f);
  assert.ok(llms.includes('## Data') && llms.includes('## Pages'));
  for (const p of ['', 'ledger/', 'limits/']) assert.ok(llms.includes('(' + HOME + p + ')'), p);
  assert.ok(llms.includes('never dollar amounts'));
  assert.ok(llms.endsWith('\n') && !llms.includes('\r'));
});
