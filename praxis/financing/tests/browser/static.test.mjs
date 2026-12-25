// Static mode (WebGL blocked): scenario A of the handoff's itest.py, as assertions, each on the page that now holds it,
// and the ways the pages lead to one another. Every test opens its own page.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { open, text, ready, allRows, allSources, shutdown } from './helpers.mjs';
import { createModel } from '../../src/app/model.js';
import { RECORDS } from '../counts.mjs';

const X = createModel(JSON.parse(fs.readFileSync(new URL('../../data.json', import.meta.url), 'utf8')));
const { G, M } = X;
const nameOf = (g, m) => `${G[g].n}, ${M[m].n.toLowerCase()}`;
const fileTitle = p => text(p, '#file .t');
const rowIds = async p => { await allRows(p); return p.$$eval('#ledgerBody tr[data-row]', rs => rs.map(r => r.dataset.row)); };
const hashOf = p => new URL(p.url()).hash;
const pathOf = p => new URL(p.url()).pathname;
// follows a link to another page and waits until that page has rendered
const follow = async (p, sel) => { await Promise.all([p.waitForNavigation(), p.click(sel)]); await ready(p); };
const clean = A => { assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []); };

after(shutdown);

/* ---------- the ledger ---------- */
test('the ledger opens with the edition', async () => {
  const A = await open({ page: 'ledger' });
  try {
    assert.match(await text(A.page, '#ledgerCount'), new RegExp(`^${RECORDS} records\\.`));
    assert.equal(await text(A.page, '#csvBtn'), 'Download CSV');
    assert.equal(await A.page.$('#readBtn'), null);
    // a search fits in the address: eighty characters at most
    assert.equal(await A.page.getAttribute('#lq', 'maxlength'), '80');
    clean(A);
  } finally { await A.close(); }
});

test('a record added in this browser is checked, saved, shown on every page, kept and removed', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const p = A.page, emptyBox = '.cell[data-g="etim"][data-m="toll"]';
    const onSources = async want => { await p.goto(A.url + 'sources/'); await ready(p); assert.equal(await p.$(emptyBox) !== null, want); await p.goto(A.url + 'ledger/'); await ready(p); };
    await onSources(false);
    await p.click('#addBtn');
    assert.equal(await p.isVisible('#f-step'), true);
    await p.selectOption('#f-st', 'move');
    assert.equal(await p.isVisible('#f-step'), false);
    await p.selectOption('#f-st', 'raise');
    await p.fill('#f-t', 'Local test statement on a toll point.'); await p.fill('#f-fig', '$9');
    await p.fill('#add-org', 'Test Org'); await p.fill('#add-title', 'A title'); await p.fill('#add-date', '2027-03');
    await p.fill('#add-url', 'http://bad.example'); await p.click('#addForm button[type=submit]');
    assert.equal(await text(p, '#addMsg'), 'The link must start with https://');
    assert.match(await text(p, '#ledgerCount'), new RegExp(`^${RECORDS} records`));
    await p.fill('#add-url', 'https://good.example/doc'); await p.selectOption('#f-g', 'etim'); await p.selectOption('#f-m', 'toll');
    await p.click('#addForm button[type=submit]');
    assert.equal(await text(p, '#addMsg'), 'Saved in this browser only.');
    assert.match(await text(p, '#ledgerCount'), new RegExp(`^(${RECORDS + 1} of ${RECORDS + 1}|${RECORDS + 1} records)`));
    const row = p.locator('#ledgerBody tr', { hasText: 'Local test statement' });
    assert.equal(await row.count(), 1);
    assert.equal(await row.locator('.teamtag').innerText(), 'yours');
    assert.match(await row.getAttribute('data-row'), /^Y-[A-Z0-9]{4}$/);
    assert.equal(await p.isVisible('#exportBtn'), true);
    // the record is in this browser's storage, so Sources draws its dot
    await onSources(true);
    assert.match(await text(p, '#ledgerCount'), new RegExp(`^${RECORDS + 1} records`));
    await p.click('#ledgerBody [data-del]'); await p.click('#ledgerBody [data-delyes]');
    assert.match(await text(p, '#ledgerCount'), new RegExp(`^${RECORDS} records`));
    assert.equal(await p.isVisible('#exportBtn'), false);
    await onSources(false);
    clean(A);
  } finally { await A.close(); }
});

