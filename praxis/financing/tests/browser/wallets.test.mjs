// The Wallets view on Signals. The feed's wallet files are served from the fictitious fixtures in tests/fixtures/wallets
// (entry 999999, wallets W901 onward, addresses beginning TEST0), through routes the test sets before the page loads;
// the manifest is the committed one with its list of wallet files set to what the test serves.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { open, openApart, ready, ownText, shutdown } from './helpers.mjs';
import { BANNED } from '../../scripts/copy-rules.mjs';

after(shutdown);
const AXE = fileURLToPath(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url));

const FIX = f => JSON.parse(fs.readFileSync(new URL('../fixtures/wallets/' + f, import.meta.url), 'utf8'));
const register = () => FIX('wallets.fictitious.json');
const measures = () => FIX('wallet_metrics.fictitious.json');
const WALLET_FILES = ['wallets.json', 'wallet_metrics.json', 'wallet_changes.json'];
const tidy = s => String(s || '').replace(/\s+/g, ' ').trim();
const clean = A => { assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []); };

// The feed as the test wants it: the register and the measures given (an object, or raw text), or left out of the
// manifest when null. A file left out is never routed, so a request for it would reach the server and fail; so would a request for a live file.
function feed({ wallets = register(), metrics = measures() } = {}) {
  const served = { 'wallets.json': wallets, 'wallet_metrics.json': metrics };
  return async page => {
    await page.route('**/feed/manifest.json', async route => {
      const res = await route.fetch(), m = await res.json();
      for (const f of WALLET_FILES) delete m.files[f];
      delete m.wallets;
      for (const [f, body] of Object.entries(served)) if (body !== null) m.files[f] = { sha256: '0'.repeat(64), bytes: 1 };
      await route.fulfill({ response: res, json: m });
    });
    // the page reads the copies of the manifest's version, the pair that never changes, so those are what the test serves
    for (const [f, body] of Object.entries(served)) {
      if (body === null) continue;
      await page.route('**/feed/versions/*.' + f, route => route.fulfill(typeof body === 'string' ? { status: 200, contentType: 'application/json', body } : { json: body }));
    }
  };
}
// the part has decided: shown, absent (the manifest lists no wallet files) or failed
const settled = p => p.waitForFunction(() => document.getElementById('wallets')?.dataset.state).then(h => h.jsonValue());
const cells = (p, sel) => p.$$eval(sel, rows => rows.map(r => [...r.children].map(c => c.innerText.replace(/\s+/g, ' ').trim())));
// the copy rules hold for the page's own words; the words of the files (OFAC's names and wording) are marked and passed over
const bannedIn = text => BANNED.filter(re => re.test(text)).map(String);

