// The eight pages in static mode (WebGL blocked): each page on its own, its plates, its chrome and its parts.
// Every test opens its own page, so none depends on another having run.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { open, ready, text, ownText, allRows, allSources, shutdown } from './helpers.mjs';
import { createModel } from '../../src/app/model.js';
import { BANNED } from '../../scripts/copy-rules.mjs';
import { PAGES, SLUG } from '../../src/app/nav.js';
import { RECORDS, SOURCES, CITED } from '../counts.mjs';

const read = f => JSON.parse(fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'));
const D = read('data.json'), PLATES = read('plates.json');
const X = createModel(D);
// the day the version names, written out from the version string
const UPDATED = (([y, m, d]) => `${+d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1]} ${y}`)(D.version.slice(0, 10).split('-'));
const CH = D.chapters, FOOT = CH.find(c => c.id === 'foot');
const SECTIONS = PAGES.filter(p => p !== 'overview');
// With a film rendered, the picture box of the cover is the film's frame: a square, with the words beside it on a wide
// screen and under it on a narrow or an upright one. tests/browser/film.test.mjs holds the film itself.
const FILM = fs.existsSync(new URL('../../film/film.json', import.meta.url));
const chapterOf = id => CH.find(c => c.id === D.pages.find(p => p.id === id).chapter);
// the hosts of a page, in page order: its chapters, then the footer
const hostsOf = id => CH.filter(c => c.page === id).concat(FOOT);
const tidy = s => String(s || '').replace(/\s+/g, ' ').trim();
const rowIds = async p => { await allRows(p); return p.$$eval('#ledgerBody tr[data-row]', rs => rs.map(r => r.dataset.row)); };
const offOrigin = A => A.requests.filter(u => !u.startsWith(A.origin + '/') && !u.startsWith('blob:' + A.origin + '/') && !u.startsWith('data:'));
// the hosts that open a chapter or close the page; the contents entries of the overview are hosts with data-thumb
const MAIN_HOSTS = '[data-host]:not([data-thumb])';
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'";

after(shutdown);

// The ground of a plate and its dots, told apart by brightness: a dot is the paper ink, far brighter than the deepest ink.
const brightOf = hex => [1, 3, 5].reduce((s, i) => s + parseInt(hex.slice(i, i + 2), 16), 0);
// A still holds its picture: more than DOTS of its pixels are dots. The dimmest stills at the five sizes are the phone
// footer, near 0.009, and the Signals opener, near 0.014; a large opener holds 0.03 to 0.37.
const DOTS = .005;
const DOT = Object.fromEntries(CH.map(c => { const pal = PLATES.plates[c.plate].palette; return [c.id, (brightOf(pal.ink4) + brightOf(pal.paper)) / 2]; }));

// Runs in the page. For every host, with its still printed: where the picture box, the block of words and the lines of
// type are, and how many pixels of the still under those lines are dots.
const hostReport = dot => (async () => {
  const out = [];
  for (const h of document.querySelectorAll('[data-host]:not([data-thumb])')) {
    const pic = h.querySelector('[data-pic]'), cv = pic.querySelector('canvas.still'), words = h.querySelector('.host-text');
    cv.scrollIntoView({ block: 'center' });
    const t0 = performance.now();
    while (!cv.dataset.drawn && performance.now() - t0 < 6000) await new Promise(done => setTimeout(done, 40));
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    const H = h.getBoundingClientRect(), P = pic.getBoundingClientRect(), C = cv.getBoundingClientRect(), B = words.getBoundingClientRect();
    const stage = pic.querySelector('.host-stage'), G = stage ? stage.getBoundingClientRect() : P;
    const off = (a, b) => Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.width - b.width), Math.abs(a.height - b.height));
    const k = cv.width / C.width, ctx = cv.getContext('2d'), isDot = (d, i) => d[i] + d[i + 1] + d[i + 2] > dot[h.dataset.ch];
    const count = (x, y, w, hh) => { if (w < 1 || hh < 1) return 0; const d = ctx.getImageData(Math.round(x * k), Math.round(y * k), Math.max(1, Math.round(w * k)), Math.max(1, Math.round(hh * k))).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (isDot(d, i)) n++; return n; };
    const range = document.createRange(), walk = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
    let lines = 0, onPlate = 0, under = 0, l = Infinity, r = -Infinity;
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.nodeValue.trim()) continue;
      range.selectNodeContents(n);
      for (const q of range.getClientRects()) {
        if (!q.width || !q.height) continue;
        lines++; l = Math.min(l, q.left); r = Math.max(r, q.right);
        const x0 = Math.max(q.left, C.left), x1 = Math.min(q.right, C.right), y0 = Math.max(q.top, C.top), y1 = Math.min(q.bottom, C.bottom);
        if (x1 - x0 < 1 || y1 - y0 < 1) continue;
        onPlate++; under += count(x0 - C.left, y0 - C.top, x1 - x0, y1 - y0);
      }
    }
    const title = h.querySelector('h1, h2, .brand').getBoundingClientRect();
    out.push({
      ch: h.dataset.ch, small: h.dataset.small, pics: h.querySelectorAll('[data-pic]').length,
      picW: P.width, picH: P.height, stillOff: off(P, C), stageOff: off(P, G), fills: off(P, H) <= 1,
      inHost: P.left >= H.left - 1 && P.right <= H.right + 1 && P.top >= H.top - 1 && P.bottom <= H.bottom + 1,
      below: B.top >= P.bottom - 1, above: B.bottom <= P.top + 1, overlap: P.bottom - B.top, endsInWords: P.bottom <= B.bottom + 1, lines, onPlate, under,
      gutterL: l - H.left, gutterR: H.right - r, titleW: title.width, hostW: H.width,
      // the strip of the still that meets the words, and the whole still
      atJoint: B.top >= P.bottom - 1 ? count(0, C.height - 5, C.width, 5) : B.bottom <= P.top + 1 ? count(0, 0, C.width, 5) : -1,
      dots: count(0, 0, C.width, C.height), px: cv.width * cv.height
    });
  }
  return out;
})();

