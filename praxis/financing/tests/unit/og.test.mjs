// The share pictures: one JPEG for each of the eight pages, and each built page names its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';
import { PAGES } from '../../src/app/nav.js';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = 'https://www.emmanuelneneodjidja.org/praxis/financing/';
const fileOf = id => path.join(APP, id === 'overview' ? 'index.html' : id + '/index.html');

test('there are eight pictures, each a 1200 by 630 JPEG under 250 KB with something on it', () => {
  assert.deepEqual(fs.readdirSync(path.join(APP, 'og')).sort(), PAGES.map(id => id + '.jpg').sort());
  for (const id of PAGES) {
    const buf = fs.readFileSync(path.join(APP, 'og', id + '.jpg'));
    assert.ok(buf.length < 250 * 1024, `${id}: ${buf.length} bytes`);
    const img = jpeg.decode(buf, { useTArray: true });
    assert.equal(img.width, 1200, id); assert.equal(img.height, 630, id);
    // a blank or half-printed picture has too little light or too little dark
    let lit = 0, dark = 0;
    for (let i = 0; i < img.data.length; i += 4) { const l = .2126 * img.data[i] + .7152 * img.data[i + 1] + .0722 * img.data[i + 2]; if (l > 90) lit++; else if (l < 40) dark++; }
    const n = img.data.length / 4;
    assert.ok(lit / n > .02 && dark / n > .05, `${id}: lit ${(lit / n).toFixed(3)}, dark ${(dark / n).toFixed(3)}`);
  }
});

test('each built page names its own picture', () => {
  for (const id of PAGES) {
    const html = fs.readFileSync(fileOf(id), 'utf8');
    const m = html.match(/<meta property="og:image" content="([^"]+)">/);
    assert.ok(m, id);
    assert.equal(m[1], `${SITE}og/${id}.jpg`, id);
  }
});