test('the Signals page shows the listed wallets of ISIL-K', async () => {
  const wallets = register(), metrics = measures();
  for (const w of wallets.wallets) w.group = 'iskp';
  for (const e of metrics.entries) e.group = 'iskp';
  const A = await open({ page: 'signals', before: feed({ wallets, metrics }) });
  try {
    const p = A.page;
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: A.origin });
    assert.equal(await settled(p), 'shown');
    assert.equal(await p.isVisible('#wallets'), true);
    // the section follows the two columns and keeps the page's heading order
    assert.deepEqual(await p.$$eval('main .body h2.sec', hs => hs.map(h => h.textContent.trim())), ['Gold price window', 'What moved', 'Listed wallets']);
    assert.deepEqual(await p.$$eval('#wallets h3', hs => hs.map(h => h.textContent.trim())), ['By group', 'By address', 'How to read the figures']);
    assert.match(tidy(await p.textContent('#wallets .status')), /^OFAC has listed six addresses on two entries that the tracker files under ISIL-K\. Tether froze two of them and later released one\.$/);
    assert.equal(tidy(await p.textContent('#wallets .wal-asof')), "OFAC's list of 10 Dec 2026. Chain data to 10 Dec 2026, 02:17 UTC, method 1.0.0.");

    // by group: the group's counts once, then a row for each of its two OFAC entries, the figures of each its own.
    // The caption holds the dollar assumption too, since a phone hides the column heads.
    assert.equal(tidy(await p.textContent('#wallets table.wal-g caption')), 'Addresses OFAC has listed, by group, and what moved through them, by OFAC entry. Amounts are in USDT, taken as one dollar each.');
    assert.ok((await p.$$eval('#wallets table.wal-g thead th', hs => hs.map(h => h.textContent.trim()))).includes('In USDT, taken as one dollar each'));
    assert.equal(await p.$$eval('#wallets table.wal-g thead th[scope="col"], #wallets table.wal-g thead th[scope="colgroup"]', hs => hs.length), 9);
    assert.equal(await p.$$eval('#wallets table.wal-g tbody', bs => bs.length), 1);
    const g = await cells(p, '#wallets table.wal-g tbody tr');
    assert.deepEqual(g, [
      ['ISIL-K ISIL Khorasan', '6 5 on Tron, 1 on Monero. 1 since delisted.', 'None labelled yet.', 'FICTITIOUS ENTRY FOR TESTS Entry 999999', '$7,800.00', '$2,300.00', '$2,500.00', '1 day before listing'],
      ['FICTITIOUS LINKED ENTRY FOR TESTS Entry 999998 Providing support to FICTITIOUS ENTRY FOR TESTS', '$0.00', '$0.00', '$0.00', 'No address frozen']]);
    // the group's name spans the rows of its entries, and each entry heads its own row
    assert.deepEqual(await p.$$eval('#wallets table.wal-g tbody th', hs => hs.map(h => [h.getAttribute('scope'), h.getAttribute('rowspan')])), [['rowgroup', '2'], ['row', null], ['row', null]]);
    assert.deepEqual(await p.$$eval('#wallets table.wal-g tbody td[rowspan]', ds => ds.map(d => d.dataset.label)), ['Listed addresses', 'Cash-out services']);
    assert.equal(await p.$eval('#wallets table.wal-g tbody th a', a => a.getAttribute('href')), '../sources/#group/iskp');

    // by address: every wallet of the register, in its order, the address whole beside a copy button
    const rows = await cells(p, '#wallets table.wal-a tbody tr');
    assert.equal(rows.length, 7);
    assert.equal(await p.$$eval('#wallets table.wal-a tbody th[scope="row"] .addr', s => s.map(x => x.textContent).join(' ')), wallets.wallets.map(w => w.address).join(' '));
    assert.equal(await p.$$eval('#wallets details', d => d.length), 0);
    const [w1, w2, , w4, , w6] = rows;
    // the row header names the address; the button and the link stand in a cell of their own
    assert.deepEqual(w1, ['TEST0ADDRESS0000000000000000000001 W901, Tron, listed under TRX', 'Copy address W901',
      'FICTITIOUS ENTRY FOR TESTS Entry 999999, SDGT. Listed 1 Jul 2026. OFAC entry OFAC action', 'listed',
      'frozen 28 Jun 2026 3 days before listing', '$5,000.00 90.00 TRX', '$3,000.00 80.00 TRX', '10 Dec 2026, 02:17 UTC']);
    assert.equal(await p.$$eval('#wallets table.wal-a tbody th button, #wallets table.wal-a tbody th a', es => es.length), 0);
    // a corrected address is no address to use: it keeps no copy button
    assert.deepEqual(w2.slice(1), ['', 'FICTITIOUS ENTRY FOR TESTS Entry 999999, SDGT. Listed 1 Jul 2026. OFAC entry OFAC action', 'corrected 9 Sep 2026 Replaced by W907.', 'Not traced. A privacy coin hides its transfers.']);
    assert.deepEqual(await p.$$eval('#wallets table.wal-a tbody button[data-copy]', bs => bs.map(b => b.dataset.copy)), ['W901', 'W903', 'W904', 'W905', 'W906', 'W907']);
    // a released address names its release, then the first freeze, the day the days are counted from
    assert.equal(w4[4], 'released 1 Aug 2026 first frozen 2 Jul 2026, 1 day after listing');
    assert.match(w6[2], /^FICTITIOUS LINKED ENTRY FOR TESTS Entry 999998, SDGT\. Providing support to FICTITIOUS ENTRY FOR TESTS\. Listed 23 Jun 2026 or earlier\. OFAC entry$/);
    // a wallet shows the assets it moved: this one moved TRX alone
    assert.deepEqual(w6.slice(3), ['delisted 1 Sep 2026', 'not frozen', '50.00 TRX', '0.00 TRX', '10 Dec 2026, 02:17 UTC']);
    // a wallet whose TRX is withheld says so in the TRX place, with no figure, and keeps its USDT
    const w5 = rows[4];
    assert.deepEqual(w5.slice(5, 7), ['$2,000.00 TRX withheld', '$0.00 TRX withheld']);
    assert.equal(/Not traced/.test(w5.slice(5, 7).join(' ')), false);
    assert.equal(/[0-9] TRX(?! withheld)/.test(w5.slice(5, 7).join(' ')), false);
    assert.equal(await p.$$eval('#wallets table.wal-g td', ds => ds.filter(d => /withheld/i.test(d.textContent)).length), 0);
    // a count of days stays on one line with its words
    assert.deepEqual(await p.$$eval('#wallets .wal-nw', ns => ns.map(n => n.textContent).filter(t => /listing/.test(t))), ['1 day before listing', '3 days before listing', '1 day after listing']);
    // a state is a word, with a dot only for a freeze
    assert.deepEqual(await p.$$eval('#wallets table.wal-a .wal-dot', ds => ds.map(d => [d.className, d.getAttribute('aria-hidden')])), [['wal-dot frozen', 'true'], ['wal-dot released', 'true']]);
    // the file's links open apart, and only https ones are links
    assert.deepEqual(await p.$$eval('#wallets table.wal-a tbody tr:first-child td a', as => as.map(a => [a.textContent, a.getAttribute('href'), a.target, a.rel])),
      [['OFAC entry', 'https://example.invalid/entry/999999', '_blank', 'noopener'], ['OFAC action', 'https://example.invalid/action/20260701', '_blank', 'noopener']]);

    // the copy button puts the whole address on the clipboard and says so for a moment
    const btn = '#wallets table.wal-a tbody tr:first-child button';
    assert.equal(await p.$eval(btn, b => b.textContent), 'Copy address W901');
    await p.click(btn);
    await p.waitForFunction(s => document.querySelector(s).firstChild.textContent === 'Copied', btn);
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), 'TEST0ADDRESS0000000000000000000001');
    assert.equal(tidy(await p.textContent('#wallets [role="status"]')), 'Address W901 copied.');
    await p.waitForFunction(s => document.querySelector(s).firstChild.textContent === 'Copy', btn);

    // the method: the guide's terms, OFAC's warning with its FAQ, and the files
    const method = tidy(await p.textContent('#wallets .wal-method'));
    assert.ok(method.includes('OFAC says its address listings are not likely to be exhaustive, so every count and total here is a floor.'), method);
    assert.ok(method.includes('The tracker publishes only addresses an authority has listed, never addresses it infers.'), method);
    assert.deepEqual(await p.$$eval('#wallets .wal-method dt', d => d.map(x => x.textContent.trim())), ['L, the listing time', 'F, the freeze time', 'Days from L to F', 'Left out', 'Frozen', 'A share', 'Dollars', 'Withheld']);
    assert.deepEqual(await p.$$eval('#wallets .wal-method a', as => as.map(a => [a.getAttribute('href'), a.target])), [
      ['https://ofac.treasury.gov/faqs/562', '_blank'], ['../feed/guide.md', ''], ['../feed/wallets.json', ''], ['../feed/wallet_metrics.json', ''], ['../feed/wallet_changes.json', ''], ['../limits/#proofs', '']]);
    // the line that leads to the proofs of the measures on Limits
    assert.ok(method.includes('The definitions behind these figures are proved in Lean'), method);
    assert.ok(method.includes("The data source does not list some transfers into an address, such as TRX sent to the address inside other parties' contract calls"), method);
    assert.ok(method.includes('negative when Tether froze the address before the listing day, which starts at L, and day 0 can fall hours before OFAC published'), method);
    assert.ok(method.includes('and the tracker withholds the TRX figures. USDT is listed in full and stays published.'), method);
    assert.deepEqual(bannedIn(await ownText(p)), []);
    clean(A);
  } finally { await A.close(); }
});