/* ---------- each page on its own ---------- */
for (const id of PAGES) {
  test(`${id}: its head, its one h1, the bar, its plates, the footer, the next line, and nothing it should not load`, async () => {
    const A = await open({ page: id });
    try {
      const p = A.page, c = chapterOf(id), url = A.url + SLUG[id];
      assert.equal(new URL(p.url()).pathname, new URL(url).pathname);
      assert.equal(await p.title(), id === 'overview' ? 'Terrorism Financing Tracker | PRAXIS' : `${c.title} | Terrorism Financing Tracker | PRAXIS`);
      assert.deepEqual(await p.$$eval('h1', hs => hs.map(h => h.innerText.replace(/\s+/g, ' ').trim())), [id === 'overview' ? 'Terrorism Financing Tracker' : c.title]);
      assert.deepEqual(await p.evaluate(() => [document.body.dataset.page, document.documentElement.dataset.root, document.body.dataset.ch, document.documentElement.dataset.ready]), [id, id === 'overview' ? './' : '../', c.id, '1']);
      assert.equal(await p.$eval('meta[http-equiv="Content-Security-Policy"]', m => m.content), CSP);

      // the bar: the PRAXIS landing page, the overview, the seven sections; this page is current
      const bar = await p.$$eval('.chapbar a', as => as.map(a => [a.href, a.getAttribute('aria-current'), a.textContent.replace(/\s+/g, ' ').trim()]));
      assert.equal(await p.getAttribute('.chapbar', 'aria-label'), 'Sections');
      assert.deepEqual(bar.map(b => b[0]), [A.origin + '/praxis/', A.url, ...SECTIONS.map(s => A.url + SLUG[s])]);
      assert.deepEqual(bar.map(b => b[2]), ['PRAXIS.', 'Financing', ...SECTIONS.map(s => `${chapterOf(s).no} ${chapterOf(s).short}`)]);
      assert.deepEqual(bar.filter(b => b[1]).map(b => [b[0], b[1]]), [[url, 'page']]);

      // the opener's label, words and ground follow chapters.mjs
      if (id !== 'overview') {
        assert.equal(tidy(await text(p, 'main > article > header .no')).toLowerCase(), `${c.no} / ${c.short}`.toLowerCase());
        assert.equal(tidy(await text(p, 'main > article > header .sub')), c.sub);
        assert.deepEqual(await p.$$eval('main > article', as => as.map(a => [a.id, a.dataset.ch])), [[c.id, c.id]]);
        assert.equal(await p.$eval('main > article > .body', b => ['paper', 'ink', 'deep'].find(k => b.classList.contains(k))), c.ground);
      }

      // every host's still fills its one picture box, with its alt text and bright dots
      const hosts = await p.$$eval(MAIN_HOSTS, hs => hs.map(h => ({ ch: h.dataset.ch, plate: h.dataset.plate, inst: h.dataset.instrument || '', pics: h.querySelectorAll('[data-pic]').length, still: !!h.querySelector(':scope > [data-pic] > canvas.still'), txt: !!h.querySelector(':scope > .host-text'), stages: h.querySelectorAll('.host-stage').length })));
      assert.deepEqual(hosts.map(h => [h.ch, h.plate, h.inst]), hostsOf(id).map(h => [h.id, h.plate, h.instrument || '']));
      assert.ok(hosts.every(h => h.pics === 1 && h.still && h.txt && h.stages === (h.inst ? 1 : 0)), JSON.stringify(hosts));
      for (let i = 0; i < hosts.length; i++) {
        const r = await p.evaluate(async ([n, sel]) => {
          const cv = document.querySelectorAll(sel)[n].querySelector('canvas.still');
          cv.scrollIntoView({ block: 'center' });
          const t0 = performance.now();
          while (!cv.dataset.drawn && performance.now() - t0 < 6000) await new Promise(done => setTimeout(done, 40));
          const pic = cv.parentElement.getBoundingClientRect(), box = cv.getBoundingClientRect(), w = cv.width, h = cv.height;
          const d = cv.getContext('2d').getImageData(Math.round(w * .2), Math.round(h * .2), Math.round(w * .6), Math.round(h * .6)).data;
          let bright = 0; for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] > 420) bright++;
          return { label: cv.getAttribute('aria-label'), role: cv.getAttribute('role'), fill: Math.max(Math.abs(pic.width - box.width), Math.abs(pic.height - box.height)), w, bright, drawn: cv.dataset.drawn || '' };
        }, [i, MAIN_HOSTS]);
        const at = `${id} ${hosts[i].ch}`;
        assert.equal(r.drawn, hosts[i].plate, at + ' drawn');
        assert.equal(r.role, 'img', at);
        assert.equal(r.label, PLATES.plates[hosts[i].plate].alt, at);
        assert.ok(r.fill <= 1 && r.w > 300, `${at} ${JSON.stringify(r)}`);
        assert.ok(r.bright > 40, `${at} bright pixels ${r.bright}`);
      }

      // the footer: the overview and the seven sections, and the licence
      assert.deepEqual(await p.$$eval('#footTracker a', as => as.map(a => [a.href, a.textContent.trim()])), [[A.url, 'Overview'], ...SECTIONS.map(s => [A.url + SLUG[s], chapterOf(s).title])]);
      assert.ok(new URL(await p.$eval('.foot a[href$="LICENSE"]', a => a.href)).pathname.endsWith('/praxis/LICENSE'));

      // the next line names the following page; the last points back to the overview
      if (id === 'overview') assert.equal(await p.$('nav.next'), null);
      else {
        const next = SECTIONS[SECTIONS.indexOf(id) + 1];
        const line = await p.$eval('nav.next', n => {
          n.scrollIntoView({ block: 'center' });
          const [to, all] = [...n.querySelectorAll('a')], size = e => parseFloat(getComputedStyle(e).fontSize), r = to.getBoundingClientRect(), b = n.getBoundingClientRect();
          return {
            label: n.getAttribute('aria-label'), text: n.innerText.replace(/\s+/g, ' ').trim(), links: [...n.querySelectorAll('a')].map(a => [a.href, a.textContent.trim()]),
            ch: n.dataset.ch, ground: getComputedStyle(n).backgroundColor, ink: getComputedStyle(n).getPropertyValue('--ink').trim(), inFoot: n.compareDocumentPosition(document.querySelector('.foot')) & Node.DOCUMENT_POSITION_FOLLOWING,
            toSize: size(to), allSize: size(all), inView: r.top >= 44 && r.bottom <= innerHeight && r.width > 0, inBand: r.top >= b.top && r.bottom <= b.bottom, wide: Math.abs(b.width - innerWidth) <= 1
          };
        });
        assert.equal(line.label, 'Next section');
        // a band across the page in the page's own ink, before the footer, with the next title the largest thing in it
        const rgb = h => `rgb(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;
        assert.equal(line.ch, c.id); assert.equal(line.ground, rgb(line.ink), JSON.stringify(line));
        assert.equal(line.ink, PLATES.plates[c.plate].palette.ink);
        assert.ok(line.inFoot && line.wide && line.inView && line.inBand, JSON.stringify(line));
        assert.ok(line.toSize >= 34 && line.toSize >= 2 * line.allSize, JSON.stringify(line));
        assert.equal(await p.isVisible('nav.next a >> nth=0'), true);
        if (next) {
          assert.ok(line.text.startsWith(`NEXT / ${chapterOf(next).no} ${chapterOf(next).short.toUpperCase()}`), line.text);
          assert.deepEqual(line.links, [[A.url + SLUG[next], chapterOf(next).title], [A.url + '#contents', 'Contents']]);
        } else {
          assert.ok(line.text.startsWith('BACK TO THE START'), line.text);
          assert.deepEqual(line.links, [[A.url, 'Overview'], [A.url + '#contents', 'Contents']]);
        }
      }

      // the overlay waits in its store on the two instrument pages; no scene of the old page is left
      assert.equal(await p.$('#gl'), null); assert.equal(await p.$('#segMode'), null); assert.equal(await p.$('picture, img'), null);
      if (['sources', 'places'].includes(id)) {
        assert.equal(await p.$eval('#hudStore', e => e.hidden), true);
        for (const h of ['hud', 'rail', 'chips', 'stageFile', 'zoomIn', 'zoomOut', 'zoomReset', 'ticker', 'stageLabels']) assert.notEqual(await p.$(`#hudStore #${h}`), null, h);
      } else assert.equal(await p.$('#hudStore'), null);
      assert.equal(await p.$('.sitenav') !== null, id === 'overview');

      // the rendered text obeys the copy rules (the words of the wallet files are OFAC's, and are passed over), and GCERF
      // is named only where a source is cited
      const body = await ownText(p);
      for (const re of BANNED) { const m = body.match(re); assert.equal(m, null, `${id}: ${re} near "${m ? body.slice(Math.max(0, m.index - 50), m.index + 50) : ''}"`); }
      const stray = await p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.children.length === 0 && /GCERF/.test(e.textContent) && !e.closest('#gold, #srcBody, #ledgerBody, #moves, #lsrc')).map(e => e.outerHTML.slice(0, 120)));
      assert.deepEqual(stray, []);

      // what it loads: nothing from another origin, no scene, the world only on Places
      assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []);
      assert.deepEqual(offOrigin(A), []);
      assert.equal(A.requests.some(u => /\/(stage\.js|land\.json)$|\/img\//.test(u)), false, id);
      assert.equal(A.requests.some(u => u.endsWith('/world.json')), id === 'places', id);
      assert.ok(A.requests.some(u => u.endsWith('/plates.json')) && A.requests.some(u => u.endsWith('/data.json')), id);

      // pressing the next line's title opens the following page
      if (id !== 'overview') {
        const next = SECTIONS[SECTIONS.indexOf(id) + 1];
        await p.click('nav.next a >> nth=0');
        await p.waitForURL(A.url + (next ? SLUG[next] : ''));
        await ready(p);
        assert.equal(await p.evaluate(() => document.body.dataset.page), next || 'overview');
        assert.deepEqual(A.errors, [], id + ' after the next line');
      }
    } finally { await A.close(); }
  });
}

test('each built page names its plates and their placement as the manifest does, before any script runs', () => {
  for (const id of PAGES) {
    const html = fs.readFileSync(new URL('../../' + SLUG[id] + 'index.html', import.meta.url), 'utf8'), want = hostsOf(id);
    // the contents entries of the overview are hosts too, told apart by data-thumb; they have a test of their own
    const all = html.match(/<[a-z]+ [^>]*\bdata-host\b[^>]*>/g), tags = all.filter(t => !/\sdata-thumb[\s>]/.test(t));
    assert.equal(all.length - tags.length, id === 'overview' ? SECTIONS.length : 0, id);
    assert.equal(tags.length, want.length, id);
    const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? m[1] : null; };
    const share = (tag, name) => { const m = (attr(tag, 'style') || '').match(new RegExp(`${name}:\\s*([0-9.]+)`)); return m ? Number(m[1]) : 0; };
    tags.forEach((tag, i) => {
      const c = want[i], t = PLATES.plates[c.plate].text;
      assert.deepEqual([attr(tag, 'data-ch'), attr(tag, 'data-plate'), attr(tag, 'data-instrument') || ''], [c.id, c.plate, c.instrument || ''], id + ' ' + c.id);
      assert.deepEqual([attr(tag, 'data-side'), attr(tag, 'data-v'), attr(tag, 'data-small'), share(tag, '--keep'), share(tag, '--base')], [t.side, t.v, t.small, t.keep || 0, t.base || 0], id + ' ' + c.id);
    });
    const alts = [...html.matchAll(/<canvas class="still" role="img" aria-label="([^"]*)">/g)].map(m => m[1]);
    assert.deepEqual(alts, want.map(c => PLATES.plates[c.plate].alt), id);
    assert.equal((html.match(/\sdata-pic[\s>]/g) || []).length, all.length, id);
  }
});

