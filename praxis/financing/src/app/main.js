/* Terrorism Financing Tracker. Eight pages share this script; it starts what the page it runs on holds.
   Data lives in data.json, world.json and gold.json; plates in plates.json and plates/. All of them stand at the root. */
import { $, jump, land, showTip, hideTip, panelOpener } from './util.js';
import { createModel } from './model.js';
import { S, X, setModel, setLoaded } from './state.js';
import { parseHash } from './router.js';
import { routeFor } from './nav.js';
import { PAGE, asset, hrefFor } from './links.js';
import { drawScreens } from './screens.js';
import { initChrome } from './chrome.js';
import { initScene } from './scene.js';
import { initFilm } from './film.js';
import { loadPlates } from './plate2d.js';
import { initStore, ledgerPart } from './ledger.js';
import { renderFoot, limitsPart } from './limits.js';
import { overviewPart } from './reading.js';
import { matrixPart } from './matrix.js';
import { filePart, hudPart } from './files.js';
import { mapPart } from './map2d.js';
import { mechPart } from './mechanisms.js';
import { goldPart } from './gold.js';
import { movesPart } from './moves.js';
import { walletsPart } from './wallets.js';
import { neighboursPart } from './neighbours.js';

// What each page holds, and the files it fetches beside data.json and the plates.
// A part is { render(), bind?(), apply?(parsed, how), resize?() }, and touches only its own elements.
// The instrument pages fetch gold.json for the ticker of their overlay. The wallets part on Signals fetches its own
// files after the page has drawn, and only when the feed's manifest lists them.
const PAGE_PARTS = {
  overview: { files: ['gold.json'], parts: [overviewPart] },
  sources: { files: ['gold.json'], parts: [matrixPart, filePart, hudPart] },
  places: { files: ['world.json', 'gold.json'], parts: [mapPart, hudPart] },
  mechanisms: { parts: [mechPart] },
  signals: { files: ['gold.json'], parts: [goldPart, movesPart, walletsPart] },
  ledger: { parts: [ledgerPart] },
  limits: { parts: [limitsPart] },
  elsewhere: { parts: [neighboursPart] }
};
const { files = [], parts } = PAGE_PARTS[PAGE];

/* ---------- addresses ---------- */
// An address this page cannot show goes to the page that can, in place of this one so Back is not trapped.
function forward(r) {
  const route = routeFor(PAGE, r);
  if (!route.go) return false;
  location.replace(hrefFor(r, route.go));
  return true;
}
// popstate and hashchange can both fire for one step back; S.hash holds the address last applied or written
function applyHash(fromPop, first) {
  const h = location.hash;
  if (h === S.hash) return;
  S.hash = h;
  const r = parseHash(h, X);
  if (forward(r)) return;
  // a chapter, or a plain anchor such as #contents, is landed on again once the page has drawn what stands above it.
  // The element is found by its id, never by a selector built from the address.
  if (r.type === 'chapter' || (r.type === 'none' && first && /^#[A-Za-z][\w-]*$/.test(h))) { if (first) jump(document.getElementById(r.type === 'chapter' ? r.id : h.slice(1))); return; }
  for (const p of parts) if (p.apply) p.apply(r, { fromPop, first });
}

/* ---------- what every page does ---------- */
function bindCommon() {
  document.addEventListener('click', e => {
    hideTip();
    const t = e.target.closest('[data-closepanel]');
    if (!t) return;
    // the focus goes back to the control that opened the panel, or to Add a record on the ledger
    const p = t.closest('.panel'), back = panelOpener.get(p) || (p.id === 'addPanel' ? $('#addBtn') : null);
    p.hidden = true;
    if (back && back.isConnected && back !== document.body) back.focus();
  });
  document.addEventListener('mouseover', e => { const el = e.target.closest('[data-tip]'); if (el) showTip(el); else hideTip(); });
  document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el) showTip(el); else hideTip(); });
  document.addEventListener('scroll', hideTip, { passive: true });
  addEventListener('hashchange', () => applyHash(false));
  addEventListener('popstate', () => applyHash(true));
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { drawScreens(); for (const p of parts) if (p.resize) p.resize(); }, 120); });
}

// a page that cannot load its evidence says so in its first block of text
function failed() {
  const msg = 'The evidence base did not load. Reload the page.', lede = $('#lede');
  if (lede) { lede.textContent = msg; return; }
  const wrap = $('main .body .wrap');
  if (wrap) wrap.insertAdjacentHTML('afterbegin', `<p class="sub intro">${msg}</p>`);
}

/* ---------- start ---------- */
// How long the page keeps the place an address asked for while its type and pictures come in.
const HOLD = 4000;
function holdPlace() {
  const root = document.documentElement, evs = ['wheel', 'touchstart', 'keydown', 'pointerdown', 'mousedown'];
  const hash = location.hash, again = () => { if (location.hash !== hash) return stop(); land(); };
  let ro = null, timer = 0, on = true;
  function stop() {
    if (!on) return; on = false;
    clearTimeout(timer); if (ro) ro.disconnect(); root.style.overflowAnchor = '';
    for (const ev of evs) removeEventListener(ev, stop);
  }
  root.style.overflowAnchor = 'none';
  for (const ev of evs) addEventListener(ev, stop, { passive: true });
  if ('ResizeObserver' in window) { ro = new ResizeObserver(again); ro.observe(document.body); for (const c of document.querySelectorAll('main > *')) ro.observe(c); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (on) { S.hash = null; applyHash(false, true); } });
  timer = setTimeout(stop, HOLD);
}
async function start() {
  // the frame, the bands and the plates need no evidence: they come up first. The scene decides between the live
  // stage and the stills, and starts the hosts; an instrument waits for the parts to have drawn.
  let drawn, notDrawn;
  const rendered = new Promise((ok, no) => { drawn = ok; notDrawn = no; });
  rendered.catch(() => {});
  initChrome(); drawScreens(); initFilm();
  initScene({ plates: loadPlates(asset('./')), rendered });
  const need = name => fetch(asset(name)).then(r => { if (!r.ok) throw new Error(name); return r; });
  try {
    const [dText, ...more] = await Promise.all([need('data.json').then(r => r.text()), ...files.map(f => need(f).then(r => r.json()))]);
    const got = Object.fromEntries(files.map((f, i) => [f, more[i]]));
    setModel(createModel(JSON.parse(dText)));
    setLoaded({ world: got['world.json'] ? { q: 10, c: got['world.json'] } : null, gold: got['gold.json'] || null, editionText: dText });
  } catch (e) { failed(); console.error(e); notDrawn(e); document.documentElement.dataset.ready = '1'; return; }
  if (forward(parseHash(location.hash, X))) return;
  initStore();
  bindCommon();
  // a part that throws as it draws leaves a page that says so, as a failed fetch does
  try {
    for (const p of parts) if (p.bind) p.bind();
    for (const p of parts) p.render();
    renderFoot(); drawScreens();
  } catch (e) { failed(); console.error(e); notDrawn(e); document.documentElement.dataset.ready = '1'; return; }
  applyHash(false, true);
  // type and pictures that arrive later can move what an address pointed at, and the browser's own scroll anchoring can
  // then follow the wrong line; hold the place until they are in, or until the reader moves
  if (location.hash) holdPlace();
  drawn();
  document.documentElement.dataset.ready = '1';
}
start();
