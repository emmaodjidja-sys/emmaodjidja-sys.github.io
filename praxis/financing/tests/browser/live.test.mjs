// The live scene on the pages, with WebGL on (SwiftShader, about ten frames a second).
// Run alone: node --test --test-concurrency=1 tests/browser/live.test.mjs
//
// Every wait is on a state of the page: window.__stage.debug() (a shape settles when no morph runs and both ends name
// it), a count of frames, or an element. No test sleeps for a fixed time, and none asserts on how long anything took.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { open, ready, shutdown } from './helpers.mjs';

after(shutdown);
const LONG = 300000;
const D = JSON.parse(fs.readFileSync(new URL('../../data.json', import.meta.url), 'utf8'));
const groupFull = id => D.groups.find(g => g.id === id).full;

const scene = page => page.evaluate(() => document.documentElement.dataset.scene);
const dbg = page => page.evaluate(() => { const d = window.__stage.debug(); delete d.cells; return d; });
// the stage has settled on a shape: no morph runs and both ends name it
const settled = (page, name) => page.waitForFunction(n => {
  const s = window.__stage; if (!s) return false;
  const d = s.debug(); return !d.morphing && d.cur === n && d.target === n;
}, name, { timeout: LONG, polling: 100 });
// n more frames drawn by the stage
async function frames(page, n) {
  const f0 = (await dbg(page)).frames;
  await page.waitForFunction(f => window.__stage.debug().frames >= f, f0 + n, { timeout: LONG, polling: 50 });
}
// where the live canvas stands: the data-ch of the host that holds it, and whether that host is a contents entry
const canvasAt = page => page.evaluate(() => { const c = document.querySelector('canvas.gl'), h = c && c.closest('[data-host]'); return h ? (h.hasAttribute('data-thumb') ? 'thumb' : h.dataset.ch) : null; });
// a host's still: printed, and the opacity it shows at
const stillOf = (page, sel) => page.evaluate(s => { const c = document.querySelector(s).querySelector(':scope > [data-pic] > canvas.still'); return { drawn: c.dataset.drawn || '', opacity: getComputedStyle(c).opacity }; }, sel);
const stillShown = (page, sel) => page.waitForFunction(s => { const c = document.querySelector(s).querySelector(':scope > [data-pic] > canvas.still'); return !!c.dataset.drawn && getComputedStyle(c).opacity === '1'; }, sel, { timeout: LONG, polling: 100 });
const scrollToEl = (page, sel) => page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'start' }), sel);
const scrollToEnd = page => page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
const OPENER = id => `#${id} > .opener`;

// The share of the box's pixels that are lit (luminance over 90 of 255) in a screenshot, worked out in the page.
// The page's policy lets an image, and no fetch, read a data: address.
async function litShare(page, sel) {
  const box = await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.min(r.width, innerWidth), height: Math.min(r.height, innerHeight - Math.max(0, r.y)) }; }, sel);
  const b64 = (await page.screenshot({ clip: box })).toString('base64');
  return page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = new OffscreenCanvas(img.naturalWidth, img.naturalHeight), g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let lit = 0;
    for (let i = 0; i < d.length; i += 4) if (.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2] > 90) lit++;
    return lit / (d.length / 4);
  }, b64);
}
function clean(A, what, allow = []) {
  assert.deepEqual(A.errors.filter(e => !allow.some(re => re.test(e))), [], what);
  assert.deepEqual(A.csp, [], what);
}
// The addresses the page fails to load from here on, as its console and its failed requests name them.
function failures(page) {
  const urls = [];
  page.on('console', m => { if (m.type() === 'error' && /^Failed to load resource/.test(m.text())) urls.push(m.location().url); });
  // A film is fetched in parts, and the browser ends a part itself once it holds what it asked for: for the film on
  // the cover, which only preloads its metadata, that is the head of the file. Such an end is no failure to load.
  page.on('requestfailed', r => { if (r.resourceType() === 'media' && (r.failure() || {}).errorText === 'net::ERR_ABORTED') return; urls.push(r.url()); });
  return urls;
}
// clean, but for the one address the test blocks: the page failed to load it, and nothing else
function cleanBut(A, what, failed, only) {
  assert.ok(failed.length > 0 && failed.every(u => only.test(u)), `${what}: ${failed.join(' ')}`);
  clean(A, what, [only, /^console: Failed to load resource/]);
}
// Opens a page as a first visit in this session, with every request for glob held unanswered; release() lets them through.
async function openHolding(opts, glob) {
  const A = await open(opts), held = [];
  await A.page.addInitScript(() => sessionStorage.clear());
  await A.page.route(glob, r => { held.push(r); });
  // a script still on its way holds back the load event, so the page is taken as loaded once its document is
  await A.page.reload({ waitUntil: 'domcontentloaded' }); await ready(A.page);
  return { A, release: async () => { for (const r of held) await r.continue(); await A.page.unroute(glob); } };
}
// Opens a page as a first visit in this session, with every request for glob refused.
async function openRefusing(opts, glob) {
  const A = await open(opts);
  await A.page.addInitScript(() => sessionStorage.clear());
  const failed = failures(A.page);
  await A.page.route(glob, r => r.abort());
  await A.page.reload(); await ready(A.page);
  return { A, failed };
}
const isStatic = page => page.waitForFunction(() => document.documentElement.dataset.scene === 'static', null, { timeout: LONG });
const mapShown = page => page.waitForFunction(() => getComputedStyle(document.querySelector('#map')).display !== 'none' && document.querySelector('#mapCanvas').width > 0, null, { timeout: LONG });
// a file the page asked for has come in whole
const arrived = (page, end) => page.waitForFunction(e => performance.getEntriesByType('resource').some(r => r.name.endsWith(e) && r.responseEnd > 0), end, { timeout: LONG });
const twoFrames = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done)))));