test('search and filters narrow the ledger, and the address keeps them', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const p = A.page;
    await p.fill('#lq', 'ruby');
    const ruby = await rowIds(p);
    assert.ok(ruby.length >= 1 && ruby.length < RECORDS, String(ruby.length));
    assert.match(await text(p, '#ledgerCount'), new RegExp(`^${ruby.length} of ${RECORDS} records`));
    assert.equal(hashOf(p), '#filter/q=ruby');
    await p.fill('#lq', '');
    assert.equal(hashOf(p), '');
    await p.selectOption('#lg', 'iskp'); await p.selectOption('#lgr', 'A');
    assert.equal(hashOf(p), '#filter/g=iskp&gr=A');
    await allRows(p);
    const iskp = await p.$$eval('#ledgerBody tr[data-row]', rs => rs.map(r => [r.cells[1].innerText, r.cells[7].innerText]));
    assert.ok(iskp.length >= 1 && iskp.length < RECORDS);
    assert.ok(iskp.every(([g, gr]) => g.includes(G.iskp.n) && gr.trim() === 'A'), JSON.stringify(iskp));
    await p.selectOption('#lg', ''); await p.selectOption('#lgr', '');
    await p.selectOption('#lmech', 'store');
    const store = await rowIds(p);
    assert.ok(store.includes('R128'));
    assert.ok(store.length < RECORDS);
    await p.selectOption('#lmech', '');
    await p.selectOption('#lsrc', 'mt38');
    assert.deepEqual(await rowIds(p), X.ledgerRows({ src: 'mt38' }).map(r => r.id));
    // a reload finds the same rows from the address
    await p.reload(); await ready(p);
    assert.equal(await p.inputValue('#lsrc'), 'mt38');
    assert.deepEqual(await rowIds(p), X.ledgerRows({ src: 'mt38' }).map(r => r.id));
    await p.selectOption('#lsrc', '');
    assert.match(await text(p, '#ledgerCount'), new RegExp(`^${RECORDS} records`));
    clean(A);
  } finally { await A.close(); }
});

test('a method filter the ledger offers beside the methods comes back after a reload', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const p = A.page;
    await p.selectOption('#lm', { label: 'Spending' });
    const rows = await rowIds(p);
    assert.ok(rows.length >= 1 && rows.length < RECORDS, String(rows.length));
    assert.equal(hashOf(p), '#filter/m=_spend');
    await p.reload(); await ready(p);
    assert.equal(await p.inputValue('#lm'), '_spend');
    assert.deepEqual(await rowIds(p), rows);
    clean(A);
  } finally { await A.close(); }
});

test('a percent-encoded or broken address loads the page with no error', async () => {
  for (const [page, hash] of [['sources', '#%73ources'], ['ledger', '#%E0%A4%A'], ['overview', '#%65dition'], ['mechanisms', '#%3Cimg%3E']]) {
    const A = await open({ page, hash });
    try {
      assert.equal(await A.page.evaluate(() => document.documentElement.dataset.ready), '1', page + hash);
      clean(A);
    } finally { await A.close(); }
  }
});

test('a chapter address opened on another page goes to the page it stands on', async () => {
  for (const [page, hash, path] of [['overview', '#ledger', '/praxis/financing/ledger/'], ['limits', '#sources', '/praxis/financing/sources/'], ['overview', '#edition', '/praxis/financing/'], ['sources', '#sources', '/praxis/financing/sources/']]) {
    const A = await open({ page, hash });
    try {
      assert.equal(pathOf(A.page), path, page + hash);
      assert.equal(hashOf(A.page), hash, page + hash);
      clean(A);
    } finally { await A.close(); }
  }
});

