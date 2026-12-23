/* Records added in this browser: saved in localStorage when the browser allows it, kept for this page otherwise. No document access. */
import { safeUrl } from './util.js';
import { isMech, isStep, isOtherMethod } from './model.js';

export const KEY = 'praxis-tft-records-v1';
const CAP = 500;
const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

export function cleanRec(d, model) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const g = [...new Set([].concat(d.g))].filter(x => model.hasGroup(x)), m = d.m, t = String(d.t || '').trim().slice(0, 600), y = Math.round(+d.y);
  if (!g.length || !t || !(model.hasMethod(m) || isOtherMethod(m))) return null;
  const st = isMech(d.st) ? d.st : 'raise';
  const out = { g, m, st, t, fig: String(d.fig || '').trim().slice(0, 30), per: String(d.per || '').trim().slice(0, 40), y: y > 1900 && y < 2100 ? y : 0,
    org: String(d.org || '').trim().slice(0, 80), title: String(d.title || '').trim().slice(0, 160), date: typeof d.date === 'string' && DATE_RE.test(d.date) ? d.date : '', url: safeUrl(String(d.url || '').trim()), grade: ['A', 'B', 'C'].includes(d.grade) ? d.grade : 'C' };
  if (d.case === true) out.case = true;
  if (st === 'raise') out.step = isStep(d.step) ? d.step : 'take';
  return out;
}

const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rid = () => { let s = ''; for (let i = 0; i < 4; i++) s += ID_CHARS[Math.floor(Math.random() * ID_CHARS.length)]; return s; };
const idOf = lid => 'Y-' + (String(lid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || '0000');

export function createStore(storage, model) {
  let extra = []; // kept until the page closes, when storage refuses

  // null when storage cannot be reached; a list (possibly empty) otherwise. Unreadable content counts as empty.
  const read = () => {
    if (!storage) return null;
    let raw;
    try { raw = storage.getItem(KEY); } catch (e) { return null; }
    try { const a = JSON.parse(raw || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  };
  const write = a => { try { storage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } };
  const norm = d => {
    const c = cleanRec(d, model); if (!c || !d._id) return null;
    const r = { id: idOf(d._id), yours: true, g: c.g, m: c.m, st: c.st, t: c.t, fig: c.fig, per: c.per, y: c.y, src: { org: c.org || 'Unnamed source', title: c.title, date: c.date, url: c.url, grade: c.grade } };
    if (c.case) r.case = true;
    if (c.step) r.step = c.step;
    return r;
  };
  const bodies = () => (read() || []).concat(extra);
  const freshId = taken => { let id; do { id = rid(); } while (taken.has(idOf(id))); taken.add(idOf(id)); return id; };
  const takenIds = () => new Set(bodies().filter(d => d && typeof d === 'object').map(d => idOf(d._id)));

  // saves clean bodies; returns where they went
  function save(list) {
    const a = read(), taken = takenIds(), recs = list.map(c => ({ ...c, _id: freshId(taken) }));
    if (a && write(a.concat(recs))) return { recs, where: 'browser' };
    extra = extra.concat(recs);
    return { recs, where: 'memory' };
  }

  return {
    list: () => bodies().map(norm).filter(Boolean),
    add(body) {
      const c = cleanRec(body, model); if (!c) return { rec: null, where: 'none' };
      const { recs, where } = save([c]);
      return { rec: norm(recs[0]), where };
    },
    remove(id) {
      const a = read();
      if (a) write(a.filter(d => !(d && typeof d === 'object' && idOf(d._id) === id)));
      extra = extra.filter(d => idOf(d._id) !== id);
    },
    exportJSON() {
      return JSON.stringify(bodies().map(d => cleanRec(d, model)).filter(Boolean), null, 2);
    },
    importJSON(text) {
      let a;
      try { a = JSON.parse(String(text)); } catch (e) { return { added: 0, rejected: 0, reason: 'not-json' }; }
      if (!Array.isArray(a)) return { added: 0, rejected: 0, reason: 'not-a-list' };
      const take = a.slice(0, CAP), clean = take.map(d => cleanRec(d, model)).filter(Boolean);
      const out = { added: clean.length, rejected: take.length - clean.length };
      if (clean.length) out.where = save(clean).where;
      if (a.length > CAP) out.reason = 'capped';
      return out;
    }
  };
}
