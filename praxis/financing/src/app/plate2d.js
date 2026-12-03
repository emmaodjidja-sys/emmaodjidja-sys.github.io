// Still plates: one dot per printed dot on a 2D canvas, from the same tone grid and layout maths as the live scene.
import { coverLayout, dotSize, clearScale } from '../shared/plate-layout.js';

const GRID_W = 292, GRID_H = 164;
// The live scene draws each dot as a point whose edge fades over 2.4 device pixels of its width; measured against the
// live picture, that reads as a dot about 0.4 device pixels smaller in radius. It paints the dot in the paper ink times
// 0.96 times the plate's gain, in linear light. A still is drawn the same way, so the two pictures agree.
const EDGE = .4, BRIGHT = .96;
const toLinear = c => c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4);
const toSRGB = c => c <= .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055;
// a hex colour with its light scaled by k in linear RGB
function dim(hex, k) {
  const n = parseInt(String(hex).slice(1), 16);
  return '#' + [16, 8, 0].map(s => Math.round(255 * Math.min(1, toSRGB(toLinear((n >> s & 255) / 255) * k))).toString(16).padStart(2, '0')).join('');
}

// Draws a plate to cover the canvas's CSS box.
// tone: Uint8Array of GRID_W by GRID_H coverage bytes, row by row from the top left.
// meta: the plate's manifest entry (pos is used, and gain with asLive); meta.w and meta.h override the grid size when present.
// palette: the plate's palette (ink4 is the ground, paper the dots).
// clear: { x, y, w, h } in CSS pixels of the canvas, where dots shrink so type stays readable, or null.
// asLive: draws the dots in the ink and at the size the live scene gives them, for a still the live scene also prints.
// Returns null for a host of zero size (the canvas is only filled), otherwise the layout { pitch, left, top }.
export function drawPlate(canvas, tone, meta, palette, { clear = null, dprCap = 1.5, asLive = false } = {}) {
  const PW = meta.w || GRID_W, PH = meta.h || GRID_H;
  if (tone.length !== PW * PH) throw new Error(`tone grid has ${tone.length} cells, expected ${PW * PH}`);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const dpr = Math.min(globalThis.devicePixelRatio || 1, dprCap);
  canvas.width = Math.max(1, Math.round(W * dpr));
  canvas.height = Math.max(1, Math.round(H * dpr));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = palette.ink4;
  ctx.fillRect(0, 0, W, H);
  if (!W || !H) return null;

  const L = coverLayout(W, H, PW, PH, meta.pos || [0.5, 0.5]);
  const { pitch } = L;
  // Only rows and columns that can touch the canvas (the largest dot is 1.3 pitches wide).
  const c0 = Math.max(0, Math.floor(-L.left / pitch) - 1), c1 = Math.min(PW, Math.ceil((W - L.left) / pitch) + 1);
  const r0 = Math.max(0, Math.floor(-L.top / pitch) - 1), r1 = Math.min(PH, Math.ceil((H - L.top) / pitch) + 1);
  ctx.fillStyle = asLive ? dim(palette.paper, BRIGHT * (meta.gain == null ? 1 : meta.gain)) : palette.paper;
  // the live scene's pixel ratio is the screen's, at most 2
  const edge = asLive ? EDGE / Math.min(globalThis.devicePixelRatio || 1, 2) : 0;
  for (let r = r0; r < r1; r++) {
    const y = L.top + (r + 0.5) * pitch;
    ctx.beginPath();
    for (let c = c0; c < c1; c++) {
      const t = tone[r * PW + c];
      if (!t) continue;
      const x = L.left + (c + 0.5) * pitch;
      const rad = dotSize(t / 255, pitch) * clearScale(x, y, clear) / 2 - edge;
      if (rad < 0.25) continue;
      ctx.moveTo(x + rad, y);
      ctx.arc(x, y, rad, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  return L;
}

// Loads the manifest from baseUrl (the folder that holds plates.json, with or without a trailing slash) and fetches
// tone grids on demand. Every plate entry gets the grid size (w, h) from the manifest, so manifest.plates[id] can be
// passed to drawPlate as it is.
export async function loadPlates(baseUrl) {
  const folder = String(baseUrl).endsWith('/') ? String(baseUrl) : baseUrl + '/';
  const base = new URL(folder, globalThis.location ? globalThis.location.href : undefined);
  const res = await fetch(new URL('plates.json', base));
  if (!res.ok) throw new Error(`plates.json: HTTP ${res.status}`);
  const manifest = await res.json();
  for (const entry of Object.values(manifest.plates)) { entry.w = manifest.w; entry.h = manifest.h; }
  const cache = new Map();
  function tone(id) {
    const entry = manifest.plates[id];
    if (!entry) return Promise.reject(new Error(`no plate ${id} in plates.json`));
    if (!cache.has(id)) {
      const p = fetch(new URL(entry.file, base))
        .then(r => { if (!r.ok) throw new Error(`${entry.file}: HTTP ${r.status}`); return r.arrayBuffer(); })
        .then(buf => new Uint8Array(buf));
      // A failed fetch is not cached, so the next call tries again.
      p.catch(() => cache.delete(id));
      cache.set(id, p);
    }
    return cache.get(id);
  }
  return { manifest, tone };
}