test('Download CSV saves a file', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const [dl] = await Promise.all([A.page.waitForEvent('download'), A.page.click('#csvBtn')]);
    assert.match(dl.suggestedFilename(), /^terrorism-financing-ledger-.*\.csv$/);
    const body = fs.readFileSync(await dl.path(), 'utf8').split('\r\n');
    assert.equal(body[0], '"No","Groups","Method","Mechanism","Step","Also","Statement","Figure","Covers","Source","Title","Published","Grade","URL","Flag","Origin","Case","Outcome sources"');
    assert.equal(body.length, RECORDS + 1);
    clean(A);
  } finally { await A.close(); }
});

test('the edition downloads as fetched, and records import and export', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const p = A.page;
    const [ed] = await Promise.all([p.waitForEvent('download'), p.click('#edBtn')]);
    assert.equal(ed.suggestedFilename(), `terrorism-financing-edition-${X.D.edition}.json`);
    assert.equal(fs.readFileSync(await ed.path(), 'utf8'), fs.readFileSync(new URL('../../data.json', import.meta.url), 'utf8'));
    const good = { g: ['jnim'], m: 'gold', st: 'store', t: 'Imported statement <b>x</b>.', org: 'Org', title: 'T', url: 'javascript:alert(1)', grade: 'B', y: 2027 };
    await p.setInputFiles('#importFile', { name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([good, { junk: 1 }])) });
    await p.waitForFunction(() => /Imported/.test((document.querySelector('.toast') || {}).innerText || ''));
    assert.equal(await text(p, '.toast'), 'Imported 1. Skipped 1 that did not fit.');
    const row = p.locator('#ledgerBody tr', { hasText: 'Imported statement' });
    assert.equal(await row.locator('td').nth(3).innerText(), 'Store');
    // the row's own links lead to its file on Sources; the source gave no https link, so there is none to it
    assert.deepEqual(await row.locator('a').evaluateAll(as => as.map(a => a.getAttribute('href'))), ['../sources/#file/jnim:gold', '../sources/#file/jnim:gold']);
    assert.equal(await p.$('#ledgerBody b:has-text("x")'), null);
    const [ex] = await Promise.all([p.waitForEvent('download'), p.click('#exportBtn')]);
    assert.equal(ex.suggestedFilename(), 'terrorism-financing-your-records.json');
    const back = JSON.parse(fs.readFileSync(await ex.path(), 'utf8'));
    assert.equal(back.length, 1); assert.equal(back[0].t, good.t); assert.equal(back[0].url, '');
    await p.setInputFiles('#importFile', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
    await p.waitForFunction(() => /no list/.test((document.querySelector('.toast') || {}).innerText || ''));
    assert.equal(await text(p, '.toast'), 'That file is no list of records.');
    await row.locator('[data-del]').click(); await p.click('#ledgerBody [data-delyes]');
    assert.match(await text(p, '#ledgerCount'), new RegExp(`^${RECORDS} records`));
    clean(A);
  } finally { await A.close(); }
});

test('ledger: Remove, Keep and the add panel hand the focus to the control that comes next', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const p = A.page, focused = () => p.evaluate(() => { const e = document.activeElement; return e.id || Object.keys(e.dataset).sort().join(','); });
    const one = { g: ['jnim'], m: 'gold', st: 'store', t: 'Focus test statement.', org: 'Org', title: 'T', grade: 'B', y: 2027 };
    await p.setInputFiles('#importFile', { name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([one])) });
    await p.waitForSelector('#ledgerBody [data-del]');
    const id = await p.getAttribute('#ledgerBody [data-del]', 'data-del');
    await p.focus('#ledgerBody [data-del]'); await p.keyboard.press('Enter');
    assert.equal(await focused(), 'delyes');
    await p.focus('#ledgerBody [data-delno]'); await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(() => document.activeElement.dataset.del), id);
    await p.click('#addBtn');
    await p.focus('#addPanel [data-closepanel]'); await p.keyboard.press('Enter');
    assert.equal(await p.isVisible('#addPanel'), false);
    assert.equal(await focused(), 'addBtn');
    // Yes, remove: the focus goes to the next record of yours, and to Add a record once none is left
    await p.setInputFiles('#importFile', { name: 'r2.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([{ ...one, t: 'Second focus test statement.' }])) });
    await p.waitForFunction(() => document.querySelectorAll('#ledgerBody [data-del]').length === 2);
    for (const left of [1, 0]) {
      await p.focus('#ledgerBody [data-del]'); await p.keyboard.press('Enter');
      await p.keyboard.press('Enter');
      await p.waitForFunction(n => document.querySelectorAll('#ledgerBody [data-del]').length === n, left);
      assert.equal(await focused(), left ? 'del' : 'addBtn', 'left ' + left);
    }
    clean(A);
  } finally { await A.close(); }
});