test('a measures file with no withheld list on a wallet or an entry leaves the register with no figures', async () => {
  for (const strip of [m => delete m.wallets[0].withheld, m => delete m.entries[0].withheld]) {
    const metrics = measures(); strip(metrics);
    const A = await open({ page: 'signals', before: feed({ metrics }) });
    try {
      const p = A.page;
      assert.equal(await settled(p), 'shown');
      assert.match(tidy(await p.textContent('#wallets .wal-note')), /^Figures from chain data are not available\.$/);
      assert.equal(/\$|\d TRX|withheld/i.test(await p.$$eval('#wallets table', ts => ts.map(t => t.innerText).join(' '))), false);
      clean(A);
    } finally { await A.close(); }
  }
});

test('the Signals page loads with no wallet files and shows no error', async () => {
  const A = await open({ page: 'signals', before: feed({ wallets: null, metrics: null }) });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'absent');
    assert.equal(await p.$eval('#wallets', s => s.hidden), true);
    assert.equal(await p.isVisible('#wallets'), false);
    // the manifest says there is nothing to fetch, so the page never asks for a wallet file
    assert.deepEqual(A.requests.filter(u => /\/feed\/wallet/.test(u)), []);
    assert.deepEqual(await p.$$eval('main .body h2.sec', hs => hs.filter(h => h.checkVisibility()).map(h => h.textContent.trim())), ['Gold price window', 'What moved']);
    clean(A);
  } finally { await A.close(); }
});

