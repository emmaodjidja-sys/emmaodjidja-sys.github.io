/* The evidence base as plain functions over data.json and the records added in this browser. No document access. */
import { W_LABEL, W_LABEL_CH } from './strings.js';

export const MECHS = ['raise', 'use', 'move', 'store', 'manage', 'obscure'];
const THIN = ['store', 'manage', 'obscure'];
const MECH_SET = new Set(MECHS.concat('response')), STEP_SET = new Set(['take', 'convert']);

// allow-list checks for words that come from outside the edition (an address, a stored or imported record, a form).
// Plain-object lookups would let 'constructor', 'toString' or '__proto__' through, so every check goes through these.
export const own = (o, k) => typeof k === 'string' && o != null && Object.hasOwn(o, k);
export const isMech = v => typeof v === 'string' && MECH_SET.has(v);
export const isStep = v => typeof v === 'string' && STEP_SET.has(v);
// Records that give a group's scale of income or its spending stand beside the methods; the ledger offers them as two
// more options of its method filter, and its address and a record added in this browser may name them.
export const OTHER_METHODS = [['_scale', 'Scale of income'], ['_spend', 'Spending']];
// What the ledger's Kind filter offers: a record of one case or incident, or one of a pattern, a rate or a total.
export const KINDS = [['case', 'Single cases'], ['pattern', 'Patterns and totals']];
export const isKind = v => KINDS.some(([id]) => id === v);
// every source a record names: the one its statement came from, then those that report what happened next
export const citesOf = r => [r.s, ...(r.s2 || [])];
export const kindOf = r => r.case === true ? 'case' : 'pattern';
export const isOtherMethod = v => OTHER_METHODS.some(([id]) => id === v);
// one predicate for "this record belongs to mechanism mech": its main mechanism, its second, or its mechanism for any group
export const inMech = (r, mech) => r.st === mech || r.also === mech || (!!r.stg && typeof r.stg === 'object' && Object.values(r.stg).includes(mech));

// size step of a square for n records: 0 none, 1 for 1, 2 for 2 to 3, 3 for 4 to 7, 4 for 8 or more
const sqW = n => n <= 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 7 ? 3 : 4;