test('ledger: text selected in a row stays selected, and the row does not lead away', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const p = A.page;
    await p.evaluate(() => { window.__nav = 0; navigation.addEventListener('navigate', e => { window.__nav++; e.preventDefault(); }); });
    const cell = p.locator('#ledgerBody tr[data-row="R001"] td.st');
    await cell.scrollIntoViewIfNeeded();
    const b = await cell.boundingBox();
    await p.mouse.move(b.x + 4, b.y + b.height / 2); await p.mouse.down();
    await p.mouse.move(b.x + b.width - 8, b.y + b.height / 2, { steps: 6 }); await p.mouse.up();
    const chosen = await p.evaluate(() => String(getSelection()));
    assert.ok(chosen.length > 10 && !chosen.includes('R002'), chosen);
    assert.equal(await p.evaluate(() => window.__nav), 0);
    assert.equal(pathOf(p), '/praxis/financing/ledger/');
    clean(A);
  } finally { await A.close(); }
});

test('ledger: with text selected on the page, Enter on a register row still filters the ledger', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const p = A.page;
    await p.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#srcCount')); getSelection().removeAllRanges(); getSelection().addRange(r); });
    assert.ok((await p.evaluate(() => String(getSelection()))).length > 5);
    await allSources(p);
    await p.focus('#srcBody tr[data-src="mt38"]'); await p.keyboard.press('Enter');
    assert.equal(await p.inputValue('#lsrc'), 'mt38');
    assert.equal(hashOf(p), '#filter/src=mt38');
    clean(A);
  } finally { await A.close(); }
});

/* ---------- places ---------- */
test('places: a view button pressed from the keyboard keeps the focus', async () => {
  const A = await open({ page: 'places' });
  try {
    const p = A.page;
    const v = await p.$eval('#segMap [aria-pressed="false"]', b => b.dataset.mapview);
    await p.focus(`#segMap [data-mapview="${v}"]`); await p.keyboard.press('Enter');
    assert.deepEqual(await p.evaluate(() => { const e = document.activeElement; return [e.dataset.mapview, e.getAttribute('aria-pressed')]; }), [v, 'true']);
    clean(A);
  } finally { await A.close(); }
});

test('places: a place card takes the focus, and Close or Escape gives it back to the place', async () => {
  const A = await open({ page: 'places' });
  try {
    const p = A.page;
    await p.evaluate(() => document.fonts.ready);
    await p.waitForFunction(() => document.querySelectorAll('#mapHubs .hub').length > 10);
    const id = await p.$eval('#mapHubs .hub', h => h.dataset.hub), hub = `#mapHubs [data-hub="${id}"]`;
    const at = () => p.evaluate(() => { const e = document.activeElement; return e.matches('.hubcard .x') ? 'card' : e.dataset.hub || e.tagName; });
    await p.focus(hub); await p.keyboard.press('Enter');
    await p.waitForSelector('.hubcard');
    assert.equal(await at(), 'card');
    await p.keyboard.press('Enter');
    assert.equal(await p.$('.hubcard'), null);
    assert.equal(await at(), id);
    await p.keyboard.press('Enter');
    assert.equal(await at(), 'card');
    await p.keyboard.press('Escape');
    assert.equal(await p.$('.hubcard'), null);
    assert.equal(await at(), id);
    clean(A);
  } finally { await A.close(); }
});

