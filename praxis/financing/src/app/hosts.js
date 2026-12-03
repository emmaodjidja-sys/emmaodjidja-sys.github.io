/* Hosts: every opener and the footer hold a plate.
   A host is an element with data-host. It names its plate in data-plate and its chapter in data-ch, and holds two things:
   one picture box, the element with data-pic, and the words, <div class="host-text">.
   The picture box is the box the plate covers. It holds <canvas class="still">, which fills it, and on the two instrument
   hosts <div class="host-stage">, which fills it too. Where the words lie on the plate the picture box is the whole host;
   where they stand above or below the picture it is the rest of the host. The stylesheet decides which.
   Each still is printed on a 2D canvas when its host comes within one viewport of the screen, kept at the size of its
   box, and let go when the host is more than three away. In the live scene the stills are printed all the same, and the
   stylesheet keeps each one unseen until the dots have printed its host (scene.js marks the host data-printed).
   A contents entry of the overview is a host too, marked data-thumb: a link that holds one picture box with its still,
   and its words beside it. A thumbnail is only ever a still. The seven come and go together, when #contents comes
   within one viewport of the screen, so none of their tone grids is fetched before that. A plate whose subject a wide
   strip would miss names another position for it (strip, in the manifest). They are left out of
   `hosts`, are never the host in view, and the live scene is never asked about them. */
import { drawPlate } from './plate2d.js';
import { FEATHER } from '../shared/plate-layout.js';

const PAD = 14;      // how far past the words no dot stands
const FAR = 1e4;     // a clear rect that runs out of the picture reaches this far past it
const STEPS = Array.from({ length: 21 }, (_, i) => i / 20);
const LEAD = 1.15, GONE = .05; // the host in view changes on a lead of 15 per cent, or when under 5 per cent of it shows
// A small picture has small dots, so it is drawn with up to three device pixels to the CSS pixel, a large one with 1.5.
// Either way a still holds about three million pixels at most.
const sharpness = (w, h) => Math.max(1.5, Math.min(3, Math.sqrt(3e6 / Math.max(1, w * h))));

// The box of the words themselves: the lines of type, measured on the text nodes. The block that holds them is wider.
function inkBox(el) {
  const range = document.createRange(), walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.nodeValue.trim()) continue;
    range.selectNodeContents(n);
    for (const q of range.getClientRects()) {
      if (!q.width || !q.height) continue;
      l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
    }
  }
  return r > l && b > t ? { left: l, top: t, right: r, bottom: b } : null;
}

