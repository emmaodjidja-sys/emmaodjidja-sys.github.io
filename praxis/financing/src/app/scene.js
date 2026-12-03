/* The live scene. One WebGL stage, from stage.js, draws the page's plates as a cloud of dots. On the overview and on the
   five pages without an instrument it prints the plate of the host most in view, and travels to the next host as the
   reader scrolls; a host it leaves shows its still from then on. On Sources and Places it stays in the opener, and once
   its plate has printed it becomes the page's instrument, the columns or the globe, with the overlay of controls (the
   HUD) laid in the picture box.
   The page is static, with its stills, when the reader asks for less motion, when the browser gives no WebGL 2 context,
   when the address holds ?static, when stage.js, the plates or the land points do not arrive in time, or when a first
   plate's grid fails to load; it turns static for good when the stage loses its context or proves too slow. A first
   grid that is slow to arrive leaves the stills showing until it comes. document.documentElement.dataset.scene says
   which: live or static.
   Until the stage stands in a host the page looks as the static page does, every still and on Places the 2D map
   showing, so a slow network shows the static page first and the dots take over when they are ready. */
import { $, $$, esc, fmtDate, money, pct, monthsWord, tipAt, hideTip, jump } from './util.js';
import { S, D, SRC, CH, GOLD, setStage, live, cellInfo, cellName } from './state.js';
import { R_LABEL } from './strings.js';
import { PAGE, asset, pageHref } from './links.js';
import { initHosts } from './hosts.js';
import { select, openSel, onSelect, renderFile, renderDrawer } from './files.js';
import { goldCalc, goldLabel } from './gold.js';

const ROOT = document.documentElement, ARGS = new URLSearchParams(location.search);
const INSTRUMENT = { sources: 'columns', places: 'globe' };
const WAIT = 1400;   // ms the printed plate shows before it turns into the instrument, unless this page was seen this session
const TICK = 7000;   // ms each item of the ticker stays
const SEEN = 'tft-seen-' + PAGE;
// ms after the first paint by which the stage must have begun, or the page stays static. On localhost ?deadline=ms sets it.
const DEADLINE = location.hostname === 'localhost' && ARGS.has('deadline') ? +ARGS.get('deadline') : 15000;
const paletteOf = p => ({ paper: p.paper, ink3: p.ink3, ink4: p.ink4, rim: p.rim });

function canGoLive() {
  if (ARGS.has('static') || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    // the context of the check is let go at once: a browser keeps only a few
    const lose = gl && gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    return !!gl;
  } catch (e) { return false; }
}
function wasSeen() { try { return sessionStorage.getItem(SEEN) === '1'; } catch (e) { return false; } }
function markSeen() { try { sessionStorage.setItem(SEEN, '1'); } catch (e) { /* no storage here */ } }
const afterPaint = () => new Promise(done => requestAnimationFrame(() => setTimeout(done)));
const script = src => new Promise((done, fail) => { const s = document.createElement('script'); s.src = src; s.onload = done; s.onerror = fail; document.head.appendChild(s); });
const json = name => fetch(asset(name)).then(r => { if (!r.ok) throw new Error(name); return r.json(); });

// What the globe and the columns are built from, out of the evidence base and the land points.
function world(land) {
  const cells = {};
  for (const k of Object.keys(D.cells)) { const c = cellInfo(...k.split(':')); if (c) cells[k] = { w: c.w, mode: c.mode, reach: c.reach, out: c.out }; }
  const hubs = D.hubs.map(h => ({ ...h, w: Math.max(1, ...h.cells.map(k => (cellInfo(...k.split(':')) || {}).w || 1)) }));
  return { land, hubs, flows: D.flows, rows: D.groups, cols: D.methods, cells };
}