/* ---------- signals ---------- */
test('the gold rule changes the status', async () => {
  const A = await open({ page: 'signals' });
  try {
    const p = A.page, before = await text(p, '#goldStatus');
    await p.selectOption('#ruleRise', '5'); await p.selectOption('#ruleMonths', '12');
    const now = await text(p, '#goldStatus');
    assert.notEqual(now, before);
    assert.match(now, /twelve months/);
    clean(A);
  } finally { await A.close(); }
});

test('What moved shows all twenty-seven', async () => {
  const A = await open({ page: 'signals' });
  try {
    await A.page.click('#movesMore');
    assert.equal(await A.page.$$eval('#moves li:not(.more)', ls => ls.length), 28);
    clean(A);
  } finally { await A.close(); }
});

/* ---------- sources ---------- */
test('arrow keys move through the matrix and Enter opens the file', async () => {
  const A = await open({ page: 'sources' });
  try {
    const p = A.page;
    await p.focus('.cell[data-g="jnim"][data-m="tax"]');
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown');
    const [g, m] = await p.evaluate(() => [document.activeElement.dataset.g, document.activeElement.dataset.m]);
    const gi = X.D.groups.findIndex(x => x.id === g), mi = X.D.methods.findIndex(x => x.id === m);
    assert.ok(gi > X.D.groups.findIndex(x => x.id === 'jnim') && mi > X.D.methods.findIndex(x => x.id === 'tax'), `${g}:${m}`);
    await p.keyboard.press('Enter');
    assert.equal(await fileTitle(p), nameOf(g, m));
    clean(A);
  } finally { await A.close(); }
});

test('heads and rows of the matrix open the right file', async () => {
  const A = await open({ page: 'sources' });
  try {
    const p = A.page;
    await p.click('.colhead [data-method="kfr"]');
    assert.equal(await fileTitle(p), M.kfr.n);
    await p.click('.mx [data-group="iskp"]');
    assert.equal(await fileTitle(p), G.iskp.full);
    clean(A);
  } finally { await A.close(); }
});

test('a raising file is laid out by mechanism', async () => {
  const A = await open({ page: 'sources' });
  try {
    const p = A.page;
    await p.click('.cell[data-g="jnim"][data-m="kfr"]');
    const heads = await p.$$eval('#file .stage h3', hs => hs.map(h => h.innerText));
    assert.deepEqual(heads.slice(0, 3), ['Raise', 'Take', 'Convert']);
    assert.ok(heads.includes('Manage'), heads.join('|'));
    assert.ok((await p.$$eval('#file .rec .teamtag', ts => ts.map(t => t.innerText))).includes('also'));
    clean(A);
  } finally { await A.close(); }
});

test('an address naming an Object prototype key leaves the page working', async () => {
  const B = await open({ page: 'sources', hash: '#file/jnim:toString' });
  try {
    assert.equal(await fileTitle(B.page), 'Pick a dot');
    await B.page.click('.cell[data-g="jnim"][data-m="gold"]');
    assert.equal(await fileTitle(B.page), 'JNIM, gold and mining');
    clean(B);
  } finally { await B.close(); }
});

test('a file address opens the file, and Back returns to it', async () => {
  const B = await open({ page: 'sources', hash: '#file/jnim:gold' });
  try {
    const p = B.page;
    assert.equal(await fileTitle(p), 'JNIM, gold and mining');
    await p.click('.cell[data-g="iskp"][data-m="kfr"]');
    assert.equal(await fileTitle(p), nameOf('iskp', 'kfr'));
    assert.equal(hashOf(p), '#file/iskp:kfr');
    await p.evaluate(() => history.back());
    await p.waitForFunction(() => document.querySelector('#file .t').innerText === 'JNIM, gold and mining');
    assert.equal(hashOf(p), '#file/jnim:gold');
    await p.click('#file [data-group]');
    await p.evaluate(() => history.back());
    await p.waitForFunction(() => location.hash === '#file/jnim:gold');
    assert.equal(await fileTitle(p), 'JNIM, gold and mining');
    clean(B);
  } finally { await B.close(); }
  const rec = await open({ page: 'ledger', hash: '#record/R042' });
  try {
    assert.equal(await rec.page.getAttribute('#ledgerBody tr[data-row="R042"]', 'aria-current'), 'true');
    await rec.page.selectOption('#lgr', 'A');
    assert.equal(await rec.page.$('#ledgerBody tr[aria-current]'), null);
    clean(rec);
  } finally { await rec.close(); }
});

