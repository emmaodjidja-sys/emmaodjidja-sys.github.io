/* ---------- the PRAXIS frame: the site nav's menu button, the section bar, and the chapter in view ---------- */
import { $, $$ } from './util.js';

// the site nav stands on the overview only
function initMenu() {
  const btn = $('.sitenav .menu'), menu = $('#sitemenu');
  if (!btn || !menu) return;
  const isOpen = () => btn.getAttribute('aria-expanded') === 'true';
  const setOpen = on => { btn.setAttribute('aria-expanded', String(on)); menu.classList.toggle('open', on); };
  btn.addEventListener('click', () => setOpen(!isOpen()));
  menu.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) { setOpen(false); btn.focus(); } });
  const wide = matchMedia('(min-width:768px)');
  if (wide.addEventListener) wide.addEventListener('change', e => { if (e.matches) setOpen(false); });
}

// The bar's current item is written into the page when it is built. On a narrow screen the list of sections scrolls
// sideways, and it starts with that item in view.
function showCurrent() {
  const list = $('.chapbar .chaps'), a = list && $('a[aria-current]', list);
  if (!a) return;
  const L = list.getBoundingClientRect(), r = a.getBoundingClientRect(), pad = 28;
  const dx = r.left < L.left + pad ? r.left - L.left - pad : r.right > L.right - pad ? r.right - L.right + pad : 0;
  if (dx) list.scrollTo({ left: list.scrollLeft + dx, behavior: 'instant' });
}

// The chapter whose block crosses a line a third of the way down the screen is the one in view: on the overview the
// cover, This edition and the footer, on a section page its chapter and the footer. The body takes its id, so the dot
// and the current item of the bar print in that chapter's paper ink.
function initChapters() {
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) document.body.dataset.ch = e.target.dataset.ch; }, { rootMargin: '-35% 0px -65% 0px' });
  for (const el of $$('#top, main > article, .foot')) io.observe(el);
}

export function initChrome() {
  initMenu(); initChapters();
  // measured again once the page's own faces have set the width of each item
  showCurrent(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(showCurrent);
}
