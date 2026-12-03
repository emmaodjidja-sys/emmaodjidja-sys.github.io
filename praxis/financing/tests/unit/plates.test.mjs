import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const M = JSON.parse(fs.readFileSync(path.join(APP, 'plates.json'), 'utf8'));
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

test('ten grids of 292 by 164', () => {
  assert.equal(M.w, 292); assert.equal(M.h, 164);
  assert.deepEqual(Object.keys(M.plates).sort(), ['01', '02', '03', '04', '06', '08', '09', '13', '16', '20']);
  for (const [id, p] of Object.entries(M.plates)) {
    const b = fs.readFileSync(path.join(APP, p.file)); assert.equal(b.length, 292 * 164, id);
    const mean = b.reduce((s, v) => s + v, 0) / b.length; assert.ok(mean > 8 && mean < 190, id + ' mean ' + mean);
  }
});
test('plates 16 and 03 keep the hand-tuned teal set', () => {
  for (const id of ['16', '03']) assert.deepEqual(M.plates[id].palette, { ink: '#0c4a61', ink2: '#0a3f53', ink3: '#07303f', ink4: '#051f29', paper: '#f6dea0', paper2: '#ecd08a', paperSoft: '#c9c79b', inkSoft: '#335a64', rim: '#1d7590' });
});
test('every palette reaches contrast', () => {
  for (const [id, p] of Object.entries(M.plates)) {
    const c = p.palette;
    for (const bg of [c.ink, c.ink2, c.ink3, c.ink4]) { assert.ok(ratio(c.paper, bg) >= 4.5, `${id} paper on ${bg}`); assert.ok(ratio(c.paperSoft, bg) >= 4.5, `${id} paperSoft on ${bg}`); }
    for (const bg of [c.paper, c.paper2]) { assert.ok(ratio(c.ink4, bg) >= 4.5, `${id} ink4 on ${bg}`); assert.ok(ratio(c.inkSoft, bg) >= 4.5, `${id} inkSoft on ${bg}`); }
    assert.ok(ratio(c.rim, c.ink4) >= 1.6, id + ' rim');
  }
});
// A grid must hold a picture: enough spread, and few cells pinned fully on (a bright slab) or fully off (blank speckle).
// Measured on the ten grids at build time: standard deviation 38.7 to 85.7, share at 255 0.010 to 0.021, share at 0 0.011 to 0.052.
const pictureFaults = b => {
  let s = 0, s2 = 0, full = 0, zero = 0;
  for (const v of b) { s += v; s2 += v * v; if (v === 255) full++; if (v === 0) zero++; }
  const m = s / b.length, sd = Math.sqrt(Math.max(0, s2 / b.length - m * m)), f = [];
  if (!(sd > 25)) f.push('sd ' + sd.toFixed(1));
  if (!(full / b.length < 0.10)) f.push('share at 255 ' + (full / b.length).toFixed(3));
  if (!(zero / b.length < 0.20)) f.push('share at 0 ' + (zero / b.length).toFixed(3));
  return f;
};
test('every grid holds a picture, neither a slab nor a blank', () => {
  assert.ok(pictureFaults(new Uint8Array(292 * 164).fill(255)).length > 0, 'an all-255 slab must fail');
  assert.ok(pictureFaults(new Uint8Array(292 * 164)).length > 0, 'an all-0 blank must fail');
  for (const [id, p] of Object.entries(M.plates)) {
    assert.deepEqual(pictureFaults(fs.readFileSync(path.join(APP, p.file))), [], id);
  }
});
test('palette css has one rule per chapter', () => {
  const css = fs.readFileSync(path.join(APP, 'src/styles/05-palettes.css'), 'utf8');
  for (const id of ['top', 'edition', 'sources', 'places', 'mechanisms', 'signals', 'ledger', 'limits', 'neighbours', 'foot']) assert.ok(css.includes(`[data-ch="${id}"]`), id);
});
