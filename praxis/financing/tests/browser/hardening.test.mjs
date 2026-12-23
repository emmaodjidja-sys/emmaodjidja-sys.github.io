// Hardening on every page: small screens, addresses that name nothing, the ledger's import, a record kept in this browser,
// accessibility, fonts, and the pages without JavaScript. Every test opens its own page and closes it.
// MODES lists the ways a page is opened for the cases that run in one mode only: today the static one (WebGL blocked).
// The small-screen cases run in two: static, and live (WebGL on, the scene running), which also has cases of its own.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { open, openApart, text, ready, shutdown } from './helpers.mjs';
import { PAGES, SLUG, HOME } from '../../src/app/nav.js';
import { KEY } from '../../src/app/store.js';
import { RECORDS } from '../counts.mjs';

const MODES = [{ name: 'static', gl: false }];
const LIVE = { name: 'live', gl: true };
const LONG = 300000;
const AXE = fileURLToPath(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url));
const SECTIONS = PAGES.filter(p => p !== 'overview');
const clean = A => { assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []); };
const pathOf = p => new URL(p.url()).pathname;
const hashOf = p => new URL(p.url()).hash;
const tidy = s => String(s || '').replace(/\s+/g, ' ').trim();
// the record a test keeps in this browser is taken out again, whatever the test found
const forget = async p => { try { await p.evaluate(k => localStorage.removeItem(k), KEY); } catch (e) { /* the page is gone */ } };
// the bottom of the section bar, and a wait for the page to stop moving
const barBottom = p => p.evaluate(() => document.querySelector('.chapbar').getBoundingClientRect().bottom);
const settle = p => p.evaluate(async () => { await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
const topOf = (p, sel) => p.evaluate(s => document.querySelector(s).getBoundingClientRect().top, sel);

// The live scene: a wait is on a state of the stage (window.__stage.debug()), never on a fixed time.
// present: the page runs the live scene (the stage exists). awake: and it has drawn, which it does only while a picture it prints is in view.
const present = p => p.waitForFunction(() => document.documentElement.dataset.scene === 'live' && !!window.__stage, null, { timeout: LONG, polling: 100 });
const awake = async p => {
  await p.waitForFunction(() => document.documentElement.dataset.scene === 'live' && !!window.__stage && window.__stage.debug().frames >= 3, null, { timeout: LONG, polling: 100 });
};
const frames = async (p, n) => {
  const f0 = await p.evaluate(() => window.__stage.debug().frames);
  await p.waitForFunction(f => window.__stage.debug().frames >= f, f0 + n, { timeout: LONG, polling: 50 });
};
// the stage has settled on a shape: no morph runs and both ends name it
const settled = (p, name) => p.waitForFunction(n => { const d = window.__stage && window.__stage.debug(); return !!d && !d.morphing && d.cur === n && d.target === n; }, name, { timeout: LONG, polling: 100 });

after(shutdown);

/* ---------- small screens, in the static and the live mode ---------- */
function smallScreens(mode) {
  const opts = { gl: mode.gl }, wake = mode.gl ? awake : async () => {}, here = mode.gl ? present : async () => {};
  for (const [w, h] of [[320, 640], [844, 390]]) {
    for (const id of PAGES) {
      test(`${mode.name}: ${id} at ${w} by ${h} scrolls only down`, async () => {
        const A = await open({ ...opts, page: id, width: w, height: h });
        try {
          const p = A.page;
          await wake(p);
          await p.evaluate(async () => { for (const a of document.querySelectorAll('#top, main > *, nav.next, .foot')) { a.scrollIntoView(); await new Promise(r => requestAnimationFrame(r)); } scrollTo(0, 0); });
          if (mode.gl) await frames(p, 2);
          const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, iw: innerWidth }));
          assert.ok(m.sw <= m.iw && m.bw <= m.iw, JSON.stringify(m));
          clean(A);
        } finally { await A.close(); }
      });
    }

    test(`${mode.name}: what an address scrolls to lies below the bar at ${w} by ${h}`, async () => {
      const bad = [];
      for (const [id, hash, sel] of [['overview', '#edition', '#edition'], ['overview', '#contents', '#contents'], ['ledger', '#records', '#records'], ['sources', '#file/jnim:gold', '#file']]) {
        const A = await open({ ...opts, page: id, hash, width: w, height: h });
        try {
          const p = A.page;
          await here(p); await settle(p);
          const bar = await barBottom(p), top = await topOf(p, sel);
          if (!(top >= bar - 0.5)) bad.push(`${id}${hash}: top ${top} is under the bar, which ends at ${bar}`);
          if (!(top < h)) bad.push(`${id}${hash}: top ${top} is off the screen`);
          assert.deepEqual(A.errors, [], id + hash);
        } finally { await A.close(); }
      }
      assert.deepEqual(bad, []);
    });
  }

  test(`${mode.name}: a file opened on Sources at 390 wide lies below the bar`, async () => {
    const A = await open({ ...opts, page: 'sources', hash: '#file/jnim:gold', mobile: true });
    try {
      const p = A.page;
      await here(p); await settle(p);
      const bar = await barBottom(p), top = await topOf(p, '#file');
      assert.ok(top >= bar - 0.5 && top < 844, `top ${top}, bar ${bar}`);
      clean(A);
    } finally { await A.close(); }
  });
}
for (const mode of [...MODES, LIVE]) smallScreens(mode);