test('every still fills its one picture box at five sizes, and no dot of a plate stands under the words', async () => {
  // which hosts lay their words on the plate when the screen is wide; the others stand them at its foot
  const onPlate = CH.filter(c => PLATES.plates[c.plate].text.v !== 'foot').map(c => c.id);
  assert.deepEqual(onPlate, ['top', 'signals', 'ledger', 'foot']);
  for (const size of [{ width: 1920, height: 1080 }, { width: 1440, height: 900 }, { width: 1024, height: 768 }, { width: 768, height: 1024 }, { mobile: true }]) {
    for (const id of PAGES) {
      const B = await open({ page: id, ...size });
      try {
        const wide = !size.mobile && size.width > size.height, tag = `${size.mobile ? '390' : size.width} ${id}`;
        const hosts = await B.page.evaluate(hostReport, DOT);
        assert.deepEqual(hosts.map(h => h.ch), hostsOf(id).map(c => c.id), tag);
        for (const h of hosts) {
          const at = `${tag} ${h.ch} ${JSON.stringify(h)}`;
          assert.equal(h.pics, 1, at);
          assert.ok(h.stillOff <= 1 && h.stageOff <= 1, at);
          // The phone footer's box is the relief alone: wider than the screen, which crops its sides, and as tall as the
          // lower two fifths of the plate at that width. Every other box lies inside its host.
          if (h.ch === 'foot' && h.hostW <= 700) assert.ok(h.picW > h.hostW && h.picH >= 128 && Math.abs(h.picW / h.picH - 4.1) < 0.05, at);
          else assert.ok(h.inHost && h.picW > 300 && h.picH > 200, at);
          assert.ok(h.lines >= 2 && h.dots > DOTS * h.px, at);
          assert.equal(h.under, 0, at);
          // the cover with its film: the frame is square and no line of the words lies on it
          if (FILM && id === 'overview' && h.ch === 'top') { assert.ok(!h.fills && Math.abs(h.picW - h.picH) <= 1 && h.onPlate === 0 && (wide || h.below), at); continue; }
          // on a wide screen the picture box is the whole host where the words lie on the plate
          if (wide && onPlate.includes(h.ch)) { assert.ok(h.fills && h.onPlate >= 2, at); continue; }
          // at the foot of a plate the picture runs on under the first lines of the words and ends there, inside the host
          // at any width; on a narrow or an upright screen it ends where the words begin
          if (wide) assert.ok(h.overlap >= -1 && h.endsInWords, at);
          else assert.ok(!h.fills && (h.small === 'above' ? h.above : h.below), at);
        }
        assert.deepEqual(B.errors, [], tag);
      } finally { await B.close(); }
    }
  }
});

test('on a narrow screen the words stand off the picture, which fades into their ground', async () => {
  for (const id of PAGES) {
    const B = await open({ page: id, mobile: true });
    try {
      const hosts = await B.page.evaluate(hostReport, DOT);
      assert.deepEqual(hosts.map(h => h.small), hostsOf(id).map(c => PLATES.plates[c.plate].text.small), id);
      for (const h of hosts) {
        const at = `${id} ${h.ch} ${JSON.stringify(h)}`;
        // the block of words lies wholly above or below the picture box
        assert.ok(h.small === 'above' ? h.above && !h.below : h.below && !h.above, at);
        // the last rows of the still against the words hold no dot, and the picture is there further in
        assert.equal(h.atJoint, 0, at);
        assert.equal(h.under, 0, at);
        assert.ok(h.dots > DOTS * h.px, at);
        assert.ok(h.gutterL >= 15.5 && h.gutterR >= 15.5 && h.titleW <= h.hostW - 31, at);
      }
      assert.deepEqual(B.errors, [], id); assert.deepEqual(B.csp, [], id);
    } finally { await B.close(); }
  }
});

// Runs initHosts a second time in the page, on the page's own hosts, and reports what it hands the live scene.
const liveReport = (follow) => (async () => {
  const frames = n => new Promise(done => { const step = () => (n-- > 0 ? requestAnimationFrame(step) : done()); step(); });
  // the page's own hosts print their stills again when the faces arrive; that is over before this second set starts
  await document.fonts.ready;
  const root = document.documentElement.dataset.root;
  const { initHosts } = await import(root + 'src/app/hosts.js');
  const { loadPlates } = await import(root + 'src/app/plate2d.js');
  const seen = [];
  // the marks the page's own hosts left go, so a still marked from here on was printed by this second set
  for (const c of document.querySelectorAll('canvas.still')) delete c.dataset.drawn;
  const hosts = initHosts({ plates: await loadPlates(root), onActive: el => seen.push(el.dataset.ch) });
  const el = id => document.querySelector(id === 'top' ? '#top' : `#${id} > .opener`);
  const rectOf = id => { const c = hosts.clearOf(el(id)), P = el(id).querySelector('[data-pic]').getBoundingClientRect(); return { c, w: P.width, h: P.height }; };
  const wordsTop = id => { const h = el(id), P = h.querySelector('[data-pic]').getBoundingClientRect(); return h.querySelector('.no').getBoundingClientRect().top - P.top; };
  // the host in view is reported once the observer has measured it
  const until = async ok => { const t0 = performance.now(); while (!ok() && performance.now() - t0 < 4000) await frames(2); };
  await until(() => seen.length > 0);
  const first = seen.slice();
  el(follow).scrollIntoView();
  await until(() => seen[seen.length - 1] === follow);
  const out = { mode: hosts.mode, order: hosts.hosts.map(h => h.dataset.ch), first, later: seen.slice(), stray: hosts.clearOf(document.body), rects: {} };
  for (const h of hosts.hosts) if (h.dataset.ch !== 'foot') out.rects[h.dataset.ch] = { ...rectOf(h.dataset.ch), wordsTop: h.querySelector('.no') ? wordsTop(h.dataset.ch) : null };
  // the live scene takes the host it followed: its still goes, and comes back when the scene lets go
  const still = el(follow).querySelector('canvas.still');
  await until(() => !!still.dataset.drawn);
  hosts.setLive(h => h !== el(follow));
  await until(() => !still.dataset.drawn);
  out.live = { mode: hosts.mode, drawn: still.dataset.drawn || '', width: still.width };
  hosts.setLive(null);
  await until(() => !!still.dataset.drawn);
  out.back = { mode: hosts.mode, drawn: still.dataset.drawn || '', width: still.width };
  return out;
})();

test('the hosts hand the live scene the picture box, the clear rect and the host in view', async () => {
  const B = await open();
  try {
    const r = await B.page.evaluate(liveReport, 'edition');
    assert.equal(r.mode, 'static');
    assert.deepEqual(r.order, ['top', 'edition', 'foot']);
    assert.deepEqual(r.first, ['top']);
    assert.equal(r.later[r.later.length - 1], 'edition');
    assert.equal(r.stray, null);
    // at the foot of a plate: everything from 14 px above the first line down, across the whole picture and past it
    const ed = r.rects.edition, e = ed.c;
    assert.ok(e.x <= -1000 && e.x + e.w >= ed.w + 1000 && e.y + e.h >= ed.h + 1000, JSON.stringify(ed));
    assert.ok(Math.abs(e.y - (ed.wordsTop - 14)) <= 6 && e.y < ed.h, JSON.stringify(ed));
    // on the plate, right column: from just left of the words out past the right edge, set at the top, so the rect
    // runs up past the top and stops under the words
    const top = r.rects.top, t = top.c;
    // (with a film rendered the picture is the film's frame and the words stand beside it: the rect lies wholly to
    // the right of the picture, at every height)
    if (FILM) assert.ok(t.x >= top.w && t.x + t.w >= top.w + 1000 && t.y <= -1000 && t.y + t.h >= top.h + 1000, JSON.stringify(top));
    else {
      assert.ok(t.x > top.w * .4 && t.x + t.w >= top.w + 1000, JSON.stringify(top));
      assert.ok(t.y <= -1000 && t.y + t.h > top.h * .5 && t.y + t.h < top.h, JSON.stringify(top));
    }
    assert.deepEqual(r.live, { mode: 'live', drawn: '', width: 0 });
    assert.equal(r.back.mode, 'static'); assert.equal(r.back.drawn, '20'); assert.ok(r.back.width > 300);
    assert.deepEqual(B.errors, []); assert.deepEqual(B.csp, []);
  } finally { await B.close(); }
  const L = await open({ page: 'ledger' });
  try {
    const r = await L.page.evaluate(liveReport, 'ledger');
    assert.deepEqual(r.order, ['ledger', 'foot']);
    // on the plate in the middle, right column: the rect takes that side from top to bottom
    const led = r.rects.ledger, l = led.c;
    assert.ok(l.x > led.w * .4 && l.x + l.w >= led.w + 1000, JSON.stringify(led));
    assert.ok(l.y <= -1000 && l.y + l.h >= led.h + 1000, JSON.stringify(led));
    assert.deepEqual(r.live, { mode: 'live', drawn: '', width: 0 });
    assert.equal(r.back.drawn, '08'); assert.ok(r.back.width > 300);
    assert.deepEqual(L.errors, []); assert.deepEqual(L.csp, []);
  } finally { await L.close(); }
});

