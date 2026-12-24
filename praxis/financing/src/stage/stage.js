// The stage: one cloud of dots that is, in turn, a printed plate, a globe and a field of columns.
// The canvas moves between host elements; each plate brings its own palette.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { coverLayout, dotSize, clearScale, rankOrder } from '../shared/plate-layout.js';

// A long lens: the camera stands far back so a zoomed globe does not bulge. VIS_H is the height seen at the origin.
const DEG = Math.PI / 180, VIS_H = 2.8675, CAMZ = 13, FOV = 2 * Math.atan(VIS_H / (2 * CAMZ)) / DEG;
// The four palette colours the scene paints with. All of them come from the plate in use.
const PAL_KEYS = ['paper', 'ink3', 'ink4', 'rim'];
// The method labels hang from the field's front edge at this slant; COL_ROOM is the first guess, in pixels, of the
// height kept for them below it (layout works out the height they need).
const COL_ROT = 45, COL_SIN = Math.sin(COL_ROT * DEG), COL_COS = Math.cos(COL_ROT * DEG), COL_ROOM = 48;

const bytes = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const unit = (lat, lon, r = 1) => { const a = lat * DEG, b = lon * DEG, c = Math.cos(a); return [r * c * Math.sin(b), r * Math.sin(a), r * c * Math.cos(b)]; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = t => t * t * (3 - 2 * t);
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };

const DOT_VS = `
uniform mat4 uMatFrom, uMatTo;
uniform float uT, uPx, uLitFrom, uLitTo, uHeatAmt, uHeatMix, uColsAmt, uFade;
uniform vec3 uLight;
uniform vec4 uSel;
attribute vec3 aFrom, aTo, aNFrom, aNTo;
attribute vec4 aRand;
attribute float aSizeFrom, aSizeTo, aBrightFrom, aBrightTo, aHeat0, aHeat1, aRow, aCol;
varying float vBright;
varying float vPx;
void main() {
  float t = clamp((uT - aRand.x * .32) / .68, 0., 1.);
  t = t * t * t * (t * (t * 6. - 15.) + 10.);
  vec3 A = (uMatFrom * vec4(aFrom, 1.)).xyz, B = (uMatTo * vec4(aTo, 1.)).xyz;
  vec3 p = mix(A, B, t);
  float arc = sin(3.14159265 * t);
  vec3 ax = normalize(aRand.yzw - .5);
  vec3 trav = B - A;
  p += cross(ax, trav) * .3 * arc + ax * .09 * arc * min(length(trav), 2.);
  vec3 n = normalize(mix(mat3(uMatFrom) * aNFrom, mat3(uMatTo) * aNTo, t) + vec3(0., 0., 1e-4));
  float lit = clamp(dot(n, uLight) * .5 + .5, 0., 1.);
  float litAmt = mix(uLitFrom, uLitTo, t);
  float heat = mix(aHeat0, aHeat1, uHeatMix) * uHeatAmt;
  float sc = mix(length(uMatFrom[0].xyz), length(uMatTo[0].xyz), t);
  float size = mix(aSizeFrom, aSizeTo, t) * sc;
  float bright = mix(aBrightFrom, aBrightTo, t);
  size *= mix(1., .4 + .82 * lit, litAmt) * (1. + .4 * heat);
  bright *= mix(1., .46 + .56 * lit, litAmt) + heat * .42;
  float inGrid = step(-.5, aRow);
  float dimRow = (uSel.x > -.5 && abs(aRow - uSel.x) > .5) ? 1. : 0.;
  float dimCol = (uSel.y > -.5 && abs(aCol - uSel.y) > .5) ? 1. : 0.;
  float hot = (abs(aRow - uSel.z) < .5 && abs(aCol - uSel.w) < .5) ? 1. : 0.;
  bright *= mix(1., mix(1., .26, max(dimRow, dimCol) * inGrid) * (1. + .8 * hot), uColsAmt);
  vec4 mv = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  vPx = size * uPx / -mv.z;
  gl_PointSize = clamp(vPx, 0., 96.);
  vBright = bright * uFade;
}`;
const DOT_FS = `
uniform vec3 uColor;
varying float vBright;
varying float vPx;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float aa = 2.4 / max(vPx, 1.);
  float a = (1. - smoothstep(1. - aa, 1., r)) * clamp(vPx, 0., 1.);
  if (a < .03) discard;
  gl_FragColor = vec4(uColor * vBright, a);
}`;

const HUB_VS = `
uniform float uHubPx;
attribute float aW, aKind, aOn, aPhase;
varying float vKind, vOn, vPhase;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uHubPx * (1. + .13 * aW) * mix(.72, 1., aOn);
  vKind = aKind; vOn = aOn; vPhase = aPhase;
}`;
const HUB_FS = `
uniform vec3 uColor, uInk;
uniform float uTime, uOp;
varying float vKind, vOn, vPhase;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  float d = length(p), e = .045, core, fill;
  if (vKind < .5) { core = smoothstep(.33, .33 - e, d) - smoothstep(.2, .2 - e, d); fill = smoothstep(.33, .33 - e, d); }
  else if (vKind < 1.5) { float q = max(abs(p.x), abs(p.y)); core = smoothstep(.28, .28 - e, q); fill = smoothstep(.34, .34 - e, q); }
  else { float q = abs(p.x) + abs(p.y); core = smoothstep(.4, .4 - e, q) - smoothstep(.25, .25 - e, q); fill = smoothstep(.4, .4 - e, q); }
  float ph = fract(uTime * .42 + vPhase);
  float rr = mix(.34, .98, ph);
  float ring = smoothstep(.07, 0., abs(d - rr)) * (1. - ph) * (1. - ph) * vOn;
  float a = clamp(max(core, ring * .9), 0., 1.);
  vec3 col = uColor * (1. + .7 * vOn);
  // an ink plate under the mark keeps it legible on the dot screen
  vec3 c = mix(uInk, col, clamp(core + ring, 0., 1.));
  float alpha = max(a, fill * .92) * mix(.42, 1., vOn) * uOp;
  if (alpha < .02) discard;
  gl_FragColor = vec4(c, alpha);
}`;

const ARC_VS = `
uniform float uTime, uArcPx;
attribute float aS, aOff, aOn;
varying float vB, vA;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mv;
  float back = fract(uTime * .2 + aOff - aS);
  float glow = pow(1. - back, 7.);
  vB = .6 + 1.8 * glow * aOn;
  vA = mix(.1, .9, aOn) * (.5 + .5 * glow);
  gl_PointSize = uArcPx * (1. + 1.15 * glow) * mix(.7, 1., aOn);
}`;
const ARC_FS = `
uniform vec3 uColor;
uniform float uOp;
varying float vB, vA;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float a = (1. - smoothstep(.7, 1., r)) * vA * uOp;
  if (a < .02) discard;
  gl_FragColor = vec4(uColor * vB, a);
}`;

