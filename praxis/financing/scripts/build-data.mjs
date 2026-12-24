// Validates the evidence and writes data.json.
// Run as a script it validates and prints counts; data.json is written by npm run build.
// Other code calls build().
import { pathToFileURL } from 'node:url';
import * as D from '../src/data/data.mjs';
import * as N from '../src/data/neighbours.mjs';
import { chapters, pages } from '../src/data/chapters.mjs';
import { hits } from './copy-rules.mjs';
import { isOtherMethod } from '../src/app/model.js';


const SIX = ['raise', 'use', 'move', 'store', 'manage', 'obscure'];
const STAGES = [...SIX, 'response'];
const STEPS = ['take', 'convert'];

const KEYS = ['edition', 'groups', 'methods', 'sources', 'goldCredit', 'records', 'cells', 'hubs', 'flows', 'movements', 'gaps', 'mechanisms', 'neighbours', 'neighboursChecked', 'frame', 'chapters', 'pages', 'withdrawn'];

export function validate(out) {
  const errs = [], warn = [];
  // Structure first, so a malformed input gives one aggregated error and never a TypeError.
  const missing = KEYS.filter(k => out == null || out[k] === undefined);
  for (const k of missing) errs.push('missing key ' + k);
  const seen = new Set();
  if (out && Array.isArray(out.records)) for (const r of out.records) { if (seen.has(r.id)) errs.push('duplicate record id ' + r.id); seen.add(r.id); }
  if (missing.length) throw new Error(errs.join('\n'));
  const gids = new Set(out.groups.map(g => g.id)), mids = new Set(out.methods.map(m => m.id)), hids = new Set(out.hubs.map(h => h.id));
  const edition = out.edition, editionYear = Number(String(edition).slice(0, 4));
  const used = new Set();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(edition)) errs.push('bad edition ' + edition);

  // s2: the sources for what happened next in a case. Each exists, appears once, and is another source than the record's own
  const outcomes = r => {
    if (r.s2 === undefined) return;
    if (!Array.isArray(r.s2) || !r.s2.length) return errs.push(r.id + ' bad s2: write a list of source ids, or leave it out');
    if (new Set([r.s, ...r.s2]).size !== r.s2.length + 1) errs.push(r.id + ' s2 repeats a source');
    for (const s of r.s2) { if (!Object.hasOwn(out.sources, s)) errs.push(r.id + ' bad outcome source ' + s); used.add(s); }
  };
  for (const r of out.records) {
    outcomes(r);
    for (const g of r.g) if (!gids.has(g)) errs.push(r.id + ' bad group ' + g);
    if (!mids.has(r.m) && !isOtherMethod(r.m)) errs.push(r.id + ' bad method ' + r.m);
    if (!out.sources[r.s]) errs.push(r.id + ' bad source ' + r.s);
    if (r.hub && !hids.has(r.hub)) errs.push(r.id + ' bad hub ' + r.hub);
    if (!STAGES.includes(r.st)) errs.push(r.id + ' bad stage ' + r.st);
    if ((r.st === 'raise') !== STEPS.includes(r.step)) errs.push(r.id + ' bad step ' + r.step + ' for stage ' + r.st);
    if (r.also !== undefined) {
      if (!SIX.includes(r.also)) errs.push(r.id + ' bad also ' + r.also);
      else if (r.also === r.st) errs.push(r.id + ' also repeats stage ' + r.st);
    }
    for (const [g, v] of Object.entries(r.stg || {})) {
      if (!r.g.includes(g)) errs.push(r.id + ' stg group ' + g + ' is not in g');
      if (!SIX.includes(v)) errs.push(r.id + ' bad stg ' + g + ' ' + v);
    }
    if (r.case !== undefined && r.case !== true) errs.push(r.id + ' bad case ' + r.case + ': write case: true, or leave it out');
    if (!Number.isInteger(r.y) || r.y > editionYear) errs.push(r.id + ' bad year ' + r.y);
    used.add(r.s);
    if (mids.has(r.m)) for (const g of r.g) { const k = g + ':' + r.m; if (!out.cells[k]) errs.push('no cell meta for ' + k + ' (' + r.id + ')'); }
  }
  for (const k of Object.keys(out.cells)) {
    const [g, m] = k.split(':');
    if (!gids.has(g) || !mids.has(m)) errs.push('bad cell key ' + k);
    if (!out.records.some(r => r.g.includes(g) && r.m === m)) errs.push('cell without record ' + k);
  }
  for (const h of out.hubs) for (const c of h.cells) if (!out.cells[c]) errs.push('hub ' + h.id + ' bad cell ' + c);
  for (const f of out.flows) {
    if (typeof f.a === 'string' && !hids.has(f.a)) errs.push('flow a ' + f.a);
    if (typeof f.b === 'string' && !hids.has(f.b)) errs.push('flow b ' + f.b);
    if (!out.cells[f.cell]) errs.push('flow cell ' + f.cell);
  }
  for (const m of out.movements) {
    if (!out.sources[m.s]) errs.push('movement source ' + m.s);
    used.add(m.s);
    for (const c of m.cells) if (!out.cells[c]) errs.push('movement cell ' + c);
  }
  for (const g of out.gaps) for (const c of g.cells) if (!out.cells[c]) errs.push('gap cell ' + c);
  // a withdrawn record stays in the feed with its source, so the source must exist and counts as used
  for (const r of out.withdrawn) {
    if (!out.sources[r.s]) errs.push(r.id + ' bad source ' + r.s);
    outcomes(r);
    used.add(r.s);
  }

  // No statement or movement rests on a source newer than the edition. A source named only for what happened next can be: a
  // ruling does not wait for the next edition, and the note of the version that adds it says so. It is never later than today.
  const stated = new Set([...out.records, ...out.withdrawn, ...out.movements].map(x => x.s));
  const today = new Date().toISOString().slice(0, 10);
  for (const [k, s] of Object.entries(out.sources)) {
    const next = used.has(k) && !stated.has(k), limit = next ? today : String(edition);
    if (!/^https:\/\//.test(s.url)) errs.push('url ' + k);
    if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(s.date)) errs.push('bad date ' + k + ' ' + s.date);
    else if (s.date > limit.slice(0, s.date.length)) errs.push('date ' + k + ' ' + s.date + (next ? ' is after today ' : ' is after the edition ') + limit);
    if (!used.has(k)) warn.push('unused source ' + k);
  }
  // the gold price vendor is a credit on the gold chart, kept out of the graded sources
  if (!out.goldCredit.org || !/^https:\/\//.test(out.goldCredit.url)) errs.push('goldCredit needs an org and an https url');
  for (const [k, s] of Object.entries(out.sources)) if (s.org === out.goldCredit.org) errs.push('source ' + k + ' is the gold chart credit, which is never a graded source');

  // mechanisms, neighbours, frame, chapters, pages
  if (JSON.stringify(out.mechanisms.map(m => m.id)) !== JSON.stringify(SIX)) errs.push('mechanisms must be ' + SIX.join(', '));
  const httpsLink = (label, u) => {
    let url;
    try { url = new URL(u); } catch { errs.push('neighbour link ' + label + ' is not a URL'); return; }
    if (url.protocol !== 'https:') errs.push('neighbour link ' + label + ' is not https');
    if (/(^|\.)civilwardynamics\.org$/i.test(url.hostname)) errs.push('neighbour link ' + label + ' uses civilwardynamics.org');
  };
  for (const n of out.neighbours) for (const l of n.links) httpsLink(n.id + ' ' + l.t, l.u);
  httpsLink('frame', out.frame.u);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.neighboursChecked) || out.neighboursChecked > edition) errs.push('bad neighboursChecked ' + out.neighboursChecked);
  const cids = new Set();
  for (const c of out.chapters) { if (cids.has(c.id)) errs.push('chapter id repeats ' + c.id); cids.add(c.id); }
  const pids = new Set();
  for (const p of out.pages) {
    if (pids.has(p.id)) errs.push('page id repeats ' + p.id); pids.add(p.id);
    const c = out.chapters.find(x => x.id === p.chapter);
    if (!c) errs.push('page ' + p.id + ' names no chapter ' + p.chapter);
    else if (c.page !== p.id) errs.push('chapter ' + c.id + ' stands on ' + c.page + ', page ' + p.id + ' names it');
  }
  for (const c of out.chapters) if (c.page !== null && !pids.has(c.page)) errs.push('chapter ' + c.id + ' names no page ' + c.page);

  // copy scan
  for (const k of ['groups', 'methods', 'goldCredit', 'records', 'cells', 'hubs', 'flows', 'movements', 'gaps', 'mechanisms', 'neighbours', 'frame', 'chapters', 'pages', 'withdrawn']) {
    for (const h of hits(JSON.stringify(out[k]))) errs.push('style in ' + k + ': ' + h);
  }

  // GCERF guard: allowed only as publisher of source gcerf and in the t of records, withdrawn records and movements that cite it
  const strip = structuredClone(out);
  if (strip.sources.gcerf) strip.sources.gcerf.org = '';
  for (const r of [...strip.records, ...strip.withdrawn, ...strip.movements]) if (r.s === 'gcerf') r.t = '';
  if (JSON.stringify(strip).includes('GCERF')) errs.push('GCERF appears outside the source that cites it');

  if (errs.length) throw new Error(errs.join('\n'));
  return { warn, used };
}

