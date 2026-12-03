// Turns the ten source plates into tone grids, derives a palette per plate and writes the palette CSS.
// Usage: node scripts/build-plates.mjs [--refresh-palettes] [--calibrate <handoff plate.json>]
// Outputs: plates/NN.bin, plates.json, src/plates/palettes.json (written once, then frozen), src/styles/05-palettes.css.
// One 7 px cell per printed dot. A cell's coverage is its mean luminance placed between the plate's own dark and bright
// levels, which are the 1st and 99th percentile of all cell means.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import jpeg from 'jpeg-js';
import { plates as CONFIG, TEAL } from '../src/plates/plates.config.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = 7, X0 = 2, Y0 = 2, COLS = 292, ROWS = 164, SRC_W = 2048, SRC_H = 1152;
// --calibrate <plate.json> compares plate 16 with the grid the handoff shipped (292 by 133, base64 in b64).
const ci = process.argv.indexOf('--calibrate');
const HANDOFF_GRID = ci > 0 ? process.argv[ci + 1] : '';

// ---------- small helpers ----------

// numpy-style percentile (linear interpolation) on a sorted array.
function pct(sorted, p, n = sorted.length) {
  const k = (p / 100) * (n - 1), f = Math.floor(k), c = Math.min(f + 1, n - 1);
  return sorted[f] + (sorted[c] - sorted[f]) * (k - f);
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function writeIfChanged(file, data) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
  if (fs.existsSync(file) && fs.readFileSync(file).equals(buf)) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  return true;
}

// ---------- colour: sRGB to OKLab and back ----------

const toLin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGam = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export function rgbToOklab([r, g, b]) {
  const R = toLin(r / 255), G = toLin(g / 255), B = toLin(b / 255);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  ];
}
// Returns linear-light RGB, possibly outside 0 to 1.
function oklabToLin([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ];
}
const inGamut = lin => lin.every(v => v >= -1e-6 && v <= 1 + 1e-6);
const lch = ([L, a, b]) => ({ L, C: Math.hypot(a, b), h: Math.atan2(b, a) });
const lab = ({ L, C, h }) => [L, C * Math.cos(h), C * Math.sin(h)];

// OKLCH to sRGB bytes. Out-of-gamut colours keep lightness and hue and lose chroma until they fit.
export function lchToRgb(c) {
  let col = { ...c, L: clamp(c.L, 0, 1) };
  if (!inGamut(oklabToLin(lab(col)))) {
    let lo = 0, hi = col.C;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (inGamut(oklabToLin(lab({ ...col, C: mid })))) lo = mid; else hi = mid; }
    col = { ...col, C: lo };
  }
  return oklabToLin(lab(col)).map(v => Math.round(clamp(toGam(clamp(v, 0, 1)), 0, 1) * 255));
}
export const hexToRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const rgbToHex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
const hexToLch = h => lch(rgbToOklab(hexToRgb(h)));
const lchToHex = c => rgbToHex(lchToRgb(c));

// WCAG contrast, the same formula as the test.
const relLum = h => { const c = hexToRgb(h).map(v => toLin(v / 255)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const contrast = (a, b) => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// ---------- extraction ----------

export function decodePlate(file) {
  if (!fs.existsSync(file)) throw new Error(`missing source plate ${file}: the script reads plates from src/plates/ under the names in src/plates/plates.config.mjs`);
  const img = jpeg.decode(fs.readFileSync(file), { useTArray: true, formatAsRGBA: true });
  if (img.width !== SRC_W || img.height !== SRC_H) throw new Error(`${file}: expected ${SRC_W} by ${SRC_H}, got ${img.width} by ${img.height}`);
  const n = img.width * img.height, L = new Float32Array(n), d = img.data;
  for (let i = 0; i < n; i++) L[i] = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;
  return { w: img.width, h: img.height, rgba: d, L };
}

// Coverage per 7 px cell. Returns { tone: Uint8Array, cov: Float32Array, stats }.
// A printed cell's mean luminance is ground plus coverage times (dot minus ground), so
// cov = (cell mean - G) / (D - G), where G and D are the plate's 1st and 99th percentile cell means.
// plates.py normalised each cell by its own darkest and brightest quartiles instead, and flagged flat
// cells as fully on or off. On these plates that fails where the print has no visible dot structure
// (continuous shadows, mist, faint screens): those cells go binary, so light plates turn into a bright
// slab and dark plates into speckle. Plate-level levels keep the tone and match the shipped grid better.
export function extractTone({ w, L }) {
  const means = new Float32Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    let s = 0;
    for (let y = 0; y < P; y++) { const row = (Y0 + r * P + y) * w + X0 + c * P; for (let x = 0; x < P; x++) s += L[row + x]; }
    means[r * COLS + c] = s / (P * P);
  }
  const sorted = Float32Array.from(means).sort();
  const G = pct(sorted, 1), D = pct(sorted, 99);
  const cov = new Float32Array(COLS * ROWS), tone = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < cov.length; i++) { cov[i] = clamp((means[i] - G) / Math.max(D - G, 0.001), 0, 1); tone[i] = Math.round(cov[i] * 255); }
  return { tone, cov, stats: { G, D } };
}