/* ---------- chrome ---------- */
test('the body follows the chapter in view while the bar keeps the page it was built for', async () => {
  const A = await open();
  try {
    const p = A.page;
    assert.equal(await p.getAttribute('.chapbar .here', 'aria-current'), 'page');
    await p.evaluate(() => document.querySelector('#edition').scrollIntoView());
    await p.waitForFunction(() => document.body.dataset.ch === 'edition');
    assert.deepEqual(await p.$$eval('.chapbar [aria-current]', as => as.map(a => a.textContent.trim())), ['Financing']);
    const bar = await p.evaluate(() => { const b = document.querySelector('.chapbar'), r = b.getBoundingClientRect(); return { top: r.top, h: r.height, pos: getComputedStyle(b).position }; });
    assert.deepEqual(bar, { top: 0, h: 44, pos: 'sticky' });
    await p.evaluate(() => scrollTo(0, 0));
    await p.waitForFunction(() => document.body.dataset.ch === 'top');
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
  // on a section page the current item and the dot take that page's paper ink once their colour transitions have run
  const L = await open({ page: 'ledger' });
  try {
    const p = L.page;
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).getPropertyValue('--paper').trim()), '#f7f4e9');
    await p.waitForFunction(() => getComputedStyle(document.querySelector('.chapbar a[aria-current]')).color === 'rgb(247, 244, 233)');
    await p.waitForFunction(() => getComputedStyle(document.querySelector('.chapbar .dot')).backgroundColor === 'rgb(247, 244, 233)');
    await p.evaluate(() => document.querySelector('.foot').scrollIntoView());
    await p.waitForFunction(() => document.body.dataset.ch === 'foot');
    assert.deepEqual(L.errors, []);
  } finally { await L.close(); }
});

test('on a narrow screen the bar starts with the current section in view', async () => {
  const A = await open({ page: 'elsewhere', mobile: true });
  try {
    const inView = () => { const L = document.querySelector('.chaps').getBoundingClientRect(), a = document.querySelector('.chaps a[aria-current]').getBoundingClientRect(); return a.left >= L.left - 1 && a.right <= L.right + 1; };
    await A.page.evaluate(() => document.fonts.ready);
    await A.page.waitForFunction(inView);
    assert.ok(await A.page.evaluate(() => document.querySelector('.chaps').scrollLeft > 0));
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});

test('the overview: navy ground, the edition figures, and the seven sections', async () => {
  const A = await open();
  try {
    const p = A.page;
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(11, 17, 32)');
    assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), 'rgb(11, 17, 32)');
    assert.deepEqual(await p.$$eval('#openFigs dd', ds => ds.map(d => d.textContent.trim())), [String(RECORDS), String(CITED), '17']);
    assert.deepEqual(await p.$$eval('#openFigs dt', ds => ds.map(d => d.textContent.trim())), ['Records', 'Sources', 'Groups']);
    assert.equal(tidy(await p.$eval('#openEdition', e => e.textContent)), 'Edition of 25 Dec 2026');
    assert.equal(await p.getAttribute('.opening a.btn', 'href'), '#edition');
    // This edition keeps its h2, its body headings stay h3, and its label reads SUMMARY
    assert.equal(tidy(await text(p, '#edition header h2')), 'This edition');
    assert.equal(tidy(await text(p, '#edition header .no')), 'SUMMARY');
    assert.deepEqual(await p.$$eval('#edition .body h3', hs => hs.map(h => h.textContent.trim())), ['Largest figures on record', 'Within reach']);
    assert.equal(tidy(await text(p, '#contents h2')), 'The sections');
    const items = await p.$$eval('#contents ol > li > a', as => as.map(a => [a.href, a.innerText.replace(/\s+/g, ' ').trim()]));
    assert.deepEqual(items, SECTIONS.map(s => { const c = chapterOf(s); return [A.url + SLUG[s], `${c.no} ${c.title} ${c.sub}`]; }));
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});

/* ---------- the contents, the cover and the cross-fade ---------- */
const ENTRIES = SECTIONS.map(s => ({ page: s, c: chapterOf(s) }));
const gridOf = c => '/' + PLATES.plates[c.plate].file;
const gridsAsked = A => A.requests.filter(u => ENTRIES.some(e => u.endsWith(gridOf(e.c)))).map(u => u.slice(u.lastIndexOf('/plates/')));

// Runs in the page, with the contents scrolled to: every entry's box, its picture box, its still and its words.
const entryReport = dot => (async () => {
  document.querySelector('#contents').scrollIntoView();
  const out = [];
  for (const a of document.querySelectorAll('#contents a.entry')) {
    const pic = a.querySelector('[data-pic]'), cv = pic.querySelector('canvas.still'), words = a.querySelector('.words');
    const t0 = performance.now();
    while (!cv.dataset.drawn && performance.now() - t0 < 6000) await new Promise(done => setTimeout(done, 40));
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    const E = a.getBoundingClientRect(), P = pic.getBoundingClientRect(), C = cv.getBoundingClientRect(), T = words.getBoundingClientRect();
    const d = cv.width && cv.height ? cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data : [];
    let dots = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > dot[a.dataset.ch]) dots++;
    out.push({
      ch: a.dataset.ch, drawn: cv.dataset.drawn || '', dots, pitch: Math.max(P.width / 146, P.height / 82), top: E.top + scrollY, bottom: E.bottom + scrollY, left: E.left, width: E.width, picW: P.width, picH: P.height,
      stillOff: Math.max(Math.abs(P.left - C.left), Math.abs(P.top - C.top), Math.abs(P.width - C.width), Math.abs(P.height - C.height)),
      picIn: P.left >= E.left - 1 && P.right <= E.right + 1 && Math.abs(P.top - E.top) <= 1 && Math.abs(P.bottom - E.bottom) <= 1,
      wordsOff: T.right <= P.left + 1 || T.bottom <= P.top + 1 || T.top >= P.bottom - 1, wordsIn: T.left >= E.left && T.right <= E.right + 1 && T.top >= E.top && T.bottom <= E.bottom + 1
    });
  }
  return out;
})();

test('the contents: seven entries in page order, each one link in its own inks with a strip of its own plate', async () => {
  const A = await open();
  try {
    const p = A.page;
    const got = await p.$$eval('#contents ol > li > a.entry', as => as.map(a => ({
      href: a.href, host: a.hasAttribute('data-host'), thumb: a.hasAttribute('data-thumb'), ch: a.dataset.ch, plate: a.dataset.plate,
      pics: a.querySelectorAll('[data-pic]').length, still: !!a.querySelector(':scope > [data-pic] > canvas.still'), hidden: a.querySelector('canvas.still').getAttribute('aria-hidden'),
      words: [...a.querySelectorAll('.words > span')].map(s => s.textContent.trim()),
      ink: getComputedStyle(a).getPropertyValue('--ink').trim(), paper: getComputedStyle(a).getPropertyValue('--paper').trim()
    })));
    assert.deepEqual(got, ENTRIES.map(({ page, c }) => { const pal = PLATES.plates[c.plate].palette; return { href: A.url + SLUG[page], host: true, thumb: true, ch: c.id, plate: c.plate, pics: 1, still: true, hidden: 'true', words: [c.no, c.title, c.sub], ink: pal.ink, paper: pal.paper }; }));
    assert.equal(await p.$$eval('#contents a', as => as.length), 7);

    // while the contents is more than a screen away none of its tone grids is asked for, and none of its stills is printed
    await p.evaluate(() => document.fonts.ready);
    await p.waitForFunction(() => !!document.querySelector('#top canvas.still').dataset.drawn);
    assert.ok(await p.evaluate(() => document.querySelector('#contents').getBoundingClientRect().top > 2 * innerHeight));
    assert.deepEqual(gridsAsked(A), []);
    assert.deepEqual(await p.$$eval('#contents canvas.still', cs => cs.map(c => c.dataset.drawn || '')), ENTRIES.map(() => ''));

    // scrolled to, each prints its own plate: the still fills its one picture box and holds dots
    const es = await p.evaluate(entryReport, DOT);
    assert.deepEqual(es.map(e => [e.ch, e.drawn]), ENTRIES.map(({ c }) => [c.id, c.plate]));
    for (const e of es) assert.ok(e.stillOff <= 1 && e.picIn && e.picW >= 200 && e.picH >= 100 && e.dots > 400, JSON.stringify(e));
    assert.deepEqual(gridsAsked(A).sort(), ENTRIES.map(({ c }) => gridOf(c)).sort());

    // one link each: a ring when the keyboard reaches it, and a hover that changes its ground and moves nothing
    const first = p.locator('#contents a.entry').first();
    await p.locator('#edition .body a').last().focus();
    await p.keyboard.press('Tab');
    const ring = await p.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return { entry: a.matches('a.entry[data-ch="sources"]'), style: s.outlineStyle, width: parseFloat(s.outlineWidth), offset: parseFloat(s.outlineOffset) }; });
    assert.equal(ring.entry, true); assert.equal(ring.style, 'solid');
    // drawn inside the band, which runs to both edges of the page
    assert.ok(ring.width >= 2 && ring.offset < 0, JSON.stringify(ring));
    const boxes = () => p.$$eval('#contents a.entry, #contents a.entry *', els => els.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }));
    const ground = () => first.evaluate(a => getComputedStyle(a).backgroundColor);
    const before = await boxes(), rest = await ground();
    await first.hover();
    await p.waitForFunction(was => { const a = document.querySelector('#contents a.entry'); return a.getAnimations().length === 0 && getComputedStyle(a).backgroundColor !== was; }, rest);
    assert.deepEqual(await boxes(), before);
    assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []);
  } finally { await A.close(); }
});

