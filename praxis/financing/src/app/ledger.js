/* ---------- the ledger: its records, the register of sources, records added in this browser, downloads ---------- */
import { $, esc, fmtDate, safeUrl, toast, copyText, download, safeLocalStorage, jump, thenTo, glide, panelOpener } from './util.js';
import { MECH_LABEL, STEP_LABEL, GRADE_LABEL, FLAG, NEXT } from './strings.js';
import { S, X, D, G, EDITION_TEXT, srcOf, outcomeOf, allRecs, methodName } from './state.js';
import { createStore, cleanRec } from './store.js';
import { isMech, OTHER_METHODS, KINDS, citesOf } from './model.js';
import { toCSV } from './csv.js';
import { formatHash } from './router.js';
import { hrefFor } from './links.js';

const yoursTag = r => r.yours ? `<span class="teamtag">yours</span>` : '';
const MECH_OPTS = ['raise', 'use', 'move', 'store', 'manage', 'obscure', 'response'];
let store = null;

// a row leads to its file on Sources: the group's file for its method, or the group when the record names no method
const rowHref = r => hrefFor(X.hasMethod(r.m) ? { type: 'cell', g: r.g[0], m: r.m } : { type: 'group', g: r.g[0] });
// The table holds one run of rows, from win.from up to win.to: drawing every record at once keeps a slow phone busy for
// a quarter of a minute. A record an address names opens the run that holds it.
const PAGE = 100;
let win = { sig: null, from: 0, to: PAGE };
// the rows the filters leave, with the ones added in this browser ahead of the edition's
function shownRows() { const rows = X.ledgerRows(S.lf); return rows.filter(r => r.yours).concat(rows.filter(r => !r.yours)); }
const nextHTML = r => { const l = outcomeOf(r); return l.length ? `<small class="nextsrc">${NEXT}: ${l.map(s => `<a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.org)}</a>, ${esc(fmtDate(s.date))}`).join('; ')}</small>` : ''; };
const rowHTML = r => {
  const s = srcOf(r), u = safeUrl(s.url), g = s.grade || 'C', go = esc(rowHref(r));
  const mech = esc(isMech(r.st) ? MECH_LABEL[r.st] : '') + (isMech(r.also) ? `<small style="display:block">also ${esc(MECH_LABEL[r.also].toLowerCase())}</small>` : '');
  return `<tr data-row="${esc(r.id)}"${S.markRow === r.id ? ' aria-current="true"' : ''}><td class="id">${esc(r.id)}${yoursTag(r)}${r.case === true ? '<small class="casetag">Single case</small>' : ''}</td><td><a class="go" href="${go}">${esc(r.g.map(x => X.hasGroup(x) ? G[x].n : x).join(', '))}</a></td><td><a class="go" href="${go}" tabindex="-1">${esc(methodName(r.m))}</a></td><td>${mech}</td>` +
    `<td class="st">${r.fig ? `<span class="fig">${esc(r.fig)}</span>` : ''}${esc(r.t)}${FLAG[r.flag] ? ` <b>${FLAG[r.flag]}</b>` : ''}${r.yours ? (S.askDel === r.id ? ` <span class="msg">Remove this record?</span> <button type="button" class="linkish" data-delyes="${esc(r.id)}">Yes, remove</button> <button type="button" class="linkish" data-delno="1">Keep</button>` : ` <button type="button" class="linkish" data-del="${esc(r.id)}">Remove</button>`) : ''}</td>` +
    `<td>${esc(r.per || String(r.y || ''))}</td><td class="so">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(s.org)}</a>` : esc(s.org)}${s.title ? ', ' + esc(s.title) : ''}${s.date ? ', ' + esc(fmtDate(s.date)) : ''}${nextHTML(r)}</td><td><span class="gr ${esc(g)}" title="${esc(GRADE_LABEL[g] || '')}">${esc(g)}</span></td></tr>`;
};
const num = n => n.toLocaleString('en-US');
function moreButtons(n) {
  const { from, to } = win, before = $('#ledgerBefore'), after = $('#ledgerAfter'), left = n - to;
  before.hidden = from <= 0; after.hidden = from <= 0 && left <= 0;
  before.innerHTML = from > 0 ? `<button type="button" class="btn" data-more="before">Show ${Math.min(PAGE, from)} before</button>` : '';
  after.innerHTML = after.hidden ? '' : (left > 0 ? `<button type="button" class="btn" data-more="after">Show ${Math.min(PAGE, left)} more</button> ` : '') +
    `<button type="button" class="btn" data-more="all">Show all ${num(n)}</button> <span class="num">Rows ${num(from + 1)} to ${num(Math.min(to, n))} of ${num(n)} are shown.</span>`;
}
export function renderLedger() {
  const rows = shownRows(), total = allRecs().length, nY = X.yours().length, sig = JSON.stringify(S.lf);
  if (sig !== win.sig) win = { sig, from: 0, to: PAGE };
  const at = S.markRow ? rows.findIndex(r => r.id === S.markRow) : -1;
  if (at >= 0 && (at < win.from || at >= win.to)) { win.from = at - at % PAGE; win.to = win.from + PAGE; }
  if (win.from >= rows.length) { win.from = 0; win.to = PAGE; }
  $('#ledgerCount').textContent = `${rows.length === total ? total : rows.length + ' of ' + total} records. ${D.records.length} belong to this edition` + (nY ? `, ${nY} ${nY === 1 ? 'was' : 'were'} added since.` : '.') + ' Pick a row to open its file.';
  $('#ledgerBody').innerHTML = rows.slice(win.from, win.to).map(rowHTML).join('') || `<tr><td colspan="8">No record matches. Clear the search or change a filter.</td></tr>`;
  moreButtons(rows.length);
  markRegister();
}
// more rows join the ones on the page, which stay where they are; the focus goes to the first row that came in
function moreRows(way) {
  const rows = shownRows(), body = $('#ledgerBody'), from0 = win.from, to0 = win.to;
  if (way !== 'after') win.from = way === 'all' ? 0 : Math.max(0, from0 - PAGE);
  if (way !== 'before') win.to = way === 'all' ? Math.max(to0, rows.length) : to0 + PAGE;
  body.insertAdjacentHTML('afterbegin', rows.slice(win.from, from0).map(rowHTML).join(''));
  body.insertAdjacentHTML('beforeend', rows.slice(to0, win.to).map(rowHTML).join(''));
  moreButtons(rows.length);
  const first = rows[way === 'before' || to0 >= rows.length ? win.from : to0], a = first && $(`#ledgerBody tr[data-row="${CSS.escape(first.id)}"] a.go`);
  if (a) a.focus({ preventScroll: true });
}
// the filters above the table, set from the state
const FIELDS = { q: '#lq', g: '#lg', m: '#lm', gr: '#lgr', mech: '#lmech', kind: '#lkind', src: '#lsrc' };
export function syncFilters() { for (const k of Object.keys(FIELDS)) $(FIELDS[k]).value = S.lf[k] || ''; }
// replaces every filter with f, so the rows shown are exactly the ones asked for
export function showLedger(f = {}) {
  S.lf = { q: '', g: '', m: '', gr: '', mech: '', kind: '', src: '', ...f }; S.markRow = null; S.markSrc = null; win.sig = null;
  syncFilters(); renderLedger();
}