test('an address with markup in the entry name renders as text', async () => {
  const wallets = register(), mark = '<img src=x onerror="window.__hit=1"><script>window.__hit=2</script>';
  Object.assign(wallets.wallets[0], { address: 'TEST0<i>ADDRESS</i>01', explorer_url: 'javascript:window.__hit=3' });
  Object.assign(wallets.wallets[0].listing, { entry_name: mark, entry_url: 'http://example.invalid/entry/999999', action_url: 'javascript:window.__hit=4' });
  const A = await open({ page: 'signals', before: feed({ wallets }) });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'shown');
    assert.equal(await p.$$eval('#wallets img, #wallets script, #wallets i, #wallets [onerror]', es => es.length), 0);
    const first = '#wallets table.wal-a tbody tr:first-child';
    assert.equal(await p.$eval(first + ' .addr', s => s.textContent), 'TEST0<i>ADDRESS</i>01');
    assert.ok((await p.$eval(first + ' td:nth-of-type(2)', td => td.textContent)).startsWith(mark));
    // links that do not start with https are left out
    assert.deepEqual(await p.$$eval(first + ' a', as => as.map(a => a.getAttribute('href'))), []);
    await p.click(first + ' button');
    assert.equal(await p.evaluate(() => window.__hit), undefined);
    // a group the tracker does not know shows its id
    assert.equal(tidy(await p.textContent('#wallets table.wal-g tbody th')), 'test');
    clean(A);
  } finally { await A.close(); }
});

test('without the measures file the register shows and says figures are not available', async () => {
  const A = await open({ page: 'signals', before: feed({ metrics: null }) });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'shown');
    assert.deepEqual(A.requests.filter(u => /\/feed\/(versions\/[^/]+\.)?wallet_metrics\.json$/.test(u)), []);
    assert.match(tidy(await p.textContent('#wallets')), /Figures from chain data are not available\./);
    assert.deepEqual(await cells(p, '#wallets table.wal-g tbody tr'), [['test', '6 5 on Tron, 1 on Monero. 1 since delisted.', 'None labelled yet.']]);
    assert.equal(await p.$$eval('#wallets table.wal-a tbody tr', rs => rs.length), 7);
    assert.equal(await p.$$eval('#wallets table.wal-a thead th', hs => hs.length), 6);
    assert.equal(/\$/.test(await p.textContent('#wallets table.wal-a')), false);
    // the freeze is in the register, so it still shows; with no measure of F, no count of days stands beside it
    assert.equal(tidy(await p.textContent('#wallets table.wal-a tbody tr:first-child td:nth-of-type(4)')), 'frozen 28 Jun 2026');
    assert.equal(await p.$$eval('#wallets table.wal-g caption', c => /dollar/.test(c[0].textContent)), false);
    clean(A);
  } finally { await A.close(); }
});