test('the contents stacks its seven entries across the page, wide or narrow, with the words clear of the plate', async () => {
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 768, height: 1024 }, { mobile: true }]) {
    const B = await open(size);
    try {
      const tag = size.mobile ? '390' : String(size.width);
      const es = await B.page.evaluate(entryReport, DOT), iw = await B.page.evaluate(() => innerWidth);
      assert.equal(es.length, 7, tag);
      es.forEach((e, i) => {
        const at = `${tag} ${JSON.stringify(e)}`;
        assert.ok(e.left === 0 && Math.abs(e.width - iw) <= 1, at);
        if (i) assert.ok(Math.abs(e.top - es[i - 1].bottom) <= 1, at);
        assert.ok(e.drawn && e.stillOff <= 1 && e.picIn && e.dots > 200, at);
        assert.ok(e.wordsOff && e.wordsIn, at);
        // the strip prints from a coarser grid than an opener, so its dots stay large enough to read as dots
        assert.ok(e.pitch >= (size.mobile ? 1.5 : 2), at);
      });
      assert.deepEqual(B.errors, [], tag);
    } finally { await B.close(); }
  }
});

test('the hosts keep the contents entries as stills: not listed, never the host in view, never handed to the live scene', async () => {
  const A = await open();
  try {
    const r = await A.page.evaluate(async () => {
      const frames = n => new Promise(done => { const step = () => (n-- > 0 ? requestAnimationFrame(step) : done()); step(); });
      const until = async ok => { const t0 = performance.now(); while (!ok() && performance.now() - t0 < 5000) await frames(2); };
      await document.fonts.ready;
      const root = document.documentElement.dataset.root;
      const { initHosts } = await import(root + 'src/app/hosts.js');
      const { loadPlates } = await import(root + 'src/app/plate2d.js');
      for (const c of document.querySelectorAll('canvas.still')) delete c.dataset.drawn;
      const mark = el => el.dataset.ch + (el.hasAttribute('data-thumb') ? ' thumb' : ''), seen = [], asked = [];
      const hosts = initHosts({ plates: await loadPlates(root), onActive: el => seen.push(mark(el)) });
      const thumbs = [...document.querySelectorAll('[data-thumb]')], stills = thumbs.map(t => t.querySelector('canvas.still'));
      const foot = document.querySelector('.foot canvas.still');
      // the contents fills the screen: its entries are the largest things in view
      thumbs[2].scrollIntoView({ block: 'center' });
      await until(() => stills.every(s => s.dataset.drawn) && !!foot.dataset.drawn);
      await frames(4);
      const printed = stills.map(s => s.dataset.drawn || '');
      // the live scene takes every host it is offered
      hosts.setLive(el => { asked.push(mark(el)); return false; });
      await until(() => !foot.dataset.drawn);
      await frames(4);
      const P = thumbs[0].querySelector('[data-pic]').getBoundingClientRect();
      return { listed: hosts.hosts.map(mark), seen, asked: [...new Set(asked)], printed, kept: stills.map(s => [s.dataset.drawn || '', s.width > 0]), footGone: !foot.dataset.drawn, clear: hosts.clearOf(thumbs[0]), picW: P.width, picH: P.height };
    });
    assert.deepEqual(r.listed, ['top', 'edition', 'foot']);
    assert.deepEqual(r.seen.filter(s => / thumb$/.test(s)), [], JSON.stringify(r.seen));
    assert.ok(r.asked.length > 0 && r.asked.every(s => !/ thumb$/.test(s)), JSON.stringify(r.asked));
    assert.deepEqual(r.printed, ENTRIES.map(({ c }) => c.plate));
    assert.deepEqual(r.kept, ENTRIES.map(({ c }) => [c.plate, true]));
    assert.equal(r.footGone, true);
    // an entry's still clears toward its words: everything left of a line at or before the picture's left edge, top to bottom
    const k = r.clear;
    assert.ok(k.x <= -1000 && k.x + k.w <= 0 && k.x + k.w > -96 && k.y <= -1000 && k.y + k.h >= r.picH + 1000, JSON.stringify(r));
    assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []);
  } finally { await A.close(); }
});

test('on the overview the section bar shows at the foot of the first screen, under the cover and its button', async () => {
  for (const [width, height] of [[1440, 900], [1366, 768]]) {
    const A = await open({ width, height });
    try {
      const p = A.page;
      await p.evaluate(() => document.fonts.ready);
      const box = sel => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height }; });
      const bar = await box('.chapbar'), cover = await box('#top'), btn = await box('.opening a.btn'), at = `${width}x${height} ${JSON.stringify({ bar, cover, btn })}`;
      assert.equal(await p.evaluate(() => scrollY), 0, at);
      assert.ok(bar.top < height && Math.abs(bar.bottom - height) <= 1, at);
      assert.ok(Math.abs(cover.h - (height - 44)) <= 1 && Math.abs(cover.bottom - bar.top) <= 1, at);
      assert.ok(btn.top > 0 && btn.bottom < bar.top, at);
      assert.equal(await p.isVisible('.opening a.btn'), true);
      // scrolled past the cover, the bar stays at the top
      await p.evaluate(() => document.querySelector('#edition').scrollIntoView());
      assert.equal((await box('.chapbar')).top, 0, at);
      assert.deepEqual(A.errors, [], at);
    } finally { await A.close(); }
  }
});

test('one page cross-fades into the next, unless the reader has asked for less motion, and the bar keeps its place', async () => {
  const css = fs.readFileSync(new URL('../../app.css', import.meta.url), 'utf8');
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*no-preference\)\{@view-transition\{navigation:auto\}\}/);
  for (const reducedMotion of [false, true]) {
    const A = await open({ reducedMotion });
    try {
      const p = A.page;
      assert.equal(await p.$eval('.chapbar', b => getComputedStyle(b).viewTransitionName), 'chapbar');
      assert.equal(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), reducedMotion);
      // the page that opens next says whether it was revealed through a transition
      await p.addInitScript("addEventListener('pagereveal', e => { window.__revealed = e.viewTransition ? 'transition' : 'plain'; });");
      await p.click('.chapbar .chaps a >> nth=0');
      await p.waitForURL(A.url + 'sources/');
      await ready(p);
      assert.equal(await p.evaluate(() => window.__revealed), reducedMotion ? 'plain' : 'transition');
      assert.equal(await p.$eval('.chapbar', b => getComputedStyle(b).viewTransitionName), 'chapbar');
      assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []);
    } finally { await A.close(); }
  }
});

test('the site nav marks Financing and folds behind a menu button on a narrow screen', async () => {
  const A = await open();
  try {
    const p = A.page;
    assert.deepEqual(await p.$$eval('#sitemenu a', as => as.map(a => [a.textContent.trim(), a.getAttribute('href'), a.getAttribute('aria-current')])), [
      ['RESEARCH', '../research/', null], ['TREMOR', '../ews/', null], ['FINANCING', './', 'page'], ['EVALUATION', '../evaluation/', null], ['360', '../360/', null],
      ['GitHub', 'https://github.com/emmaodjidja-sys/praxis', null]]);
    assert.equal(await p.getAttribute('.sitenav .brand', 'href'), '../');
    assert.equal(await p.getAttribute('#sitemenu', 'aria-label'), 'PRAXIS');
    assert.equal(await p.isVisible('#sitemenu a[aria-current="page"]'), true);
    assert.equal(await p.isVisible('.sitenav .menu'), false);
  } finally { await A.close(); }
  const B = await open({ width: 600, height: 900 });
  try {
    const q = B.page;
    assert.equal(await q.isVisible('.sitenav .menu'), true);
    assert.equal(await q.isVisible('#sitemenu a[aria-current="page"]'), false);
    assert.equal(await q.getAttribute('.sitenav .menu', 'aria-expanded'), 'false');
    await q.click('.sitenav .menu');
    assert.equal(await q.getAttribute('.sitenav .menu', 'aria-expanded'), 'true');
    for (const t of ['RESEARCH', 'TREMOR', 'FINANCING', 'EVALUATION', '360']) assert.equal(await q.isVisible(`#sitemenu a:text-is("${t}")`), true, t);
    await q.keyboard.press('Escape');
    assert.equal(await q.getAttribute('.sitenav .menu', 'aria-expanded'), 'false');
    assert.equal(await q.isVisible('#sitemenu a[aria-current="page"]'), false);
    assert.deepEqual(B.errors, []);
  } finally { await B.close(); }
});