// Ground and dot inks: per-channel medians of the pixels where each ink is the majority.
// Ground: cells with 0.15 < cov < 0.6, pixels at or under the cell's 25th percentile.
// Dot: the mirror window, 0.4 < cov < 0.85, pixels at or over the 75th. In thinner cells the bright
// dots are only a few pixels wide and their top quartile is mostly blurred edge, which reads too dark.
export function measureInks({ w, rgba, L }, cov) {
  const hist = () => [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  const gh = hist(), dh = hist();
  const v = new Float32Array(P * P), idx = new Int32Array(P * P);
  let gCells = 0, dCells = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const cv = cov[r * COLS + c], g = cv > 0.15 && cv < 0.6, d = cv > 0.4 && cv < 0.85;
    if (!g && !d) continue;
    gCells += g; dCells += d;
    let k = 0;
    for (let y = 0; y < P; y++) { const row = (Y0 + r * P + y) * w + X0 + c * P; for (let x = 0; x < P; x++) { idx[k] = row + x; v[k] = L[row + x]; k++; } }
    const s = Float32Array.from(v).sort(), q25 = pct(s, 25), q75 = pct(s, 75);
    for (let i = 0; i < k; i++) {
      const p = idx[i] * 4;
      if (g && v[i] <= q25) for (let ch = 0; ch < 3; ch++) gh[ch][rgba[p + ch]]++;
      if (d && v[i] >= q75) for (let ch = 0; ch < 3; ch++) dh[ch][rgba[p + ch]]++;
    }
  }
  const median = h => { const n = h.reduce((a, b) => a + b, 0); let acc = 0; for (let i = 0; i < 256; i++) { acc += h[i]; if (acc * 2 >= n) return i; } return 255; };
  if (!gCells || !dCells) throw new Error('not enough partly covered cells to measure inks from');
  return { ground: rgbToHex(gh.map(median)), dot: rgbToHex(dh.map(median)), gCells, dCells };
}

// ---------- palette ----------

// Mix weight t (0 = a, 1 = b) in OKLab that best reproduces target from a and b.
function fitMix(aHex, bHex, targetHex) {
  const a = rgbToOklab(hexToRgb(aHex)), b = rgbToOklab(hexToRgb(bHex)), t = rgbToOklab(hexToRgb(targetHex));
  const d = b.map((x, i) => x - a[i]), e = t.map((x, i) => x - a[i]);
  return d.reduce((s, x, i) => s + x * e[i], 0) / d.reduce((s, x) => s + x * x, 0);
}
function mixLch(a, b, t) {
  const A = lab(a), B = lab(b);
  return lch(A.map((x, i) => x + (B[i] - x) * t));
}

const T = Object.fromEntries(Object.entries(TEAL).map(([k, h]) => [k, hexToLch(h)]));
export const TEAL_STEPS = {
  chroma: { ink2: T.ink2.C / T.ink.C, ink3: T.ink3.C / T.ink.C, ink4: T.ink4.C / T.ink.C, rim: T.rim.C / T.ink.C },
  paper2: { L: T.paper2.L / T.paper.L, C: T.paper2.C / T.paper.C },
  rimDL: T.rim.L - T.ink.L,
  inkChromaCap: 1.45 * T.ink.C,
  paperSoftMix: fitMix(TEAL.paper, TEAL.ink, TEAL.paperSoft),
  inkSoftMix: fitMix(TEAL.paper, TEAL.ink, TEAL.inkSoft)
};

