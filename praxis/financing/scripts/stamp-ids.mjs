// Writes an explicit id into every record of src/data/data.mjs, once.
// node scripts/stamp-ids.mjs [ref]   ref defaults to origin/main. Its data.json and that of every published state in
// scripts/feed-bootstrap.mjs fix the ids already published.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PUBLISHED } from './feed-bootstrap.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..');
const FILE = path.join(APP, 'src/data/data.mjs');

const OLD_HELPER = 'const R = (g, m, st, s, y, t, x = {}) => ({ g: [].concat(g), m, st, s, y, t, ...x });';
const NEW_HELPER = 'const R = (id, g, m, st, s, y, t, x = {}) => ({ id, g: [].concat(g), m, st, s, y, t, ...x });';

export function stampSource(src) {
  if (src.includes(NEW_HELPER)) throw new Error('data.mjs is already stamped');
  if (!src.includes(OLD_HELPER)) throw new Error('data.mjs has a different helper line; stamp by hand');
  let n = 0;
  const lines = src.split('\n').map(line => {
    if (!line.startsWith('  R(')) return line;
    n++;
    return '  R("R' + String(n).padStart(3, '0') + '", ' + line.slice(4);
  });
  return { text: lines.join('\n').replace(OLD_HELPER, NEW_HELPER), count: n };
}

// The data.json of every state the live site published, oldest first, then the ref's.
export function publishedStates(app, ref) {
  const show = rev => JSON.parse(execFileSync('git', ['show', rev + ':./data.json'], { cwd: app, encoding: 'utf8', maxBuffer: 1 << 26 }));
  return [...PUBLISHED.map(p => ({ label: p.commit + ' (' + p.version + ')', data: show(p.commit) })), { label: ref, data: show(ref) }];
}

// Every id a published state used keeps the groups and method it had there, so a record inserted mid-list stops a re-stamp.
export function checkPublished(records, states) {
  const by = new Map(records.map(r => [r.id, r]));
  for (const { label, data } of states) {
    for (const p of [...data.records, ...(data.withdrawn || [])]) {
      const x = by.get(p.id);
      if (!x) throw new Error('published id ' + p.id + ' in ' + label + ' is missing after stamping');
      if (JSON.stringify([x.g, x.m]) !== JSON.stringify([p.g, p.m])) throw new Error('published ' + p.id + ' is ' + JSON.stringify([p.g, p.m]) + ' in ' + label + ' but stamped is ' + JSON.stringify([x.g, x.m]));
    }
  }
}

export async function stamp({ app = APP, ref = 'origin/main' } = {}) {
  const file = path.join(app, 'src/data/data.mjs');
  const src = fs.readFileSync(file, 'utf8');
  const { text, count } = stampSource(src);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stamp-'));
  try {
    const oldF = path.join(tmp, 'old.mjs'), newF = path.join(tmp, 'new.mjs');
    fs.writeFileSync(oldF, src); fs.writeFileSync(newF, text);
    const before = (await import(pathToFileURL(oldF).href)).records;
    const after = (await import(pathToFileURL(newF).href)).records;
    if (before.length !== after.length || after.length !== count) throw new Error('record counts differ: ' + before.length + ', ' + after.length + ', ' + count);
    after.forEach((r, i) => {
      const id = 'R' + String(i + 1).padStart(3, '0');
      try { assert.deepEqual(r, { id, ...before[i] }); }
      catch { throw new Error('record ' + (i + 1) + ' changed: ' + JSON.stringify(before[i]) + ' became ' + JSON.stringify(r)); }
    });
    checkPublished(after, publishedStates(app, ref));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  fs.writeFileSync(file, text);
  console.log('stamped ' + count + ' records, R001 to R' + String(count).padStart(3, '0'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await stamp({ ref: process.argv[2] }); } catch (e) { console.error(e.message); process.exit(1); }
}