test('the footer has the statement, three link columns and the licence', async () => {
  for (const id of ['overview', 'limits']) {
    const A = await open({ page: id });
    try {
      const p = A.page, up = id === 'overview' ? '../' : '../../';
      assert.deepEqual(await p.$$eval('.foot .col h2', hs => hs.map(h => h.textContent.trim())), ['Tracker', 'Sources', 'PRAXIS']);
      // each source is cited by its publisher's own page, opened in a new tab
      const src = await p.$$eval('#footSources a', as => as.map(a => [a.textContent.trim(), a.getAttribute('href'), a.target, a.rel]));
      assert.deepEqual(src, ['mt38', 'fatf', 'poe25', 'bow', 'acled', 'unicri'].map(s => [D.sources[s].org, D.sources[s].url, '_blank', 'noopener']));
      assert.ok(src.every(s => s[1].startsWith('https://')));
      assert.deepEqual(await p.$$eval('#footPraxis a', as => as.map(a => [a.textContent.trim(), a.getAttribute('href')])), [['Lab', up], ['Research', up + 'research/'], ['TREMOR', up + 'ews/'], ['Evaluation', up + 'evaluation/'], ['360', up + '360/'], ['GitHub', 'https://github.com/emmaodjidja-sys/praxis']]);
      const lic = await p.$eval('.foot a[href$="LICENSE"]', a => [a.textContent.trim(), new URL(a.href).pathname]);
      assert.equal(lic[0], 'AGPL-3.0'); assert.ok(lic[1].endsWith('/praxis/LICENSE'), lic[1]);
      assert.equal((await p.request.get(A.origin + lic[1])).status(), 200);
      assert.equal(tidy(await text(p, '.foot .brand')), 'PRAXIS.');
      assert.equal(new URL(await p.$eval('.foot .brand', a => a.href)).pathname, '/praxis/');
      assert.equal(tidy(await text(p, '.foot .say')), 'Tracks how armed groups are financed and where prevention can reach the money.');
      assert.equal(tidy(await p.$eval('#footEdition', e => e.textContent)), UPDATED === '25 Dec 2026' ? 'Edition of 25 Dec 2026' : `Edition of 25 Dec 2026, updated ${UPDATED}`);
      // at 1440 by 900 the words stay clear of the frieze, which starts 59 per cent down the plate
      const box = await p.evaluate(() => { const f = document.querySelector('.foot').getBoundingClientRect(), t = document.querySelector('.foot .host-text').getBoundingClientRect(); return { h: f.height, w: f.width, bottom: t.bottom - f.top }; });
      const plateH = Math.max(box.h, box.w * PLATES.h / PLATES.w);
      assert.ok(box.bottom < box.h - plateH * 0.41, JSON.stringify(box));
      assert.deepEqual(A.errors, []);
    } finally { await A.close(); }
  }
});

test('nothing scrolls sideways from 1440 down to 320, on any page', async () => {
  for (const w of [1440, 1024, 768, 390, 320]) {
    for (const id of PAGES) {
      const B = await open({ page: id, width: w, height: 900 });
      try {
        await B.page.evaluate(async () => { for (const a of document.querySelectorAll('#top, main > *, nav.next, .foot')) { a.scrollIntoView(); await new Promise(r => requestAnimationFrame(r)); } scrollTo(0, 0); });
        const m = await B.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, iw: innerWidth }));
        assert.ok(m.sw <= m.iw && m.bw <= m.iw, `${w} ${id}: ${JSON.stringify(m)}`);
        assert.deepEqual(B.errors, [], `${w} ${id}`);
      } finally { await B.close(); }
    }
  }
});