// plates: what loadPlates returns. onActive(host): called when another host takes the lead in visible area: 15 per cent
// more of it shows than of the host in view, or less than 5 per cent of that host still shows. A small scroll back and
// forth between two hosts that show about as much never sends the live scene from one to the other and back.
// Returns { mode, hosts, redraw(), setLive(fn), clearOf(host) }. hosts holds the openers and the footer, no thumbnail.
export function initHosts({ plates, onActive } = {}) {
  const byEl = new Map();
  let live = null, active = null;

  const list = [...document.querySelectorAll('[data-host]')].map(el => {
    const id = el.dataset.plate, meta = Object.hasOwn(plates.manifest.plates, id) ? plates.manifest.plates[id] : null;
    const pic = el.querySelector(':scope > [data-pic]'), canvas = pic && pic.querySelector(':scope > canvas.still');
    if (!meta || !canvas) return null;
    const thumb = el.hasAttribute('data-thumb');
    const h = { el, id, meta, pic, canvas, thumb, text: thumb ? null : el.querySelector(':scope > .host-text'), near: false, drawn: false, area: 0, ratio: 0, raf: 0 };
    byEl.set(el, h); byEl.set(pic, h); if (h.text) byEl.set(h.text, h);
    // a thumbnail is laid out by the contents, and its picture is described on the page it leads to
    if (thumb) return h;
    // the plate's say on where the words go; the stylesheet lays them out from these
    const t = meta.text;
    el.dataset.side = t.side; el.dataset.v = t.v; el.dataset.small = t.small || 'below';
    el.style.setProperty('--keep', t.keep || 0); el.style.setProperty('--base', t.base || 0);
    canvas.setAttribute('aria-label', meta.alt);
    return h;
  }).filter(Boolean);
  const main = list.filter(h => !h.thumb), thumbs = list.filter(h => h.thumb);
  // what the two distance observers watch, and the hosts each stands for: a host itself, or #contents for its entries
  const contents = thumbs.length ? document.getElementById('contents') : null;
  const watched = new Map(main.map(h => [h.el, [h]]));
  if (contents) watched.set(contents, thumbs); else for (const h of thumbs) watched.set(h.el, [h]);

  // Where the dots give way to the words: { x, y, w, h } in the pixels of the picture box, or null.
  // The rect always runs out of the picture on the side the words are set against, so the quiet ground hangs from an
  // edge of the plate and never floats in it as a box.
  function clearOf(h) {
    // a thumbnail's words stand to its left, off the picture: its dots clear toward them from its left edge. A narrow
    // strip takes a shorter run, so the fade never covers more than a third of it.
    if (h.thumb) { const w = h.pic.clientWidth; return w ? { x: -FAR, y: -FAR, w: FAR + Math.min(FEATHER, w / 3) - FEATHER, h: 2 * FAR } : null; }
    const P = h.pic.getBoundingClientRect(), T = h.text && inkBox(h.text);
    if (!T || !P.width || !P.height) return null;
    const B = h.text.getBoundingClientRect(), { side, v } = h.meta.text;
    const top = T.top - P.top - PAD, bottom = T.bottom - P.top + PAD, wide = { x: -FAR, w: P.width + 2 * FAR };
    // the words stand above the picture: everything down to their last line, across the whole width
    if (B.bottom <= P.top + 1) return { ...wide, y: -FAR, h: FAR + Math.max(bottom, 0) };
    // below it, or at its foot with the picture running on under them: everything from their first line down
    if (v === 'foot' || B.top >= P.bottom - 1) return { ...wide, y: Math.min(top, P.height), h: FAR };
    // on it: their own box, run out to the outer side. Words set in the middle take that side from top to bottom, so
    // the ground has one edge. Set higher or lower, the box also runs out to any edge it comes near: a strip of picture
    // under two feathers wide would be left stranded between the words and the edge.
    const near = 2 * FEATHER, left = T.left - P.left - PAD, right = T.right - P.left + PAD, mid = v === 'middle';
    const x0 = side === 'left' || left < near ? -FAR : left, x1 = side !== 'left' || P.width - right < near ? P.width + FAR : right;
    const y0 = mid || top < near ? -FAR : top, y1 = mid || P.height - bottom < near ? P.height + FAR : bottom;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  // A thumbnail's strip is small. Printed from the whole grid its dots would be too fine to read as dots, so it prints
  // from a grid of half the columns and half the rows, each cell the mean of four, and its dots come out near the size
  // of an opener's. Returns what drawPlate takes: the tones and the plate's entry with that grid's size.
  function coarse(h, tone) {
    if (!h.coarse) {
      const w = h.meta.w >> 1, rows = h.meta.h >> 1, t = new Uint8Array(w * rows);
      for (let r = 0; r < rows; r++) for (let c = 0; c < w; c++) {
        const i = 2 * r * h.meta.w + 2 * c;
        t[r * w + c] = (tone[i] + tone[i + 1] + tone[i + h.meta.w] + tone[i + h.meta.w + 1] + 2) >> 2;
      }
      h.coarse = { tone: t, meta: { ...h.meta, w, h: rows, pos: h.meta.strip || h.meta.pos } };
    }
    return h.coarse;
  }
  function letGo(h) {
    if (!h.drawn) return;
    h.canvas.width = h.canvas.height = 0; h.drawn = false; delete h.canvas.dataset.drawn;
  }
  const shows = h => h.near && (h.thumb || !live || live(h.el));
  function print(h) {
    h.raf = 0;
    if (!shows(h)) return letGo(h);
    // a grid that does not load stays quiet: the host keeps its ground and its words, and the next call tries again
    plates.tone(h.id).then(tone => {
      if (!shows(h)) return;
      const p = h.thumb ? coarse(h, tone) : { tone, meta: h.meta };
      // an opener's or the footer's still stands in for the live plate, and is drawn as the live scene draws it
      drawPlate(h.canvas, p.tone, p.meta, h.meta.palette, { clear: clearOf(h), dprCap: sharpness(h.canvas.clientWidth, h.canvas.clientHeight), asLive: !h.thumb });
      h.drawn = true; h.canvas.dataset.drawn = h.id;
    }, () => {}).catch(e => console.error(e));
  }
  const schedule = h => { if (!h.raf) h.raf = requestAnimationFrame(() => print(h)); };
  // a still that is out of reach is let go when its box changes; it is printed again at the new size when it comes near
  const refresh = h => { if (h.near) schedule(h); else letGo(h); };
  const redraw = () => list.forEach(refresh);

  if ('IntersectionObserver' in window) {
    const near = new IntersectionObserver(es => { for (const e of es) for (const h of watched.get(e.target)) { h.near = e.isIntersecting; if (h.near && !h.drawn) schedule(h); } }, { rootMargin: '100% 0px' });
    const far = new IntersectionObserver(es => { for (const e of es) if (!e.isIntersecting) watched.get(e.target).forEach(letGo); }, { rootMargin: '300% 0px' });
    const area = new IntersectionObserver(es => {
      for (const e of es) { const h = byEl.get(e.target); h.area = e.isIntersecting ? e.intersectionRect.width * e.intersectionRect.height : 0; h.ratio = e.isIntersecting ? e.intersectionRatio : 0; }
      let best = null; for (const h of main) if (h.area > 0 && (!best || h.area > best.area)) best = h;
      if (!best || best === active) return;
      if (active && best.area <= active.area * LEAD && active.ratio >= GONE) return;
      active = best; if (onActive) onActive(best.el);
    }, { threshold: STEPS });
    for (const el of watched.keys()) { near.observe(el); far.observe(el); }
    for (const h of main) area.observe(h.el);
  } else { for (const h of list) { h.near = true; schedule(h); } }
  // the picture box and the block of words are watched: either one changing moves the clear rect
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(es => { for (const e of es) { const h = byEl.get(e.target); if (h) refresh(h); } });
    for (const h of list) { ro.observe(h.pic); if (h.text) ro.observe(h.text); }
  } else addEventListener('resize', redraw);
  // a face that arrives late changes the width of the lines and can leave their block the same size
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', redraw);

  return {
    get mode() { return live ? 'live' : 'static'; },
    hosts: main.map(h => h.el),
    redraw,
    // The live scene takes the hosts over. fn(host) says whether that host's still may show: false while the cloud
    // is drawing in the host or has not printed its plate yet. Call redraw() when the answer changes. setLive(null) goes back to stills.
    setLive(fn) { live = typeof fn === 'function' ? fn : null; redraw(); },
    // The clear rect a host's still is drawn with, for the live scene to draw the same plate in the same picture box.
    clearOf(el) { const h = byEl.get(el); return h ? clearOf(h) : null; }
  };
}