test('more than ten addresses fold under a details element', async () => {
  const wallets = register();
  for (let i = 0; i < 5; i++) wallets.wallets.push({ ...structuredClone(wallets.wallets[2]), id: `W91${i}`, address: `TEST0ADDRESS00000000000000000001${i}`, listed_as: `TEST0ADDRESS00000000000000000001${i}` });
  const A = await open({ page: 'signals', before: feed({ wallets }) });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'shown');
    assert.equal(await p.$$eval('#wallets details', d => d.length), 1);
    // the corrected row is named apart, so the count is the group row's count of listed addresses
    assert.equal(tidy(await p.textContent('#wallets details summary')), 'Show the 11 listed addresses of test and 1 address OFAC corrected');
    assert.equal(await p.isVisible('#wallets table.wal-a'), false);
    await p.click('#wallets details summary');
    assert.equal(await p.isVisible('#wallets table.wal-a'), true);
    assert.equal(await p.$$eval('#wallets table.wal-a tbody tr', rs => rs.length), 12);
    clean(A);
  } finally { await A.close(); }
});

// the audit of every page in hardening.test.mjs reads the committed feed, whose real wallet files fill the section with
// its fold of addresses closed; here the fictitious files are shown, with more than ten addresses and the fold opened
test('the shown section has no accessibility violation of serious or critical impact', async () => {
  const wallets = register();
  for (let i = 0; i < 5; i++) wallets.wallets.push({ ...structuredClone(wallets.wallets[0]), id: `W92${i}`, address: `TEST0ADDRESS00000000000000000002${i}`, listed_as: `TEST0ADDRESS00000000000000000002${i}` });
  // a context that ignores the page's policy lets the test inject axe-core, which the policy would refuse
  const A = await openApart({ page: 'signals', bypassCSP: true, before: feed({ wallets }) });
  try {
    const p = A.page;
    await ready(p);
    assert.equal(await settled(p), 'shown');
    await p.click('#wallets details summary');
    await p.addScriptTag({ path: AXE });
    const res = await p.evaluate(() => axe.run(document.getElementById('wallets'), { resultTypes: ['violations'] }));
    const bad = res.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
    assert.deepEqual(bad, []);
    assert.deepEqual(A.errors, []);
  } finally { await A.close(); }
});

test('a wallet file that does not parse leaves the section hidden and the page whole', async () => {
  for (const wallets of ['{"about": ', JSON.stringify({ about: {}, wallets: 'none' }), JSON.stringify({ about: {}, wallets: [{ id: 'W901' }] })]) {
    const A = await open({ page: 'signals', before: feed({ wallets }) });
    try {
      const p = A.page;
      assert.equal(await settled(p), 'failed', wallets);
      assert.equal(await p.isVisible('#wallets'), false);
      assert.equal(await p.$eval('#wallets', s => s.childElementCount), 0);
      assert.equal(await p.$$eval('#moves li', ls => ls.length) > 0, true);
      clean(A);
    } finally { await A.close(); }
  }
});

test('a measures file the manifest lists but that does not parse leaves the register with no figures', async () => {
  for (const metrics of ['{"about": ', JSON.stringify({ about: {}, wallets: 'none', entries: [] })]) {
    const A = await open({ page: 'signals', before: feed({ metrics }) });
    try {
      const p = A.page;
      assert.equal(await settled(p), 'shown', metrics);
      assert.ok(A.requests.some(u => /\/feed\/versions\/[^/]+\.wallet_metrics\.json$/.test(u)));
      assert.match(tidy(await p.textContent('#wallets .wal-note')), /^Figures from chain data are not available\.$/);
      assert.deepEqual(await cells(p, '#wallets table.wal-g tbody tr'), [['test', '6 5 on Tron, 1 on Monero. 1 since delisted.', 'None labelled yet.']]);
      assert.equal(await p.$$eval('#wallets table.wal-a tbody tr', rs => rs.length), 7);
      assert.equal(/\$|\d TRX/.test(await p.$eval('#wallets', s => s.innerText)), false);
      clean(A);
    } finally { await A.close(); }
  }
});