const BALL_VS = `
varying vec3 vN, vV;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const BALL_FS = `
uniform vec3 uA, uB, uLight;
uniform float uOp;
varying vec3 vN, vV;
void main() {
  vec3 n = normalize(vN);
  float f = pow(1. - max(dot(n, normalize(vV)), 0.), 2.6);
  float l = max(dot(n, uLight), 0.);
  gl_FragColor = vec4(mix(uA, uB, clamp(f * .85 + l * .2, 0., 1.)), uOp);
}`;
const HALO_FS = `
uniform vec3 uB;
uniform float uOp;
varying vec3 vN, vV;
void main() {
  float i = pow(clamp(-normalize(vN).z * 1.9, 0., 1.), 2.3);
  gl_FragColor = vec4(uB * i * .7, i * uOp);
}`;

// The inputs the globe and the columns are built from. A stage given none of them, and no rows or columns, shows
// plates only and builds nothing for the globe and the columns.
const WORLD_KEYS = ['land', 'hubs', 'flows', 'cells'];

export function create(o) {
  const missing = WORLD_KEYS.filter(k => o[k] == null);
  const full = !(missing.length === WORLD_KEYS.length && !(o.rows && o.rows.length) && !(o.cols && o.cols.length));
  if (full && missing.length) throw new Error('stage: the globe and the columns also need ' + missing.join(', '));
  const canvas = o.canvas, reduced = !!o.reduced;
  let host = null;                                                 // set by start and attach
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  if (!renderer || !renderer.getContext()) return null;
  renderer.toneMapping = THREE.NoToneMapping;
  // Palette: colours are set from hex through THREE.Color, so they hold linear RGB (colour management is on) and the
  // fades below mix in linear RGB. OutputPass turns the linear picture into sRGB at the end of the chain.
  const pal = { from: {}, to: {}, now: {} };
  for (const k of PAL_KEYS) { pal.from[k] = new THREE.Color(0, 0, 0); pal.to[k] = new THREE.Color(0, 0, 0); pal.now[k] = new THREE.Color(0, 0, 0); }
  let palT = 1, palDur = 1;
  const tmpC = new THREE.Color();
  const scene = new THREE.Scene(); scene.background = pal.now.ink4;
  const camera = new THREE.PerspectiveCamera(FOV, 1, .1, 60); camera.position.set(0, 0, CAMZ);
  const paper = pal.now.paper, light = new THREE.Vector3(-.5, .48, .72).normalize();
  const size = { w: 1, h: 1, dpr: 1 }, ins = { l: 0, r: 0, t: 0, b: 0 };
  const rnd = rng(20261201);

  /* ---------------- the dots ---------------- */
  // One particle per printed dot. Within every plate, particle k takes the k-th brightest cell, so the brightest dots
  // of whichever plate is showing become the land of the globe and the shafts of the columns.
  const PW = o.grid.w, PH = o.grid.h, N = PW * PH;
  const mk = lit => ({ pos: new Float32Array(N * 3), nrm: new Float32Array(N * 3), size: new Float32Array(N), bright: new Float32Array(N), lit, group: null });
  const S = { scatter: mk(0) };                                    // plus one 'plate:<id>' entry per added plate
  if (full) { S.globe = mk(1); S.columns = mk(1); }
  const rowA = new Float32Array(N).fill(-1), colA = new Float32Array(N).fill(-1), heat0 = new Float32Array(N), heat1 = new Float32Array(N), rand = new Float32Array(N * 4);
  for (let i = 0; i < N * 4; i++) rand[i] = rnd();

  // scatter: where the dots wait before the plate is printed
  for (let k = 0; k < N; k++) {
    const u = rnd() * 2 - 1, th = rnd() * 6.2832, r = 3.2 + rnd() * 3.6, q = Math.sqrt(1 - u * u);
    S.scatter.pos[3 * k] = r * q * Math.cos(th); S.scatter.pos[3 * k + 1] = r * u * .7; S.scatter.pos[3 * k + 2] = r * q * Math.sin(th) - 1.5; S.scatter.nrm[3 * k + 2] = 1;
    S.scatter.bright[k] = .9;
  }
  const plateGroup = new THREE.Object3D(); scene.add(plateGroup);
  let clear = null, usePlate = null;                               // usePlate: the plate id used for layout and ordering
  const plates = new Map();                                        // id to { tone, order, pos, gain, T, key }
  // Every plate faces the camera, and a plate's dots share one brightness, so those arrays are shared between plates.
  // Positions and sizes are allocated when a plate is first laid out.
  let plateNrm = null; const brightBy = new Map();
  function addPlate(id, tone, meta = {}) {
    if (dead) return;
    id = String(id);
    if (!tone || tone.length !== N) throw new Error('plate ' + id + ': tone grid must hold ' + N + ' values');
    if (plates.has(id)) return;                                    // a second add would drop the laid-out target
    const gain = meta.gain == null ? 1 : meta.gain, b = .96 * gain;
    if (!plateNrm) { plateNrm = new Float32Array(N * 3); for (let k = 0; k < N; k++) plateNrm[3 * k + 2] = 1; }
    if (!brightBy.has(b)) brightBy.set(b, new Float32Array(N).fill(b));
    const T = { pos: null, nrm: plateNrm, size: null, bright: brightBy.get(b), lit: 0, group: plateGroup };
    plates.set(id, { tone, order: rankOrder(tone), pos: meta.pos || [.5, .5], gain, T, key: '' });
    S['plate:' + id] = T;
  }
  // A plate covers its host, anchored on its focal point. Returns true when the target arrays were rebuilt.
  function layoutPlate(id) {
    const P = plates.get(id); if (!P || !host) return false;
    const W = size.w, H = size.h, key = W + 'x' + H + (clear ? ':' + clear.x + ',' + clear.y + ',' + clear.w + ',' + clear.h : '');
    if (P.key === key) return false;
    P.key = key;
    const upp = VIS_H / H, L = coverLayout(W, H, PW, PH, P.pos), T = P.T;
    if (!T.pos) { T.pos = new Float32Array(N * 3); T.size = new Float32Array(N); }
    for (let k = 0; k < N; k++) {
      const cell = P.order[k], cx = cell % PW, cy = (cell / PW) | 0, t = P.tone[cell] / 255;
      const px = L.left + (cx + .5) * L.pitch, py = L.top + (cy + .5) * L.pitch;   // host pixels
      T.pos[3 * k] = (px - W / 2) * upp; T.pos[3 * k + 1] = (H / 2 - py) * upp; T.pos[3 * k + 2] = (t - .45) * .34;
      T.size[k] = dotSize(t, L.pitch) * clearScale(px, py, clear) * upp;              // the dots make room for the title
    }
    return true;
  }

  // globe: land as a dot screen on the unit sphere, with a finer screen for the sea
  let nLand = 0, nSea = 0;
  if (full) {
    const landRaw = new Int16Array(bytes(o.land.b64).buffer); nLand = Math.min(o.land.n, N);
    const landIdx = shuffle(Array.from({ length: o.land.n }, (_, i) => i), rnd).slice(0, nLand);
    const seen = new Set(); for (let i = 0; i < o.land.n; i++) seen.add(Math.round(landRaw[2 * i] / 110) + ':' + Math.round(landRaw[2 * i + 1] / 110));
    const sea = []; { const M = 27000, g = Math.PI * (3 - Math.sqrt(5)); for (let i = 0; i < M; i++) { const y = 1 - 2 * (i + .5) / M, lat = Math.asin(y) / DEG, lon = ((i * g / DEG) % 360) - 180; if (!seen.has(Math.round(lat * 100 / 110) + ':' + Math.round(lon * 100 / 110))) sea.push([lat, lon]); } }
    shuffle(sea, rnd);
    nSea = Math.min(sea.length, N - nLand);
    const Gs = S.globe;
    for (let k = 0; k < N; k++) {
      let v, s = 0, b = 0;
      if (k < nLand) { const i = landIdx[k]; v = unit(landRaw[2 * i] / 100, landRaw[2 * i + 1] / 100, 1.003); s = .0114; b = .93; }
      else if (k < nLand + nSea) { const p = sea[k - nLand]; v = unit(p[0], p[1], 1.0005); s = .005; b = .4; }
      else { v = unit(rnd() * 180 - 90, rnd() * 360 - 180, .5); }
      Gs.pos[3 * k] = v[0]; Gs.pos[3 * k + 1] = v[1]; Gs.pos[3 * k + 2] = v[2];
      const l = Math.hypot(v[0], v[1], v[2]); Gs.nrm[3 * k] = v[0] / l; Gs.nrm[3 * k + 1] = v[1] / l; Gs.nrm[3 * k + 2] = v[2] / l;
      Gs.size[k] = s; Gs.bright[k] = b;
    }
  }

  // columns: the group by method table, stood up. Height is weight; the dots on each shaft are the evidence.
  const rows = o.rows || [], colsM = o.cols || [], nSrc = colsM.filter(c => c.kind === 'source').length;
  const colX = c => (c - (colsM.length - 1) / 2) * .215 + (c >= nSrc ? .07 : -.07);
  const nAf = rows.filter(r => r.reg === 'africa').length;
  // The field keeps the depth it has with sixteen rows: more of them stand closer together. A deeper field would be drawn
  // smaller to fit its height, and on a low screen its method labels would lose their room.
  const ROW = .205 * Math.min(1, 15 / Math.max(1, rows.length - 1));
  const rowZ = r => (r - (rows.length - 1) / 2) * ROW + (r >= nAf ? .06 : -.06);
  const cellTop = {};                                               // key -> [x, z, height]
  if (full) { const dots = [], add = (x, y, z, nx, ny, nz, s, b, r, c) => dots.push([x, y, z, nx, ny, nz, s, b, r, c]);
    rows.forEach((g, r) => colsM.forEach((m, c) => {
      const key = g.id + ':' + m.id, ci = o.cells[key], x = colX(c), z = rowZ(r);
      if (!ci) { add(x, 0, z, 0, 1, 0, .009, .3, -1, -1); return; }
      if (ci.out) { for (let j = 0; j < 8; j++) { const a = j / 8 * 6.2832; add(x + Math.cos(a) * .05, .004, z + Math.sin(a) * .05, 0, 1, 0, .013, .9, r, c); } cellTop[key] = [x, z, .03]; return; }
      const h = .185 * ci.w + .03, nr = Math.max(2, Math.round(h / .0205)), rad = .057, hi = ci.reach >= 2 ? 1.22 : 1;
      const b = (ci.mode === 'ring' ? .66 : ci.mode === 'screen' ? .82 : .95) * hi;
      for (let i = 0; i <= nr; i++) {
        if (ci.mode === 'ring' && i % 3 && i !== nr) continue;
        for (let j = 0; j < 12; j++) {
          if (ci.mode === 'screen' && (i + j) % 2) continue;
          const a = j / 12 * 6.2832; add(x + Math.cos(a) * rad, i / nr * h, z + Math.sin(a) * rad, Math.cos(a), 0, Math.sin(a), .0205, b, r, c);
        }
      }
      add(x, h + .004, z, 0, 1, 0, .024, b * 1.05, r, c);
      for (let j = 0; j < 6; j++) { const a = j / 6 * 6.2832; add(x + Math.cos(a) * .031, h + .004, z + Math.sin(a) * .031, 0, 1, 0, .021, b * 1.05, r, c); }
      const q = .09;
      if (ci.reach >= 3) { for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) add(x + i * q / 4, .003, z + j * q / 4, 0, 1, 0, .02, 1.5, r, c); }
      else if (ci.reach === 2) { for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (Math.abs(i) === 4 || Math.abs(j) === 4) add(x + i * q / 4, .003, z + j * q / 4, 0, 1, 0, .017, 1.3, r, c); }
      else if (ci.reach === 1) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) { add(x + sx * q, .003, z + sz * q, 0, 1, 0, .016, 1.05, r, c); add(x + sx * (q - .024), .003, z + sz * q, 0, 1, 0, .013, 1.05, r, c); add(x + sx * q, .003, z + sz * (q - .024), 0, 1, 0, .013, 1.05, r, c); } }
      cellTop[key] = [x, z, h];
    }));
    shuffle(dots, rnd);
    const Cs = S.columns, n = Math.min(dots.length, N);
    for (let k = 0; k < N; k++) {
      if (k < n) { const d = dots[k]; Cs.pos.set([d[0], d[1], d[2]], 3 * k); Cs.nrm.set([d[3], d[4], d[5]], 3 * k); Cs.size[k] = d[6]; Cs.bright[k] = d[7]; rowA[k] = d[8]; colA[k] = d[9]; }
      else { Cs.pos.set([(rnd() - .5) * 3, -.02, (rnd() - .5) * 3], 3 * k); Cs.nrm[3 * k + 1] = 1; }
    } }

  const geo = new THREE.BufferGeometry();
  const attr = (name, n, src) => { const a = new THREE.BufferAttribute(src || new Float32Array(N * n), n); if (!src) a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  attr('position', 3); attr('aFrom', 3); attr('aTo', 3); attr('aNFrom', 3); attr('aNTo', 3); attr('aSizeFrom', 1); attr('aSizeTo', 1); attr('aBrightFrom', 1); attr('aBrightTo', 1);
  attr('aRand', 4, rand); attr('aRow', 1, rowA); attr('aCol', 1, colA);
  const aHeat0 = attr('aHeat0', 1), aHeat1 = attr('aHeat1', 1);
  const I4 = new THREE.Matrix4();
  const dotMat = new THREE.ShaderMaterial({
    vertexShader: DOT_VS, fragmentShader: DOT_FS, transparent: true, depthTest: true, depthWrite: true,
    uniforms: { uMatFrom: { value: new THREE.Matrix4() }, uMatTo: { value: new THREE.Matrix4() }, uT: { value: 1 }, uPx: { value: 1 }, uLitFrom: { value: 0 }, uLitTo: { value: 0 }, uHeatAmt: { value: 0 }, uHeatMix: { value: 1 }, uColsAmt: { value: 0 }, uFade: { value: 1 }, uLight: { value: light }, uSel: { value: new THREE.Vector4(-1, -1, -1, -1) }, uColor: { value: paper } }
  });
  const dots = new THREE.Points(geo, dotMat); dots.frustumCulled = false; dots.renderOrder = 2; scene.add(dots);
  const U = dotMat.uniforms;
  const setBuf = (name, arr) => { const a = geo.getAttribute(name); a.array.set(arr); a.needsUpdate = true; };

  /* ---------------- the globe's own furniture ---------------- */
  // The globe's furniture and the columns' group. A plates-only stage builds none of it.
  let globe = null, ballMat, ball, haloMat, halo, hubOn, hubMat, hubPts, stOn, stMat, stacks, arcOn, arcMat, arcs, colsG = null;
  let hubs = [], hubById = {}, HN = 0, flows = [];
  const stHub = [], arcS = [];
  if (full) {
    globe = new THREE.Object3D(); globe.rotation.order = 'XYZ'; S.globe.group = globe; scene.add(globe);
    ballMat = new THREE.ShaderMaterial({ vertexShader: BALL_VS, fragmentShader: BALL_FS, transparent: true, uniforms: { uA: { value: pal.now.ink3 }, uB: { value: pal.now.rim }, uLight: { value: light }, uOp: { value: 0 } } });
    ball = new THREE.Mesh(new THREE.SphereGeometry(.996, 72, 48), ballMat); ball.renderOrder = 1; globe.add(ball);
    haloMat = new THREE.ShaderMaterial({ vertexShader: BALL_VS, fragmentShader: HALO_FS, transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false, uniforms: { uB: { value: pal.now.rim }, uOp: { value: 0 } } });
    halo = new THREE.Mesh(new THREE.SphereGeometry(1.17, 48, 32), haloMat); halo.renderOrder = 0; globe.add(halo);

    hubs = o.hubs.map((h, i) => ({ h, i, v: unit(h.lat, h.lon, 1), on: 1, onT: 1, sx: 0, sy: 0, vis: false }));
    hubById = Object.fromEntries(hubs.map(h => [h.h.id, h]));
    HN = hubs.length; const hubGeo = new THREE.BufferGeometry();
    { const p = new Float32Array(HN * 3), w = new Float32Array(HN), k = new Float32Array(HN), ph = new Float32Array(HN);
      hubs.forEach((h, i) => { p.set(h.v.map(x => x * 1.014), 3 * i); w[i] = h.h.w; k[i] = h.h.kind === 'convert' ? 1 : h.h.kind === 'move' ? 2 : 0; ph[i] = rnd(); });
      hubGeo.setAttribute('position', new THREE.BufferAttribute(p, 3)); hubGeo.setAttribute('aW', new THREE.BufferAttribute(w, 1)); hubGeo.setAttribute('aKind', new THREE.BufferAttribute(k, 1)); hubGeo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1)); }
    hubOn = new THREE.BufferAttribute(new Float32Array(HN).fill(1), 1); hubOn.setUsage(THREE.DynamicDrawUsage); hubGeo.setAttribute('aOn', hubOn);
    hubMat = new THREE.ShaderMaterial({ vertexShader: HUB_VS, fragmentShader: HUB_FS, transparent: true, depthWrite: false, uniforms: { uHubPx: { value: 30 }, uTime: { value: 0 }, uOp: { value: 0 }, uColor: { value: paper }, uInk: { value: pal.now.ink4 } } });
    hubPts = new THREE.Points(hubGeo, hubMat); hubPts.frustumCulled = false; hubPts.renderOrder = 5; globe.add(hubPts);

    // a short stack of dots stands on each place; taller stacks for heavier links
    const stP = [], stS = [], stOff = [];
    hubs.forEach((h, i) => { const n = 2 + h.h.w, off = rnd(); for (let k = 0; k < n; k++) { const r = 1.034 + k * .0175; stP.push(h.v[0] * r, h.v[1] * r, h.v[2] * r); stS.push(k / 9); stOff.push(off); stHub.push(i); } });
    const stGeo = new THREE.BufferGeometry(); stOn = new THREE.BufferAttribute(new Float32Array(stS.length).fill(1), 1); stOn.setUsage(THREE.DynamicDrawUsage);
    stGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(stP), 3)); stGeo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(stS), 1)); stGeo.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(stOff), 1)); stGeo.setAttribute('aOn', stOn);
    stMat = new THREE.ShaderMaterial({ vertexShader: ARC_VS, fragmentShader: ARC_FS, transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uArcPx: { value: 3 }, uOp: { value: 0 }, uColor: { value: paper } } });
    stacks = new THREE.Points(stGeo, stMat); stacks.frustumCulled = false; stacks.renderOrder = 4; globe.add(stacks);

    const end = v => typeof v === 'string' ? hubById[v].v : unit(v[0], v[1], 1);
    flows = o.flows.map((f, j) => ({ f, j, a: end(f.a), b: end(f.b), on: 1, onT: 1, n: 0, start: 0 }));
    const arcP = [], arcOff = [];
    flows.forEach(fl => {
      const a = new THREE.Vector3(...fl.a), b = new THREE.Vector3(...fl.b), om = Math.max(a.angleTo(b), 1e-4), n = clamp(Math.round(om / .0105), 7, 240), alt = Math.min(.3, .46 * om) + .004, off = rnd();
      fl.start = arcP.length / 3; fl.n = n + 1;
      for (let i = 0; i <= n; i++) {
        const s = i / n, k0 = Math.sin((1 - s) * om) / Math.sin(om), k1 = Math.sin(s * om) / Math.sin(om), r = 1.012 + alt * Math.sin(Math.PI * s);
        arcP.push((a.x * k0 + b.x * k1) * r, (a.y * k0 + b.y * k1) * r, (a.z * k0 + b.z * k1) * r); arcS.push(s); arcOff.push(off);
      }
      fl.mid = [(fl.a[0] + fl.b[0]) / 2, (fl.a[1] + fl.b[1]) / 2, (fl.a[2] + fl.b[2]) / 2];
    });
    const arcGeo = new THREE.BufferGeometry(); arcOn = new THREE.BufferAttribute(new Float32Array(arcS.length).fill(1), 1); arcOn.setUsage(THREE.DynamicDrawUsage);
    arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arcP), 3)); arcGeo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(arcS), 1)); arcGeo.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(arcOff), 1)); arcGeo.setAttribute('aOn', arcOn);
    arcMat = new THREE.ShaderMaterial({ vertexShader: ARC_VS, fragmentShader: ARC_FS, transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uArcPx: { value: 3 }, uOp: { value: 0 }, uColor: { value: paper } } });
    arcs = new THREE.Points(arcGeo, arcMat); arcs.frustumCulled = false; arcs.renderOrder = 3; globe.add(arcs);

    colsG = new THREE.Object3D(); colsG.rotation.order = 'XYZ'; S.columns.group = colsG; scene.add(colsG);
  }

  /* ---------------- render chain ---------------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .4, .5, 1.0); composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* ---------------- state ---------------- */
  const G = { lon: 18, lat: 10, zoom: 1, lonT: 18, latT: 10, zoomT: 1, rpx: 200, base: 1 };
  // The field of columns turns so its front left corner is the nearest: the rows then step back to the left, and the
  // labels on the left edge and under the front edge stand clear of the shafts in front of them.
  const YAW = .33, K = { yaw: YAW, tilt: 1.0, yawT: YAW, tiltT: 1.0, zoom: 1, zoomT: 1, base: 1 };
  // Left alone, the field sways about its turn by up to SWAY radians, once in about thirty seconds.
  const SWAY = .05, sway = t => reduced ? 0 : Math.sin(t * .21) * SWAY;
  // The field at rest seen straight on at scale 1: its height, from the front edge where the method labels hang to the
  // tallest shaft, and how far the middle of that height stands above the field's origin; edge holds how far each
  // method label's anchor on the front edge stands above the lowest point.
  const fieldRest = { h: 1, mid: 0, edge: [] };
  if (full) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(K.tiltT, YAW, 0, 'XYZ')), v = new THREE.Vector3(), ys = [];
    const xa = colX(0) - .1, xb = colX(colsM.length - 1) + .1, za = rowZ(0) - .1, zb = rowZ(rows.length - 1) + .2;
    for (const [x, y, z] of [[xa, 0, za], [xb, 0, za], [xa, 0, zb], [xb, 0, zb], ...Object.values(cellTop).map(c => [c[0], c[2], c[1]])]) ys.push(v.set(x, y, z).applyMatrix4(m).y);
    const lo = Math.min(...ys), hi = Math.max(...ys); fieldRest.h = hi - lo; fieldRest.mid = (hi + lo) / 2;
    fieldRest.edge = colsM.map((c, i) => v.set(colX(i), 0, zb).applyMatrix4(m).y - lo);
  }
  let cur = 'scatter', target = 'scatter', morphT = 1, morphDur = 1, morphing = false, fromG = null, toG = null;
  let sel = { type: 'none' }, heatMix = 1, time = 0, lastTouch = -99, running = false, visible = true, hoverId = null, raf = 0;
  const ptr = { x: 0, y: 0, nx: 0, ny: 0, tx: 0, ty: 0, down: false, moved: 0, lx: 0, ly: 0 };
  const match = s => s.type === 'none' ? () => true : s.type === 'hub' ? (hubById[s.h] ? k => hubById[s.h].h.cells.includes(k) : () => false) : k => { const [g, m] = k.split(':'); return s.type === 'cell' ? g === s.g && m === s.m : s.type === 'group' ? g === s.g : m === s.m; };
  const isPlate = name => name.startsWith('plate:');
  // How much of the globe and of the columns is in the picture. A morph starts from whatever was showing when it began,
  // so an interrupted morph does not make the globe furniture or the column highlights jump.
  const presFrom = { globe: 0, columns: 0 };
  const presence = name => morphing ? presFrom[name] + ((target === name ? 1 : 0) - presFrom[name]) * smooth(morphT) : (cur === name ? 1 : 0);

  // The per-frame dot uniforms, from the current state. The frame and the bake both read them from here.
  function syncUniforms() {
    U.uMatFrom.value.copy(fromG ? fromG.matrixWorld : I4); U.uMatTo.value.copy(toG ? toG.matrixWorld : I4);
    U.uT.value = morphT; U.uHeatMix.value = smooth(heatMix);
    U.uHeatAmt.value = presence('globe'); U.uColsAmt.value = presence('columns');
  }

  // Bake: work out each dot's place, size and brightness on the CPU exactly as DOT_VS does for the frame in view, and
  // write them as the from-buffers in world space. The next morph then starts where the dots are.
  function bake() {
    syncUniforms();
    const t0 = U.uT.value, MF = U.uMatFrom.value.elements, MT = U.uMatTo.value.elements, Lx = light.x, Ly = light.y, Lz = light.z;
    const lf = U.uLitFrom.value, lt = U.uLitTo.value, hm = U.uHeatMix.value, ha = U.uHeatAmt.value;
    const scF = Math.hypot(MF[0], MF[1], MF[2]), scT = Math.hypot(MT[0], MT[1], MT[2]);
    const g = n => geo.getAttribute(n).array;
    const fa = g('aFrom'), ta = g('aTo'), nfa = g('aNFrom'), nta = g('aNTo'), sfa = g('aSizeFrom'), sta = g('aSizeTo'), bfa = g('aBrightFrom'), bta = g('aBrightTo');
    const h0 = aHeat0.array, h1 = aHeat1.array;
    for (let k = 0; k < N; k++) {
      const i = 3 * k;
      let t = clamp((t0 - rand[4 * k] * .32) / .68, 0, 1);
      t = t * t * t * (t * (t * 6 - 15) + 10);
      const fx = fa[i], fy = fa[i + 1], fz = fa[i + 2], tx = ta[i], ty = ta[i + 1], tz = ta[i + 2];
      const ax0 = MF[0] * fx + MF[4] * fy + MF[8] * fz + MF[12], ay0 = MF[1] * fx + MF[5] * fy + MF[9] * fz + MF[13], az0 = MF[2] * fx + MF[6] * fy + MF[10] * fz + MF[14];
      const bx = MT[0] * tx + MT[4] * ty + MT[8] * tz + MT[12], by = MT[1] * tx + MT[5] * ty + MT[9] * tz + MT[13], bz = MT[2] * tx + MT[6] * ty + MT[10] * tz + MT[14];
      let px = ax0 + (bx - ax0) * t, py = ay0 + (by - ay0) * t, pz = az0 + (bz - az0) * t;
      if (t > 0 && t < 1) {                                        // the two arc terms; both vanish at t 0 and 1
        const arc = Math.sin(3.14159265 * t);
        let ux = rand[4 * k + 1] - .5, uy = rand[4 * k + 2] - .5, uz = rand[4 * k + 3] - .5; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
        const vx = bx - ax0, vy = by - ay0, vz = bz - az0, vl = Math.min(Math.hypot(vx, vy, vz), 2);
        px += (uy * vz - uz * vy) * .3 * arc + ux * .09 * arc * vl;
        py += (uz * vx - ux * vz) * .3 * arc + uy * .09 * arc * vl;
        pz += (ux * vy - uy * vx) * .3 * arc + uz * .09 * arc * vl;
      }
      const nfx = nfa[i], nfy = nfa[i + 1], nfz = nfa[i + 2], ntx = nta[i], nty = nta[i + 1], ntz = nta[i + 2];
      const n0x = MF[0] * nfx + MF[4] * nfy + MF[8] * nfz, n0y = MF[1] * nfx + MF[5] * nfy + MF[9] * nfz, n0z = MF[2] * nfx + MF[6] * nfy + MF[10] * nfz;
      const n1x = MT[0] * ntx + MT[4] * nty + MT[8] * ntz, n1y = MT[1] * ntx + MT[5] * nty + MT[9] * ntz, n1z = MT[2] * ntx + MT[6] * nty + MT[10] * ntz;
      let nx = n0x + (n1x - n0x) * t, ny = n0y + (n1y - n0y) * t, nz = n0z + (n1z - n0z) * t + 1e-4; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const lit = clamp((nx * Lx + ny * Ly + nz * Lz) * .5 + .5, 0, 1), litAmt = lf + (lt - lf) * t;
      const heat = (h0[k] + (h1[k] - h0[k]) * hm) * ha, sc = scF + (scT - scF) * t;
      // The shader multiplies size by (1 + .4 heat) and brightness by (lit term + .42 heat) after the bake too, with the
      // from lighting at 0; the baked values are set so that both come out as they are now.
      sfa[k] = (sfa[k] + (sta[k] - sfa[k]) * t) * sc * (1 + (.4 + .82 * lit - 1) * litAmt);
      bfa[k] = (bfa[k] + (bta[k] - bfa[k]) * t) * (1 + (.46 + .56 * lit - 1) * litAmt + heat * .42) / (1 + heat * .42);
      fa[i] = px; fa[i + 1] = py; fa[i + 2] = pz; nfa[i] = nx; nfa[i + 1] = ny; nfa[i + 2] = nz;
    }
    for (const n of ['aFrom', 'aNFrom', 'aSizeFrom', 'aBrightFrom']) geo.getAttribute(n).needsUpdate = true;
    U.uLitFrom.value = 0; fromG = null;
  }

  function samePalette(p) { return PAL_KEYS.every(k => p[k] != null && tmpC.set(p[k]).equals(pal.to[k])); }
  function applyPalette() { const s = smooth(palT); for (const k of PAL_KEYS) pal.now[k].lerpColors(pal.from[k], pal.to[k], s); }
  // Fade from the colours on screen to p over dur seconds, eased like a morph. Missing keys keep their colour.
  function setPalette(p, dur) {
    if (!p || samePalette(p)) return;
    for (const k of PAL_KEYS) { pal.from[k].copy(pal.now[k]); if (p[k] != null) pal.to[k].set(p[k]); }
    palDur = dur; palT = reduced || !(dur > 0) ? 1 : 0; applyPalette(); kick();
  }

  // Morph to a target. force restarts a morph to the same target from where the dots are (used after a relayout).
  function go(to, dur, p, force) {
    const B = S[to]; if (dead || !B || !B.pos) return false;     // a plate is shown only once laid out
    const moving = force || to !== target;
    setPalette(p, moving ? dur : .9);
    if (!moving) return true;
    const pres = { globe: presence('globe'), columns: presence('columns') };
    if (morphing) bake();                                          // cur stays the last shape that settled
    else { const A = S[cur]; setBuf('aFrom', A.pos); setBuf('aNFrom', A.nrm); setBuf('aSizeFrom', A.size); setBuf('aBrightFrom', A.bright); U.uLitFrom.value = A.lit; fromG = A.group; }
    Object.assign(presFrom, pres);
    setBuf('aTo', B.pos); setBuf('aNTo', B.nrm); setBuf('aSizeTo', B.size); setBuf('aBrightTo', B.bright);
    U.uLitTo.value = B.lit; toG = B.group;
    target = to; morphDur = dur;
    if (reduced) {                                                 // no motion: land on the target at once
      morphT = 1; morphing = false; cur = to; fromG = toG;
      Promise.resolve().then(() => { if (o.onPhase && cur === to) o.onPhase(to); });
    } else { morphT = 0; morphing = true; }
    kick();
    return true;
  }
  const durTo = to => isPlate(to) ? 1.9 : 2.0;
  // The plate in use was laid out again (new host size or new clear area): point the dots at the new places. A running
  // morph keeps its progress, so a host that resizes on every frame does not hold the dots back.
  function refreshPlate() {
    if (!layoutPlate(usePlate)) return;
    const id = 'plate:' + usePlate, T = S[id];
    if (target === id) { setBuf('aTo', T.pos); setBuf('aSizeTo', T.size); }
  }

  function heatFor(arr) {
    const none = sel.type === 'none', lit = hubs.filter(h => h.onT > .5), s2 = 2 * .042 * .042, P = S.globe.pos;
    for (let k = 0; k < nLand; k++) {
      const x = P[3 * k], y = P[3 * k + 1], z = P[3 * k + 2]; let v = 0;
      for (const h of lit) { const d = x * h.v[0] + y * h.v[1] + z * h.v[2]; if (d < .978) continue; const ang2 = 2 * (1.003 - d); v += (h.h.w / 4) * Math.exp(-ang2 / s2); }
      arr[k] = (1 - Math.exp(-1.6 * v)) * (none ? .5 : 1);
    }
  }
  function applySel(first) {
    if (!full) return;                                             // a selection lights only the globe and the columns
    const f = match(sel), none = sel.type === 'none';
    hubs.forEach(h => { h.onT = none || h.h.cells.some(f) ? 1 : 0; });
    flows.forEach(fl => { fl.onT = none || f(fl.f.cell) ? 1 : 0; });
    const h0 = aHeat0.array, h1 = aHeat1.array;
    if (first) { heatFor(h1); h0.set(h1); heatMix = 1; } else { for (let k = 0; k < nLand; k++) h0[k] = h0[k] + (h1[k] - h0[k]) * heatMix; heatFor(h1); heatMix = reduced ? 1 : 0; }
    aHeat0.needsUpdate = true; aHeat1.needsUpdate = true;
    // camera
    const lit = hubs.filter(h => h.onT > .5);
    if (!none && lit.length) {
      let focus = lit; if (sel.type === 'hub' && hubById[sel.h]) focus = [hubById[sel.h]];
      const c = new THREE.Vector3(); focus.forEach(h => c.add(new THREE.Vector3(...h.v))); c.normalize();
      let ext = 0; lit.forEach(h => { ext = Math.max(ext, c.angleTo(new THREE.Vector3(...h.v))); });
      if (sel.type === 'hub') ext = Math.min(ext, .12);
      G.latT = clamp(Math.asin(c.y) / DEG, -62, 62); G.lonT = Math.atan2(c.x, c.z) / DEG;
      G.zoomT = clamp(.55 / (ext + .2), 1, sel.type === 'hub' ? 2.1 : 2);
    } else if (none) G.zoomT = 1;
    // columns
    const r = rows.findIndex(g => g.id === sel.g), c = colsM.findIndex(m => m.id === sel.m);
    U.uSel.value.x = sel.type === 'cell' || sel.type === 'group' ? r : -1; U.uSel.value.y = sel.type === 'cell' || sel.type === 'method' ? c : -1;
    kick();
  }

  /* ---------------- labels ---------------- */
  const labEl = o.labels, labs = new Map();
  const lab = (id, text, cls) => { let e = labs.get(id); if (!e) { e = document.createElement('span'); e.className = 'slab ' + cls; e.textContent = text; labEl.appendChild(e); labs.set(id, e); } return e; };
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const toScreen = (v, group, out) => { tmp.set(v[0], v[1], v[2]).applyMatrix4(group.matrixWorld); const wz = tmp.z, wx = tmp.x, wy = tmp.y; tmp.project(camera); out.x = (tmp.x * .5 + .5) * size.w; out.y = (-tmp.y * .5 + .5) * size.h; out.wx = wx; out.wy = wy; out.wz = wz; return out; };
  const hitR = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  let meas; const textW = t => { meas = meas || document.createElement('canvas').getContext('2d'); meas.font = '600 12.5px Archivo'; return meas.measureText(t).width; };
  const scr = {};
  // The width of a row or method label, measured once the page's fonts are in.
  const widths = new Map(), fontsIn = () => !document.fonts || document.fonts.status === 'loaded';
  const labW = t => { let w = widths.get(t); if (w == null) { w = textW(t); if (fontsIn()) widths.set(t, w); } return w; };
  // The room the method labels need below their anchor on the front edge: the drop of the slanted line and a margin.
  const colNeed = m => (labW(m.short) + 6) * COL_SIN + 8;
  // Whether the rows and the methods have room for their labels. Decided from the field at rest (its turn, tilt and
  // zoom as last set) and at both ends of its sway, so a set never comes and goes as the field sways; decided again
  // only when the size, the overlay, the rest pose or the fonts change. A set has room where its lines stand far
  // enough apart, the rows' level lines and the method labels' slanted lines measured across their slant between the
  // two farthest (closest set) neighbours, and where every label of the set ends inside the room the overlay leaves.
  const restG = new THREE.Object3D(); restG.rotation.order = 'XYZ';
  let roomKey = '', roomR = false, roomC = false;
  function labelRoom() {
    const key = [size.w, size.h, ins.l, ins.r, ins.t, ins.b, K.yawT, K.tiltT, K.zoomT, K.base, fontsIn()].join();
    if (key === roomKey) return;
    roomKey = key; roomR = roomC = true;
    const x0 = colX(0) - .22, z1 = rowZ(rows.length - 1) + .2, nc = colsM.length;
    restG.position.copy(colsG.position); restG.scale.setScalar(K.base * K.zoomT);
    for (const s of reduced ? [0] : [-SWAY, 0, SWAY]) {
      restG.rotation.set(K.tiltT, K.yawT + s, 0); restG.updateMatrixWorld(true);
      const ry0 = toScreen([x0, 0, rowZ(0)], restG, scr).y, ry1 = toScreen([x0, 0, rowZ(1)], restG, scr).y;
      if (Math.abs(ry1 - ry0) < 13.5 || rows.some((g, r) => toScreen([x0, 0, rowZ(r)], restG, scr).x - labW(g.n) < ins.l + 4)) roomR = false;
      toScreen([colX(nc - 2), 0, z1], restG, scr); const cx0 = scr.x, cy0 = scr.y; toScreen([colX(nc - 1), 0, z1], restG, scr);
      if (Math.abs((scr.y - cy0) * COL_COS - (scr.x - cx0) * COL_SIN) < 13.5 || colsM.some((m, c) => { toScreen([colX(c), 0, z1], restG, scr); return scr.x + (labW(m.short) + 6) * COL_COS > size.w - ins.r - 4 || scr.y + colNeed(m) > size.h - ins.b; })) roomC = false;
    }
  }
  function updateLabels() {
    const used = new Set(), gp = presence('globe'), kp = presence('columns'), placed = [];
    if (gp > .9 && !morphing) {
      const cz = globe.position.z, R = G.base * G.zoom;
      for (const h of hubs) { toScreen(h.v.map(x => x * 1.014), globe, scr); h.sx = scr.x; h.sy = scr.y; h.vis = (scr.wz - cz) > R * .14 && scr.x > 0 && scr.x < size.w && scr.y > 0 && scr.y < size.h; }
      const want = hubs.filter(h => h.vis && ((sel.type !== 'none' && h.onT > .5) || h.h.id === hoverId)).sort((a, b) => (b.h.id === hoverId) - (a.h.id === hoverId) || b.h.w - a.h.w).slice(0, 14);
      for (const h of want) {
        const w = textW(h.h.n) + 16, c = [[h.sx + 16, h.sy - 11, h.sx + 16 + w, h.sy + 11], [h.sx - 16 - w, h.sy - 11, h.sx - 16, h.sy + 11], [h.sx - w / 2, h.sy - 38, h.sx + w / 2, h.sy - 16], [h.sx - w / 2, h.sy + 16, h.sx + w / 2, h.sy + 38]];
        const ok = r => r[0] > ins.l + 4 && r[2] < size.w - ins.r - 4 && r[1] > 4 && r[3] < size.h - 4 && !placed.some(q => hitR(q, r)) && !want.some(o2 => o2 !== h && hitR([o2.sx - 11, o2.sy - 11, o2.sx + 11, o2.sy + 11], r));
        const r = c.find(ok) || (h.h.id === hoverId ? c[0] : null); if (!r) continue;
        placed.push(r); const e = lab('h' + h.h.id, h.h.n, 'place'); e.style.transform = `translate(${r[0].toFixed(1)}px,${r[1].toFixed(1)}px)`; used.add('h' + h.h.id);
      }
      if (sel.type !== 'none') for (const fl of flows) {
        if (fl.onT < .5) continue;
        for (const [name, v] of [[fl.f.end, fl.b], [fl.f.start, fl.a]]) {
          if (!name) continue; toScreen(v.map(x => x * 1.014), globe, scr); if ((scr.wz - cz) < R * .14) continue;
          const w = textW(name) + 14, r = [scr.x + 9, scr.y - 10, scr.x + 9 + w, scr.y + 10]; if (placed.some(q => hitR(q, r)) || r[2] > size.w - ins.r || r[0] < ins.l) continue;
          placed.push(r); const id = 'e' + fl.j + name, e = lab(id, name, 'end'); e.style.transform = `translate(${r[0].toFixed(1)}px,${r[1].toFixed(1)}px)`; used.add(id);
        }
      }
    }
    if (kp > .9 && !morphing) {
      labelRoom();
      const x0 = colX(0) - .22, z1 = rowZ(rows.length - 1) + .2, hr = U.uSel.value.z, hc = U.uSel.value.w;
      // A row or method picked or pointed at shows even when its set has no room, kept inside the room the overlay leaves.
      // A row label moved in from its row's end can stand over the columns, so it takes the ground of the other labels
      // (class held, 16px of padding, which the move allows for).
      rows.forEach((g, r) => { const isCur = sel.g === g.id && (sel.type === 'group' || sel.type === 'cell'); if (!roomR && !isCur && r !== hr) return; toScreen([x0, 0, rowZ(r)], colsG, scr); const need = ins.l + 4 + labW(g.n), held = scr.x < need, x = held ? need + 16 : scr.x, id = 'r' + g.id, e = lab(id, g.n, 'row'); e.style.transform = `translate(${x.toFixed(1)}px,${scr.y.toFixed(1)}px) translate(-100%,-50%)`; e.classList.toggle('cur', sel.g === g.id && (sel.type === 'group' || sel.type === 'cell')); e.classList.toggle('held', held); used.add(id); });
      colsM.forEach((m, c) => { const isCur = sel.m === m.id && (sel.type === 'method' || sel.type === 'cell'); if (!roomC && !isCur && c !== hc) return; toScreen([colX(c), 0, z1], colsG, scr); const w = labW(m.short) + 6, x = Math.min(scr.x, size.w - ins.r - 4 - w * COL_COS), y = Math.min(scr.y, size.h - ins.b - 8 - w * COL_SIN), id = 'c' + m.id, e = lab(id, m.short, 'col'); e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${COL_ROT}deg)`; e.classList.toggle('cur', sel.m === m.id && (sel.type === 'method' || sel.type === 'cell')); used.add(id); });
    }
    for (const [id, e] of labs) e.style.display = used.has(id) ? '' : 'none';
  }

  /* ---------------- frame ---------------- */
  function layout() {
    if (!full) return;
    const W = size.w, H = size.h, upp = VIS_H / H, aw = Math.max(140, W - ins.l - ins.r), ah = Math.max(140, H - ins.t - ins.b), cx = ins.l + aw / 2, cy = ins.t + ah / 2;
    G.rpx = W / H < .9 ? Math.min(aw * .62, ah * .44) : Math.min(aw * .45, ah * .45); G.base = G.rpx * upp;
    globe.position.set((cx - W / 2) * upp, (H / 2 - cy) * upp, 0);
    // The field at rest fills the height it is given, less the room its method labels take below the front edge, and
    // the two together stand in the middle of that height. Beside a rail on the left (an inset there) the field stands a
    // little right of the middle, to leave its row labels room; with nothing on its left it stands in the middle.
    // The room below is what the method label that reaches lowest needs, worked out at the scale the field would have
    // with a first guess of that room, and a little more for the sway.
    const scale = room => Math.min(aw * .93 / 4.5, (ah - room) * .94 / fieldRest.h);
    const p0 = scale(COL_ROOM), room = Math.max(COL_ROOM / 2, ...colsM.map((m, c) => colNeed(m) - fieldRest.edge[c] * p0)) + 4;
    const p = scale(room), fh = fieldRest.h * p, top = ins.t + Math.max(0, (ah - fh - room) / 2);
    K.base = p * upp;
    colsG.position.set((cx - W / 2) * upp + (ins.l > 0 ? aw * upp * .045 : 0), (H / 2 - (top + fh / 2 + fieldRest.mid * p)) * upp, 0);
  }
  let dprCap = 2, perfN = 0, perfT = 0, perfCount = 0, slowSent = false, resizeDue = false;
  const slowSteps = [];                                            // [step, counted frame] for each step the guard took
  function resize() {
    if (dead || !host) return;
    resizeDue = false;
    const r = host.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)), dpr = Math.min(window.devicePixelRatio || 1, dprCap, Math.max(1, Math.sqrt(3.4e6 / (w * h))));
    if (w === size.w && h === size.h && dpr === size.dpr) return;
    size.w = w; size.h = h; size.dpr = dpr;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); composer.setPixelRatio(dpr); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    U.uPx.value = h * dpr / (2 * Math.tan(FOV / 2 * DEG));
    layout(); refreshPlate();
    kick();
  }
  // A resize inside a frame: resize() kicks, and a kick with no frame queued starts the clock again as after a pause.
  // Inside a frame the clock is running, so the time of the last frame is put back.
  function resizeInFrame() { const l = last; resize(); last = l; }
  const K_SMOOTH = (v, t, k, dt) => v + (t - v) * (1 - Math.exp(-dt * k));
  let last = 0, idleFrames = 0, frames = 0, msAvg = 0, hold = false;
  function frame(now) {
    raf = 0; if (!running || dead) return;
    if (resizeDue) resizeInFrame();                                // at most one relayout per frame, however often the host resizes
    const raw = last ? (now - last) / 1000 : .016, dt = hold ? 0 : Math.min(.05, raw); last = now; if (!reduced) time += dt;
    msAvg = msAvg ? msAvg + (Math.min(raw, .5) * 1000 - msAvg) * .05 : Math.min(raw, .5) * 1000;
    // A slow machine gets a lighter picture: first fewer pixels, then no glow, then no live scene at all. Every frame
    // counts, clamped at half a second; a hidden tab cancels the loop and kick() restarts the clock, so a pause is not a
    // slow frame.
    if (o.adaptive !== false && !reduced && cur !== 'scatter') {
      perfN++; perfCount++; perfT += Math.min(raw, .5);
      if (perfN >= 90) {
        const avg = perfT / perfN; perfN = 0; perfT = 0;
        if (avg > .045) {
          if (dprCap > 1 && size.dpr > 1) { dprCap = Math.max(1, size.dpr - .5); slowSteps.push(['dpr', perfCount]); resizeInFrame(); }
          else if (bloom.enabled) { bloom.enabled = false; slowSteps.push(['bloom', perfCount]); }
          else if (!slowSent) { slowSent = true; slowSteps.push(['slow', perfCount]); die(); if (o.onSlow) o.onSlow(); return; }
        }
      }
    }
    if (palT < 1) { palT = Math.min(1, palT + dt / palDur); applyPalette(); }
    if (morphing) { morphT = Math.min(1, morphT + dt / morphDur); if (morphT >= 1) { morphing = false; cur = target; fromG = toG; if (o.onPhase) o.onPhase(cur); } }
    heatMix = Math.min(1, heatMix + dt / .9);
    // plate: tilts with the pointer and breathes when left alone
    ptr.nx = K_SMOOTH(ptr.nx, ptr.tx, 3.5, dt); ptr.ny = K_SMOOTH(ptr.ny, ptr.ty, 3.5, dt);
    plateGroup.rotation.y = ptr.nx * .11 + Math.sin(time * .33) * .028; plateGroup.rotation.x = ptr.ny * .07 + Math.sin(time * .26) * .014;
    let dl = 0, moving = false;
    if (full) {
      // globe
      const idle = time - lastTouch > 5 && sel.type === 'none' && !ptr.down && !reduced;
      if (idle && cur === 'globe') { G.lonT = 42 + 40 * Math.sin(time * .055); G.latT = 12 + 6 * Math.sin(time * .037); }
      dl = ((G.lonT - G.lon + 540) % 360) - 180; G.lon += dl * (1 - Math.exp(-dt * (idle ? .8 : 3.2))); G.lat = K_SMOOTH(G.lat, G.latT, idle ? .8 : 3.2, dt); G.zoom = K_SMOOTH(G.zoom, G.zoomT, 2.6, dt);
      globe.rotation.x = G.lat * DEG; globe.rotation.y = -G.lon * DEG; globe.scale.setScalar(G.base * G.zoom);
      // columns
      K.yaw = K_SMOOTH(K.yaw, K.yawT + sway(time), 3, dt); K.tilt = K_SMOOTH(K.tilt, K.tiltT, 3, dt); K.zoom = K_SMOOTH(K.zoom, K.zoomT, 3, dt);
      colsG.rotation.x = K.tilt; colsG.rotation.y = K.yaw; colsG.scale.setScalar(K.base * K.zoom);
    }
    scene.updateMatrixWorld(true);
    syncUniforms();
    if (full) {
      const gp = U.uHeatAmt.value, gx = clamp((gp - .55) / .45, 0, 1);
      ballMat.uniforms.uOp.value = clamp((gp - .35) / .5, 0, 1); ball.visible = gp > .36; ballMat.depthWrite = gp > .8; haloMat.uniforms.uOp.value = gx * .9; halo.visible = gx > 0;
      hubMat.uniforms.uOp.value = gx; arcMat.uniforms.uOp.value = gx; stMat.uniforms.uOp.value = gx; hubPts.visible = arcs.visible = stacks.visible = gx > 0;
      hubMat.uniforms.uTime.value = time; arcMat.uniforms.uTime.value = time; stMat.uniforms.uTime.value = time * 1.6;
      hubMat.uniforms.uHubPx.value = clamp(G.rpx * .1, 22, 36) * Math.pow(G.zoom, .32) * size.dpr; arcMat.uniforms.uArcPx.value = clamp(G.rpx * .0105, 2.4, 3.6) * Math.pow(G.zoom, .4) * size.dpr; stMat.uniforms.uArcPx.value = arcMat.uniforms.uArcPx.value * 1.25;
      for (const h of hubs) { const v = K_SMOOTH(h.on, h.onT, 6, dt); if (Math.abs(v - h.on) > .002) moving = true; h.on = Math.abs(v - h.onT) < .004 ? h.onT : v; hubOn.array[h.i] = h.on; }
      for (let k = 0; k < stHub.length; k++) stOn.array[k] = hubs[stHub[k]].on;
      hubOn.needsUpdate = true; stOn.needsUpdate = true;
      for (const fl of flows) { const v = K_SMOOTH(fl.on, fl.onT, 6, dt); if (Math.abs(v - fl.on) > .002) { fl.on = Math.abs(v - fl.onT) < .004 ? fl.onT : v; arcOn.array.fill(fl.on, fl.start, fl.start + fl.n); arcOn.needsUpdate = true; moving = true; } }
      updateLabels();
    }
    composer.render(); frames++;
    // keep drawing while anything moves; in reduced motion, stop once the picture is still
    const settling = morphing || palT < 1 || heatMix < 1 || moving || Math.abs(G.zoom - G.zoomT) > .002 || Math.abs(dl) > .02 || Math.abs(G.lat - G.latT) > .02 || Math.abs(K.yaw - K.yawT) > .08 || ptr.down;
    idleFrames = settling ? 0 : idleFrames + 1;
    if (visible && !raf && (!reduced || idleFrames < 3)) raf = requestAnimationFrame(frame);   // a resize in this frame may have queued one
  }
  function kick() { idleFrames = 0; if (running && !dead && visible && !raf) { last = 0; raf = requestAnimationFrame(frame); } }
  // Once the context is lost or the machine proved too slow, the stage draws nothing more and every method does nothing.
  let dead = false;
  function die() { dead = true; running = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  /* ---------------- pointer ---------------- */
  const local = e => { const r = canvas.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top; ptr.tx = clamp(ptr.x / r.width * 2 - 1, -1, 1); ptr.ty = clamp(ptr.y / r.height * 2 - 1, -1, 1); };
  function pick(x, y) {
    if (morphing) return null;
    if (cur === 'globe') { let best = null, bd = 22; for (const h of hubs) { if (!h.vis) continue; const d = Math.hypot(h.sx - x, h.sy - y) - (h.onT > .5 ? 4 : 0); if (d < bd) { bd = d; best = h; } } return best ? { type: 'hub', id: best.h.id, x: best.sx, y: best.sy } : null; }
    if (cur === 'columns') {
      let best = null, bd = 17;
      for (const key in cellTop) { const c = cellTop[key]; toScreen([c[0], 0, c[1]], colsG, scr); const ax = scr.x, ay = scr.y; toScreen([c[0], c[2], c[1]], colsG, scr); const bx = scr.x, by = scr.y, vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy || 1, t = clamp(((x - ax) * vx + (y - ay) * vy) / L, 0, 1), d = Math.hypot(x - ax - vx * t, y - ay - vy * t); if (d < bd) { bd = d; best = { type: 'cell', id: key, x: bx, y: by }; } }
      return best;
    }
    return null;
  }
  function hover(p) {
    if (dead) return;
    const id = p ? p.id : null; canvas.style.cursor = p ? 'pointer' : (isPlate(cur) ? 'default' : 'grab');
    if (id === hoverId) return; hoverId = id;
    if (cur === 'columns') { const [g, m] = (id || ':').split(':'); U.uSel.value.z = id ? rows.findIndex(r => r.id === g) : -1; U.uSel.value.w = id ? colsM.findIndex(c => c.id === m) : -1; }
    if (o.onHover) o.onHover(p); kick();
  }
  canvas.addEventListener('pointerdown', e => { if (dead) return; local(e); if (isPlate(cur) || cur === 'scatter') { if (full && o.onPick) o.onPick({ type: 'plate' }); return; } ptr.down = true; ptr.moved = 0; ptr.lx = e.clientX; ptr.ly = e.clientY; lastTouch = time; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ } canvas.style.cursor = 'grabbing'; kick(); });
  canvas.addEventListener('pointermove', e => {
    if (dead) return;
    local(e);
    if (ptr.down) {
      const dx = e.clientX - ptr.lx, dy = e.clientY - ptr.ly; ptr.lx = e.clientX; ptr.ly = e.clientY; ptr.moved += Math.abs(dx) + Math.abs(dy); lastTouch = time;
      if (cur === 'globe') { const k = 1 / (G.rpx * G.zoom) / DEG; G.lonT -= dx * k; G.latT = clamp(G.latT + dy * k, -75, 75); }
      else if (cur === 'columns') { K.yawT = clamp(K.yawT + dx * .005, -1.25, 1.25); K.tiltT = clamp(K.tiltT + dy * .004, .5, 1.42); }
    } else if (e.pointerType !== 'touch') hover(pick(ptr.x, ptr.y));
    kick();
  });
  const up = e => { if (dead || !ptr.down) return; ptr.down = false; canvas.style.cursor = 'grab'; if (e.type === 'pointerup' && ptr.moved < 7) { local(e); const p = pick(ptr.x, ptr.y); if (p && o.onPick) o.onPick(p); else if (!p && o.onPick) o.onPick({ type: 'empty' }); } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { if (dead) return; if (!ptr.down) hover(null); ptr.tx = 0; ptr.ty = 0; });

  /* ---------------- life cycle ---------------- */
  // The size and visibility observers follow the canvas from host to host.
  const resizeSoon = () => { resizeDue = true; if (running) kick(); else resize(); };
  const ro = 'ResizeObserver' in window ? new ResizeObserver(resizeSoon) : null; if (!ro) window.addEventListener('resize', resizeSoon);
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; if (visible) kick(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }, { threshold: .02 }) : null;
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } } else kick(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (dead) return; die(); if (o.onLost) o.onLost(); });

  function moveTo(h) {
    if (canvas.parentNode !== h) h.appendChild(canvas);          // a WebGL context survives the move
    if (h === host) return;
    if (ro) { if (host) ro.unobserve(host); ro.observe(h); }
    if (io) { io.disconnect(); io.observe(h); }
    host = h;
  }
  // Shared by start and attach. On a new host, insets and clear that are not given go back to none;
  // on the same host they keep their values.
  function place(h, op) {
    const same = h === host;
    if (op.plate != null) usePlate = String(op.plate);
    moveTo(h);
    if (op.insets) { ins.l = ins.r = ins.t = ins.b = 0; Object.assign(ins, op.insets); } else if (!same) ins.l = ins.r = ins.t = ins.b = 0;
    if ('clear' in op) clear = op.clear || null; else if (!same) clear = null;
    resize(); layout(); refreshPlate();
  }

  applySel(true);
  // first picture
  { const A = S.scatter; setBuf('aFrom', A.pos); setBuf('aNFrom', A.nrm); setBuf('aSizeFrom', A.size); setBuf('aBrightFrom', A.bright); setBuf('aTo', A.pos); setBuf('aNTo', A.nrm); setBuf('aSizeTo', A.size); setBuf('aBrightTo', A.bright); }

  return {
    addPlate,
    // The first picture: the dots wait in the scatter, then print the plate (settled at once when reduced).
    start(h, op = {}) {
      if (dead) return false;
      place(h, op);
      const T = S['plate:' + usePlate]; if (!T || !T.size) return false;
      for (let k = 0; k < N; k++) S.scatter.size[k] = T.size[k] * .55;
      setPalette(op.palette, 0);
      cur = target = 'scatter'; morphing = false; morphT = 1; fromG = toG = null; presFrom.globe = presFrom.columns = 0;
      const A = S.scatter; setBuf('aTo', A.pos); setBuf('aNTo', A.nrm); setBuf('aSizeTo', A.size); setBuf('aBrightTo', A.bright);
      running = true;
      return go('plate:' + usePlate, 1.9);
    },
    // Move the canvas into host (if it is elsewhere) and morph to the target there. Same host and same target: only
    // palette, insets and clear change.
    attach(h, op = {}) {
      if (dead) return false;
      place(h, op);
      const to = op.target === 'globe' || op.target === 'columns' ? op.target : 'plate:' + usePlate;
      return go(to, durTo(to), op.palette);
    },
    goPlate(id, p) {
      if (dead) return false;
      id = String(id); if (!plates.has(id)) return false;
      usePlate = id; refreshPlate();
      return go('plate:' + id, 1.9, p);
    },
    setMode(m) { if (dead) return; if (m === 'globe' || m === 'columns') go(m, 2.0); hover(null); },
    mode() { return target; },
    setSelection(s) { if (dead) return; sel = s || { type: 'none' }; lastTouch = time; applySel(false); },
    setInsets(v) { if (dead) return; Object.assign(ins, v); layout(); kick(); },
    setClear(r) { if (dead) return; clear = r || null; refreshPlate(); kick(); },
    zoom(d) { if (dead) return; lastTouch = time; if (target === 'globe') G.zoomT = clamp(G.zoomT * (d > 0 ? 1.45 : 1 / 1.45), 1, 4.2); else K.zoomT = clamp(K.zoomT * (d > 0 ? 1.25 : 1 / 1.25), .7, 2.2); kick(); },
    reset() { if (dead) return; lastTouch = -99; G.zoomT = 1; K.zoomT = 1; K.yawT = YAW; K.tiltT = 1.0; kick(); },
    resize() { resize(); },
    kick() { kick(); },
    debug: () => ({ cur, target, morphT, morphing, dead, slowSteps: slowSteps.slice(), perfCount, N, platesOnly: !full, plate: usePlate, host: { w: size.w, h: size.h }, running, frames, ms: Math.round(msAvg * 10) / 10, bloom: bloom.enabled, dpr: size.dpr, bg: '#' + pal.now.ink4.getHexString(), palT, nLand, nSea, hubs: HN, arcPts: arcS.length, size, zoom: G.zoom, at: hubs.filter(h => h.vis).map(h => [h.h.id, Math.round(h.sx), Math.round(h.sy)]), cells: Object.keys(cellTop).map(k => { const c = cellTop[k]; toScreen([c[0], c[2] * .6, c[1]], colsG, scr); return [k, Math.round(scr.x), Math.round(scr.y)]; }),
      // each shaft on the screen: its foot, its top and its half width, in host pixels
      shafts: Object.keys(cellTop).map(k => { const c = cellTop[k]; toScreen([c[0], 0, c[1]], colsG, scr); const ax = scr.x, ay = scr.y; toScreen([c[0] + .067, 0, c[1]], colsG, scr); const r = Math.hypot(scr.x - ax, scr.y - ay); toScreen([c[0], c[2], c[1]], colsG, scr); return [k, Math.round(ax), Math.round(ay), Math.round(scr.x), Math.round(scr.y), Math.round(r * 10) / 10]; }) }),
    // Test hooks. debugHold(true) freezes time (frames keep drawing the same instant); debugBake() bakes the dots where
    // they are and restarts the running morph from there, toward the same target.
    // debugBuffers() sums the magnitudes of the from and to positions on the GPU side.
    debugHold(on) { if (dead) return; hold = !!on; kick(); },
    debugBake() { return morphing && !dead ? go(target, Math.max(.6, (1 - morphT) * morphDur), null, true) : false; },
    debugBuffers() { const s = n => geo.getAttribute(n).array.reduce((a, v) => a + Math.abs(v), 0); return { from: s('aFrom'), to: s('aTo') }; },
    // debugTime(t) sets the scene's clock to t seconds and turns the field to the sway it has at that moment, so a test
    // held with debugHold(true) can draw any point of the sway.
    debugTime(t) { if (dead) return; time = +t; K.yaw = K.yawT + sway(time); kick(); }
  };
}
