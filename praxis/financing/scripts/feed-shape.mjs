// The shape of tracker.json: the evidence as outside readers take it. Everything is read from the page data
// handed in, plus the labels and rules the page itself uses, so an older data.json shapes to its own content.
import { createHash } from 'node:crypto';
import { createModel, citesOf } from '../src/app/model.js';
import { W_LABEL, W_LABEL_CH, R_LABEL, GRADE_LABEL, MODE_LABEL, MECH_LABEL, STEP_LABEL, READING } from '../src/app/strings.js';
import { MONTHS } from '../src/app/util.js';
import { HOME, citeText } from '../src/app/cite.js';
import { placeNames, hubPlace, namedIn } from './feed-places.mjs';
import { GROUP_ALIASES, METHOD_ALIASES } from './feed-aliases.mjs';

export const FORMAT = 1;
const LICENCE_URL = 'https://creativecommons.org/licenses/by/4.0/';
const RESPONSE = { id: 'response', name: MECH_LABEL.response, definition: "What states and others do against a group's money: listings, seizures, prosecutions." };

export const feedMethodId = m => m === '_scale' ? 'scale' : m === '_spend' ? 'spending' : m;
const orNull = v => (v === undefined || v === null || v === '') ? null : v;

// "Org. Title. 10 August 2026. URL", with the month or the bare year for a partial date. A part that already ends
// in a stop, a question mark, an exclamation mark, a colon or a semicolon takes no full stop after it.
export function sourceCite(s) {
  const p = String(s.date).split('-');
  const when = p.length === 1 ? p[0] : p.length === 2 ? `${MONTHS[+p[1] - 1]} ${p[0]}` : `${+p[2]} ${MONTHS[+p[1] - 1]} ${p[0]}`;
  const parts = [s.org, s.title, when, s.url].filter(Boolean);
  return parts.map((x, i) => i === parts.length - 1 ? x : x + (/[.?!:;]$/.test(x) ? ' ' : '. ')).join('');
}
const precision = d => String(d).length === 10 ? 'day' : String(d).length === 7 ? 'month' : 'year';

const scalesOf = () => ({
  weight_note: 'A weight is this edition\'s reading of the sources. It is never a dollar amount.',
  weights: W_LABEL.map((label, value) => ({ value, label, channel_label: W_LABEL_CH[value] })),
  pays_out_label: 'Pays out to other groups',
  reach: R_LABEL.map((label, value) => ({ value, label })),
  grades: [['A', 'UN bodies, FATF, governments.'], ['B', 'Research organisations.'], ['C', 'Press, or one unconfirmed account.']]
    .map(([grade, means]) => ({ grade, label: GRADE_LABEL[grade], means })),
  evidence: [['solid', 'At least one official or research record not flagged single or contested, with evidence from 2024 or later.'],
    ['screen', 'Evidence from 2024 or later, all of it press, a single account or contested. An older official or research record leaves it screened.'], ['ring', 'Nothing newer than 2023.']]
    .map(([id, means]) => ({ id, label: MODE_LABEL[id], means })),
  cautions: [['single', 'Single account.'], ['contested', 'Estimates differ.'], ['old', 'Older evidence.']].map(([id, label]) => ({ id, label })),
  steps: ['take', 'convert'].map(id => ({ id, label: STEP_LABEL[id] }))
});

const groupsOf = (data, counts) => data.groups.map(g => ({
  id: g.id, name: g.n, full_name: orNull(g.full), affiliation: orNull(g.aff), theatre: orNull(g.th), region: orNull(g.reg),
  aliases: GROUP_ALIASES[g.id] || [], records: counts.group[g.id] || 0, url: HOME + 'sources/#group/' + g.id
}));

// The page's method panel shows the lever and the indicator and never a precedent, so a method's precedent is null.
// A precedent reaches readers only through a group-method at reach 1 or above.
const methodsOf = (data, counts) => [
  ...data.methods.map(m => ({
    id: m.id, name: m.n, short: orNull(m.short), kind: m.kind, default_reach: orNull(m.level), take: orNull(m.take), convert: orNull(m.convert),
    lever: orNull(m.lever), precedent: null, indicator: orNull(m.indicator), aliases: METHOD_ALIASES[m.id] || [], records: counts.method[m.id] || 0
  })),
  ...[['scale', 'Scale of income'], ['spending', 'Spending']].map(([id, name]) => ({
    id, name, short: null, kind: 'group_level', default_reach: null, take: null, convert: null, lever: null, precedent: null, indicator: null,
    aliases: METHOD_ALIASES[id] || [], records: counts.method[id] || 0
  }))
];

const sourcesOf = (data, X) => Object.keys(data.sources).sort().map(id => {
  const s = data.sources[id];
  return {
    id, org: s.org, title: s.title, date: s.date, date_precision: precision(s.date), grade: s.grade, grade_label: GRADE_LABEL[s.grade], url: s.url,
    records: data.records.filter(r => citesOf(r).includes(id)).length, movements: data.movements.filter(m => m.s === id).length,
    cite: sourceCite(s), tracker_url: HOME + 'ledger/#source/' + id
  };
});

const placesOf = (data) => data.hubs.map(h => ({
  id: h.id, name: h.n, ...hubPlace(h), kind: h.kind, lat: h.lat, lon: h.lon, description: orNull(h.d), group_methods: h.cells,
  records: data.records.filter(r => r.hub === h.id).length, url: HOME + 'places/#place/' + h.id
}));