test('an amount that is no string of digits reads as not available, and only an untraceable wallet as not traced', async () => {
  const metrics = measures();
  metrics.entries[0].flows[0].total_in = '78e8';
  metrics.wallets.find(w => w.id === 'W901').flows.find(f => f.asset === 'USDT').total_in = '5,000';
  const A = await open({ page: 'signals', before: feed({ metrics }) });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'shown');
    const [e1] = await cells(p, '#wallets table.wal-g tbody tr');
    assert.deepEqual(e1.slice(4), ['Not available', 'Not available', 'Not available', '1 day before listing']);
    const [w1] = await cells(p, '#wallets table.wal-a tbody tr');
    assert.equal(w1[5], 'Not available 90.00 TRX');
    assert.equal(/Not traced/.test(await p.$eval('#wallets table.wal-g', t => t.innerText)), false);
    clean(A);
  } finally { await A.close(); }
});

test('a group with no address the tracker can trace says so once, across its figures', async () => {
  const wallets = register(), extra = { ...structuredClone(wallets.wallets[1]), id: 'W950', group: 'other', status: 'listed', replaces: null, replaced_by: null, status_since: null };
  wallets.wallets.push(extra);
  const A = await open({ page: 'signals', before: feed({ wallets }) });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'shown');
    const rows = await cells(p, '#wallets table.wal-g tbody tr');
    assert.deepEqual(rows[rows.length - 1], ['other', '1 1 on Monero.', 'None labelled yet.', 'Not traced. The tracker can trace none of its addresses.']);
    clean(A);
  } finally { await A.close(); }
});

test('an address Tether froze again names its first freeze beside the days counted from it', async () => {
  const wallets = register();
  wallets.wallets[0].freezes.find(f => f.token === 'USDT').since = '2026-08-15';
  const A = await open({ page: 'signals', before: feed({ wallets }) });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'shown');
    const [w1] = await cells(p, '#wallets table.wal-a tbody tr');
    assert.equal(w1[4], 'frozen 15 Aug 2026 first frozen 28 Jun 2026, 3 days before listing');
    clean(A);
  } finally { await A.close(); }
});

test('the copy rules check passes over the words of the files and still reads the page\'s own copy', async () => {
  // OFAC's own wording may hold a word the rules ban for the tracker's copy: here an entry name holds two. It is put
  // together from parts, so the source of this test keeps the rules itself.
  const wallets = register(), metrics = measures(), odd = ['FICTITIOUS ENTRY THAT', 'SI' + 'TS', 'RATH' + 'ER', 'THAN MOVES'].join(' ');
  wallets.wallets[0].listing.entry_name = odd;
  metrics.entries[0].entry_name = odd;
  const A = await open({ page: 'signals', before: feed({ wallets, metrics }) });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'shown');
    const all = await p.evaluate(() => document.body.innerText);
    assert.equal(all.split(odd).length - 1, 2);
    assert.deepEqual(bannedIn(all), ['/\\bsits?\\b/i', '/\\brather than\\b/i']);
    assert.deepEqual(bannedIn(await ownText(p)), []);
    // every node that holds words of the files is marked, and none of the page's own words is
    assert.deepEqual(await p.$$eval('#wallets [data-from-file]', ns => ns.filter(n => n.children.length).length), 0);
    assert.equal(await p.$$eval('#wallets [data-from-file]', (ns, w) => ns.some(n => n.textContent === w), odd), true);
    // the same words in the page's own copy still fail the check
    await p.evaluate(w => document.querySelector('#wallets .wal-rule').append(' ' + w), odd);
    assert.deepEqual(bannedIn(await ownText(p)), ['/\\bsits?\\b/i', '/\\brather than\\b/i']);
    clean(A);
  } finally { await A.close(); }
});

test('the page reads the wallet files of the manifest\'s version, never the live copies', async () => {
  const A = await open({ page: 'signals', before: feed() });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'shown');
    const version = JSON.parse(fs.readFileSync(new URL('../../feed/manifest.json', import.meta.url), 'utf8')).version;
    const asked = A.requests.filter(u => /\/feed\/(versions\/)?[^/]*wallet/.test(u)).map(u => new URL(u).pathname.replace(/^.*\/feed\//, ''));
    assert.deepEqual(asked.sort(), [`versions/${version}.wallet_metrics.json`, `versions/${version}.wallets.json`]);
    clean(A);
  } finally { await A.close(); }
});