test('a page folder opened without its closing slash ends at the slash form and renders', async () => {
  const A = await open({ page: 'ledger', slash: false });
  try {
    const p = A.page;
    assert.equal(A.requests[0], A.url + 'ledger');
    assert.equal(new URL(p.url()).pathname, '/praxis/financing/ledger/');
    assert.match(await text(p, '#ledgerCount'), new RegExp(`^${RECORDS} records`));
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});

/* ---------- the parts of each page ---------- */
test('mechanisms: the grid opens a square, writes it into the address, and leads to the ledger', async () => {
  const A = await open({ page: 'mechanisms' });
  try {
    const p = A.page, grid = X.mechGrid();
    assert.deepEqual(await p.$$eval('#mechGrid .rowhead', rs => rs.map(r => r.textContent.trim())), D.groups.map(g => g.n));
    const cells = await p.$$eval('#mechGrid .cell', cs => cs.map(c => [c.dataset.mg, c.dataset.mm, c.tagName === 'BUTTON']));
    assert.equal(cells.length, 17 * 7);
    for (const g of D.groups) assert.deepEqual(cells.filter(c => c[0] === g.id).map(c => c[1]), ['raise', 'use', 'move', 'store', 'manage', 'obscure', 'response'], g.id);
    for (const [g, m, isButton] of cells) assert.equal(isButton, grid[g][m].length > 0, `${g}:${m}`);
    assert.equal(await p.getAttribute('#mechGrid .cell[data-mg="shabaab"][data-mm="obscure"]', 'aria-label'), `Al-Shabaab, obscure. ${grid.shabaab.obscure.length} records.`);
    assert.equal(tidy(await text(p, '#mechLede')), `Of ${RECORDS} records, ${X.mechCounts().raise} are filed under raise and ${X.mechCounts().move} under move. Store, manage and obscure appear in ${X.mechCounts().thin}, as a main or second mechanism.`);
    assert.deepEqual(await p.$$eval('#mechDefs dt', ds => ds.map(d => d.textContent.trim())), D.mechanisms.map(m => m.n));
    assert.equal(await p.getAttribute('#mechFrame a', 'href'), D.frame.u);
    assert.equal(tidy(await text(p, '#mechFile .t')), 'Pick a square');
    const entries = await p.evaluate(() => history.length);
    await p.click('#mechGrid .cell[data-mg="jnim"][data-mm="obscure"]');
    const want = grid.jnim.obscure.map(r => r.id);
    assert.ok(want.length >= 1);
    assert.equal(tidy(await text(p, '#mechFile .t')), 'JNIM, obscure');
    assert.equal(tidy(await text(p, '#mechFile .kicker')), X.G.jnim.full);
    assert.equal(await p.$$eval('#mechFile .rec', rs => rs.length), want.length);
    assert.equal(await p.getAttribute('#mechGrid .cell[data-mg="jnim"][data-mm="obscure"]', 'aria-current'), 'true');
    // the square is written in place of the address, with no new history entry
    assert.equal(new URL(p.url()).hash, '#square/jnim:obscure');
    assert.equal(await p.evaluate(() => history.length), entries);
    const links = await p.$$eval('#mechFile .actions a', as => as.map(a => [a.textContent.trim(), a.href]));
    assert.deepEqual(links, [['Open in the ledger', A.url + 'ledger/#filter/g=jnim&mech=obscure'], ['All of JNIM', A.url + 'sources/#group/jnim']]);
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});

test('mechanisms: arrow keys move between squares that hold records', async () => {
  const A = await open({ page: 'mechanisms' });
  try {
    const p = A.page;
    await p.focus('#mechGrid .cell[data-mg="jnim"][data-mm="raise"]');
    await p.keyboard.press('ArrowRight');
    assert.deepEqual(await p.evaluate(() => [document.activeElement.dataset.mg, document.activeElement.dataset.mm]), ['jnim', 'use']);
    await p.keyboard.press('ArrowDown');
    assert.deepEqual(await p.evaluate(() => [document.activeElement.dataset.mg, document.activeElement.dataset.mm]), ['issahel', 'use']);
    await p.keyboard.press('ArrowDown');
    assert.deepEqual(await p.evaluate(() => [document.activeElement.dataset.mg, document.activeElement.dataset.mm]), ['iswap', 'use']);
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('ArrowRight');
    assert.deepEqual(await p.evaluate(() => [document.activeElement.dataset.mg, document.activeElement.dataset.mm]), ['iswap', 'store']);
    // IS Somalia and the ADF hold no store record, so the step down from Al-Shabaab passes over both
    // (Boko Haram (JAS) held none either until the fifth search round)
    for (const g of ['jas', 'lakurawa', 'shabaab', 'ism']) {
      await p.keyboard.press('ArrowDown');
      assert.deepEqual(await p.evaluate(() => [document.activeElement.dataset.mg, document.activeElement.dataset.mm]), [g, 'store']);
    }
    await p.keyboard.press('Enter');
    assert.equal(tidy(await text(p, '#mechFile .t')), 'IS Mozambique, store');
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});

test('a corrected case names the sources for what happened next in the ledger and in its file, and a withdrawn record is in neither', async () => {
  const want = ['https://www.kavkaz-uzel.eu/articles/344023', 'https://www.kavkaz-uzel.eu/articles/350180', 'https://www.kavkaz-uzel.eu/articles/347225'];
  const A = await open({ page: 'ledger', hash: '#source/ku350180' });
  try {
    const p = A.page;
    assert.deepEqual(await p.$$eval('#ledgerBody tr[data-row]', rs => rs.map(r => r.dataset.row)), ['R1289']);
    assert.match(tidy(await text(p, '#ledgerBody .nextsrc')), /^What happened next: Caucasian Knot \(Kavkazsky Uzel\), 27 Dec 2019; Caucasian Knot \(Kavkazsky Uzel\), 28 May 2020; Caucasian Knot \(Kavkazsky Uzel\), 18 Mar 2020$/);
    assert.deepEqual(await p.$$eval('#ledgerBody .nextsrc a', as => as.map(a => a.getAttribute('href'))), want);
    await p.fill('#lq', ''); await p.selectOption('#lsrc', ''); await allRows(p);
    const ids = await p.$$eval('#ledgerBody tr[data-row]', rs => rs.map(r => r.dataset.row));
    assert.equal(ids.length, RECORDS); assert.equal(['R797', 'R923', 'R926', 'R1104', 'R1129', 'R1251', 'R1252', 'R1344'].some(id => ids.includes(id)), false);
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
  const B = await open({ page: 'sources', hash: '#file/isil:gift' });
  try {
    const rec = B.page.locator('.rec', { hasText: 'R1289' }).first();
    assert.deepEqual(await rec.locator('.src', { hasText: 'What happened next' }).locator('a').evaluateAll(as => as.map(a => a.getAttribute('href'))), want);
    assert.deepEqual(B.errors, []);
  } finally { await B.close(); }
});

test('ledger: the sources register lists every source and a row filters the ledger', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const p = A.page, reg = X.sourcesRegister();
    await allSources(p);
    assert.equal(tidy(await text(p, '#srcCount')), `${SOURCES} sources: ${CITED} behind records, 4 behind dated movements only, ${SOURCES - CITED - 4} behind withdrawn records only.`);
    assert.deepEqual(await p.$$eval('#srcBody tr', rs => rs.map(r => r.dataset.src)), reg.map(s => s.id));
    assert.deepEqual(await p.$$eval('#sources-register thead th', ts => ts.map(t => t.textContent.trim())), ['Grade', 'Publisher', 'Title', 'Published', 'Records']);
    assert.equal(tidy(await text(p, '#sources-register h2')), 'Sources');
    const hrefs = await p.$$eval('#srcBody tr', rs => rs.map(r => { const a = r.cells[1].querySelector('a'); return a ? a.getAttribute('href') : ''; }));
    assert.deepEqual(hrefs, reg.map(s => s.url));
    assert.ok(hrefs.every(u => u.startsWith('https://')));
    assert.deepEqual(await p.$$eval('#srcBody tr', rs => rs.map(r => r.cells[4].textContent.trim())), reg.map(s => s.records ? String(s.records) : s.movements ? 'Movements only' : 'Withdrawn'));

    const row = p.locator('#srcBody tr', { hasText: '38th report' });
    assert.equal(await row.count(), 1);
    assert.match(tidy(await row.innerText()), /UN Monitoring Team/);
    await row.locator('td').nth(2).click();
    assert.equal(await p.inputValue('#lsrc'), 'mt38');
    assert.equal(new URL(p.url()).hash, '#filter/src=mt38');
    const cited = await p.$$eval('#ledgerBody tr[data-row]', rs => rs.map(r => r.cells[6].innerText));
    assert.equal(cited.length, reg.find(s => s.id === 'mt38').records);
    assert.ok(cited.every(t => /^UN Monitoring Team, 38th report/.test(t.trim())), cited.join('|'));
    assert.equal(await row.getAttribute('aria-current'), 'true');
    // the publisher link opens the source and leaves the filter alone; picking the row again clears it
    assert.equal(await row.locator('a').getAttribute('target'), '_blank');
    await row.locator('td').nth(2).click();
    assert.equal(await p.inputValue('#lsrc'), '');
    assert.equal(new URL(p.url()).hash, '');
    assert.equal(await p.$('#srcBody tr[aria-current]'), null);
    assert.equal((await rowIds(p)).length, RECORDS);
    // the filter above the table marks the same row
    await p.selectOption('#lsrc', 'fatf');
    assert.deepEqual(await p.$$eval('#srcBody tr[aria-current="true"]', rs => rs.map(r => r.dataset.src)), ['fatf']);
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});

test('ledger: a source address filters it, or marks the register row when the source has no record', async () => {
  const B = await open({ page: 'ledger', hash: '#source/mt38' });
  try {
    assert.equal(await B.page.inputValue('#lsrc'), 'mt38');
    assert.deepEqual(await rowIds(B.page), X.ledgerRows({ src: 'mt38' }).map(r => r.id));
    assert.deepEqual(await B.page.$$eval('#srcBody tr[aria-current="true"]', rs => rs.map(r => r.dataset.src)), ['mt38']);
    assert.deepEqual(B.errors, []);
  } finally { await B.close(); }
  for (const id of ['nmft']) {
    const C = await open({ page: 'ledger', hash: '#source/' + id });
    try {
      assert.equal(await C.page.inputValue('#lsrc'), '');
      assert.equal((await rowIds(C.page)).length, RECORDS);
      assert.deepEqual(await C.page.$$eval('#srcBody tr[aria-current="true"]', rs => rs.map(r => r.dataset.src)), [id]);
      await C.page.waitForFunction(s => { const r = document.querySelector(`#srcBody tr[data-src="${s}"]`).getBoundingClientRect(); return r.top >= 44 && r.bottom <= innerHeight; }, id);
      assert.deepEqual(C.errors, []);
    } finally { await C.close(); }
  }
  // the gold price vendor is a chart credit and no source: its old address names no row of the register
  const V = await open({ page: 'ledger', hash: '#source/av' });
  try {
    assert.equal(await V.page.inputValue('#lsrc'), '');
    assert.equal((await rowIds(V.page)).length, RECORDS);
    assert.equal(await V.page.$('#srcBody tr[data-src="av"]'), null);
    assert.equal(await V.page.$('#srcBody tr[aria-current]'), null);
    assert.equal(/Alpha Vantage/.test(await text(V.page, '#sources-register')), false);
    assert.deepEqual(V.errors, []);
  } finally { await V.close(); }
});

test('ledger: a source address or a filter change clears the mark a record address put on a row', async () => {
  const A = await open({ page: 'ledger', hash: '#record/R042' });
  try {
    const p = A.page;
    assert.equal(await p.getAttribute('#ledgerBody tr[data-row="R042"]', 'aria-current'), 'true');
    await p.selectOption('#lgr', 'B');
    assert.equal(await p.$('#ledgerBody tr[aria-current]'), null);
    await p.selectOption('#lgr', '');
    assert.equal(await p.$('#ledgerBody tr[aria-current]'), null);
    await p.evaluate(() => { location.hash = '#record/R042'; });
    await p.waitForSelector('#ledgerBody tr[data-row="R042"][aria-current="true"]');
    await p.evaluate(() => { location.hash = '#source/fatf'; });
    await p.waitForFunction(() => document.querySelector('#lsrc').value === 'fatf');
    assert.equal(await p.$('#ledgerBody tr[aria-current]'), null);
    await p.evaluate(() => { location.hash = '#record/R042'; });
    await p.waitForSelector('#ledgerBody tr[data-row="R042"][aria-current="true"]');
    await p.evaluate(() => { location.hash = '#filter/g=iswap'; });
    await p.waitForFunction(() => document.querySelector('#lg').value === 'iswap');
    assert.equal(await p.$('#ledgerBody tr[aria-current]'), null);
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});

test('limits: a line to cite and a button that copies it', async () => {
  const B = await open({ page: 'limits' });
  try {
    const p = B.page, line = `PRAXIS. Terrorism Financing Tracker, edition of 25 December 2026, version ${D.version}. https://www.emmanuelneneodjidja.org/praxis/financing/`;
    assert.equal(tidy(await text(p, '#citeLine')), line);
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: B.origin });
    await p.click('#citeBtn');
    await p.waitForFunction(() => /copied/i.test((document.querySelector('.toast') || {}).innerText || ''));
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), line);
    assert.ok(await p.$$eval('#gaps > li', ls => ls.length) >= D.gaps.length);
    const terms = await p.$$eval('#how dt', ds => ds.map(d => d.textContent));
    assert.ok(terms.includes('Mechanisms'));
    // the static page shows the 2D map, so How to read it explains the map alone
    assert.ok(terms.includes('The map') && !terms.includes('The globe') && !terms.includes('The columns'), terms.join('|'));
    assert.deepEqual(await p.$$eval('main .body h2.sec', hs => hs.map(h => h.textContent.trim())), ['What this edition cannot see', 'How to read it', 'How to cite', 'Use the data', 'Proofs of the wallet measures']);
    // the proofs: four ties, three of them proofs and one a test, and the repository to check them with
    assert.deepEqual(await p.$$eval('#proofs .ties .tag', ts => ts.map(t => t.textContent.trim())), ['Proof', 'Proof', 'Proof', 'Test']);
    assert.deepEqual(await p.$$eval('#proofs a.btn', as => as.map(a => a.href)), ['https://github.com/counterterrorfinance/measures-proofs', 'https://aristotle.harmonic.fun/projects/67dd2972-1021-5c6f-adb3-75ca2a463f3b']);
    assert.equal(await p.$eval('#proofs .proof-doi a', a => a.href), 'https://doi.org/10.5281/zenodo.25308317');
    // the links in the gaps list lead to their files on Sources
    const gl = await p.$$eval('#gaps a', as => as.map(a => a.href));
    assert.ok(gl.length > 0 && gl.every(u => u.startsWith(B.url + 'sources/#file/')), gl.join(' '));
    assert.deepEqual(B.errors, []);
  } finally { await B.close(); }
});

test('limits: where the clipboard refuses, the line shows in a panel to copy by hand', async () => {
  const B = await open({ page: 'limits' });
  try {
    const p = B.page;
    await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('refused')) } }); });
    await p.click('#citeBtn');
    await p.waitForSelector('#copyPanel textarea');
    assert.match(await p.inputValue('#copyPanel textarea'), /^PRAXIS\. Terrorism Financing Tracker/);
    await p.click('#copyPanel [data-closepanel]');
    assert.equal(await p.isVisible('#copyPanel'), false);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'citeBtn');
    assert.deepEqual(B.errors, []);
  } finally { await B.close(); }
});

