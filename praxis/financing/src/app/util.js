/* Small helpers shared by every part of the page. Nothing here touches the document until it is called. */
// A tone of the chapter an element stands in ('paper', 'ink', 'ink-3', 'ink-4'), read from that chapter's palette rule.
export const tone = (el, name) => getComputedStyle(el).getPropertyValue('--' + name).trim();
// The one place that decides whether a scroll the page starts may animate: not when the reader has asked for no motion.
export const scrollMode = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
// Brings an element's top under the section bar: at once when an address asked for it, in the reader's motion when a control did.
// What the last address brought up is kept as steps, so that land() can bring it up again if the page moves under it.
let steps = [];
const step = (el, block) => el.scrollIntoView({ block, behavior: 'instant' });
export const jump = el => { if (el) { steps = [[el, 'start']]; step(el, 'start'); } };
// a smaller move made after a jump, as to one row of the ledger
export const thenTo = (el, block) => { if (el) { steps.push([el, block]); step(el, block); } };
export const land = () => { for (const [el, block] of steps) if (el.isConnected) step(el, block); return steps.length > 0; };
export const glide = el => { if (el) el.scrollIntoView({ block: 'start', behavior: scrollMode() }); };
// on a screen this narrow a file or a panel stands below its grid
export const narrow = () => innerWidth <= 1100;
// Brings a panel up when a pick below it leaves its top hidden or low on the screen.
export function bringUp(el) { if (!el) return; const r = el.getBoundingClientRect(); if (r.top < 52 || r.top > innerHeight * .7) el.scrollIntoView({ block: 'start', behavior: scrollMode() }); }
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const word = n => WORDS[n] || String(n);
export const monthsWord = k => ({ 1: 'one month', 3: 'three months', 6: 'six months', 12: 'twelve months' }[k] || k + ' months');
export const fmtDate = s => { if (!s) return ''; const p = String(s).split('-'); if (p.length === 1) return p[0]; const m = MON[+p[1] - 1] || ''; return p.length === 2 ? `${m} ${p[0]}` : `${+p[2]} ${m} ${p[0]}`; };
export const money = v => '$' + Math.round(v).toLocaleString('en-US');
export const pct = (v, d = 1) => (Math.abs(v) * 100).toFixed(d) + '%';
export const safeUrl = u => (typeof u === 'string' && /^https:\/\//.test(u)) ? u : '';

/* ---------- small helpers ---------- */
let toastT;
export function toast(msg) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = msg; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => { t.style.display = 'none'; }, 3200); }
// The control that opened each panel, which takes the focus again when the panel closes.
export const panelOpener = new WeakMap();
// When the clipboard refuses, the text is shown in a panel to copy by hand: the ledger's add panel, or one put after near.
export async function copyText(text, done, near) {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch (e) { const p = copyPanel(near); p.hidden = false; panelOpener.set(p, document.activeElement); p.innerHTML = `<h2>Copy this text</h2><textarea style="width:100%;min-height:220px;background:transparent;border:1px solid currentColor;padding:10px;color:inherit" readonly>${esc(text)}</textarea><div class="actions" style="margin-top:10px"><button class="btn" type="button" data-closepanel="add">Close</button></div>`; p.scrollIntoView({ block: 'center', behavior: scrollMode() }); const ta = $('textarea', p); ta.focus(); ta.select(); }
}
function copyPanel(near) {
  let p = $('#addPanel') || $('#copyPanel');
  if (!p) { p = document.createElement('div'); p.className = 'panel'; p.id = 'copyPanel'; (near || $('main')).insertAdjacentElement(near ? 'afterend' : 'afterbegin', p); }
  return p;
}
// Plays an element's entrance once, the first time a quarter of it comes into view: class in, then shown.
export function revealOnce(el, ms) {
  if (!el) return;
  if (!('IntersectionObserver' in window)) { el.classList.add('shown'); return; }
  const io = new IntersectionObserver(es => { if (!es[0].isIntersecting) return; io.disconnect(); el.classList.add('in'); setTimeout(() => { el.classList.remove('in'); el.classList.add('shown'); }, ms); }, { threshold: .25 });
  io.observe(el);
}
let tipEl;
export function tipAt(text, x, y) { if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tipbox'; document.body.appendChild(tipEl); } tipEl.textContent = text; tipEl.style.left = Math.max(140, Math.min(innerWidth - 140, x)) + 'px'; tipEl.style.top = y + 'px'; tipEl.style.display = 'block'; }
export function showTip(el) { if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tipbox'; document.body.appendChild(tipEl); } const r = el.getBoundingClientRect(); tipEl.textContent = el.dataset.tip; tipEl.style.left = Math.max(140, Math.min(innerWidth - 140, r.left + r.width / 2)) + 'px'; tipEl.style.top = (r.top - 8) + 'px'; tipEl.style.display = 'block'; }
export const hideTip = () => { if (tipEl) tipEl.style.display = 'none'; };

// Saves text as a file through a temporary link. Throws when the browser refuses, so the caller can offer the copy panel.
export function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' }));
  try {
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

// localStorage when the browser allows it, null when reaching it throws.
export function safeLocalStorage() {
  try { const s = window.localStorage; return s || null; } catch (e) { return null; }
}