// Each pair the contrast test checks, with which tone moves and which way.
const PAIRS = [
  ...['ink', 'ink2', 'ink3', 'ink4'].flatMap(bg => [
    { fg: 'paper', bg, min: 4.5, move: bg, dir: -1 },
    { fg: 'paperSoft', bg, min: 4.5, move: 'paperSoft', dir: +1 }
  ]),
  ...['paper', 'paper2'].flatMap(bg => [
    { fg: 'ink4', bg, min: 4.5, move: 'ink4', dir: -1 },
    { fg: 'inkSoft', bg, min: 4.5, move: 'inkSoft', dir: -1 }
  ]),
  { fg: 'rim', bg: 'ink4', min: 1.6, move: 'rim', dir: +1 }
];

export function derivePalette(groundHex, dotHex) {
  const S = TEAL_STEPS, g = hexToLch(groundHex), d = hexToLch(dotHex);
  // Chroma is capped at 1.45 times the teal ink's, so a saturated ground (crimson, violet) stays as calm as the teal set.
  const ink = { ...g, L: clamp(g.L, 0.20, 0.42), C: Math.min(g.C, S.inkChromaCap) };
  const c = {
    ink,
    ink2: { L: ink.L * 0.885, C: ink.C * S.chroma.ink2, h: ink.h },
    ink3: { L: ink.L * 0.74, C: ink.C * S.chroma.ink3, h: ink.h },
    ink4: { L: ink.L * 0.58, C: ink.C * S.chroma.ink4, h: ink.h },
    paper: d,
    paper2: { L: d.L * S.paper2.L, C: d.C * S.paper2.C, h: d.h },
    paperSoft: mixLch(d, ink, S.paperSoftMix),
    inkSoft: mixLch(d, ink, S.inkSoftMix),
    rim: { L: ink.L + S.rimDL, C: ink.C * S.chroma.rim, h: ink.h }
  };
  const hex = () => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, lchToHex(v)]));
  const nudges = [];
  let h = hex();
  for (let step = 0; ; step++) {
    const bad = PAIRS.find(p => contrast(h[p.fg], h[p.bg]) < p.min);
    if (!bad) break;
    if (step >= 60) throw new Error(`contrast still short after 60 steps: ${bad.fg} on ${bad.bg} = ${contrast(h[bad.fg], h[bad.bg]).toFixed(2)}`);
    c[bad.move] = { ...c[bad.move], L: clamp(c[bad.move].L + 0.01 * bad.dir, 0, 1) };
    nudges.push(bad.move + (bad.dir < 0 ? ' darker' : ' lighter'));
    h = hex();
  }
  const order = ['ink', 'ink2', 'ink3', 'ink4', 'paper', 'paper2', 'paperSoft', 'inkSoft', 'rim'];
  return { palette: Object.fromEntries(order.map(k => [k, h[k]])), nudges };
}

// ---------- calibration ----------

function pearson(a, b) {
  const n = a.length; let sa = 0, sb = 0; for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
  const ma = sa / n, mb = sb / n; let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; num += x * y; da += x * x; db += y * y; }
  return num / Math.sqrt(da * db);
}
export function calibrate(tone, ref) {
  let best = { r: -2, row: 0 };
  for (let row = 0; row + ref.h <= ROWS; row++) {
    const r = pearson(tone.subarray(row * COLS, (row + ref.h) * COLS), ref.data);
    if (r > best.r) best = { r, row };
  }
  return best;
}

// ---------- main ----------

async function loadChapters() {
  const mod = await import(pathToFileURL(path.join(APP, 'src/data/chapters.mjs')).href);
  return mod.chapters.map(ch => ({ id: ch.id, plate: ch.plate }));
}