test('elsewhere: five neighbours with eight https links', async () => {
  const A = await open({ page: 'elsewhere' });
  try {
    const p = A.page;
    assert.deepEqual(await p.$$eval('#nbList .nb h2', hs => hs.map(h => h.textContent.trim())), D.neighbours.map(n => n.name));
    const links = await p.$$eval('#nbList .nb a', as => as.map(a => [a.getAttribute('href'), a.target, a.rel]));
    assert.equal(links.length, 8);
    assert.deepEqual(links.map(l => l[0]), D.neighbours.flatMap(n => n.links.map(l => l.u)));
    assert.ok(links.every(([u, target, rel]) => u.startsWith('https://') && target === '_blank' && /noopener/.test(rel)));
    assert.ok(links.every(([u]) => !/civilwardynamics\.org/i.test(u)));
    assert.equal(/civilwardynamics/i.test(await p.content()), false);
    assert.deepEqual(await p.$$eval('#nbList .nb .tag', ts => ts.map(t => [t.textContent.trim(), t.classList.contains('solid')])), D.neighbours.map(n => [n.data, n.open]));
    assert.deepEqual(await p.$$eval('#nbList .nb .checked', cs => cs.map(c => c.textContent.replace(/\s+/g, ' ').trim())), D.neighbours.map(() => 'Checked 1 Dec 2026'));
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});

test('ledger: the rendered page obeys the copy rules, whatever the ledger shows', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const p = A.page;
    for (const mech of ['', 'raise', 'use', 'move', 'store', 'manage', 'obscure', 'response']) {
      await p.selectOption('#lmech', mech);
      const body = await p.evaluate(() => document.body.innerText);
      assert.ok(body.length > 5000);
      for (const re of BANNED) { const m = body.match(re); assert.equal(m, null, `${mech || 'all'}: ${re} near "${m ? body.slice(Math.max(0, m.index - 50), m.index + 50) : ''}"`); }
    }
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});

test('signals: What moved shows all twenty-seven, and its links lead to the files and the sources', async () => {
  const A = await open({ page: 'signals' });
  try {
    const p = A.page;
    assert.equal(await p.$$eval('#moves li:not(.more)', ls => ls.length), 7);
    await p.click('#movesMore');
    await p.waitForFunction(() => document.querySelectorAll('#moves li:not(.more)').length === 28);
    // the listed wallets show when the built feed lists their files; the part has settled before the page is read
    const wallets = Object.hasOwn(read('feed/manifest.json').files, 'wallets.json');
    assert.equal(await p.waitForFunction(() => document.getElementById('wallets')?.dataset.state).then(h => h.jsonValue()), wallets ? 'shown' : 'absent');
    // the copy rules hold for the page's own words; the words of the wallet files are OFAC's, and are passed over
    const body = await ownText(p);
    for (const re of BANNED) assert.equal(body.match(re), null, String(re));
    // under each movement: its publisher's own page in a new tab, then the files it names on Sources
    const lks = await p.$$eval('#moves .lk', ls => ls.map(l => [...l.querySelectorAll('a')].map(a => [a.getAttribute('href'), a.target])));
    assert.deepEqual(lks.map(l => l[0]), D.movements.map(mv => [D.sources[mv.s].url, '_blank']));
    assert.ok(lks.every(l => l.slice(1).every(([u, t]) => u.startsWith('../sources/#file/') && t === '')), JSON.stringify(lks));
    // the gold chart credits its data vendor by its link and the month the series runs to, then cites the estimate
    assert.deepEqual(await p.$$eval('#goldRead a', as => as.map(a => [a.getAttribute('href'), a.target, a.rel, a.textContent])),
      [[D.goldCredit.url, '_blank', 'noopener', D.goldCredit.org], [D.sources.gcerf.url, '_blank', 'noopener', D.sources.gcerf.org + ', ' + D.sources.gcerf.title]]);
    const asof = read('gold.json').asof.split('-');
    assert.ok(tidy(await text(p, '#goldRead p.q:last-of-type')).startsWith(`Monthly spot gold in US dollars per ounce, ${D.goldCredit.org}, to ${+asof[2]} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+asof[1] - 1]} ${asof[0]}. Estimate: `));
    assert.deepEqual(await p.$$eval('main .body h2.sec', hs => hs.map(h => h.textContent.trim())), ['Gold price window', 'What moved', ...(wallets ? ['Listed wallets'] : [])]);
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});

/* ---------- scrolls ---------- */
test('what an address or a button scrolls to lands clear of the section bar', async () => {
  const BAR = 44;
  const rowBox = (page, id) => page.evaluate(n => {
    const box = e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; };
    return { row: box(document.querySelector(`#ledgerBody tr[data-row="${n}"]`)), head: box(document.querySelector('.ledger-t thead')), wrap: box(document.querySelector('#records .tablewrap')), h: innerHeight };
  }, id);
  const whole = b => b.row.top >= BAR && b.row.top >= b.head.bottom - 0.5 && b.row.bottom <= b.wrap.bottom + 0.5 && b.row.bottom <= b.h;
  // a record address: its row shows whole, under the bar and under the table's own head, from below and from above
  const R = await open({ page: 'ledger', hash: '#record/R120' });
  try {
    const p = R.page;
    await p.waitForSelector('#ledgerBody tr[data-row="R120"][aria-current="true"]');
    let b = await rowBox(p, 'R120'); assert.ok(whole(b), JSON.stringify(b));
    await p.evaluate(() => { document.querySelector('#records .tablewrap').scrollTop = 1e6; location.hash = '#record/R003'; });
    await p.waitForSelector('#ledgerBody tr[data-row="R003"][aria-current="true"]');
    b = await rowBox(p, 'R003'); assert.ok(whole(b), JSON.stringify(b));
    assert.deepEqual(R.errors, []);
  } finally { await R.close(); }
  // on a narrow screen a picked dot brings its file up under the bar, a picked square its panel, and a filter address
  // the ledger's count
  const lands = (p, sel) => p.waitForFunction(({ sel, bar }) => { const r = document.querySelector(sel).getBoundingClientRect(); return r.top >= bar && r.top < innerHeight * .7; }, { sel, bar: BAR });
  for (const [page, hash, click, sel] of [['sources', '', '.cell[data-g="jnim"][data-m="gold"]', '#file'], ['mechanisms', '', '#mechGrid .cell[data-mg="jnim"][data-mm="raise"]', '#mechFile'], ['ledger', '#filter/g=jnim&mech=raise', null, '#ledgerCount'], ['sources', '#file/jnim:gold', null, '#file']]) {
    const B = await open({ page, hash, mobile: true });
    try {
      if (click) await B.page.click(click);
      await lands(B.page, sel);
      assert.deepEqual(B.errors, [], page + hash);
    } finally { await B.close(); }
  }
});

// every scroll the page starts for itself asks for motion only when the reader has not asked for none
async function recordScrolls(reducedMotion) {
  const calls = [], errors = [];
  for (const [page, click] of [['sources', '.cell[data-g="jnim"][data-m="gold"]'], ['mechanisms', '#mechGrid .cell[data-mg="jnim"][data-mm="raise"]'], ['ledger', '#srcBody tr[data-src="mt38"] td:nth-child(3)']]) {
    const S = await open({ page, mobile: true, reducedMotion });
    try {
      const p = S.page;
      await p.evaluate(() => {
        window.__scrolls = [];
        const si = Element.prototype.scrollIntoView, st = window.scrollTo, et = Element.prototype.scrollTo;
        const note = (how, a) => window.__scrolls.push({ how, behavior: a && typeof a === 'object' ? a.behavior : undefined });
        Element.prototype.scrollIntoView = function (a) { note('into', a); return si.call(this, a); };
        Element.prototype.scrollTo = function (a, ...r) { note('elTo', a); return et.call(this, a, ...r); };
        window.scrollTo = function (a, ...r) { note('winTo', a); return st.call(this, a, ...r); };
      });
      if (page === 'ledger') await allSources(p);
      await p.click(click);
      await p.waitForFunction(() => window.__scrolls.some(s => s.how === 'into'));
      calls.push(...(await p.evaluate(() => window.__scrolls)).map(c => ({ page, ...c })));
      errors.push(...S.errors);
    } finally { await S.close(); }
  }
  return { calls, errors };
}

test('a reader who asks for no motion gets no smooth scroll from a file, a mechanism or the register', async () => {
  const { calls, errors } = await recordScrolls(true);
  assert.deepEqual([...new Set(calls.filter(c => c.how === 'into').map(c => c.page))], ['sources', 'mechanisms', 'ledger'], JSON.stringify(calls));
  assert.deepEqual(calls.filter(c => c.behavior === 'smooth'), [], JSON.stringify(calls));
  assert.deepEqual(errors, []);
});

test('with normal motion the same three scrolls are smooth', async () => {
  const { calls, errors } = await recordScrolls(false);
  assert.deepEqual([...new Set(calls.filter(c => c.how === 'into' && c.behavior === 'smooth').map(c => c.page))], ['sources', 'mechanisms', 'ledger'], JSON.stringify(calls));
  assert.deepEqual(errors, []);
});