// Pictures and type that come in late change what stands above a section after the page has landed on it.
test('static: a landing holds while the page above it grows, until the reader moves', async () => {
  const A = await open({ page: 'overview', hash: '#contents', width: 320, height: 640 });
  try {
    const p = A.page; await settle(p);
    const grow = px => p.evaluate(async h => { const d = document.createElement('div'); d.style.height = h + 'px'; document.querySelector('main').prepend(d); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, px);
    const off = async () => Math.abs(await topOf(p, '#contents') - await barBottom(p));
    await grow(200); assert.ok(await off() < 1, 'moved with the page');
    // the reader scrolls on: the page no longer brings them back
    await p.mouse.move(160, 400); await p.mouse.wheel(0, 300);
    await p.waitForFunction(() => document.querySelector('#contents').getBoundingClientRect().top < -100);
    await settle(p); const y = await topOf(p, '#contents');
    await grow(50); assert.ok(await topOf(p, '#contents') < y + 60, 'pulled back after the reader had moved');
    clean(A);
  } finally { await A.close(); }
});


for (const mode of MODES) {
  const opts = { gl: mode.gl };

  /* ---------- addresses that name nothing ---------- */
  // each is opened on the overview and on the page its kind belongs to; the second page is where a reader would meet it
  const NOTHING = [['#file/nope:gold', HOME.cell], ['#record/R9999', HOME.record], ['#group/', HOME.group], ['#%E0%A4%A', HOME.record], ['#filter/', HOME.filter], ['#filter/zz=1', HOME.filter], ['#square/jnim:nope', HOME.square]];
  for (const [hash, home] of NOTHING) {
    for (const id of ['overview', home]) {
      test(`${mode.name}: ${hash} on ${id} loads with no selection and stays on the page`, async () => {
        const A = await open({ ...opts, page: id, hash });
        try {
          const p = A.page;
          assert.equal(pathOf(p), new URL(A.url).pathname + SLUG[id]);
          assert.equal(hashOf(p), hash);
          assert.equal(await p.evaluate(() => document.documentElement.dataset.ready), '1');
          // no square, dot, row or source is marked, and no file is open
          assert.equal(await p.$$eval('main [aria-current="true"]', n => n.length), 0);
          if (id === 'sources') assert.equal(tidy(await text(p, '#file .t')), 'Pick a dot');
          if (id === 'mechanisms') assert.equal(tidy(await text(p, '#mechFile .t')), 'Pick a square');
          if (id === 'ledger') {
            assert.match(await text(p, '#ledgerCount'), new RegExp(`^${RECORDS} records`));
            for (const f of ['#lg', '#lm', '#lmech', '#lkind', '#lgr', '#lsrc', '#lq']) assert.equal(await p.inputValue(f), '', f);
          }
          clean(A);
        } finally { await A.close(); }
      });
    }
  }

  test(`${mode.name}: a record address on the ledger marks its row and brings it into view`, async () => {
    const A = await open({ ...opts, page: 'ledger', hash: '#record/R128' });
    try {
      const p = A.page;
      await p.waitForSelector('#ledgerBody tr[data-row="R128"][aria-current="true"]');
      await settle(p);
      assert.equal(pathOf(p), '/praxis/financing/ledger/');
      assert.equal(hashOf(p), '#record/R128');
      const box = await p.evaluate(() => { const r = document.querySelector('#ledgerBody tr[data-row="R128"]').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight }; });
      assert.ok(box.top >= await barBottom(p) - 0.5 && box.bottom <= box.h, JSON.stringify(box));
      clean(A);
    } finally { await A.close(); }
  });

  test(`${mode.name}: a source address on the ledger filters it to that source`, async () => {
    const A = await open({ ...opts, page: 'ledger', hash: '#source/fatf' });
    try {
      const p = A.page;
      assert.equal(pathOf(p), '/praxis/financing/ledger/');
      assert.equal(await p.inputValue('#lsrc'), 'fatf');
      const rows = await p.$$eval('#ledgerBody tr[data-row]', rs => rs.length);
      assert.ok(rows >= 1 && rows < RECORDS, String(rows));
      assert.match(await text(p, '#ledgerCount'), new RegExp(`^${rows} of ${RECORDS} records`));
      clean(A);
    } finally { await A.close(); }
  });

  /* ---------- import through the ledger page ---------- */
  test(`${mode.name}: an imported file is cleaned, counted and never runs, and a file that is no list is refused`, async () => {
    const A = await open({ ...opts, page: 'ledger' });
    try {
      const p = A.page;
      const plain = { g: ['jnim'], m: 'gold', st: 'store', t: 'A plain imported statement.', org: 'Org', title: 'Title', url: 'https://good.example/doc', grade: 'B', y: 2027 };
      const markup = {
        g: ['jnim'], m: 'tax', st: 'raise', y: 2027, grade: 'C', url: 'javascript:window.__xss=1',
        t: 'Hostile <img src=x onerror="window.__xss=2"> <a href="javascript:window.__xss=3">link</a> <script>window.__xss=4</script> statement.',
        org: '<b onmouseover="window.__xss=5">Org</b>', title: '<a href="JaVaScRiPt:window.__xss=6">Title</a>'
      };
      await p.setInputFiles('#importFile', { name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([plain, markup, { junk: 1 }])) });
      await p.waitForFunction(() => /Imported/.test((document.querySelector('.toast') || {}).innerText || ''));
      assert.equal(await text(p, '.toast'), 'Imported 2. Skipped 1 that did not fit.');
      assert.match(await text(p, '#ledgerCount'), new RegExp(`^${RECORDS + 2} records`));
      assert.equal(await p.evaluate(() => typeof window.__xss), 'undefined');
      assert.equal(await p.evaluate(() => [...document.querySelectorAll('a[href]')].filter(a => /^\s*javascript:/i.test(a.getAttribute('href'))).length), 0);
      // the page's own flags are bold, so only the markup the file brought is looked for; counts, never handles, so a failure prints
      assert.equal(await p.$$eval('#ledgerBody img, #ledgerBody script, #ledgerBody [onerror], #ledgerBody [onmouseover]', n => n.length), 0);
      assert.equal(await p.evaluate(() => document.querySelector('#ledgerBody').innerText.includes('<img') || document.querySelector('#ledgerBody').innerText.includes('<b')), true, 'the markup shows as text');
      await p.setInputFiles('#importFile', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('this is not json {') });
      await p.waitForFunction(() => /no list/.test((document.querySelector('.toast') || {}).innerText || ''));
      assert.equal(await text(p, '.toast'), 'That file is no list of records.');
      assert.equal(await p.evaluate(() => typeof window.__xss), 'undefined');
      clean(A);
    } finally { await forget(A.page); await A.close(); }
  });

  /* ---------- a record kept in this browser shows on the other pages ---------- */
  test(`${mode.name}: a record added on the ledger shows in the overview's lede and in its square, then goes`, async () => {
    const A = await open({ ...opts, page: 'ledger' });
    try {
      const p = A.page, square = 'button.cell[data-mg="ttp"][data-mm="raise"]';
      const lede = async () => { await p.goto(A.url); await ready(p); return tidy(await text(p, '#lede')); };
      const squareCount = async () => { await p.goto(A.url + 'mechanisms/'); await ready(p); return p.evaluate(s => { const c = document.querySelector(s); return c ? +c.querySelector('.ct').textContent : 0; }, square); };
      const before = await squareCount();
      await p.goto(A.url + 'ledger/'); await ready(p);
      await p.click('#addBtn');
      await p.selectOption('#f-st', 'raise');
      await p.fill('#f-t', 'Hardening statement on a toll point.');
      await p.fill('#add-org', 'Test Org'); await p.fill('#add-title', 'A title'); await p.fill('#add-date', '2027-03');
      await p.fill('#add-url', 'https://good.example/doc'); await p.selectOption('#f-g', 'ttp'); await p.selectOption('#f-m', 'toll');
      await p.click('#addForm button[type=submit]');
      assert.equal(await text(p, '#addMsg'), 'Saved in this browser only.');
      assert.match(await lede(), /This browser holds 1 more\./);
      assert.equal(await squareCount(), before + 1);
      // taken out again, the lede and the square are as they were
      await forget(p);
      assert.doesNotMatch(await lede(), /This browser holds/);
      assert.equal(await squareCount(), before);
      clean(A);
    } finally { await forget(A.page); await A.close(); }
  });

  /* ---------- fonts ---------- */
  for (const id of PAGES) {
    test(`${mode.name}: ${id} loads its three fonts`, async () => {
      const A = await open({ ...opts, page: id });
      try {
        const got = await A.page.evaluate(async () => {
          await document.fonts.ready;
          const faces = [...document.fonts].map(f => f.family.replace(/["']/g, ''));
          return ['Bodoni Moda', 'Archivo', 'JetBrains Mono'].map(n => [n, faces.includes(n), document.fonts.check(`${n === 'Bodoni Moda' ? 600 : 400} 20px "${n}"`)]);
        });
        // a family the page never declares would pass check() with a fallback, so the face must be declared too
        assert.deepEqual(got, [['Bodoni Moda', true, true], ['Archivo', true, true], ['JetBrains Mono', true, true]]);
        clean(A);
      } finally { await A.close(); }
    });
  }
}

/* ---------- live mode: the overlay on Sources and Places ---------- */
// A box is measured once the overlay has stopped fading or sliding in: no finite animation or transition runs on the overlay
// or inside the three boxes (the ticker keeps its own turn, and an endless animation is not an arrival).
const still = p => p.waitForFunction(() => document.querySelector('#hud').getAnimations({ subtree: true }).every(a => {
  const t = a.effect && a.effect.target;
  return a.effect.getComputedTiming().iterations === Infinity || !t || (t !== document.querySelector('#hud') && !t.closest('#rail, #chips, #stageFile'));
}), null, { timeout: LONG, polling: 50 });
// #rail, #chips and the drawer are three boxes laid over the picture; where two of them show at once they must not cross.
const overlays = p => p.evaluate(() => {
  const out = {};
  for (const [k, sel] of [['rail', '#rail'], ['chips', '#chips'], ['drawer', '#stageFile']]) {
    const e = document.querySelector(sel); if (!e) { out[k] = null; continue; }
    const cs = getComputedStyle(e), r = e.getBoundingClientRect();
    out[k] = cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null;
  }
  return out;
});
const crossings = o => {
  const names = Object.keys(o).filter(k => o[k]), bad = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = o[names[i]], b = o[names[j]];
    const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    if (w > 1 && h > 1) bad.push(`${names[i]} and ${names[j]} cross by ${Math.round(w)} by ${Math.round(h)}: ${JSON.stringify(a)} ${JSON.stringify(b)}`);
  }
  return { names, bad };
};
for (const [id, shape] of [['sources', 'columns'], ['places', 'globe']]) {
  for (const [w, h, mobile] of [[1440, 900, false], [1024, 768, false], [844, 390, false], [390, 844, true]]) {
    test(`live: ${id} at ${w} by ${h}: the rail, the chips and the drawer do not overlap`, async () => {
      const A = await open({ gl: true, page: id, width: w, height: h, mobile });
      try {
        const p = A.page;
        await awake(p);
        await settled(p, shape);
        await frames(p, 2);
        await still(p);
        const before = crossings(await overlays(p));
        assert.ok(before.names.includes('rail') && before.names.includes('chips'), 'rail and chips show: ' + before.names);
        assert.deepEqual(before.bad, []);
        // with a group picked the drawer shows as well
        await p.click('#rail [data-rg="jnim"]');
        await p.waitForFunction(() => { const s = window.__stage.debug().sel; return s && s.type === 'group' && s.g === 'jnim'; }, null, { timeout: LONG, polling: 100 });
        await p.waitForFunction(() => getComputedStyle(document.querySelector('#stageFile')).display !== 'none', null, { timeout: LONG, polling: 100 });
        await frames(p, 2);
        await still(p);
        const shown = crossings(await overlays(p));
        assert.ok(shown.names.includes('drawer'), 'the drawer shows: ' + shown.names);
        assert.deepEqual(shown.bad, []);
        clean(A);
      } finally { await A.close(); }
    });
  }
}

/* ---------- accessibility, static, 1440 by 900 ---------- */
for (const id of PAGES) {
  test(`static: ${id} has no accessibility violation of serious or critical impact`, async () => {
    // a context that ignores the page's policy lets the test inject axe-core, which the policy would refuse
    const A = await openApart({ page: id, bypassCSP: true });
    try {
      const p = A.page;
      await ready(p);
      await p.addScriptTag({ path: AXE });
      const res = await p.evaluate(() => axe.run(document, { resultTypes: ['violations'] }));
      const bad = res.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
      assert.deepEqual(bad, []);
    } finally { await A.close(); }
  });
}

/* ---------- without JavaScript ---------- */
for (const id of PAGES) {
  test(`static: ${id} without JavaScript shows its h1, its headings, the noscript line and a bar that leads to the sections`, async () => {
    const A = await openApart({ page: id, javaScriptEnabled: false });
    try {
      const p = A.page;
      const h1 = await p.$$eval('h1', hs => hs.map(h => h.textContent.replace(/\s+/g, ' ').trim()));
      assert.equal(h1.length, 1);
      assert.ok(h1[0].length > 0);
      assert.equal(await p.isVisible('h1'), true);
      assert.ok(await p.$$eval('h2', hs => hs.length) >= 1, 'no h2');
      assert.equal(await p.evaluate(() => [...document.querySelectorAll('h1, h2')].every(h => h.textContent.trim() !== '')), true, 'an empty heading');
      assert.equal(await p.locator('noscript').first().innerText(), 'This tracker needs JavaScript to draw its tables and plates.');
      const links = await p.$$eval('.chapbar a', as => as.map(a => a.href));
      for (const s of SECTIONS) assert.ok(links.includes(A.url + SLUG[s]), `no link to ${s}`);
      for (const href of links.filter(h => h.startsWith(A.origin))) {
        const res = await A.ctx.request.get(href);
        assert.equal(res.status(), 200, href);
        assert.match(await res.text(), /<h1[ >]/, href);
      }
      assert.deepEqual(A.errors, []);
    } finally { await A.close(); }
  });
}
