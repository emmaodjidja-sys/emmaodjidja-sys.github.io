import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BANNED, hits, literals, comments } from '../../scripts/copy-rules.mjs';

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

test('data strings obey the copy rules', () => {
  const all = fs.readFileSync(path.join(APP, 'data.json'), 'utf8');
  assert.deepEqual(hits(all), []);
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
test('comments and README obey the dash and arrow rules', () => {
  const files = ['README.md', ...['src/app', 'src/stage', 'src/shared', 'src/data', 'src/styles', 'scripts'].flatMap(d => fs.existsSync(path.join(APP, d)) ? fs.readdirSync(path.join(APP, d)).filter(x => /\.(js|mjs|css|md)$/.test(x)).map(x => d + '/' + x) : [])];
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
  strip.records.forEach(r => { if (r.s === 'gcerf') r.t = ''; }); strip.movements.forEach(m => { if (m.s === 'gcerf') m.t = ''; });
  assert.equal(JSON.stringify(strip).includes('GCERF'), false);
  for (const f of PAGE_FILES) assert.equal(/GCERF/.test(fs.readFileSync(path.join(APP, f), 'utf8')), false, f);
});
