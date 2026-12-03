/* ---------- halftone bands between grounds ---------- */
import { $, $$, tone } from './util.js';

const NAVY = '#0B1120';
const TONES = { paper: 'paper', ink: 'ink', ink3: 'ink-3', ink4: 'ink-4' };
const COV = (() => { const t = []; for (let i = 0; i <= 200; i++) { const r = i / 200 * .7072; let c; if (r <= .5) c = Math.PI * r * r; else { const d = .5; c = Math.PI * r * r - 4 * (r * r * Math.acos(d / r) - d * Math.sqrt(r * r - d * d)); } t.push([Math.min(c, 1), r]); } return t; })();
const radiusFor = cov => { for (const [c, r] of COV) if (c >= cov) return r; return .7072; };

// A band names its two grounds as "navy" or "<chapter id>.<tone>", such as "edition.paper" or "sources.ink4".
// The tone is read from that chapter's palette rule, so a recast chapter needs no change here.
function colourOf(spec, cv) {
  if (spec === 'navy') return NAVY;
  const [ch, t] = String(spec || '').split('.');
  if (!Object.hasOwn(TONES, t) || !/^[a-z]+$/.test(ch)) return NAVY;
  return tone($(`[data-ch="${ch}"]`) || cv, TONES[t]) || NAVY;
}
export function drawScreens() {
  $$('canvas.screen').forEach(cv => {
    const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2); if (!w) return;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = colourOf(cv.dataset.from, cv); ctx.fillRect(0, 0, w, h); ctx.fillStyle = colourOf(cv.dataset.to, cv);
    const p = 7, rows = Math.ceil(h / p), x0 = (w % p) / 2;
    for (let r = 0; r < rows; r++) {
      const t = (r + .5) / rows, cov = t * t * (3 - 2 * t), rad = radiusFor(cov) * p, y = r * p + p / 2;
      ctx.beginPath(); for (let x = x0 - p / 2; x < w + p; x += p) { ctx.moveTo(x + rad, y); ctx.arc(x, y, rad, 0, 6.2832); } ctx.fill();
    }
  });
}
