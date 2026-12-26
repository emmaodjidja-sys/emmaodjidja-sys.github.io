import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { build } from '../../scripts/build-data.mjs';
import { createModel } from '../../src/app/model.js';
import { HOME } from '../../src/app/cite.js';
import { BANNED } from '../../scripts/copy-rules.mjs';
import { FORMAT, toTracker, contentOf, contentHash, feedMethodId, sourceCite } from '../../scripts/feed-shape.mjs';
import { RECORDS, SOURCES, CITED, CELLS, TIED, WITHDRAWN } from '../counts.mjs';

const schema = JSON.parse(fs.readFileSync(new URL('../../src/feed/schema.json', import.meta.url), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: true });
const fresh = () => structuredClone(build());
const data = fresh();
const T = toTracker(data, { version: '2026-12-04', previous: '2026-12-03.3' });
const rec = id => T.records.find(x => x.id === id);

test('tracker.json validates against the schema', () => {
  const ok = ajv.validate(schema, T);
  assert.ok(ok, JSON.stringify(ajv.errors?.slice(0, 5)));
});
test('the schema names its own address and refuses stray fields where it matters', () => {
  assert.equal(schema.$id, HOME + 'feed/schema.json');
  assert.equal(FORMAT, 1);
  const bad = structuredClone(T); bad.records[0].extra = 1;
  assert.equal(ajv.validate(schema, bad), false);
  const worse = structuredClone(T); worse.records[0].grade = 'D';
  assert.equal(ajv.validate(schema, worse), false);
  const ver = structuredClone(T); ver.about.version = 'tomorrow';
  assert.equal(ajv.validate(schema, ver), false);
});
test('the schema holds a group region to the two in use and a method precedent to null', () => {
  assert.deepEqual([...new Set(T.groups.map(g => g.region))].sort(), ['africa', 'asia']);
  for (const region of ['europe', null]) {
    const t = structuredClone(T); t.groups[0].region = region;
    assert.equal(ajv.validate(schema, t), false, String(region));
  }
  const p = structuredClone(T); p.methods[0].precedent = 'A precedent.';
  assert.equal(ajv.validate(schema, p), false);
  assert.ok(T.group_methods.every(c => Number.isInteger(c.newest_evidence_year) && c.records.length > 0));
});
test('R001 reads as the spec shows it', () => {
  const r = rec('R001');
  assert.deepEqual({ ...r, statement: undefined, named: undefined }, { id: 'R001', url: HOME + 'ledger/#record/R001', statement: undefined,
    groups: ['jnim'], method: 'kfr', mechanism: 'raise', second_mechanism: null, mechanism_for_group: null, step: 'take', figure: '22 cases',
    period: 'May to Oct 2025', evidence_year: 2025, headline: null, caution: null, case: false,
    place: { id: 'bamako', name: 'Bamako', countries: ['Mali'], region: null, border: false }, named: undefined,
    source: 'mt37', outcome_sources: [], grade: 'A', added: '2026-12-04', updated: '2026-12-04' });
  assert.equal(r.statement, data.records[0].t);
});
test('every group-method agrees with the page model', () => {
  const X = createModel(data);
  assert.deepEqual(T.group_methods.map(x => x.id), Object.keys(data.cells));
  for (const gm of T.group_methods) {
    const c = X.cellInfo(gm.group, gm.method);
    assert.equal(gm.weight, c.w, gm.id);
    assert.equal(gm.weight_label, c.wLabel, gm.id);
    assert.equal(gm.evidence, c.mode, gm.id);
    assert.equal(gm.newest_evidence_year, c.newest, gm.id);
    assert.equal(gm.reach, c.reach, gm.id);
    assert.equal(gm.pays_out, c.out, gm.id);
    assert.deepEqual(gm.records, c.recs.map(r => r.id), gm.id);
    assert.equal(gm.url, HOME + 'sources/#file/' + gm.id);
  }
});
test('precedent and indicator show only from reach 1, as the page does', () => {
  const X = createModel(data), gm = id => T.group_methods.find(x => x.id === id);
  assert.equal(gm('jnim:toll').reach, 0);
  assert.equal(gm('jnim:toll').precedent, null); assert.equal(gm('jnim:toll').indicator, null);
  const shown = T.group_methods.filter(x => x.reach >= 1 && (X.cellInfo(x.group, x.method).precedent || X.cellInfo(x.group, x.method).indicator));
  assert.ok(shown.length > 0);
  for (const x of shown) { const c = X.cellInfo(x.group, x.method); assert.equal(x.precedent, c.precedent || null, x.id); assert.equal(x.indicator, c.indicator || null, x.id); }
  assert.ok(T.group_methods.filter(x => x.reach < 1).every(x => x.precedent === null && x.indicator === null));
});
test('counts', () => assert.deepEqual(T.about.counts, { records: RECORDS, withdrawn: WITHDRAWN, sources: SOURCES, sources_cited: CITED, groups: 17, methods: 18,
  group_methods: CELLS, places: 34, tied_to_place: TIED, movements: 28, flows: 30, gaps: 13 }));