// plates: the promise loadPlates returns. rendered: settles once the page's parts have drawn from the evidence base.
export function initScene({ plates, rendered }) {
  const inst = INSTRUMENT[PAGE] || null, home = inst ? $('[data-host][data-instrument]') : null;
  const pass = { adaptive: location.hostname !== 'localhost' || ARGS.has('perf') };
  let st = null, canvas = null, P = null, hosts = null, cur = null, want = null, entered = false, timer = 0, ticker = 0, late = 0, sent = { type: 'none' };
  ROOT.dataset.scene = canGoLive() ? 'live' : 'static';

  // The hosts follow the screen in either mode. In the live scene the host in view is where the dots go; an instrument
  // page keeps them in its opener.
  const hostsReady = plates.then(p => initHosts({ plates: p, onActive: el => { want = el; if (!inst) show(el); } }));
  // a plates fetch that fails stays quiet: the openers keep their ground and their words
  hostsReady.catch(() => {});
  if (!live()) return;
  // The dots never leave the instrument's opener, so the other hosts of its page show their stills from the start. A
  // page seen before in this session (come back to, or opened again) shows all its stills at once, and the dots take
  // over the host they start in.
  const seen = wasSeen();
  for (const el of $$('[data-host]:not([data-thumb])')) if (seen || (home && el !== home)) el.dataset.printed = '';
  const painted = afterPaint();
  // a request that never ends leaves the static page; whatever arrives after that is let be (begin asks live() first)
  painted.then(() => { late = setTimeout(goStatic, DEADLINE); });
  const need = [painted.then(() => script(asset('stage.js'))), plates, hostsReady];
  if (inst) need.push(json('land.json'), rendered);
  Promise.all(need).then(([, p, h, land]) => begin(p, h, land), () => goStatic()).catch(e => { goStatic(); console.error(e); });

  function begin(p, h, land) {
    if (!live()) return;
    clearTimeout(late);
    P = p; hosts = h;
    canvas = document.createElement('canvas'); canvas.className = 'gl'; canvas.setAttribute('aria-hidden', 'true');
    const o = { canvas, grid: { w: P.manifest.w, h: P.manifest.h }, adaptive: pass.adaptive, onPhase, onLost: goStatic, onSlow: goStatic };
    if (inst) Object.assign(o, world(land), { labels: $('#stageLabels'), onPick: pick, onHover: hover });
    const s = window.TFTStage ? window.TFTStage.create(o) : null;
    if (!s) return goStatic();
    // the stage as the page uses it, which notes the selection it passes on so debug() can report it
    st = Object.assign(Object.create(s), { setSelection(sel) { sent = sel; s.setSelection(sel); }, debug: () => ({ ...s.debug(), sel: sent, passed: pass }) });
    setStage(st);
    if (location.hostname === 'localhost') window.__stage = st;
    if (inst) {
      renderHud(); st.setSelection(S.sel);
      // runs after the overlay's own hook, so the drawer it measures is the one the selection opened
      onSelect(() => { if (st && entered) st.setInsets(insets()); });
    }
    let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(refit, 150); });
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', refit);
    // a page that comes back from the back-forward cache draws again, or goes static if its context did not survive
    addEventListener('pageshow', e => { if (!e.persisted || !st) return; const gl = canvas.getContext('webgl2'); if (!gl || gl.isContextLost()) goStatic(); else st.kick(); });
    show(next());
  }
  const next = () => inst ? home : want || hosts.hosts[0];

  // Brings the dots to a host: its plate is added once its grid is in, the canvas goes into its picture box under its
  // words, and the host it leaves shows its still from then on. The first host gets the scatter and the printing.
  async function show(el) {
    if (!st || !el || el === cur) return;
    const id = el.dataset.plate, meta = P.manifest.plates[id];
    let tone;
    try { tone = await P.tone(id); } catch (e) {
      // A grid that does not load: the host shows its still when the grid comes in, and the dots stay where they are.
      // With no host printed yet, or on the instrument's host, the dots have nowhere to stand: the page is static.
      el.dataset.printed = '';
      if (!cur || el === home) goStatic();
      return;
    }
    if (!st || el !== next() || el === cur) return;
    st.addPlate(id, tone, meta);
    const pic = el.querySelector(':scope > [data-pic]'), op = { plate: id, palette: paletteOf(meta.palette), clear: hosts.clearOf(el) };
    if (cur) { cur.dataset.printed = ''; st.attach(pic, { ...op, target: 'plate' }); } else {
      // The dots take the page from here. A host the reader has reached keeps its still; one further down waits for
      // the dots to print it (data-dots lets the stylesheet hide it).
      for (const h of hosts.hosts) if (h !== el && h.getBoundingClientRect().top < innerHeight) h.dataset.printed = '';
      ROOT.dataset.dots = '';
      st.start(pic, op);
    }
    cur = el;
  }
  // the words move when the screen or the faces change, and the instrument's overlay with them
  function refit() {
    if (!st || !cur) return;
    if (entered) st.setInsets(insets()); else st.setClear(hosts.clearOf(cur));
  }

  /* ---------- the instrument ---------- */
  // A page without an instrument is seen once its first plate has printed; an instrument page once its instrument stands.
  function onPhase(name) {
    if (!name.startsWith('plate:')) return;
    if (!inst) return markSeen();
    if (!entered && !timer) timer = setTimeout(enter, seen ? 0 : WAIT);
  }
  // The globe takes the place of the 2D map on Places: not while the reader has the map in the upper half of the
  // screen, so it never goes from under them; the instrument tries again in half a second.
  function enter() {
    if (!st) return;
    const map = $('#map');
    if (map && map.getBoundingClientRect().top < innerHeight / 2) { timer = setTimeout(enter, 500); return; }
    entered = true;
    home.querySelector('.host-stage').append($('#stageLabels'), $('#hud'));
    st.setMode(inst);
    markSeen();
    home.classList.add('live');
    st.setInsets(insets());
  }
  // The room the overlay leaves the instrument: beside the rail and the drawer on a wide screen, under the rail and
  // the chips and above an open drawer on a narrow one.
  function insets() {
    const R = home.querySelector('.host-stage').getBoundingClientRect(), dr = $('#stageFile'), on = getComputedStyle(dr).display !== 'none';
    const rail = $('#rail').getBoundingClientRect(), d = dr.getBoundingClientRect(), ch = $('#chips').getBoundingClientRect();
    return innerWidth > 1100 ? { l: rail.right - R.left + 10, r: on ? R.right - d.left + 10 : 18, t: 54, b: R.bottom - ch.top + 8 } : { l: 0, r: 0, t: ch.bottom - R.top + 4, b: on ? R.bottom - d.top + 8 : 14 };
  }
  function pick(p) {
    if (p.type === 'hub') return select({ type: 'hub', h: p.id });
    if (p.type === 'cell') return select(openSel(p.id));
    if (p.type === 'empty' && S.sel.type !== 'none' && innerWidth > 1100) select({ type: 'none' });
  }
  function hover(p) {
    if (!p || p.type !== 'cell') return hideTip();
    const [g, m] = p.id.split(':'), c = cellInfo(g, m), r = canvas.getBoundingClientRect();
    tipAt(`${cellName(g, m)}. ${c ? c.wLabel + '. ' + R_LABEL[c.reach] + '.' : ''}`, r.left + p.x, r.top + p.y - 10);
  }
  // The rail of groups, the chips of methods and the ticker. The ticker shows the gold window, then the latest
  // movements: one that names a file opens it here, one that names none leads to the page that lists them all.
  function renderHud() {
    const s = S.sel, hasG = s.type === 'group' || s.type === 'cell', hasM = s.type === 'method' || s.type === 'cell';
    let h = '', last = '';
    for (const g of D.groups) {
      if (g.reg !== last) { h += `<h3>${g.reg === 'africa' ? 'Africa' : 'Asia'}</h3>`; last = g.reg; }
      h += `<button type="button" data-rg="${esc(g.id)}" aria-current="${hasG && s.g === g.id}">${esc(g.n)}</button>`;
    }
    $('#rail').innerHTML = h;
    const chip = m => `<button type="button" class="chip" data-cm="${esc(m.id)}" aria-pressed="${hasM && s.m === m.id}" title="${esc(m.n)}">${esc(m.short)}</button>`;
    $('#chips').innerHTML = `<div class="row"><span class="lab">Raises money by</span>${SRC.map(chip).join('')}</div><div class="row"><span class="lab">Moves it by</span>${CH.map(chip).join('')}</div>`;
    const items = D.movements.slice(0, 8).map(m => ({ d: fmtDate(m.d), t: m.t, open: m.cells[0] }));
    if (GOLD) { const g = goldCalc(), v = GOLD.monthly; items.unshift({ d: 'Gold, ' + goldLabel(v.length - 1), t: `${money(v[v.length - 1])} an ounce, ${g.now >= 0 ? 'up' : 'down'} ${pct(g.now)} in ${monthsWord(g.k)}. The price window is ${g.open ? 'open' : 'closed'}.` }); }
    const el = $('#ticker'); let i = 0;
    const turn = () => {
      if (document.hidden) return;
      const it = items[i++ % items.length], words = `<span class="d num">${esc(it.d)}</span><span class="t">${esc(it.t)}</span>`;
      el.innerHTML = it.open ? `<button type="button" data-open="${esc(it.open)}">${words}</button>` : `<a href="${esc(pageHref('signals'))}">${words}</a>`;
      el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
    };
    if (items.length) { turn(); ticker = setInterval(turn, TICK); }
  }

  /* ---------- falling back ---------- */
  // The stage is gone for good: its canvas leaves the page, the overlay goes back to its store, every still shows and,
  // on Places, the 2D map. A stage that proved too slow still holds its context, which is let go here.
  function goStatic() {
    if (!live()) return;
    ROOT.dataset.scene = 'static';
    clearTimeout(timer); clearTimeout(late); clearInterval(ticker); hideTip();
    if (canvas) {
      const gl = canvas.getContext('webgl2'), lose = gl && !gl.isContextLost() && gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      canvas.remove();
    }
    st = null; setStage(null);
    const store = $('#hudStore'); if (store) store.append($('#stageLabels'), $('#hud'));
    // an address on Places named a selection the globe never showed: the page lands on the map, as a static page does
    if (inst === 'globe' && !entered && S.sel.type !== 'none' && !scrollY) jump($('#map'));
    if (home) home.classList.remove('live');
    // a file's link to Places names the map now
    if (S.sel.type === 'cell') { renderFile(true); renderDrawer(true); }
  }
}
