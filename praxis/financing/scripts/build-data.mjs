// Validates the evidence and writes data.json.
// Run as a script it writes data.json and prints counts. Other code calls build({ write: false }).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as D from '../src/data/data.mjs';
import * as N from '../src/data/neighbours.mjs';
import { chapters, pages } from '../src/data/chapters.mjs';
import { hits } from './copy-rules.mjs';
import { isOtherMethod } from '../src/app/model.js';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(APP, 'data.json');

const SIX = ['raise', 'use', 'move', 'store', 'manage', 'obscure'];
const STAGES = [...SIX, 'response'];
const STEPS = ['take', 'convert'];

const KEYS = ['edition', 'groups', 'methods', 'sources', 'records', 'cells', 'hubs', 'flows', 'movements', 'gaps', 'mechanisms', 'neighbours', 'neighboursChecked', 'frame', 'chapters', 'pages'];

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

  for (const r of out.records) {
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

  for (const [k, s] of Object.entries(out.sources)) {
    if (!/^https:\/\//.test(s.url)) errs.push('url ' + k);
    if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(s.date)) errs.push('bad date ' + k + ' ' + s.date);
    else if (s.date > String(edition).slice(0, s.date.length)) errs.push('date ' + k + ' ' + s.date + ' is after the edition ' + edition);
    if (!used.has(k) && k !== 'av') warn.push('unused source ' + k);
  }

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
  for (const k of ['groups', 'methods', 'records', 'cells', 'hubs', 'flows', 'movements', 'gaps', 'mechanisms', 'neighbours', 'frame', 'chapters', 'pages']) {
    for (const h of hits(JSON.stringify(out[k]))) errs.push('style in ' + k + ': ' + h);
  }

  // GCERF guard: allowed only as publisher of source gcerf and in the t of records and movements that cite it
  const strip = structuredClone(out);
  if (strip.sources.gcerf) strip.sources.gcerf.org = '';
  for (const r of strip.records) if (r.s === 'gcerf') r.t = '';
  for (const m of strip.movements) if (m.s === 'gcerf') m.t = '';
  if (JSON.stringify(strip).includes('GCERF')) errs.push('GCERF appears outside the source that cites it');

  if (errs.length) throw new Error(errs.join('\n'));
  return { warn, used };
}

export function build({ write = true } = {}) {
  const records = D.records.map((r, i) => ({ id: 'R' + String(i + 1).padStart(3, '0'), ...r }));
  const out = {
    edition: D.edition, groups: D.groups, methods: D.methods, sources: D.sources, records, cells: D.cells,
    hubs: D.hubs, flows: D.flows, movements: D.movements, gaps: D.gaps,
    mechanisms: N.mechanisms, neighbours: N.neighbours, neighboursChecked: N.neighboursChecked, frame: N.frame, chapters, pages
  };
  const { warn, used } = validate(out);
  if (write) {
    fs.writeFileSync(OUT_FILE, JSON.stringify(out));
    console.log('records', records.length, 'sources used', used.size, 'cells', Object.keys(D.cells).length, 'hubs', D.hubs.length,
      'flows', D.flows.length, 'movements', D.movements.length, 'gaps', D.gaps.length, (fs.statSync(OUT_FILE).size / 1024).toFixed(0) + 'KB');
    if (warn.length) console.log(warn.join('\n'));
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { build(); } catch (e) { console.error(e.message); process.exit(1); }
}