const ID_FORM = /^R\d{3,}$/;

function checkIds(records) {
  const nums = records.map(r => (typeof r.id === 'string' && ID_FORM.test(r.id) ? Number(r.id.slice(1)) : 0));
  const next = 'R' + String(Math.max(0, ...nums) + 1).padStart(3, '0');
  const seen = new Set();
  records.forEach((r, i) => {
    if (r.id === undefined) throw new Error('record ' + (i + 1) + ' (' + [].concat(r.g)[0] + '/' + r.m + ') has no id; the next free id is ' + next);
    if (typeof r.id !== 'string' || !ID_FORM.test(r.id)) throw new Error('record ' + (i + 1) + ' has a bad id ' + JSON.stringify(r.id) + '. The id comes first in R(...); the next free id is ' + next + '.');
    if (seen.has(r.id)) throw new Error('record id ' + r.id + ' is used twice');
    seen.add(r.id);
  });
}

export function assemble({ D, N, chapters, pages }) {
  checkIds(D.records);
  const withdrawn = D.records.filter(r => r.withdrawn !== undefined);
  for (const r of withdrawn) {
    if (typeof r.withdrawn !== 'string' || !r.withdrawn.trim() || hits(r.withdrawn).length) throw new Error(r.id + ' withdrawn needs a reason');
  }
  return {
    edition: D.edition, groups: D.groups, methods: D.methods, sources: D.sources, goldCredit: D.goldCredit, records: D.records.filter(r => r.withdrawn === undefined), cells: D.cells,
    hubs: D.hubs, flows: D.flows, movements: D.movements, gaps: D.gaps,
    mechanisms: N.mechanisms, neighbours: N.neighbours, neighboursChecked: N.neighboursChecked, frame: N.frame, chapters, pages, withdrawn
  };
}

export function build() {
  const out = assemble({ D, N, chapters, pages });
  validate(out);
  return out;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const out = assemble({ D, N, chapters, pages });
    const { warn } = validate(out);
    console.log('records', out.records.length, 'withdrawn', out.withdrawn.length, 'sources', Object.keys(out.sources).length, 'cells', Object.keys(out.cells).length, 'hubs', out.hubs.length,
      'flows', out.flows.length, 'movements', out.movements.length, 'gaps', out.gaps.length);
    if (warn.length) console.log(warn.join('\n'));
    console.log('data.json is written by npm run build');
  } catch (e) { console.error(e.message); process.exit(1); }
}