/* ---------- across pages ---------- */
test('mechanisms: Open in the ledger lands on the ledger with the rows the square holds', async () => {
  const A = await open({ page: 'mechanisms' });
  try {
    const p = A.page, want = X.mechGrid().jnim.obscure.map(r => r.id);
    await p.click('#mechGrid .cell[data-mg="jnim"][data-mm="obscure"]');
    await follow(p, '#mechFile a:text-is("Open in the ledger")');
    assert.equal(pathOf(p), '/praxis/financing/ledger/');
    assert.equal(hashOf(p), '#filter/g=jnim&mech=obscure');
    assert.deepEqual(await rowIds(p), want);
    assert.match(await text(p, '#ledgerCount'), new RegExp(`^${want.length} of ${RECORDS} records`));
    assert.deepEqual(await p.evaluate(() => ['#lg', '#lmech'].map(s => { const e = document.querySelector(s); return e.options[e.selectedIndex].text; })), ['JNIM', 'Obscure']);
    clean(A);
  } finally { await A.close(); }
});

test('ledger: a filter goes into the address, a row leads to its file on Sources, and Back finds the ledger as it was', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const p = A.page;
    await p.selectOption('#lg', 'iswap');
    assert.equal(hashOf(p), '#filter/g=iswap');
    const rows = await rowIds(p), r = X.allRecs().find(x => x.id === rows[0]);
    assert.ok(rows.length > 1 && rows.length < RECORDS);
    await Promise.all([p.waitForNavigation(), p.click(`#ledgerBody tr[data-row="${r.id}"] td.st`)]);
    await ready(p);
    assert.equal(pathOf(p), '/praxis/financing/sources/');
    assert.equal(await fileTitle(p), M[r.m] ? nameOf(r.g[0], r.m) : G[r.g[0]].full);
    await p.goBack(); await ready(p);
    assert.equal(pathOf(p), '/praxis/financing/ledger/');
    assert.equal(await p.inputValue('#lg'), 'iswap');
    assert.deepEqual(await rowIds(p), rows);
    // the row is no tab stop; its group link is the one keyboard target, and Enter on it follows it
    assert.equal(await p.getAttribute(`#ledgerBody tr[data-row="${r.id}"]`, 'tabindex'), null);
    await p.focus(`#ledgerBody tr[data-row="${r.id}"] a.go:not([tabindex])`);
    await Promise.all([p.waitForNavigation(), p.keyboard.press('Enter')]);
    await ready(p);
    assert.equal(pathOf(p), '/praxis/financing/sources/');
    clean(A);
  } finally { await A.close(); }
});

test('a record address on the overview ends on the ledger with its row marked, and Back leaves the tracker', async () => {
  const A = await open({ page: 'ledger' });
  try {
    const p = A.page;
    await p.goto(A.origin + '/sitemap.xml');
    await p.goto(A.url + '#record/R128'); await ready(p);
    assert.equal(pathOf(p), '/praxis/financing/ledger/');
    assert.equal(hashOf(p), '#record/R128');
    assert.equal(await p.getAttribute('#ledgerBody tr[data-row="R128"]', 'aria-current'), 'true');
    // Checked before Back: the sitemap is a bare file, where the browser itself reports a dropped page transition and a
    // missing site icon a moment after it opens.
    clean(A);
    await p.goBack();
    assert.equal(pathOf(p), '/sitemap.xml');
  } finally { await A.close(); }
});