test('the group-level kinds are scale and spending', () => {
  assert.deepEqual(T.methods.slice(-2).map(m => [m.id, m.kind]), [['scale', 'group_level'], ['spending', 'group_level']]);
  assert.equal(T.methods.length, 18);
  assert.equal(T.methods.find(m => m.id === 'scale').default_reach, null);
  assert.ok(T.records.every(r => !r.method.startsWith('_')));
  assert.ok(T.records.some(r => r.method === 'spending') && T.records.some(r => r.method === 'scale'));
  assert.equal(feedMethodId('_scale'), 'scale'); assert.equal(feedMethodId('_spend'), 'spending'); assert.equal(feedMethodId('tax'), 'tax');
});
test('the border places reach the records', () => {
  assert.deepEqual(rec('R027').place.countries, ['Ghana', 'Burkina Faso']); assert.equal(rec('R027').place.border, true);
  assert.deepEqual([rec('R038').place.region, rec('R038').place.countries], ['Lake Chad Basin', []]);
  assert.equal(rec('R115').place.region, 'Gulf of Aden');
});
test('a partial source date keeps its precision', () => {
  const year = T.sources.find(s => s.date.length === 4), month = T.sources.find(s => s.date.length === 7), day = T.sources.find(s => s.date.length === 10);
  assert.equal(year.date_precision, 'year'); assert.ok(year.cite.includes('. ' + year.date + '. https'));
  assert.equal(month.date_precision, 'month'); assert.equal(day.date_precision, 'day');
  assert.equal(sourceCite({ org: 'UN Monitoring Team', title: '38th report (S/2026/651)', date: '2026-08-10', url: 'https://x.org/a.pdf' }),
    'UN Monitoring Team. 38th report (S/2026/651). 10 August 2026. https://x.org/a.pdf');
  assert.equal(sourceCite({ org: 'O', title: 'T', date: '2025-12', url: 'https://x.org' }), 'O. T. December 2025. https://x.org');
  assert.deepEqual(T.sources.map(s => s.id), T.sources.map(s => s.id).slice().sort());
});
test('a cite line adds no full stop after a title or org that already ends in one, or in ? ! : or ;', () => {
  assert.equal(sourceCite({ org: 'Org Inc.', title: 'Who pays?', date: '2025', url: 'https://x.org' }), 'Org Inc. Who pays? 2025. https://x.org');
  assert.equal(sourceCite({ org: 'O', title: 'Money:', date: '2025-12', url: 'https://x.org' }), 'O. Money: December 2025. https://x.org');
  for (const end of ['!', ';', '.']) assert.equal(sourceCite({ org: 'O', title: 'T' + end, date: '2025', url: 'https://x.org' }), `O. T${end} 2025. https://x.org`, end);
});
test('a method publishes no precedent, since the page shows none for a method on its own', () => {
  assert.ok(data.methods.some(m => m.precedent), 'the data holds method precedents');
  assert.ok(T.methods.every(m => m.precedent === null));
  assert.ok(ajv.validate(schema, T));
});
test('the content hash ignores the version fields and nothing else', () => {
  const U = toTracker(fresh(), { version: '2030-01-01', previous: '2029-12-31', added: { R001: '2001-01-01' } });
  assert.equal(contentHash(U), contentHash(T));
  const d = fresh(); d.records[0].t += ' More.'; assert.notEqual(contentHash(toTracker(d, { version: '2026-12-04', previous: null })), contentHash(T));
  assert.equal(contentOf(T).about.version, undefined);
  assert.equal(contentOf(T).records[0].added, undefined);
  assert.equal(T.records[0].added, '2026-12-04');
});
test('the same input gives the same bytes', () => {
  assert.equal(JSON.stringify(toTracker(fresh(), { version: '2026-12-04', previous: '2026-12-03.3' })), JSON.stringify(T));
});
test('a data.json from before withdrawn and version still shapes', () => {
  const old = fresh(); delete old.withdrawn; old.version = '2026-01-01';
  const O = toTracker(old, { version: '2026-12-04', previous: null });
  assert.equal(O.about.counts.withdrawn, 0); assert.deepEqual(O.withdrawn, []);
  const none = fresh(); none.withdrawn = [];
  assert.equal(contentHash(O), contentHash(toTracker(none, { version: '2026-12-04', previous: null })));
});
test('a withdrawn record keeps its reason and the version that withdrew it', () => {
  const d = fresh(); const r = { ...d.records[5], withdrawn: 'Repeats R005.' }; d.records = d.records.filter(x => x.id !== r.id); d.withdrawn = [r];
  const W = toTracker(d, { version: '2026-12-04', previous: null, withdrawnIn: { [r.id]: '2026-12-02' } });
  assert.deepEqual(W.withdrawn.map(x => [x.id, x.reason, x.withdrawn_in]), [[r.id, 'Repeats R005.', '2026-12-02']]);
  assert.equal(W.about.counts.withdrawn, 1);
  assert.ok(ajv.validate(schema, W), JSON.stringify(ajv.errors?.slice(0, 5)));
});
test('mechanisms, scales and limits read as the page does', () => {
  assert.deepEqual(T.mechanisms.map(m => m.id), ['raise', 'use', 'move', 'store', 'manage', 'obscure', 'response']);
  assert.deepEqual(T.mechanisms.at(-1), { id: 'response', name: 'Response', definition: "What states and others do against a group's money: listings, seizures, prosecutions." });
  assert.deepEqual(T.mechanism_source, { text: data.frame.t, label: data.frame.label, url: data.frame.u });
  assert.equal(T.scales.weights.length, 5); assert.equal(T.scales.reach.length, 4);
  assert.deepEqual(T.scales.cautions.map(c => c.id), ['single', 'contested', 'old']);
  assert.deepEqual(T.limits.how_to_read.map(x => x.term), ['Scope', 'Weights', 'Evidence ink', 'Community reach', 'Mechanisms', 'Source grades']);
  const X = createModel(data), live = Object.keys(data.cells).map(k => X.cellInfo(...k.split(':'))).filter(c => c.w > 0);
  assert.deepEqual(T.limits.press_or_single, live.filter(c => c.mode === 'screen').map(c => c.key));
  assert.deepEqual(T.limits.nothing_newer_than_2023, live.filter(c => c.mode === 'ring').map(c => c.key));
});
// the reading notes say what the data holds: every weight on the scale, the seventh mechanism, and the ink as modeOf decides it
test('the reading notes are true of the data', () => {
  const note = term => T.limits.how_to_read.find(x => x.term === term).text;
  assert.match(note('Weights'), /^Five weights, from 0 to 4\. For raising money: no income recorded, reported, regular, major, main\. For moving it: not recorded, reported, in use, and main channel at both 3 and 4\./);
  assert.deepEqual(T.scales.weights.map(w => w.value), [0, 1, 2, 3, 4]);
  for (const w of T.scales.weights) assert.ok(note('Weights').toLowerCase().includes(w.label.toLowerCase().replace(/ source$/, '')), w.label);
  // a channel reads its weight from channel_label, and both 3 and 4 read main channel
  for (const w of T.scales.weights) assert.ok(note('Weights').toLowerCase().includes(w.channel_label.toLowerCase()), w.channel_label);
  assert.deepEqual(T.scales.weights.slice(3).map(w => w.channel_label), ['Main channel', 'Main channel']);
  // the rows that pay out are network transfers at 0, they read the pays-out label, and the note names it
  assert.match(note('Weights'), /Where a group's network transfers go out, the row reads pays out to other groups, at 0\./);
  assert.ok(note('Weights').toLowerCase().includes(T.scales.pays_out_label.toLowerCase()));
  const out = T.group_methods.filter(c => c.pays_out);
  assert.ok(out.length >= 1);
  for (const c of out) assert.deepEqual([c.method, c.weight, c.weight_label], ['net', 0, T.scales.pays_out_label], c.id);
  assert.equal(data.methods.find(m => m.id === 'net').n, 'Network transfers');
  assert.ok(T.records.some(r => r.mechanism === 'response'));
  assert.match(note('Mechanisms'), /one of six mechanisms, or under a seventh, response,/);
  assert.match(note('Evidence ink'), /^Solid: at least one official or research record from 2024 or later, flagged neither single nor contested\. Screened: evidence from 2024 or later, all of it press, a single account or contested; an older official or research record leaves it screened\. Ring: nothing newer than 2023\.$/);
  assert.deepEqual(T.scales.evidence.map(e => e.means), ['At least one official or research record not flagged single or contested, with evidence from 2024 or later.',
    'Evidence from 2024 or later, all of it press, a single account or contested. An older official or research record leaves it screened.', 'Nothing newer than 2023.']);
  // the short labels say the same, solid and screened in the same order: what the evidence is, then that it is recent
  assert.deepEqual(T.scales.evidence.map(e => e.label), ['Official or research, recent', 'Press, single or contested, recent', '2023 or older']);
  // a screened assessment can hold an official or research record from before 2024: etim:gift holds R278 (2025, single) beside R454 (2009, official)
  const X = createModel(data), c = X.cellInfo('etim', 'gift');
  assert.equal(c.mode, 'screen');
  assert.ok(c.recs.some(r => r.y < 2024 && X.gradeOf(r) !== 'C' && r.flag !== 'single' && r.flag !== 'contested'));
});
test('the gold price vendor is in no source list or count of the feed', () => {
  assert.equal(T.sources.some(s => s.id === 'av' || /alpha ?vantage/i.test(s.org)), false);
  assert.equal(JSON.stringify(T).includes('Alpha Vantage'), false);
  assert.equal(T.about.counts.sources, Object.keys(data.sources).length);
});
test('flows and places keep their ends', () => {
  assert.deepEqual(T.flows[0].from, { place: data.flows[0].a });
  const coord = T.flows.find(f => f.to.lat !== undefined);
  assert.deepEqual(Object.keys(coord.to), ['name', 'lat', 'lon']);
  assert.equal(T.places.length, 34); assert.equal(T.places[0].url, HOME + 'places/#place/' + T.places[0].id);
  assert.equal(T.places.reduce((n, p) => n + p.records, 0), TIED);
});
test('every string the feed adds obeys the copy rules', () => {
  const src = fs.readFileSync(new URL('../../scripts/feed-shape.mjs', import.meta.url), 'utf8') + fs.readFileSync(new URL('../../src/feed/schema.json', import.meta.url), 'utf8');
  for (const re of BANNED) assert.ok(!re.test(src), String(re));
});
test('a record and a withdrawal name the sources for what happened next, and every other record gives an empty list', () => {
  assert.deepEqual(rec('R1289').outcome_sources, ['ku344023', 'ku350180', 'ku347225']); assert.deepEqual(rec('R001').outcome_sources, []);
  assert.deepEqual(T.withdrawn.map(w => [w.id, w.outcome_sources]), [['R797', ['shahidi211127']], ['R923', ['trib1622476']], ['R926', ['nation240723']], ['R1104', ['andrialive241012']],
    ['R1129', ['ecojur26dec']], ['R1251', ['arabtimes180130', 'arabtimes180412']], ['R1252', ['almonitor250902']], ['R1344', []]]);
  assert.equal(T.sources.find(s => s.id === 'ku350180').records, 1); assert.equal(rec('R1289').grade, 'C'); assert.equal(rec('R805').grade, 'A');
  const old = structuredClone(T); old.records.forEach(r => { delete r.outcome_sources; }); old.withdrawn.forEach(r => { delete r.outcome_sources; });
  assert.ok(ajv.validate(schema, old), 'a version from before the field still fits the schema');
});
