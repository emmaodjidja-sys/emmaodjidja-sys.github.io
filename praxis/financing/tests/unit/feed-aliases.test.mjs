import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from '../../scripts/build-data.mjs';
import { GROUP_ALIASES, METHOD_ALIASES, aliasKey } from '../../scripts/feed-aliases.mjs';

const D = build();
const methods = [...D.methods.map(m => m.id), 'scale', 'spending'];
const groupNames = g => [g.id, g.n, g.full, ...(GROUP_ALIASES[g.id] || [])];
const methodNames = m => [m, ...(D.methods.find(x => x.id === m) ? [D.methods.find(x => x.id === m).n] : []), ...(METHOD_ALIASES[m] || [])];
const lookup = (ids, names) => { const map = new Map(); for (const id of ids) for (const n of names(id)) if (n) { const k = aliasKey(n); if (map.has(k) && map.get(k) !== id) throw new Error(`"${k}" names both ${map.get(k)} and ${id}`); map.set(k, id); } return map; };
const G = lookup(D.groups.map(g => g.id), id => groupNames(D.groups.find(g => g.id === id)));
const M = lookup(methods, methodNames);
const g = s => G.get(aliasKey(s));
const m = s => M.get(aliasKey(s));

test('every group and method has an entry, and no name points to two of them', () => {
  for (const x of D.groups) assert.ok(x.id in GROUP_ALIASES, x.id);
  for (const id of methods) assert.ok(id in METHOD_ALIASES, id);
  assert.deepEqual(Object.keys(GROUP_ALIASES).sort(), D.groups.map(x => x.id).sort());
  assert.deepEqual(Object.keys(METHOD_ALIASES).sort(), methods.slice().sort());
  assert.ok(G.size > 0 && M.size > 0, 'the lookups built without a collision');
});
test('the names the spec gives resolve', () => {
  assert.equal(g('Boko Haram'), 'jas'); assert.equal(g('Al Shabaab'), 'shabaab'); assert.equal(g('al-shabab'), 'shabaab');
  assert.equal(g('ISGS'), 'issahel'); assert.equal(g('ISWA'), 'iswap'); assert.equal(g('isis-k'), 'iskp');
  assert.equal(m('gold'), 'gold'); assert.equal(m('Kidnap for ransom'), 'kfr'); assert.equal(m('Scale of income'), 'scale');
});
test('the names the statements use for a group resolve to it', () => {
  // R082 and R085, R415, R346
  for (const s of ['ISIL in Mozambique', 'ISIS-Mozambique', 'Ahlu Sunna wa Jamaah']) assert.equal(g(s), 'ism', s);
  assert.equal(g('GSIM'), 'jnim');
});