/* ---------- the register of sources ---------- */
// The register opens with its first run too, and whole once asked, or once a source further down is named.
let regAll = false, reg = [], gone = new Set(); // gone: the sources of withdrawn records
const regHTML = s => {
  const u = safeUrl(s.url), g = s.grade || 'C';
  return `<tr data-src="${esc(s.id)}"${s.records ? ' tabindex="0"' : ''}><td><span class="gr ${esc(g)}" title="${esc(GRADE_LABEL[g] || '')}">${esc(g)}</span></td>` +
    `<td class="pub">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(s.org)}</a>` : esc(s.org)}</td><td>${esc(s.title)}</td><td>${esc(fmtDate(s.date))}</td>` +
    (s.records ? `<td class="rc" data-n="${s.records}">${s.records}</td>` : `<td class="rc"><small>${s.movements ? 'Movements only' : gone.has(s.id) ? 'Withdrawn' : 'None'}</small></td>`) + `</tr>`;
};
function drawRegister() {
  const part = regAll || reg.length <= PAGE ? reg : reg.slice(0, PAGE), more = $('#srcAfter');
  $('#srcBody').innerHTML = part.map(regHTML).join('');
  more.hidden = part.length === reg.length;
  more.innerHTML = more.hidden ? '' : `<button type="button" class="btn" data-more="sources">Show all ${num(reg.length)} sources</button> <span class="num">The first ${PAGE} are shown.</span>`;
}
export function renderRegister() {
  reg = X.sourcesRegister();
  gone = new Set((D.withdrawn || []).flatMap(citesOf));
  const idle = reg.filter(s => !s.records && !s.movements), w = idle.filter(s => gone.has(s.id)).length, rest = idle.length - w;
  const a = reg.filter(s => s.records > 0).length, b = reg.length - a - idle.length;
  $('#srcCount').textContent = `${reg.length} sources: ${a} behind records, ${b} behind dated movements only${w ? `, ${w} behind withdrawn records only` : ''}${rest ? `, ${rest} behind neither` : ''}.`;
  drawRegister();
  markRegister();
}
// the row of the source the ledger is filtered to, or of a source an address named
export function markRegister() {
  const id = S.lf.src || S.markSrc;
  if (id && !regAll && reg.findIndex(s => s.id === id) >= PAGE) { regAll = true; drawRegister(); }
  for (const tr of document.querySelectorAll('#srcBody tr')) { if (tr.dataset.src === id) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current'); }
}
export function fillSelects() {
  const short = t => t.length > 44 ? t.slice(0, 42).trimEnd() + '…' : t;
  $('#lg').innerHTML = `<option value="">All groups</option>` + D.groups.map(g => `<option value="${g.id}">${esc(g.n)}</option>`).join('');
  $('#lm').innerHTML = `<option value="">All methods</option>` + D.methods.map(m => `<option value="${m.id}">${esc(m.n)}</option>`).join('') + OTHER_METHODS.map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('');
  $('#lmech').innerHTML = `<option value="">All mechanisms</option>` + MECH_OPTS.map(k => `<option value="${k}">${esc(MECH_LABEL[k])}</option>`).join('');
  $('#lkind').innerHTML = `<option value="">Cases and patterns</option>` + KINDS.map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('');
  $('#lsrc').innerHTML = `<option value="">All sources</option>` + X.sourcesRegister().filter(s => s.records > 0).map(s => `<option value="${esc(s.id)}">${esc(short(s.org + ', ' + s.title))}</option>`).join('');
}
export function addFormHTML(pre = {}) {
  const opt = (v, t, sel) => `<option value="${esc(v)}"${sel === v ? ' selected' : ''}>${esc(t)}</option>`, st = pre.st || 'raise';
  return `<h2>Add a record</h2><form class="form" id="addForm" novalidate>` +
    `<label>Group<select id="f-g">${D.groups.map(g => opt(g.id, g.n, pre.g || S.sel.g)).join('')}</select></label>` +
    `<label>Method<select id="f-m">${D.methods.map(m => opt(m.id, m.n, pre.m || S.sel.m)).join('')}${OTHER_METHODS.map(([id, n]) => opt(id, n, pre.m)).join('')}</select></label>` +
    `<label>Mechanism<select id="f-st">${MECH_OPTS.map(x => opt(x, MECH_LABEL[x], st)).join('')}</select></label>` +
    `<label id="f-step-l"${st === 'raise' ? '' : ' style="display:none"'}>Step<select id="f-step">${['take', 'convert'].map(x => opt(x, STEP_LABEL[x], pre.step || 'take')).join('')}</select></label>` +
    `<label>Kind<select id="f-kind">${opt('pattern', 'A pattern or a total', pre.kind || 'pattern')}${opt('case', 'One case or incident', pre.kind)}</select></label>` +
    `<label class="wide">Statement, in your own words<textarea id="f-t" maxlength="600">${esc(pre.t || '')}</textarea></label>` +
    `<label>Figure, if any<input id="f-fig" value="${esc(pre.fig || '')}" maxlength="30"></label><label>Period covered<input id="f-per" value="${esc(pre.per || '')}" placeholder="Jan to Jun 2027"></label><label>Last year covered<input id="f-y" inputmode="numeric" value="${esc(pre.y || new Date().getFullYear())}"></label>` +
    `<label>Source organisation<input id="add-org" value="${esc(pre.org || '')}"></label><label>Title<input id="add-title" value="${esc(pre.title || '')}"></label><label>Published<input id="add-date" value="${esc(pre.date || '')}" placeholder="2027-02 or 2027-02-14"></label>` +
    `<label class="wide" style="grid-column:span 2">Link, https only<input id="add-url" value="${esc(pre.url || '')}" placeholder="https://"></label><label>Grade<select id="add-grade">${opt('A', 'A, official', pre.grade)}${opt('B', 'B, research', pre.grade || 'B')}${opt('C', 'C, press or single account', pre.grade)}</select></label>` +
    `<div class="row"><button class="btn fill" type="submit">Save record</button><button class="btn" type="button" data-closepanel="add">Close</button><span class="msg" id="addMsg" role="status"></span></div></form>`;
}
export const showStep = () => { const l = $('#f-step-l'), s = $('#f-st'); if (l && s) l.style.display = s.value === 'raise' ? '' : 'none'; };
export const readSource = () => ({ org: $('#add-org').value.trim(), title: $('#add-title').value.trim(), date: $('#add-date').value.trim(), url: $('#add-url').value.trim(), grade: $('#add-grade').value });
export function checkSource(s) {
  if (!s.org || !s.title) return 'Name the source organisation and its title.';
  if (s.url && !safeUrl(s.url)) return 'The link must start with https://';
  if (s.date && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(s.date)) return 'Write the date as 2027, 2027-02 or 2027-02-14.';
  return '';
}

/* ---------- your records: this browser's storage, or this page alone when the browser blocks storage ---------- */
export function initStore() {
  store = createStore(safeLocalStorage(), X);
  X.setYours(store.list());
  storeTools();
}
function storeTools() { const b = $('#exportBtn'); if (b) b.hidden = !store.list().length; }
export function refreshYours() {
  X.setYours(store.list()); storeTools(); renderLedger();
}
export function saveYours(body) {
  const r = store.add(body); refreshYours();
  return r.where === 'browser' ? 'Saved in this browser only.' : MEMORY_NOTE;
}
const MEMORY_NOTE = 'Kept until you close this page. This browser blocks storage.';
export function removeYours(id) { store.remove(id); refreshYours(); }
export async function importYours(file) {
  let text = '';
  try { text = await file.text(); } catch (e) { text = ''; }
  const r = store.importJSON(text);
  if (r.reason === 'not-json' || r.reason === 'not-a-list') return toast('That file is no list of records.');
  refreshYours();
  toast(`Imported ${r.added}.` + (r.rejected ? ` Skipped ${r.rejected} that did not fit.` : '') + (r.reason === 'capped' ? ' Only the first 500 were taken.' : '') + (r.where === 'memory' ? ' ' + MEMORY_NOTE : ''));
}
function save(name, text, type, copied) {
  try { download(name, text, type); } catch (e) { copyText(text, copied); }
}
export const downloadCSV = () => save(`terrorism-financing-ledger-${D.edition}.csv`, toCSV(X.ledgerRows(S.lf), X), 'text/csv;charset=utf-8', 'CSV copied. Paste it into a sheet.');
export const downloadEdition = () => save(`terrorism-financing-edition-${D.edition}.json`, EDITION_TEXT, 'application/json', 'Edition copied.');
export const exportYours = () => save('terrorism-financing-your-records.json', store.exportJSON(), 'application/json', 'Your records copied.');

/* ---------- the ledger's part of the page ---------- */
// The filters are written into the address in place of the one before, so Back and a shared link find them again.
function writeFilter() {
  const f = {}; for (const k of Object.keys(FIELDS)) if (S.lf[k]) f[k] = S.lf[k];
  try { history.replaceState(null, '', formatHash({ type: 'filter', f }) || location.pathname + location.search); S.hash = location.hash; } catch (e) { /* history refused */ }
}
// a row follows its link to the file on Sources
const follow = tr => { const a = tr.querySelector('a.go'); if (a) location.assign(a.href); };
function addRecord() {
  const src = readSource(), msg = $('#addMsg'), t = $('#f-t').value.trim(), err = !t ? 'Write the statement.' : checkSource(src);
  if (err) { msg.textContent = err; return; }
  const body = cleanRec({ g: [$('#f-g').value], m: $('#f-m').value, st: $('#f-st').value, step: $('#f-step').value, case: $('#f-kind').value === 'case', t, fig: $('#f-fig').value, per: $('#f-per').value, y: +$('#f-y').value || new Date().getFullYear(), ...src }, X);
  if (!body) { msg.textContent = 'Pick a group and a method, and write the statement.'; return; }
  msg.textContent = saveYours(body); $('#f-t').value = ''; $('#f-fig').value = '';
}

export const ledgerPart = {
  render() { fillSelects(); renderLedger(); renderRegister(); storeTools(); },
  bind() {
    // a filter change ends the mark a record or source address put on a row
    for (const [k, sel] of Object.entries(FIELDS)) $(sel).addEventListener(k === 'q' ? 'input' : 'change', e => { S.lf[k] = e.target.value; S.markRow = null; S.markSrc = null; renderLedger(); writeFilter(); });
    $('#importFile').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) importYours(f); });
    document.addEventListener('click', e => {
      // links, the row's own and a source's, lead on by themselves
      if (e.target.closest('a')) return;
      const t = e.target.closest('#records button, #srcAfter button, #ledgerBody tr[data-row], #srcBody tr[data-src]'); if (!t) return;
      const d = t.dataset;
      if (t.id === 'addBtn') { const p = $('#addPanel'); p.hidden = false; p.innerHTML = addFormHTML({}); panelOpener.set(p, t); return $('#f-t').focus(); }
      if (d.more === 'sources') { regAll = true; drawRegister(); markRegister(); const next = document.querySelectorAll('#srcBody tr')[PAGE]; if (next) (next.matches('[tabindex]') ? next : next.querySelector('a') || next).focus({ preventScroll: true }); return; }
      if (d.more) return moreRows(d.more);
      if (t.id === 'csvBtn') return downloadCSV();
      if (t.id === 'edBtn') return downloadEdition();
      if (t.id === 'exportBtn') return exportYours();
      if (t.id === 'importBtn') { const f = $('#importFile'); f.value = ''; return f.click(); }
      // the redraw replaces the button pressed, so the focus goes to the one that takes its place
      const refocus = sel => { const b = $(sel); if (b) b.focus(); };
      if (d.del) { S.askDel = d.del; renderLedger(); return refocus(`#ledgerBody [data-delyes="${CSS.escape(d.del)}"]`); }
      if (d.delno) { const id = S.askDel; S.askDel = null; renderLedger(); return id && refocus(`#ledgerBody [data-del="${CSS.escape(id)}"]`); }
      // the row is gone, so the focus goes to the next record of yours, or to Add a record when none is left (without a scroll to it)
      if (d.delyes) { S.askDel = null; t.disabled = true; removeYours(d.delyes); const next = $('#ledgerBody [data-del]'); if (next) next.focus(); else { const a = $('#addBtn'); if (a) a.focus({ preventScroll: true }); } return toast('Record removed.'); }
      // a click that ends a drag over the text, selecting it to copy, stays on the page; a key press (detail 0) is never a drag
      if (e.detail && String(getSelection())) return;
      if (t.matches('tr[data-row]')) return follow(t);
      // a register row with records filters the ledger to its source; picked again, it lets the filter go
      if (t.matches('tr[data-src]')) {
        if (!D.records.some(x => citesOf(x).includes(d.src))) return;
        if (S.lf.src === d.src) showLedger(); else { showLedger({ src: d.src }); glide($('#records')); }
        writeFilter();
      }
    });
    // a register row is a control of this page; a ledger row is reached by its group link, and a click anywhere on it follows that link
    document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('#srcBody tr[data-src]')) { e.preventDefault(); e.target.click(); } });
    document.addEventListener('submit', e => { if (e.target.id !== 'addForm') return; e.preventDefault(); addRecord(); });
    document.addEventListener('change', e => { if (e.target.id === 'f-st') showStep(); });
  },
  // a record is marked and brought into view, a source filters the ledger or marks its register row, a filter sets the seven controls
  apply(r, how) {
    if (r.type === 'none') { if (how.fromPop && !location.hash) showLedger(); return; }
    if (r.type === 'filter') { showLedger(r.f); return jump($('#records')); }
    if (r.type === 'record') {
      if (!X.ledgerRows(S.lf).some(x => x.id === r.id)) showLedger();
      S.markRow = r.id; renderLedger(); jump($('#records'));
      const row = $(`#ledgerBody tr[data-row="${CSS.escape(r.id)}"]`); thenTo(row, 'nearest');
      return;
    }
    if (r.type === 'source') {
      if (D.records.some(x => citesOf(x).includes(r.s))) { showLedger({ src: r.s }); return jump($('#records')); }
      showLedger(); S.markSrc = r.s; markRegister();
      const row = $(`#srcBody tr[data-src="${CSS.escape(r.s)}"]`); thenTo(row, 'center');
    }
  }
};