test('overview: the cover prints live, the dots travel to This edition and the footer, never into a contents entry', async () => {
  const A = await open({ gl: true });
  const { page } = A;
  try {
    assert.equal(await scene(page), 'live');
    // every host the canvas enters is noted from here on
    await page.evaluate(() => { window.__held = []; new MutationObserver(() => { const h = document.querySelector('canvas.gl')?.closest('[data-host]'); if (h) window.__held.push(h.hasAttribute('data-thumb') ? 'thumb' : h.dataset.ch); }).observe(document.body, { childList: true, subtree: true }); });
    await settled(page, 'plate:16');
    assert.equal(await canvasAt(page), 'top');
    const d = await dbg(page);
    assert.equal(d.platesOnly, true); assert.equal(d.passed.adaptive, false); assert.equal(d.dead, false);
    // the cover's still waits under the canvas, unseen, until the dots have printed it and moved on
    assert.equal((await stillOf(page, '#top')).opacity, '0');

    await scrollToEl(page, OPENER('edition'));
    await settled(page, 'plate:20');
    assert.equal(await canvasAt(page), 'edition');
    await stillShown(page, '#top');
    assert.equal((await stillOf(page, OPENER('edition'))).opacity, '0');

    // the contents: its entries print as stills and none of them takes the canvas
    await scrollToEl(page, '#contents');
    await page.waitForFunction(() => [...document.querySelectorAll('#contents canvas.still')].every(c => c.dataset.drawn), null, { timeout: LONG });
    assert.notEqual(await canvasAt(page), 'thumb');

    await scrollToEnd(page);
    await settled(page, 'plate:03');
    assert.equal(await canvasAt(page), 'foot');
    await stillShown(page, OPENER('edition'));
    const held = await page.evaluate(() => window.__held);
    assert.ok(held.length >= 2 && !held.includes('thumb'), JSON.stringify(held));
    assert.equal(A.requests.some(u => u.endsWith('/land.json')), false);
    clean(A, 'overview');
  } finally { await A.close(); }
});