test('an Explorer link names its wallet, and the figure cells of a phone state the dollar assumption', async () => {
  const wallets = register();
  wallets.wallets[0].explorer_url = 'https://example.invalid/address/W901';
  wallets.wallets[2].explorer_url = 'https://example.invalid/address/W903';
  const A = await open({ page: 'signals', before: feed({ wallets }) });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'shown');
    // each link has a hidden wallet id, as Copy has, so a list of links never reads alike
    assert.deepEqual(await p.$$eval('#wallets .wal-act a', as => as.map(a => [a.textContent.replace(/\s+/g, ' ').trim(), a.querySelector('.vh') !== null])),
      [['Explorer for address W901', true], ['Explorer for address W903', true]]);
    assert.deepEqual(await p.$$eval('#wallets table.wal-a tbody tr:first-child td[data-label]', ds => ds.map(d => d.dataset.label)),
      ['OFAC listing', 'Status', 'Tether freeze', 'In, USDT as dollars', 'Out before listing, USDT as dollars', 'Last checked']);
    clean(A);
  } finally { await A.close(); }
});

// the engine's format allows any asset in withheld; USDT is the one the page turns into dollars, so it is tried here
test('a wallet or an entry that withholds USDT shows USDT withheld and no sum', async () => {
  const metrics = measures(), usdt = { asset: 'USDT', reason: 'inflow_not_listed' };
  const w1 = metrics.wallets.find(w => w.id === 'W901'), w5 = metrics.wallets.find(w => w.id === 'W905'), e1 = metrics.entries[0];
  w1.withheld = [usdt]; w1.flows = w1.flows.filter(f => f.asset !== 'USDT');
  w5.withheld = [usdt, { asset: 'TRX', reason: 'inflow_not_listed' }]; w5.flows = [];
  e1.withheld = [usdt]; e1.flows = e1.flows.filter(f => f.asset !== 'USDT');
  const A = await open({ page: 'signals', before: feed({ metrics }) });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'shown');
    const rows = await cells(p, '#wallets table.wal-a tbody tr');
    assert.deepEqual(rows[0].slice(5, 7), ['USDT withheld 90.00 TRX', 'USDT withheld 80.00 TRX']);
    assert.deepEqual(rows[4].slice(5, 7), ['USDT withheld TRX withheld', 'USDT withheld TRX withheld']);
    // a wallet that withholds both has no dollar, and does not read as having counted nothing
    assert.equal(/\$|None counted/.test(rows[4].slice(5, 7).join(' ')), false);
    const [entry] = await cells(p, '#wallets table.wal-g tbody tr');
    assert.deepEqual(entry.slice(3), ['FICTITIOUS ENTRY FOR TESTS Entry 999999', 'USDT withheld', 'USDT withheld', 'USDT withheld', '1 day before listing']);
    assert.equal(/\$|Not available/.test(entry.slice(4, 7).join(' ')), false);
    // a wallet that withholds nothing keeps its figures
    assert.equal(/withheld/.test(rows[2].slice(5, 7).join(' ')), false);
    clean(A);
  } finally { await A.close(); }
});

test('a withheld asset other than USDT or TRX shows its own code in every cell that would show it', async () => {
  const metrics = measures(), weird = { asset: 'ZZZ', reason: 'inflow_not_listed' };
  const w1 = metrics.wallets.find(w => w.id === 'W901');
  w1.withheld.push(weird);
  const A = await open({ page: 'signals', before: feed({ metrics }) });
  try {
    const p = A.page;
    assert.equal(await settled(p), 'shown');
    const [row] = await cells(p, '#wallets table.wal-a tbody tr');
    assert.deepEqual(row.slice(5, 7), ['$5,000.00 90.00 TRX ZZZ withheld', '$3,000.00 80.00 TRX ZZZ withheld']);
    clean(A);
  } finally { await A.close(); }
});