function rgbaOf(hex, a) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }
function paletteCss(chapters, palettes) {
  return '/* Written by scripts/build-plates.mjs from src/data/chapters.mjs and src/plates/palettes.json. Do not edit by hand. */\n' +
    chapters.map(({ id, plate }) => {
      const p = palettes[plate];
      if (!p) throw new Error(`chapter ${id}: no palette for plate ${plate}`);
      return `[data-ch="${id}"]{--ink:${p.ink};--ink-2:${p.ink2};--ink-3:${p.ink3};--ink-4:${p.ink4};--paper:${p.paper};--paper-2:${p.paper2};` +
        `--paper-soft:${p.paperSoft};--ink-soft:${p.inkSoft};--rule:${rgbaOf(p.paper, '.24')};--rule-ink:${rgbaOf(p.ink4, '.24')};--rim:${p.rim}}`;
    }).join('\n') + '\n';
}

async function main() {
  const refresh = process.argv.includes('--refresh-palettes');
  const palFile = path.join(APP, 'src/plates/palettes.json');
  // Palettes are derived (and their contrast enforced) only when palettes.json is being written; otherwise it is frozen.
  const derive = refresh || !fs.existsSync(palFile);
  if (!derive) console.log('palettes frozen: reading src/plates/palettes.json (run with --refresh-palettes to derive them again)');
  const derived = {}, changed = [];
  for (const [id, cfg] of Object.entries(CONFIG)) {
    const img = decodePlate(path.join(APP, 'src/plates', cfg.src));
    const { tone, cov, stats } = extractTone(img);
    if (writeIfChanged(path.join(APP, 'plates', id + '.bin'), Buffer.from(tone.buffer, tone.byteOffset, tone.byteLength))) changed.push('plates/' + id + '.bin');
    const inks = measureInks(img, cov);
    const meanTone = tone.reduce((s, x) => s + x, 0) / tone.length;
    console.log(`plate ${id}: levels ${stats.G.toFixed(3)} to ${stats.D.toFixed(3)}, mean tone ${meanTone.toFixed(1)}, ground ink ${inks.ground} (${inks.gCells} cells), dot ink ${inks.dot} (${inks.dCells} cells)`);
    if (derive && cfg.fixed) derived[id] = { ...TEAL };
    else if (derive) {
      const { palette, nudges } = derivePalette(inks.ground, inks.dot);
      derived[id] = palette;
      console.log(`  palette ${JSON.stringify(palette)}`);
      console.log(`  contrast nudges: ${nudges.length ? summarise(nudges) : 'none'}`);
    }
    if (id === '16' && HANDOFF_GRID) {
      const ref = JSON.parse(fs.readFileSync(HANDOFF_GRID, 'utf8'));
      const data = new Uint8Array(Buffer.from(ref.b64, 'base64'));
      if (ref.w !== COLS || data.length !== ref.w * ref.h) throw new Error('handoff grid has an unexpected shape');
      const best = calibrate(tone, { h: ref.h, data });
      console.log(`  calibration against handoff plate.json: best rows ${best.row} to ${best.row + ref.h - 1}, correlation ${best.r.toFixed(4)}`);
    }
  }
  if (derive) {
    if (writeIfChanged(palFile, JSON.stringify(derived, null, 2) + '\n')) changed.push('src/plates/palettes.json');
  }
  const palettes = JSON.parse(fs.readFileSync(palFile, 'utf8'));
  const manifest = { w: COLS, h: ROWS, plates: {} };
  for (const [id, cfg] of Object.entries(CONFIG)) {
    if (!palettes[id]) throw new Error(`palettes.json has no plate ${id}; run with --refresh-palettes`);
    manifest.plates[id] = { file: `plates/${id}.bin`, pos: cfg.pos, ...(cfg.strip ? { strip: cfg.strip } : {}), text: cfg.text, gain: cfg.gain, alt: cfg.alt, palette: palettes[id] };
  }
  if (writeIfChanged(path.join(APP, 'plates.json'), JSON.stringify(manifest, null, 2) + '\n')) changed.push('plates.json');
  if (writeIfChanged(path.join(APP, 'src/styles/05-palettes.css'), paletteCss(await loadChapters(), palettes))) changed.push('src/styles/05-palettes.css');
  console.log(changed.length ? 'wrote ' + changed.join(', ') : 'no file changed');
}
function summarise(list) { const n = {}; for (const x of list) n[x] = (n[x] || 0) + 1; return Object.entries(n).map(([k, v]) => `${k} x${v}`).join(', '); }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
