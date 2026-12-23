/* ---------- marks ---------- */
import { esc } from './util.js';
import { SRC, CH, cellInfo } from './state.js';

// Marks draw in currentColor, so each one takes the ink of the ground it stands on.
// A screened mark is filled with a dot screen. A pattern takes its colour where it is defined, so every svg holds its own.
let seq = 0;
const screenDef = id => `<defs><pattern id="${id}" width="3.2" height="3.2" patternUnits="userSpaceOnUse"><circle cx="1.6" cy="1.6" r="1.02" fill="currentColor"/></pattern></defs>`;

export function dot(w, mode, o = {}) {
  const size = o.size || 40, c = size / 2, k = size / 40;
  let inner = '';
  if (o.out) inner = `<rect x="${c - 4.5 * k}" y="${c - 4.5 * k}" width="${9 * k}" height="${9 * k}" transform="rotate(45 ${c} ${c})" fill="none" stroke="currentColor" stroke-width="1.6"/>`;
  else if (w > 0) {
    const r = [0, 3.4, 6.4, 9.8, 13.4][w] * k;
    if (mode === 'ring') inner = `<circle cx="${c}" cy="${c}" r="${r - .8}" fill="none" stroke="currentColor" stroke-width="1.6"/>`;
    else if (mode === 'screen') { const id = 'scr' + (++seq); inner = screenDef(id) + `<circle cx="${c}" cy="${c}" r="${r - .5}" fill="url(#${id})" stroke="currentColor" stroke-width="1"/>`; }
    else inner = `<circle cx="${c}" cy="${c}" r="${r}" fill="currentColor"/>`;
  }
  return `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${inner}</svg>`;
}

export function coinSVG(g, size, labels) {
  const c = size / 2, R1 = labels ? size * 0.27 : size * 0.385, R2 = labels ? size * 0.11 : size * 0.16, k = (labels ? size * 0.62 : size) / 112;
  const pad = labels ? 64 : 0, id = 'scr' + (++seq);
  let s = `<svg viewBox="${-pad} 0 ${size + 2 * pad} ${size}"${labels ? ` width="${size + 2 * pad}" height="${size}"` : ''} aria-hidden="true">${screenDef(id)}<circle cx="${c}" cy="${c}" r="${labels ? size * 0.345 : size * 0.488}" fill="none" stroke="currentColor" stroke-opacity=".4"/>`;
  SRC.forEach((m, i) => {
    const a = (-90 + i * 360 / SRC.length) * Math.PI / 180, x = c + R1 * Math.cos(a), y = c + R1 * Math.sin(a);
    if (labels) {
      const lx = c + size * 0.39 * Math.cos(a), ly = c + size * 0.39 * Math.sin(a), anchor = Math.abs(Math.cos(a)) < .2 ? 'middle' : (Math.cos(a) > 0 ? 'start' : 'end');
      s += `<circle cx="${x}" cy="${y}" r="${4.6 * k}" fill="currentColor"/><text x="${lx}" y="${ly + 4}" text-anchor="${anchor}" font-size="11.5" font-family="Archivo, Arial, sans-serif" fill="currentColor">${esc(m.short)}</text>`;
      return;
    }
    const ci = g && cellInfo(g.id, m.id);
    if (!ci || (!ci.w && !ci.out)) { s += `<circle cx="${x}" cy="${y}" r="${1.1 * k}" fill="currentColor" fill-opacity=".45"/>`; return; }
    if (ci.out) { s += `<rect x="${x - 3 * k}" y="${y - 3 * k}" width="${6 * k}" height="${6 * k}" transform="rotate(45 ${x} ${y})" fill="none" stroke="currentColor" stroke-width="1.3"/>`; return; }
    const r = [0, 2.6, 4.6, 6.9, 9.3][ci.w] * k;
    if (ci.mode === 'ring') s += `<circle cx="${x}" cy="${y}" r="${r - .7}" fill="none" stroke="currentColor" stroke-width="1.4"/>`;
    else if (ci.mode === 'screen') s += `<circle cx="${x}" cy="${y}" r="${r - .4}" fill="url(#${id})" stroke="currentColor" stroke-width=".9"/>`;
    else s += `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>`;
  });
  CH.forEach((m, i) => {
    const a = (-90 + i * 72) * Math.PI / 180, x = c + R2 * Math.cos(a), y = c + R2 * Math.sin(a);
    const ci = g && cellInfo(g.id, m.id), on = labels || (ci && ci.w > 0);
    s += on ? `<rect x="${x - 2.3 * k}" y="${y - 2.3 * k}" width="${4.6 * k}" height="${4.6 * k}" fill="currentColor"/>` : `<rect x="${x - 1 * k}" y="${y - 1 * k}" width="${2 * k}" height="${2 * k}" fill="currentColor" fill-opacity=".4"/>`;
  });
  return s + '</svg>';
}