export function createModel(D) {
  const G = {}, M = {};
  D.groups.forEach(g => { G[g.id] = g; }); D.methods.forEach(m => { M[m.id] = m; });
  const SRC = D.methods.filter(m => m.kind === 'source'), CH = D.methods.filter(m => m.kind === 'channel');
  const hasGroup = id => own(G, id), hasMethod = id => own(M, id), hasSource = id => own(D.sources, id);
  let yours = [], CI = {}; // records added in this browser; cell info cache

  /* ---------- records and cells ---------- */
  const allRecs = () => D.records.concat(yours);
  const srcOf = r => r.src || (hasSource(r.s) ? D.sources[r.s] : null) || { org: 'Unknown', title: '', date: '', grade: 'C', url: '' };
  // the sources a court case's later outcome rests on, beside the one source of the statement
  const outcomeOf = r => (r.s2 || []).filter(hasSource).map(id => D.sources[id]);
  const gradeOf = r => (srcOf(r).grade || 'C');
  const mechOf = (r, g) => (own(r.stg, g) && r.stg[g]) || r.st;
  const recordsOf = (g, m) => allRecs().filter(r => r.g.includes(g) && r.m === m);
  // the ink rule: nothing newer than 2023 is a ring; solid needs one record that is official or research, flagged neither
  // single nor contested, and from 2024 or later, all three in the same record; else screened
  const modeOf = recs => {
    const newest = recs.length ? Math.max(...recs.map(r => +r.y || 0)) : 0;
    const strong = recs.some(r => gradeOf(r) !== 'C' && r.flag !== 'single' && r.flag !== 'contested' && +r.y >= 2024);
    return { newest, mode: newest <= 2023 ? 'ring' : (strong ? 'solid' : 'screen') };
  };

  function cellInfo(g, m) {
    if (!hasGroup(g) || !hasMethod(m)) return null;
    const key = g + ':' + m;
    if (own(CI, key)) return CI[key];
    const meta = own(D.cells, key) ? D.cells[key] : undefined, recs = recordsOf(g, m), method = M[m];
    if (!meta && !recs.length) return (CI[key] = null);
    const { newest, mode } = modeOf(recs);
    const w = meta ? meta.w : 1;
    const reach = meta && meta.reach != null ? meta.reach : (method.level || 0);
    const pick = k => (meta && meta[k] != null && meta[k] !== '') ? meta[k] : (method[k] || '');
    return (CI[key] = {
      key, g, m, w, out: !!(meta && meta.out), mode, newest, reach, recs,
      basis: meta ? meta.basis : 'Added in this browser. No weight has been assessed.',
      lever: pick('lever'), precedent: pick('precedent'), indicator: pick('indicator'), note: meta && meta.note || '',
      link: method.link, wLabel: (meta && meta.out) ? 'Pays out to other groups' : (method.kind === 'channel' ? W_LABEL_CH : W_LABEL)[w],
      yours: recs.filter(r => r.yours).length
    });
  }
  const cellName = (g, m) => `${G[g].n}, ${M[m].n.toLowerCase()}`;

  function reachRanked() {
    const out = [];
    for (const key of Object.keys(D.cells)) {
      const [g, m] = key.split(':'); const c = cellInfo(g, m);
      if (c && c.reach >= 2) out.push(c);
    }
    return out.sort((a, b) => (b.reach - a.reach) || ((b.w * (b.newest >= 2024 ? 1 : .5)) - (a.w * (a.newest >= 2024 ? 1 : .5))));
  }

  /* ---------- mechanisms ---------- */
  function mechGrid() {
    const out = {};
    for (const g of D.groups) { out[g.id] = {}; for (const k of MECH_SET) out[g.id][k] = []; }
    for (const r of allRecs()) for (const g of r.g) {
      if (!own(out, g)) continue;
      const row = out[g], k = mechOf(r, g);
      if (isMech(k) && inMech(r, k)) row[k].push(r);
      if (isMech(r.also) && r.also !== k) row[r.also].push(r);
    }
    return out;
  }
  function mechSquare(recs) {
    const n = recs.length;
    return { n, w: sqW(n), mode: modeOf(recs).mode };
  }
  function mechCounts() {
    const recs = allRecs();
    return { total: recs.length, raise: recs.filter(r => inMech(r, 'raise')).length, move: recs.filter(r => inMech(r, 'move')).length, thin: recs.filter(r => THIN.some(k => inMech(r, k))).length };
  }
  function sourcesRegister() {
    // one pass over the records and one over the movements, whatever the number of sources
    const count = list => { const n = new Map(); for (const x of list) for (const s of citesOf(x)) n.set(s, (n.get(s) || 0) + 1); return id => n.get(id) || 0; };
    const records = count(D.records), movements = count(D.movements);
    return Object.keys(D.sources).map(id => ({ id, ...D.sources[id], records: records(id), movements: movements(id) }))
      .sort((a, b) => (a.grade || 'C').localeCompare(b.grade || 'C') || String(a.org).localeCompare(String(b.org)) || a.id.localeCompare(b.id));
  }

  /* ---------- ledger ---------- */
  const methodName = m => { const o = OTHER_METHODS.find(([id]) => id === m); return o ? o[1] : hasMethod(m) ? M[m].n : m; };
  function ledgerRows(f = {}) {
    const q = String(f.q || '').trim().toLowerCase();
    // with a group named, a record counts under that group's own mechanism or its second, as its square in the grid does;
    // with no group, under its mechanism for any group
    const underMech = !f.mech ? null : f.g ? (r => mechOf(r, f.g) === f.mech || r.also === f.mech) : (r => inMech(r, f.mech));
    return allRecs().filter(r => (!f.g || r.g.includes(f.g)) && (!f.m || r.m === f.m) && (!f.gr || gradeOf(r) === f.gr) &&
      (!underMech || underMech(r)) && (!f.kind || kindOf(r) === f.kind) && (!f.src || citesOf(r).includes(f.src)) &&
      (!q || (r.t + ' ' + (r.fig || '') + ' ' + srcOf(r).org + ' ' + r.g.map(x => hasGroup(x) ? G[x].n : '').join(' ')).toLowerCase().includes(q)));
  }

  return {
    D, G, M, SRC, CH,
    hasGroup, hasMethod, hasSource, isMech, isStep,
    setYours(recs) { yours = Array.isArray(recs) ? recs.slice() : []; CI = {}; },
    yours: () => yours,
    allRecs, srcOf, outcomeOf, gradeOf, mechOf, recordsOf, cellInfo, cellName, reachRanked, methodName,
    mechGrid, mechSquare, mechCounts, sourcesRegister, ledgerRows
  };
}