test('a source address on Sources ends on the ledger filtered to that source', async () => {
  const A = await open({ page: 'sources', hash: '#source/fatf' });
  try {
    const p = A.page;
    assert.equal(pathOf(p), '/praxis/financing/ledger/');
    assert.equal(await p.inputValue('#lsrc'), 'fatf');
    assert.deepEqual(await rowIds(p), X.ledgerRows({ src: 'fatf' }).map(r => r.id));
    clean(A);
  } finally { await A.close(); }
});

test('sources: Show on the map opens Places with the same selection, in the view that holds it', async () => {
  const A = await open({ page: 'sources' });
  try {
    const p = A.page;
    await p.click('.cell[data-g="jnim"][data-m="gold"]');
    await follow(p, '#file a:text-is("Show on the map")');
    assert.equal(pathOf(p), '/praxis/financing/places/');
    assert.equal(hashOf(p), '#file/jnim:gold');
    assert.equal(tidy(await text(p, '#mapScope')), 'Lit for JNIM, gold and mining. Other places stay faint.');
    assert.equal(await text(p, '#segMap [aria-pressed="true"]'), 'Sahel and the coast');
    // the places named for the file are lit, the others faint
    const hubs = await p.$$eval('#mapHubs .hub', hs => hs.map(h => [h.dataset.hub, h.classList.contains('on')]));
    const lit = new Set(X.D.hubs.filter(h => h.cells.includes('jnim:gold')).map(h => h.id));
    assert.ok(hubs.length > 0 && hubs.every(([id, on]) => on === lit.has(id)), JSON.stringify(hubs));
    clean(A);
  } finally { await A.close(); }
});

test('overview: the lede leads to the ledger, Sources and Signals, and the lists open their files on Sources', async () => {
  const A = await open();
  try {
    const p = A.page;
    assert.deepEqual(await p.$$eval('#lede a', as => as.map(a => a.href)), ['ledger/', 'sources/', 'signals/'].map(s => A.url + s));
    await follow(p, '#lede a >> nth=2');
    assert.equal(pathOf(p), '/praxis/financing/signals/');
    await p.goBack(); await ready(p);
    const third = X.reachRanked()[2];
    await follow(p, '#reachList a >> nth=2');
    assert.equal(pathOf(p), '/praxis/financing/sources/');
    assert.equal(await fileTitle(p), nameOf(third.g, third.m));
    await p.goBack(); await ready(p);
    const big = X.D.records.filter(r => r.big).sort((a, b) => b.big.v - a.big.v)[0];
    await follow(p, '#bigList a >> nth=0');
    assert.equal(await fileTitle(p), M[big.m] ? nameOf(big.g[0], big.m) : G[big.g[0]].full);
    clean(A);
  } finally { await A.close(); }
});

test('a hostile filter address shows its text as text and runs nothing', async () => {
  const A = await open({ page: 'ledger', hash: '#filter/g=%3Cscript%3E&zz=1&q=%3Cimg%20src%3Dx%20onerror%3Dwindow.__xss%3D1%3E' });
  try {
    const p = A.page;
    assert.equal(await p.inputValue('#lg'), '');
    assert.equal(await p.inputValue('#lq'), '<img src=x onerror=window.__xss=1>');
    assert.equal(await p.evaluate(() => typeof window.__xss), 'undefined');
    assert.equal(await p.$('#ledgerBody img'), null);
    assert.match(await text(p, '#ledgerCount'), new RegExp(`^0 of ${RECORDS} records`));
    clean(A);
  } finally { await A.close(); }
});

test('a square address opens that square, and one that names nothing opens none', async () => {
  const A = await open({ page: 'mechanisms', hash: '#square/jnim:obscure' });
  try {
    assert.equal(tidy(await text(A.page, '#mechFile .t')), 'JNIM, obscure');
    assert.equal(await A.page.getAttribute('#mechGrid .cell[data-mg="jnim"][data-mm="obscure"]', 'aria-current'), 'true');
    clean(A);
  } finally { await A.close(); }
  const B = await open({ page: 'mechanisms', hash: '#square/jnim:nope' });
  try {
    assert.equal(tidy(await text(B.page, '#mechFile .t')), 'Pick a square');
    assert.equal(await B.page.$('#mechGrid [aria-current]'), null);
    clean(B);
  } finally { await B.close(); }
});

