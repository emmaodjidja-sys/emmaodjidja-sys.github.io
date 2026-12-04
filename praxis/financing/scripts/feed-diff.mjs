// What changed between two trackers: the lists an agent reads to learn what is new since its last visit.
// Pure: nothing is mutated, and every list follows tracker order, so the same pair always gives the same answer.

export const RECORD_FIELDS = ['statement', 'groups', 'method', 'mechanism', 'second_mechanism', 'mechanism_for_group', 'step', 'figure', 'period',
  'evidence_year', 'headline', 'caution', 'place', 'source'];
const SOURCE_FIELDS = ['org', 'title', 'date', 'grade', 'url'];
const GROUP_METHOD_FIELDS = ['weight', 'weight_label', 'evidence', 'newest_evidence_year', 'reach', 'reach_label', 'reach_from', 'basis', 'lever',
  'precedent', 'indicator', 'note', 'pays_out'];
const PLACE_FIELDS = ['name', 'countries', 'region', 'border', 'kind', 'lat', 'lon', 'description', 'group_methods'];
const MOVEMENT_FIELDS = ['statement', 'grade', 'group_methods'];
const GAP_FIELDS = ['detail', 'group_methods'];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const view = (row, name) => name === 'place' ? (row.place ? row.place.id : null) : row[name];

function fieldsChanged(a, b, names) {
  const out = {};
  for (const n of names) { const o = view(a, n), v = view(b, n); if (!same(o, v)) out[n] = { old: o ?? null, new: v ?? null }; }
  return out;
}

// True when two versions of one record differ in any compared field
export const recordChanged = (a, b) => Object.keys(fieldsChanged(a, b, RECORD_FIELDS)).length > 0;

// Rows matched by key. Returns the added rows, the changed pairs, and the removed rows, each in tracker order.
function compare(prevRows, nextRows, keyOf, names) {
  const before = new Map((prevRows || []).map(r => [keyOf(r), r])), after = new Set(nextRows.map(keyOf));
  const added = [], changed = [];
  for (const row of nextRows) {
    const was = before.get(keyOf(row));
    if (!was) { added.push(row); continue; }
    const fields = fieldsChanged(was, row, names);
    if (Object.keys(fields).length) changed.push({ row, fields });
  }
  return { added, changed, removed: (prevRows || []).filter(r => !after.has(keyOf(r))) };
}

const counts = (total, c, last = 'removed') => ({ total, added: c.added.length, changed: c.changed.length, [last]: c.removed.length });
const movementKey = m => m.date + '|' + m.source;

export function diffTrackers(prev, next) {
  const rec = compare(prev?.records, next.records, r => r.id, RECORD_FIELDS);
  const prevWithdrawn = new Set((prev?.withdrawn || []).map(w => w.id));
  const withdrawn = next.withdrawn.filter(w => !prevWithdrawn.has(w.id)).map(w => ({ id: w.id, reason: w.reason }));
  const src = compare(prev?.sources, next.sources, s => s.id, SOURCE_FIELDS);
  const gm = compare(prev?.group_methods, next.group_methods, c => c.id, GROUP_METHOD_FIELDS);
  const pl = compare(prev?.places, next.places, p => p.id, PLACE_FIELDS);
  const mv = compare(prev?.movements, next.movements, movementKey, MOVEMENT_FIELDS);
  const gp = compare(prev?.gaps, next.gaps, g => g.title, GAP_FIELDS);
  const ids = rows => rows.map(r => r.id);
  const sourceChanged = src.changed.map(c => ({ id: c.row.id, fields: c.fields }));
  const gradeFirst = [...sourceChanged.filter(c => c.fields.grade), ...sourceChanged.filter(c => !c.fields.grade)];
  return {
    summary: {
      records: { total: next.records.length, added: rec.added.length, changed: rec.changed.length, withdrawn: withdrawn.length },
      sources: counts(next.sources.length, src),
      group_methods: counts(next.group_methods.length, gm),
      places: counts(next.places.length, pl),
      movements: counts(next.movements.length, mv),
      gaps: counts(next.gaps.length, gp)
    },
    records: {
      added: ids(rec.added),
      changed: rec.changed.map(c => ({ id: c.row.id, source: c.row.source, fields: c.fields })),
      withdrawn
    },
    sources: { added: ids(src.added), changed: gradeFirst, removed: src.removed.map(s => ({ id: s.id, org: s.org })) },
    group_methods: { added: ids(gm.added), changed: gm.changed.map(c => ({ id: c.row.id, fields: c.fields })), removed: ids(gm.removed) },
    places: { added: ids(pl.added), changed: pl.changed.map(c => ({ id: c.row.id, fields: c.fields })), removed: ids(pl.removed) },
    movements: { added: mv.added, changed: mv.changed.map(c => ({ key: movementKey(c.row), fields: c.fields })), removed: mv.removed },
    gaps: { added: gp.added, changed: gp.changed.map(c => ({ title: c.row.title, fields: c.fields })), removed: gp.removed }
  };
}
