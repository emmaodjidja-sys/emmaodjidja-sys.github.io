/* Deep links. Pure: reads a hash against the model and writes one back. */
import { isOtherMethod, isKind, citesOf } from './model.js';
const NONE = { type: 'none' };
const ID = /^[A-Za-z0-9_-]+$/;

// The ledger's filters, in the order an address writes them, and the check each value must pass to be kept.
const FILTER_KEYS = ['g', 'm', 'mech', 'kind', 'gr', 'src', 'q'];
const FILTER_CHECK = {
  g: (v, model) => model.hasGroup(v) ? v : null,
  m: (v, model) => model.hasMethod(v) || isOtherMethod(v) ? v : null,
  mech: (v, model) => model.isMech(v) ? v : null,
  kind: v => isKind(v) ? v : null,
  gr: v => ['A', 'B', 'C'].includes(v) ? v : null,
  // a source no record cites has no option in the ledger's Source box
  src: (v, model) => model.hasSource(v) && model.D.records.some(r => citesOf(r).includes(v)) ? v : null,
  q: v => v.trim().slice(0, 80) || null
};
// Pairs are split before anything is decoded, so an encoded '&' or '=' stays inside its value.
function parseFilter(rest, model) {
  const f = {};
  for (const pair of rest.split('&')) {
    const i = pair.indexOf('=');
    if (i < 0) continue;
    const k = pair.slice(0, i);
    if (!Object.hasOwn(FILTER_CHECK, k)) continue;
    let v;
    try { v = decodeURIComponent(pair.slice(i + 1)); } catch (e) { continue; }
    const kept = FILTER_CHECK[k](v, model);
    if (kept !== null) f[k] = kept;
  }
  return Object.keys(f).length ? { type: 'filter', f } : NONE;
}

export function parseHash(hash, model) {
  let h = String(hash || '');
  if (h[0] === '#') h = h.slice(1);
  if (!h) return NONE;
  if (h.startsWith('filter/')) return parseFilter(h.slice(7), model);
  try { h = decodeURIComponent(h); } catch (e) { return NONE; }
  const { D } = model;
  const i = h.indexOf('/');
  if (i < 0) return ID.test(h) && (D.chapters || []).some(c => c.id === h) ? { type: 'chapter', id: h } : NONE;
  const kind = h.slice(0, i), rest = h.slice(i + 1);
  if (kind === 'file' || kind === 'square') {
    const p = rest.split(':');
    if (p.length !== 2 || !ID.test(p[0]) || !ID.test(p[1]) || !model.hasGroup(p[0])) return NONE;
    if (kind === 'square') return model.isMech(p[1]) ? { type: 'square', g: p[0], mech: p[1] } : NONE;
    return model.hasMethod(p[1]) ? { type: 'cell', g: p[0], m: p[1] } : NONE;
  }
  if (!ID.test(rest)) return NONE;
  if (kind === 'group') return model.hasGroup(rest) ? { type: 'group', g: rest } : NONE;
  if (kind === 'method') return model.hasMethod(rest) ? { type: 'method', m: rest } : NONE;
  if (kind === 'place') return D.hubs.some(x => x.id === rest) ? { type: 'hub', h: rest } : NONE;
  if (kind === 'record') return model.allRecs().some(r => r.id === rest) ? { type: 'record', id: rest } : NONE;
  if (kind === 'source') return model.hasSource(rest) ? { type: 'source', s: rest } : NONE;
  return NONE;
}

export function formatHash(sel) {
  switch (sel && sel.type) {
    case 'cell': return `#file/${sel.g}:${sel.m}`;
    case 'group': return `#group/${sel.g}`;
    case 'method': return `#method/${sel.m}`;
    case 'hub': return `#place/${sel.h}`;
    case 'record': return `#record/${sel.id}`;
    case 'source': return `#source/${sel.s}`;
    case 'square': return `#square/${sel.g}:${sel.mech}`;
    case 'filter': {
      const f = sel.f || {}, parts = FILTER_KEYS.filter(k => f[k]).map(k => k + '=' + encodeURIComponent(f[k]));
      return parts.length ? '#filter/' + parts.join('&') : '';
    }
    case 'chapter': return `#${sel.id}`;
    default: return '';
  }
}