test('sources: the plate prints, then stands up as columns with the overlay in the opener', async () => {
  const A = await open({ page: 'sources', gl: true });
  const { page } = A;
  try {
    assert.equal(await scene(page), 'live');
    await settled(page, 'plate:09');
    await settled(page, 'columns');
    const hud = await page.evaluate(() => {
      const h = document.querySelector('#hud'), box = h.getBoundingClientRect();
      return { inStage: !!h.closest('#sources > .opener > [data-pic] > .host-stage'), visibility: getComputedStyle(h).visibility, w: box.width, h: box.height, live: document.querySelector('#sources > .opener').classList.contains('live'), labels: !!document.querySelector('.host-stage > #stageLabels'), store: document.querySelector('#hudStore').children.length };
    });
    assert.deepEqual({ ...hud, w: hud.w > 600, h: hud.h > 400 }, { inStage: true, visibility: 'visible', w: true, h: true, live: true, labels: true, store: 0 });
    assert.equal(await page.$$eval('#rail [data-rg]', bs => bs.length), 17);
    assert.ok(await page.$$eval('#chips [data-cm]', bs => bs.length) >= 16);
    assert.ok(await page.$eval('#ticker', t => t.textContent.trim().length > 20));
    // the drawer's Start here explains the columns, and offers no place on a page that has none
    const start = await page.$eval('#stageFile', e => e.textContent);
    assert.match(start, /Each column/);
    assert.doesNotMatch(start, /Rings mark|pick a place/);

    await page.click('#rail [data-rg="jnim"]');
    await page.waitForFunction(() => { const s = window.__stage.debug().sel; return s && s.type === 'group' && s.g === 'jnim'; }, null, { timeout: LONG });
    assert.equal(await page.$eval('#stageFile h2', e => e.textContent), groupFull('jnim'));
    assert.equal(await page.$eval('#rail [data-rg="jnim"]', e => e.getAttribute('aria-current')), 'true');
    assert.equal(await page.evaluate(() => location.hash), '#group/jnim');

    // down at the footer the canvas keeps to the instrument, and the footer shows its still
    await scrollToEnd(page);
    await stillShown(page, 'footer.foot');
    assert.equal(await canvasAt(page), 'sources');
    clean(A, 'sources');
  } finally { await A.close(); }
});

// The labels of the columns as they stand, each as the four corners of its box on the screen (rotation included), with
// the shafts the stage reports, the picture box and the overlay's own controls.
const labelGeometry = page => page.evaluate(() => {
  const lay = document.querySelector('#stageLabels').getBoundingClientRect(), cv = document.querySelector('canvas.gl').getBoundingClientRect();
  const corners = e => {
    const cs = getComputedStyle(e), m = new DOMMatrix(cs.transform === 'none' ? undefined : cs.transform), [ox, oy] = cs.transformOrigin.split(' ').map(parseFloat), w = e.offsetWidth, h = e.offsetHeight;
    return [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => { const p = m.transformPoint(new DOMPoint(x - ox, y - oy)); return [lay.left + e.offsetLeft + p.x + ox, lay.top + e.offsetTop + p.y + oy]; });
  };
  const rect = r => [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]];
  const labels = [...document.querySelectorAll('#stageLabels .slab')].filter(e => getComputedStyle(e).display !== 'none').map(e => ({ kind: e.classList.contains('row') ? 'row' : e.classList.contains('col') ? 'col' : 'other', text: e.textContent, q: corners(e) }));
  // a shaft: its foot to its top, as wide as the column
  const shafts = window.__stage.debug().shafts.map(([k, ax, ay, bx, by, r]) => {
    const l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * r, ny = (bx - ax) / l * r, x0 = cv.left, y0 = cv.top;
    return { k, q: [[ax + nx + x0, ay + ny + y0], [bx + nx + x0, by + ny + y0], [bx - nx + x0, by - ny + y0], [ax - nx + x0, ay - ny + y0]] };
  });
  const p = document.querySelector('#sources > .opener > [data-pic]').getBoundingClientRect();
  const controls = [...document.querySelectorAll('#rail > *, #chips .chip, #chips .lab, .ctl button, #ticker, #stageFile')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }).map(e => ({ name: e.id || e.textContent.trim().slice(0, 20), q: rect(e.getBoundingClientRect()) }));
  return { labels, shafts, pic: [p.left, p.top, p.right, p.bottom], controls };
});
// whether two convex quadrilaterals overlap by more than a pixel (separating axes)
function overlap(A, B) {
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % 4], nx = y1 - y2, ny = x2 - x1, l = Math.hypot(nx, ny) || 1;
    const pr = Q => Q.map(([x, y]) => (x * nx + y * ny) / l), a = pr(A), b = pr(B);
    if (Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)) <= 1) return false;
  }
  return true;
}
test('sources: once the columns stand, every row and method label reads whole, clear of the others, the shafts and the overlay', async () => {
  const groups = D.groups.map(g => g.n).sort(), methods = D.methods.map(m => m.short).sort();
  // On the short picture box of 1366 by 768 the rows stand too close for a line of text each; the rail beside the field
  // names the groups there, in the same order, and the field shows only its method labels.
  for (const [width, height, rowsShown] of [[1440, 900, true], [1920, 1080, true], [1366, 768, false]]) {
    const A = await open({ page: 'sources', gl: true, width, height });
    const { page } = A, at = `${width} by ${height}`;
    try {
      await settled(page, 'columns');
      await frames(page, 3);
      const G = await labelGeometry(page);
      assert.deepEqual(G.labels.filter(l => l.kind === 'col').map(l => l.text).sort(), methods, at + ': method labels');
      assert.deepEqual(G.labels.filter(l => l.kind === 'row').map(l => l.text).sort(), rowsShown ? groups : [], at + ': row labels');
      if (!rowsShown) assert.equal(await page.$$eval('#rail [data-rg]', bs => bs.filter(b => b.getBoundingClientRect().height > 0).length), 17, at + ': the rail');
      const bad = [];
      G.labels.forEach((a, i) => {
        if (!a.q.every(([x, y]) => x >= G.pic[0] && x <= G.pic[2] && y >= G.pic[1] && y <= G.pic[3])) bad.push(`${a.text} leaves the picture box`);
        G.labels.slice(i + 1).forEach(b => { if (overlap(a.q, b.q)) bad.push(`${a.text} overlaps ${b.text}`); });
        for (const s of G.shafts) if (overlap(a.q, s.q)) bad.push(`${a.text} is crossed by the shaft ${s.k}`);
        for (const c of G.controls) if (overlap(a.q, c.q)) bad.push(`${a.text} is under ${c.name}`);
      });
      assert.deepEqual(bad, [], at);
      clean(A, 'labels ' + at);
    } finally { await A.close(); }
  }
  // on a phone the field stands alone: the chips above it name the groups and the methods
  const P = await open({ page: 'sources', gl: true, mobile: true });
  try {
    await settled(P.page, 'columns');
    await frames(P.page, 3);
    assert.deepEqual((await labelGeometry(P.page)).labels, [], 'phone');
    clean(P, 'labels phone');
  } finally { await P.close(); }
});