function tidy(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
test('ledger: the kind filter shows single cases only, tags each one and writes the address', async () => {
  const A = await open({ page: 'ledger' }), p = A.page;
  try {
    await ready(p);
    const want = JSON.parse(fs.readFileSync(new URL('../../data.json', import.meta.url), 'utf8')).records.filter(r => r.case === true).map(r => r.id);
    await p.selectOption('#lkind', 'case');
    await allRows(p);
    assert.deepEqual(await p.$$eval('#ledgerBody tr[data-row]', rs => rs.map(r => r.dataset.row)), want);
    assert.equal(await p.$$eval('#ledgerBody .casetag', ts => ts.length), want.length);
    assert.match(await p.evaluate(() => location.hash), /kind=case/);
    await p.selectOption('#lkind', 'pattern');
    await allRows(p);
    assert.equal(await p.$$eval('#ledgerBody .casetag', ts => ts.length), 0);
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});
test('ledger: it opens with a hundred rows, the buttons bring in the rest in order, and a new filter starts again', async () => {
  const ids = JSON.parse(fs.readFileSync(new URL('../../data.json', import.meta.url), 'utf8')).records.map(r => r.id);
  const shown = p => p.$$eval('#ledgerBody tr[data-row]', rs => rs.map(r => r.dataset.row)), focused = p => p.evaluate(() => { const r = document.activeElement.closest('tr'); return r && r.dataset.row; });
  const A = await open({ page: 'ledger' }), p = A.page;
  try {
    await ready(p);
    assert.deepEqual(await shown(p), ids.slice(0, 100));
    assert.equal(await p.locator('#ledgerBefore').isVisible(), false);
    assert.equal(await p.$$eval('#srcBody tr', rs => rs.length), 100);
    await p.click('#ledgerAfter [data-more="after"]');
    assert.deepEqual(await shown(p), ids.slice(0, 200)); assert.equal(await focused(p), ids[100]);
    await p.click('#ledgerAfter [data-more="all"]');
    assert.deepEqual(await shown(p), ids); assert.equal(await p.$('#ledgerAfter [data-more]'), null);
    await p.selectOption('#lgr', 'A'); assert.equal((await shown(p)).length, 100);
    await p.selectOption('#lgr', ''); assert.deepEqual(await shown(p), ids.slice(0, 100));
    await p.click('#srcAfter [data-more="sources"]');
    assert.equal(await p.locator('#srcAfter').isVisible(), false);
    assert.equal(await p.$$eval('#srcBody tr', rs => rs.length), Object.keys(X.D.sources).length);
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
  // a record far down opens the hundred that holds it, with the way back above
  const at = ids.length - 250, B = await open({ page: 'ledger', hash: '#record/' + ids[at] }), q = B.page;
  try {
    await ready(q);
    const from = at - at % 100;
    assert.deepEqual(await shown(q), ids.slice(from, from + 100));
    await q.waitForSelector(`#ledgerBody tr[data-row="${ids[at]}"][aria-current="true"]`);
    await q.click('#ledgerBefore [data-more="before"]');
    assert.deepEqual(await shown(q), ids.slice(from - 100, from + 100)); assert.equal(await focused(q), ids[from - 100]);
    assert.deepEqual(B.errors, []);
  } finally { await B.close(); }
});
test('sources: a file with a long list opens with its first dozen, and one press shows the rest', async () => {
  const A = await open({ page: 'sources', hash: '#file/shabaab:tax' }), p = A.page;
  try {
    await ready(p);
    const fold = '#file .morerecs', hidden = await p.$eval(fold, d => d.querySelectorAll('.rec').length);
    assert.equal(await p.$eval(fold + ' summary', s => s.textContent), `Show the other ${hidden} records`);
    assert.equal(await p.$eval(fold + ' .rec', r => r.checkVisibility()), false);
    await p.click(fold + ' summary');
    assert.equal(await p.$eval(fold + ' .rec', r => r.checkVisibility()), true);
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});