// the page shows a precedent and an indicator only from reach 1 up, so the feed does the same
const groupMethodsOf = (data, X) => Object.keys(data.cells).map(key => {
  const [g, m] = key.split(':'), c = X.cellInfo(g, m), meta = data.cells[key];
  return {
    id: key, group: g, method: m, weight: c.w, weight_label: c.wLabel, evidence: c.mode, evidence_label: MODE_LABEL[c.mode], newest_evidence_year: c.newest,
    reach: c.reach, reach_label: R_LABEL[c.reach], reach_from: meta.reach != null ? 'assessed' : 'method default', basis: c.basis,
    lever: orNull(c.lever), precedent: c.reach >= 1 ? orNull(c.precedent) : null, indicator: c.reach >= 1 ? orNull(c.indicator) : null, note: orNull(c.note), pays_out: c.out,
    records: c.recs.map(r => r.id), url: HOME + 'sources/#file/' + key
  };
});

const recordsOf = (data, X, names, meta) => data.records.map(r => {
  const hub = r.hub ? data.hubs.find(h => h.id === r.hub) : null, p = hub ? hubPlace(hub) : null;
  return {
    id: r.id, url: HOME + 'ledger/#record/' + r.id, statement: r.t, groups: r.g, method: feedMethodId(r.m), mechanism: r.st,
    second_mechanism: orNull(r.also), mechanism_for_group: r.stg || null, step: orNull(r.step), figure: orNull(r.fig), period: orNull(r.per),
    evidence_year: r.y, headline: r.big ? { value: r.big.v, figure: r.big.fig, label: r.big.lab } : null, caution: orNull(r.flag), case: r.case === true,
    place: hub ? { id: hub.id, name: hub.n, countries: p.countries, region: p.region, border: p.border } : null,
    named: namedIn(r.t, names), source: r.s, outcome_sources: r.s2 || [], grade: X.gradeOf(r),
    added: meta.added?.[r.id] || meta.version, updated: meta.updated?.[r.id] || meta.version
  };
});

const endOf = (e, name) => typeof e === 'string' ? { place: e } : { name: orNull(name), lat: e[0], lon: e[1] };

export function toTracker(data, meta) {
  const X = createModel(data), names = placeNames(data.hubs, data.groups), withdrawn = data.withdrawn || [];
  const counts = { group: {}, method: {} };
  for (const r of data.records) { for (const g of r.g) counts.group[g] = (counts.group[g] || 0) + 1; const m = feedMethodId(r.m); counts.method[m] = (counts.method[m] || 0) + 1; }
  const groupMethods = groupMethodsOf(data, X), live = groupMethods.filter(c => c.weight > 0);
  const records = recordsOf(data, X, names, meta), places = placesOf(data), sources = sourcesOf(data, X);
  const fr = data.frame;
  return {
    about: {
      title: 'Terrorism Financing Tracker', publisher: 'PRAXIS', version: meta.version, previous: meta.previous ?? null, published: meta.version.slice(0, 10),
      edition: data.edition, format: FORMAT, licence: 'CC BY 4.0', licence_url: LICENCE_URL, cite: citeText({ edition: data.edition, version: meta.version }),
      home: HOME, feed: HOME + 'feed/',
      counts: {
        records: records.length, withdrawn: withdrawn.length, sources: sources.length, sources_cited: sources.filter(s => s.records > 0).length,
        groups: data.groups.length, methods: data.methods.length + 2, group_methods: groupMethods.length, places: places.length,
        tied_to_place: records.filter(r => r.place).length, movements: data.movements.length, flows: data.flows.length, gaps: data.gaps.length
      }
    },
    scales: scalesOf(),
    groups: groupsOf(data, counts),
    methods: methodsOf(data, counts),
    mechanisms: [...data.mechanisms.map(m => ({ id: m.id, name: m.n, definition: m.d })), RESPONSE],
    mechanism_source: { text: fr.t, label: fr.label, url: fr.u },
    sources,
    places,
    place_names: names,
    group_methods: groupMethods,
    records,
    withdrawn: withdrawn.map(r => ({
      id: r.id, reason: r.withdrawn, withdrawn_in: meta.withdrawnIn?.[r.id] || meta.version, statement: r.t, groups: r.g, method: feedMethodId(r.m), source: r.s, outcome_sources: r.s2 || []
    })),
    movements: data.movements.map(m => ({ date: m.d, statement: m.t, source: m.s, grade: X.gradeOf({ s: m.s }), group_methods: m.cells })),
    flows: data.flows.map(f => ({ from: endOf(f.a, f.start), to: endOf(f.b, f.end), group_method: f.cell, statement: f.t })),
    gaps: data.gaps.map(g => ({ title: g.t, detail: g.d, group_methods: g.cells })),
    limits: {
      how_to_read: [['Scope', READING.scope], ['Weights', READING.weights], ['Evidence ink', READING.ink], ['Community reach', READING.reach],
        ['Mechanisms', READING.mechanisms], ['Source grades', READING.grades]].map(([term, text]) => ({ term, text })),
      press_or_single: live.filter(c => c.evidence === 'screen').map(c => c.id),
      nothing_newer_than_2023: live.filter(c => c.evidence === 'ring').map(c => c.id)
    }
  };
}

// The tracker without what changes only because a version was cut.
export function contentOf(t) {
  const c = JSON.parse(JSON.stringify(t));
  for (const k of ['version', 'previous', 'published', 'cite']) delete c.about[k];
  for (const r of c.records) { delete r.added; delete r.updated; }
  for (const w of c.withdrawn) delete w.withdrawn_in;
  return c;
}
export const contentHash = t => createHash('sha256').update(JSON.stringify(contentOf(t))).digest('hex');