// On the short picture box the row labels are hidden, and a group picked in the rail shows its own. Where the stage has to
// move that label in from its row's end it can stand over the columns, so it takes the ground of the other labels.
test('sources: a row label moved in from its row stands on its own ground, and one left in place has none', async () => {
  // left: a wider room for the overlay on the left, set on the stage as a narrow layout would leave it, so the field stands
  // where its row ends have no room for the label beside them
  for (const [g, left, held] of [['jas', 0, false], ['jas', 700, true], ['issea', 700, true]]) {
    const A = await open({ page: 'sources', gl: true, width: 1366, height: 768 });
    const { page } = A, at = `${g}, left ${left}`;
    try {
      await settled(page, 'columns');
      await page.click(`#rail [data-rg="${g}"]`);
      await page.waitForFunction(id => { const s = window.__stage.debug().sel; return s && s.type === 'group' && s.g === id; }, g, { timeout: LONG });
      // a file can hold a character from a part of the font not loaded yet; the page fits the scene again when it arrives
      await frames(page, 3); await page.evaluate(() => document.fonts.ready); await frames(page, 3);
      // time is held so the field stands still while it is read
      await page.evaluate(l => { if (l) window.__stage.setInsets({ l }); window.__stage.debugHold(true); }, left);
      await frames(page, 3);
      const G = await labelGeometry(page);
      const rows = await page.$$eval('#stageLabels .slab.row', es => es.filter(e => getComputedStyle(e).display !== 'none').map(e => ({ text: e.textContent, held: e.classList.contains('held'), ground: getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)' })));
      const name = D.groups.find(x => x.id === g).n, row = rows.find(r => r.text === name);
      assert.ok(row, at + ': ' + JSON.stringify(rows));
      const crossed = G.shafts.some(s => overlap(G.labels.find(l => l.kind === 'row' && l.text === name).q, s.q));
      assert.deepEqual([row.held, row.ground], [held, held], at);
      if (crossed) assert.equal(row.held, true, at + ': crossed by a shaft with no ground');
      clean(A, 'held ' + at);
    } finally { await A.close(); }
  }
});

// At 1400 by 824 the rows stand within a pixel of the room their labels need, so on code that decided from the swaying
// field the row labels came and went with the sway; 1400 by 900 has room to spare. The scene's clock is held and set to
// points through one whole sway (about thirty seconds of it), and each point is drawn before the labels are read.
test('sources: the label sets shown stay the same through the whole sway of the field', async () => {
  for (const [width, height] of [[1400, 824], [1400, 900]]) {
    const A = await open({ page: 'sources', gl: true, width, height });
    const { page } = A, at = `${width} by ${height}`;
    try {
      await settled(page, 'columns');
      await page.evaluate(() => window.__stage.debugHold(true));
      const seen = new Set();
      for (let k = 0; k <= 12; k++) {
        await page.evaluate(t => window.__stage.debugTime(t), k / 12 * 2 * Math.PI / .21);
        await frames(page, 2);
        seen.add(await page.evaluate(() => { const v = [...document.querySelectorAll('#stageLabels .slab')].filter(e => getComputedStyle(e).display !== 'none'); return `rows ${v.filter(e => e.classList.contains('row')).length}, methods ${v.filter(e => e.classList.contains('col')).length}`; }));
      }
      assert.equal(seen.size, 1, `${at}: ${[...seen].join(' | ')}`);
      assert.match([...seen][0], /methods 16$/, at);
      clean(A, 'sway ' + at);
    } finally { await A.close(); }
  }
});

test('places: the plate prints, turns into the globe, and a place picked on it opens its file', async () => {
  const A = await open({ page: 'places', gl: true });
  const { page } = A;
  try {
    await settled(page, 'plate:01');
    await settled(page, 'globe');
    assert.equal(await page.$eval('#map', e => getComputedStyle(e).display), 'none');
    // time is held so the globe stands still between reading the place and pressing it
    await page.evaluate(() => window.__stage.debugHold(true));
    await page.waitForFunction(() => window.__stage.debug().at.some(a => a[0] === 'mog'), null, { timeout: LONG, polling: 100 });
    await frames(page, 2);
    const [, x, y] = (await page.evaluate(() => window.__stage.debug().at)).find(a => a[0] === 'mog');
    const r = await page.evaluate(() => { const b = document.querySelector('canvas.gl').getBoundingClientRect(); return { x: b.x, y: b.y }; });
    await page.mouse.click(r.x + x, r.y + y);
    await page.waitForFunction(() => { const s = window.__stage.debug().sel; return s && s.type === 'hub' && s.h === 'mog'; }, null, { timeout: LONG });
    assert.equal(await page.$eval('#stageFile h2', e => e.textContent), 'Mogadishu');
    assert.equal(await page.evaluate(() => location.hash), '#place/mog');
    clean(A, 'places');
  } finally { await A.close(); }
});

test('places: a place or a group in the address is selected on the globe and opened in the drawer', async () => {
  for (const [hash, sel, title] of [['#place/mog', { type: 'hub', h: 'mog' }, 'Mogadishu'], ['#group/jnim', { type: 'group', g: 'jnim' }, groupFull('jnim')], ['#file/jnim:gold', { type: 'cell', g: 'jnim', m: 'gold' }, 'JNIM, gold and mining']]) {
    const A = await open({ page: 'places', hash, gl: true });
    const { page } = A;
    try {
      await settled(page, 'globe');
      assert.deepEqual((await dbg(page)).sel, sel, hash);
      assert.equal(await page.$eval('#stageFile h2', e => e.textContent), title, hash);
      assert.equal(await page.$eval('#hud', e => e.classList.contains('has-sel')), true, hash);
      if (sel.g) assert.equal(await page.$eval(`#rail [data-rg="${sel.g}"]`, e => e.getAttribute('aria-current')), 'true');
      // a file on Places has no link to the globe it stands on
      if (sel.type === 'cell') assert.deepEqual(await page.$$eval('#stageFile .actions a', as => as.map(a => a.textContent)), [], hash);
      clean(A, hash);
    } finally { await A.close(); }
  }
});

test('limits: in the live scene How to read it explains the globe and the columns, whenever the stage arrives', async () => {
  // stage.js is held, so the evidence is drawn long before any stage exists
  const H = await openHolding({ page: 'limits', gl: true, hash: '?deadline=600000' }, '**/stage.js');
  try {
    const { page } = H.A;
    assert.equal(await scene(page), 'live');
    const terms = await page.$$eval('#how dt', ds => ds.map(d => d.textContent));
    assert.ok(terms.includes('The globe') && terms.includes('The columns') && !terms.includes('The map'), terms.join('|'));
    clean(H.A, 'limits');
  } finally { await H.A.close(); }
});

test('mechanisms: a plates-only stage, no land, and the footer prints next', async () => {
  const A = await open({ page: 'mechanisms', gl: true });
  const { page } = A;
  try {
    await settled(page, 'plate:13');
    assert.equal((await dbg(page)).platesOnly, true);
    await scrollToEnd(page);
    await settled(page, 'plate:03');
    assert.equal(await canvasAt(page), 'foot');
    await stillShown(page, OPENER('mechanisms'));
    assert.equal(A.requests.some(u => u.endsWith('/land.json')), false);
    clean(A, 'mechanisms');
  } finally { await A.close(); }
});

test('Show on the globe in a file on Sources opens Places with the same selection', async () => {
  const A = await open({ page: 'sources', hash: '#file/jnim:gold', gl: true });
  const { page } = A;
  try {
    // the address lands on the matrix, where the stage stops drawing; back at the top it goes on
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => scrollTo(0, 0));
    await settled(page, 'columns');
    const links = await page.$$eval('a.btn[href*="places/"]', as => as.map(a => [a.closest('#stageFile') ? 'drawer' : 'file', a.textContent, a.getAttribute('href')]));
    assert.deepEqual(links, [['drawer', 'Show on the globe', '../places/#file/jnim:gold'], ['file', 'Show on the globe', '../places/#file/jnim:gold']]);
    await page.click('#stageFile a.btn[href*="places/"]');
    await page.waitForURL(A.url + 'places/#file/jnim:gold');
    await ready(page);
    await settled(page, 'globe');
    assert.deepEqual((await dbg(page)).sel, { type: 'cell', g: 'jnim', m: 'gold' });
    clean(A, 'to places');
  } finally { await A.close(); }
});

test('a lost context leaves the static page: no live canvas, every still showing, the map and the overlay back', async () => {
  for (const [id, sel] of [['overview', '#top'], ['places', OPENER('places')]]) {
    const A = await open({ page: id, gl: true });
    const { page } = A;
    try {
      await settled(page, id === 'places' ? 'globe' : 'plate:16');
      await page.evaluate(() => document.querySelector('canvas.gl').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
      await page.waitForFunction(() => document.documentElement.dataset.scene === 'static', null, { timeout: LONG });
      // what is left in the page: every canvas draws in 2D
      const left = await page.evaluate(() => ({ gl: document.querySelectorAll('canvas.gl').length, twoD: [...document.querySelectorAll('canvas')].every(c => !!c.getContext('2d')), opacity: [...new Set([...document.querySelectorAll('canvas.still')].map(c => getComputedStyle(c).opacity))] }));
      assert.deepEqual(left, { gl: 0, twoD: true, opacity: ['1'] }, id);
      await stillShown(page, sel);
      assert.equal((await dbg(page)).dead, true, id);
      if (id === 'places') {
        assert.equal(await page.$eval('#hudStore', s => s.contains(document.querySelector('#hud')) && s.contains(document.querySelector('#stageLabels'))), true);
        assert.equal(await page.$eval(sel, e => e.classList.contains('live')), false);
        await page.waitForFunction(() => document.querySelector('#mapCanvas').width > 0 && document.querySelectorAll('#mapHubs .hub').length > 10, null, { timeout: LONG });
      }
      clean(A, id);
    } finally { await A.close(); }
  }
});

test('a tab hidden in the middle of a morph draws nothing while hidden and still ends on the target', async () => {
  const A = await open({ gl: true });
  const { page } = A;
  try {
    await page.waitForFunction(() => { const s = window.__stage; if (!s) return false; const d = s.debug(); return d.morphing && d.target === 'plate:16' && d.morphT < .5; }, null, { timeout: LONG, polling: 20 });
    const hide = on => page.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await hide(true);
    const before = await dbg(page);
    assert.equal(before.morphing, true);
    // five frames of the page go by and the stage draws none of them
    await page.evaluate(() => new Promise(done => { let n = 5; const step = () => (n-- > 0 ? requestAnimationFrame(step) : done()); step(); }));
    assert.equal((await dbg(page)).frames, before.frames);
    await hide(false);
    await settled(page, 'plate:16');
    clean(A, 'hidden tab');
  } finally { await A.close(); }
});

test('from Sources to the ledger and Back, the Sources opener shows a picture', async () => {
  const A = await open({ page: 'sources', gl: true });
  const { page } = A;
  try {
    await settled(page, 'columns');
    await page.click('.chapbar a[href$="ledger/"]');
    await page.waitForURL(A.url + 'ledger/');
    await ready(page);
    await page.goBack();
    await page.waitForURL(A.url + 'sources/');
    await ready(page);
    // a page seen before in this session shows its still while stage.js loads, unless the page came back whole
    const back = await page.evaluate(() => ({ stage: !!window.__stage && window.__stage.debug().frames > 0, printed: document.querySelector('#sources > .opener').hasAttribute('data-printed') }));
    assert.ok(back.stage || back.printed, JSON.stringify(back));
    // either the stage, printing or standing in the opener, or the still: the picture box is never left as bare ground
    await page.waitForFunction(() => {
      const host = document.querySelector('#sources > .opener'), c = host.querySelector('canvas.gl'), still = host.querySelector('canvas.still'), s = window.__stage;
      if (c && s && !s.debug().dead) return s.debug().cur !== 'scatter';
      return !!still.dataset.drawn && getComputedStyle(still).opacity === '1';
    }, null, { timeout: LONG, polling: 100 });
    assert.ok(await litShare(page, '#sources > .opener > [data-pic]') > .03);
    clean(A, 'back to sources');
  } finally { await A.close(); }
});

test('when stage.js does not arrive the page is the static page, with its stills', async () => {
  const { A, failed } = await openRefusing({ gl: true }, '**/stage.js');
  const { page } = A;
  try {
    await isStatic(page);
    await stillShown(page, '#top');
    assert.equal(await page.$('canvas.gl'), null);
    assert.equal(await page.evaluate(() => window.__stage), undefined);
    // the blocked file is the only failure the page reports
    cleanBut(A, 'no stage.js', failed, /\/stage\.js/);
  } finally { await A.close(); }
});

test('while stage.js or the land points are on their way the page shows its stills and the map, and past the deadline it stays static', async () => {
  for (const [id, file, sel] of [['overview', 'stage.js', '#top'], ['places', 'land.json', OPENER('places')]]) {
    // held: the opener shows its still, bright, and Places its 2D map; the scene still waits to go live
    const H = await openHolding({ page: id, gl: true, hash: '?deadline=600000' }, '**/' + file);
    try {
      const { page } = H.A;
      await stillShown(page, sel);
      assert.equal(await scene(page), 'live', id);
      assert.equal(await page.$('canvas.gl'), null, id);
      assert.ok(await litShare(page, sel + ' > [data-pic]') > .03, id);
      if (id === 'places') await mapShown(page);
      clean(H.A, id + ' held');
    } finally { await H.A.close(); }
    // past the deadline the page is static, and the file that comes in after that changes nothing
    const L = await openHolding({ page: id, gl: true, hash: '?deadline=200' }, '**/' + file);
    try {
      const { page } = L.A;
      await isStatic(page);
      await L.release();
      await arrived(page, '/' + file);
      await twoFrames(page);
      assert.equal(await scene(page), 'static', id);
      assert.equal(await page.$('canvas.gl'), null, id);
      assert.equal(await page.evaluate(() => window.__stage), undefined, id);
      await stillShown(page, sel);
      if (id === 'places') await mapShown(page);
      clean(L.A, id + ' late');
    } finally { await L.A.close(); }
  }
});

test('a plate grid that does not load: on the first host or the instrument the page is static; on a later host the dots stay put', async () => {
  for (const [id, bin, sel] of [['overview', '16', '#top'], ['places', '01', OPENER('places')]]) {
    const { A, failed } = await openRefusing({ page: id, gl: true }, `**/plates/${bin}.bin`);
    const { page } = A;
    try {
      await isStatic(page);
      assert.equal(await page.$('canvas.gl'), null, id);
      if (id === 'places') {
        await mapShown(page);
        assert.equal(await page.$eval('#hudStore', s => s.contains(document.querySelector('#hud'))), true);
      }
      // the grid comes in, and a change of size prints the still
      await page.unroute(`**/plates/${bin}.bin`);
      await page.setViewportSize({ width: 1439, height: 900 });
      await stillShown(page, sel);
      cleanBut(A, id, failed, new RegExp(`/plates/${bin}\\.bin`));
    } finally { await A.close(); }
  }
  // a later host: the dots stay in the cover, the page stays live, and the host shows its still once its grid comes in
  const { A, failed } = await openRefusing({ gl: true }, '**/plates/20.bin');
  const { page } = A;
  try {
    await settled(page, 'plate:16');
    await scrollToEl(page, OPENER('edition'));
    await page.waitForFunction(s => document.querySelector(s).hasAttribute('data-printed'), OPENER('edition'), { timeout: LONG });
    assert.equal(await scene(page), 'live');
    assert.equal(await canvasAt(page), 'top');
    await page.unroute('**/plates/20.bin');
    await page.setViewportSize({ width: 1439, height: 900 });
    await stillShown(page, OPENER('edition'));
    // further down the dots move on as before
    await scrollToEnd(page);
    await settled(page, 'plate:03');
    assert.equal(await canvasAt(page), 'foot');
    cleanBut(A, 'later host', failed, /\/plates\/20\.bin/);
  } finally { await A.close(); }
});

test('on a phone the overview prints live, and Sources stands up its columns with the drawer closed until a pick', async () => {
  const O = await open({ gl: true, mobile: true });
  try {
    await settled(O.page, 'plate:16');
    clean(O, 'phone overview');
  } finally { await O.close(); }
  const A = await open({ page: 'sources', gl: true, mobile: true });
  const { page } = A;
  try {
    await settled(page, 'columns');
    assert.equal(await page.$eval('#stageFile', e => getComputedStyle(e).display), 'none');
    await page.click('#rail [data-rg="jnim"]');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#stageFile')).display === 'block', null, { timeout: LONG });
    assert.equal(await page.$eval('#stageFile h2', e => e.textContent), groupFull('jnim'));
    clean(A, 'phone sources');
  } finally { await A.close(); }
});

test('with reduced motion the pages are static: no stage.js, the matrix and the 2D map are there', async () => {
  for (const id of ['sources', 'places']) {
    const A = await open({ page: id, gl: true, reducedMotion: true });
    const { page } = A;
    try {
      assert.equal(await scene(page), 'static', id);
      assert.equal(A.requests.some(u => u.endsWith('/stage.js')), false, id);
      if (id === 'sources') assert.ok(await page.$$eval('#matrixPane .cell[data-g]', cs => cs.length) > 50);
      else await page.waitForFunction(() => getComputedStyle(document.querySelector('#map')).display !== 'none' && document.querySelector('#mapCanvas').width > 0, null, { timeout: LONG });
      await stillShown(page, OPENER(id));
      clean(A, id);
    } finally { await A.close(); }
  }
});

test('?static forces the static page, and ?perf creates the stage with its speed guard on', async () => {
  const S = await open({ page: 'sources', hash: '?static', gl: true });
  try {
    assert.equal(await scene(S.page), 'static');
    await stillShown(S.page, OPENER('sources'));
    assert.equal(S.requests.some(u => u.endsWith('/stage.js')), false);
    clean(S, '?static');
  } finally { await S.close(); }
  const P = await open({ hash: '?perf', gl: true });
  try {
    await P.page.waitForFunction(() => !!window.__stage, null, { timeout: LONG });
    assert.equal((await dbg(P.page)).passed.adaptive, true);
    clean(P, '?perf');
  } finally { await P.close(); }
});
