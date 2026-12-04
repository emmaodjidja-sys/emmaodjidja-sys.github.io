// The page builder: eight pages from one layout and eight partials, built into a temp folder.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPages, fillTokens, contents } from '../../scripts/build-pages.mjs';
import { chapters, pages } from '../../src/data/chapters.mjs';
import { PAGES, SLUG, rootOf } from '../../src/app/nav.js';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PRAXIS = path.resolve(APP, '..');
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'";
const SITE = 'https://www.emmanuelneneodjidja.org/praxis/financing/';
const chapterOf = id => chapters.find(c => c.id === pages.find(p => p.id === id).chapter);
const fileOf = id => id === 'overview' ? 'index.html' : id + '/index.html';
const sections = PAGES.filter(p => p !== 'overview');

let tmp, written;
const html = {};
before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'financing-pages-'));
  written = buildPages({ out: tmp });
  for (const id of PAGES) html[id] = fs.readFileSync(path.join(tmp, fileOf(id)), 'utf8');
});
after(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

const count = (s, re) => (s.match(re) || []).length;
const attr = (s, re) => { const m = s.match(re); return m ? m[1] : null; };
const barOf = s => s.match(/<nav class="chapbar"[\s\S]*?<\/nav>/)[0];

test('eight pages, at index.html and <page id>/index.html', () => {
  assert.deepEqual(written, PAGES.map(fileOf));
  for (const id of PAGES) assert.ok(fs.existsSync(path.join(tmp, fileOf(id))), id);
});

test('each page has one h1, its title, description, canonical and share tags', () => {
  for (const p of pages) {
    const s = html[p.id], title = p.id === 'overview' ? 'Terrorism Financing Tracker | PRAXIS' : `${chapterOf(p.id).title} | Terrorism Financing Tracker | PRAXIS`;
    assert.equal(count(s, /<h1[\s>]/g), 1, p.id);
    assert.equal(attr(s, /<title>([^<]*)<\/title>/), title, p.id);
    assert.equal(attr(s, /<meta name="description" content="([^"]*)">/), p.description, p.id);
    assert.equal(attr(s, /<link rel="canonical" href="([^"]*)">/), SITE + SLUG[p.id], p.id);
    assert.equal(attr(s, /<meta property="og:title" content="([^"]*)">/), title, p.id);
    assert.equal(attr(s, /<meta property="og:description" content="([^"]*)">/), p.description, p.id);
    assert.equal(attr(s, /<meta property="og:type" content="([^"]*)">/), 'website', p.id);
    assert.equal(attr(s, /<meta property="og:url" content="([^"]*)">/), SITE + SLUG[p.id], p.id);
    assert.equal(attr(s, /<meta property="og:image" content="([^"]*)">/), `${SITE}og/${p.id}.jpg`, p.id);
    assert.equal(attr(s, /<meta name="twitter:card" content="([^"]*)">/), 'summary_large_image', p.id);
    assert.equal(attr(s, /<meta name="theme-color" content="([^"]*)">/), '#0B1120', p.id);
  }
});

test('the h1 is the cover on the overview and the opener title on a section page', () => {
  assert.match(html.overview, /<h1>Terrorism<br>Financing<br>Tracker<\/h1>/);
  for (const id of sections) assert.equal(attr(html[id], /<h1>([^<]*)<\/h1>/), chapterOf(id).title, id);
  assert.match(html.overview, /<p class="no">Summary<\/p>\s*<h2>This edition<\/h2>/);
  for (const id of sections) { const c = chapterOf(id); assert.ok(html[id].includes(`<p class="no">${c.no} / ${c.short}</p>`), id); }
});

test('root, page and chapter are written into the page', () => {
  for (const p of pages) {
    const s = html[p.id];
    assert.equal(attr(s, /<html lang="en" data-root="([^"]*)">/), rootOf(p.id), p.id);
    assert.deepEqual(s.match(/<body data-page="([^"]*)" data-ch="([^"]*)">/).slice(1), [p.id, p.chapter], p.id);
    assert.ok(s.includes('<a class="skip" href="#main">Skip to the content</a>'), p.id);
    assert.equal(count(s, /<main id="main">/g), 1, p.id);
  }
});

test('the section bar has nine links and marks this page', () => {
  for (const id of PAGES) {
    const bar = barOf(html[id]), root = rootOf(id);
    assert.equal(attr(bar, /aria-label="([^"]*)"/), 'Sections', id);
    const links = [...bar.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map(m => ({ href: attr(m[1], /href="([^"]*)"/), current: attr(m[1], /aria-current="([^"]*)"/), text: m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() }));
    assert.equal(links.length, 9, id);
    assert.deepEqual(links.map(l => l.href), [id === 'overview' ? '../' : '../../', root, ...sections.map(p => root + SLUG[p])], id);
    assert.deepEqual(links.map(l => l.text), ['PRAXIS.', 'Financing', ...sections.map(p => `${chapterOf(p).no} ${chapterOf(p).short}`)], id);
    assert.equal(count(html[id], /aria-current="page"/g) - (id === 'overview' ? 1 : 0), 1, id + ': one current item in the bar');
    assert.deepEqual(links.filter(l => l.current).map(l => [l.current, l.href]), [['page', root + SLUG[id]]], id);
  }
});

test('no token is left, and no address starts at the root of the site', () => {
  for (const id of PAGES) {
    assert.equal(html[id].includes('{{'), false, id);
    assert.equal(/(href|src)="\/|url\(\//.test(html[id]), false, id);
  }
});

test('every relative address resolves to a built page, a file of the app, or a PRAXIS page above it', () => {
  for (const id of PAGES) {
    const dir = path.dirname(path.join(APP, fileOf(id)));
    for (const m of html[id].matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      const u = m[1];
      if (u.startsWith('#') || u.startsWith('http') || u.startsWith('data:')) continue;
      const bare = u.split('#')[0];
      let target = path.resolve(dir, bare);
      if (bare.endsWith('/') || bare === '' || bare === '.' || bare === './') target = path.join(target, 'index.html');
      const rel = path.relative(APP, target);
      const inApp = !rel.startsWith('..');
      const ok = inApp ? (fs.existsSync(path.join(tmp, rel)) || fs.existsSync(target)) : (target.startsWith(PRAXIS + path.sep) && fs.existsSync(target));
      assert.ok(ok, `${id}: ${u} resolves to ${target}`);
    }
  }
});

test('the instrument overlay is on Sources and Places only, the site nav on the overview only', () => {
  for (const id of PAGES) {
    assert.equal(count(html[id], /<div id="hudStore" hidden>/g), ['sources', 'places'].includes(id) ? 1 : 0, id);
    assert.equal(count(html[id], /<header class="sitenav">/g), id === 'overview' ? 1 : 0, id);
  }
});

test('a named element that takes the focus to scroll is a region, so its name is read out', () => {
  let n = 0;
  for (const id of PAGES) for (const tag of html[id].match(/<div [^>]*tabindex="0"[^>]*aria-label="[^"]*"[^>]*>/g) || []) { n++; assert.match(tag, /role="region"/, id + ': ' + tag); }
  assert.ok(n >= 2);
});

test('the CSP and the noscript line are on every page', () => {
  for (const id of PAGES) {
    assert.equal(attr(html[id], /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/), CSP, id);
    assert.match(html[id], /<body [^>]*>\n<noscript>This tracker needs JavaScript to draw its tables and plates\.<\/noscript>\n/, id);
  }
});

test('the overview lists the seven sections, and each section page names the next', () => {
  const list = html.overview.match(/<section id="contents"[\s\S]*?<\/section>/)[0];
  assert.match(list, /<h2[^>]*>The sections<\/h2>/);
  // one entry per section, written from chapters: a thumbnail host in the section's palette that holds its plate and its words
  const items = [...list.matchAll(/<li><a class="entry" data-host data-thumb data-ch="([^"]*)" data-plate="([^"]*)" href="([^"]*)">([\s\S]*?)<\/a><\/li>/g)];
  assert.deepEqual(items.map(m => [m[1], m[2], m[3], m[4].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()]),
    sections.map(p => { const c = chapterOf(p); return [c.id, c.plate, './' + SLUG[p], `${c.no} ${c.title} ${c.sub}`]; }));
  assert.equal(count(list, /<a /g), sections.length);
  for (const m of items) assert.equal(count(m[4], /<span class="pic" data-pic><canvas class="still" aria-hidden="true"><\/canvas><\/span>/g), 1, m[1]);
  assert.equal(count(html.overview, /\sdata-thumb[\s>]/g), sections.length);
  for (const id of sections) assert.equal(html[id].includes('data-thumb'), false, id);
  assert.equal(html.overview.includes('class="next"'), false);
  sections.forEach((id, i) => {
    const found = html[id].match(/<nav class="next" aria-label="Next section" data-ch="([^"]*)">[\s\S]*?<\/nav>/), to = sections[i + 1];
    assert.equal(found[1], chapterOf(id).id, id + ': the next line prints in the inks of its own page');
    const next = found[0];
    const links = [...next.matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)].map(m => [m[1], m[2]]);
    if (to) {
      assert.ok(next.includes(`NEXT / ${chapterOf(to).no} ${chapterOf(to).short.toUpperCase()}`), id);
      assert.deepEqual(links, [['../' + SLUG[to], chapterOf(to).title], ['../#contents', 'Contents']], id);
    } else {
      assert.ok(next.includes('BACK TO THE START'), id);
      assert.deepEqual(links, [['../', 'Overview'], ['../#contents', 'Contents']], id);
    }
    assert.ok(html[id].indexOf('class="next"') < html[id].indexOf('<footer'), id);
  });
});

test('the contents escapes every string it takes from a chapter', () => {
  const out = contents('./', [{ id: 'a"b', page: 'sources', no: '<1>', title: 'Gold & <b>silver</b>', sub: 'A "line" <i>', plate: '0"9' }]);
  assert.ok(out.includes('data-ch="a&quot;b" data-plate="0&quot;9" href="./sources/"'), out);
  assert.ok(out.includes('<span class="n">&lt;1&gt;</span>') && out.includes('<span class="t">Gold &amp; &lt;b&gt;silver&lt;/b&gt;</span>') && out.includes('<span class="s">A "line" &lt;i&gt;</span>'), out);
  assert.equal(count(out, /<b>|<i>/g), 0);
});

test('the contents refuses a chapter whose page has no address', () => {
  assert.throws(() => contents('./', [{ id: 'a', page: 'nowhere', no: '01', title: 'T', sub: 'S', plate: '09' }]), /contents: no address for the page "nowhere"/);
});

test('the footer lists the overview and the seven sections', () => {
  for (const id of PAGES) {
    const col = html[id].match(/<div class="col" id="footTracker">[\s\S]*?<\/div>/)[0], root = rootOf(id);
    const links = [...col.matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)].map(m => [m[1], m[2]]);
    assert.deepEqual(links, [[root, 'Overview'], ...sections.map(p => [root + SLUG[p], chapterOf(p).title])], id);
  }
});

test('the builder names a token it cannot fill', () => {
  assert.equal(fillTokens('<p>{{a}} and {{b}}</p>', { a: 'x', b: 'y' }, 't'), '<p>x and y</p>');
  assert.throws(() => fillTokens('<p>{{a}} and {{nope}}</p>', { a: 'x' }, 't'), /nope/);
  assert.throws(() => fillTokens('<p>{{a}}</p>', { a: undefined }, 't'), /\ba\b/);
});

test('every page names the feed manifest in its head', () => {
  for (const p of pages) assert.ok(html[p.id].includes(`<link rel="alternate" type="application/json" href="${p.id === 'overview' ? './' : '../'}feed/manifest.json">`), p.id);
});
test('the limits page offers the data, its licence and its guide, and every link resolves', () => {
  for (const rel of ['feed/guide.md', 'feed/manifest.json', 'feed/tracker.json', 'feed/changes.json', 'feed/records.csv', 'llms.txt']) {
    assert.ok(html.limits.includes(`href="../${rel}"`), rel); assert.ok(fs.existsSync(path.join(APP, rel)), rel);
  }
  assert.ok(html.limits.includes('https://creativecommons.org/licenses/by/4.0/'));
});
