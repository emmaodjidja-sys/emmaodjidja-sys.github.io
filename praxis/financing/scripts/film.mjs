// The film on the cover: renders it, records its voice, and holds the check the build runs on it.
//
//   npm run film                    renders every scene from src/film/, joins them, adds the sound and writes
//                                   film/film.mp4, film/film.jpg, film/film.en.vtt and film/film.json
//   npm run film -- --silent        the picture alone, to tests/out/film/preview.mp4, before a take is chosen
//   npm run film -- --no-bed        the narration over silence, with no drone and no hits
//   npm run film -- --bed dramatic  the dramatic bed under the narration in place of the quiet one
//   npm run film -- --bed urgent    the urgent bed, a score written to the words: drums, quick strings, low horns and
//                                   heavy blows in a hall, up in the gaps and down under the words, as the first
//                                   minute of a documentary sounds
//   npm run film -- --silent --bed dramatic   the picture over that bed alone, to tests/out/film/preview-dramatic-bed.mp4
//   npm run film -- --take 2        the film as take 2 would make it, to tests/out/film/preview-take-2.mp4, to watch
//                                   before a take is chosen; add --bed dramatic or --bed urgent for that bed
//   npm run film -- --fresh         renders every scene again, also those that have not changed
//   npm run film:voice -- models    the text to speech models the key can use
//   npm run film:voice -- find --search "..."      voices to choose from (add --mine for the account's own)
//   npm run film:voice -- add --owner <id> --voice <id> --name "..."   takes a library voice into the account
//   npm run film:voice -- design    three voices made from the brief's description, to listen to
//   npm run film:voice -- keep --generated <id> --name "..."           keeps one of them as a voice
//   npm run film:voice -- takes --voice <id>       prints the character count and the voice, and stops
//   npm run film:voice -- takes --voice <id> --yes records three takes to tests/out/film/takes/
//   npm run film:voice -- choose <n>               makes take n the film's voice (src/film/narration.mp3, timing.json)
//   npm run film:voice -- again --take <n> --paragraph <k>         after a change to one paragraph of the script:
//                                   prints that paragraph and its character count, and stops
//   npm run film:voice -- again --take <n> --paragraph <k> --yes   reads that one paragraph again in the voice and
//                                   settings of take n and sets it into that take as a new take; the rest of the
//                                   take stays as it was recorded (add --n 3 for three readings, each its own take)
//   npm run film:voice -- again --take <n> --paragraph <k> --reading <m>   sets a reading that is already recorded
//                                   (tests/out/film/takes/take-<m>-reading.mp3) into the take again; nothing is sent
//
// The key is read from the environment variable ELEVENLABS_API_KEY and from nowhere else. It is never written.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { filmFacts, screenStrings } from '../src/film/facts.js';
import { buildTimeline, estimateTimes, takeTimes, spokenWords, toVTT, runningTime, FPS, SIZE } from '../src/film/timeline.js';
import { filmCues } from '../src/film/cues.js';
import { NARRATION, plainText, spokenText, scriptWords, norm } from '../src/film/script.js';
import { hits } from './copy-rules.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORK = path.join(APP, 'tests/out/film');
const read = f => fs.readFileSync(f, 'utf8');
const json = f => JSON.parse(read(f));

/* ---------- what the film is made from ---------- */
// dataDir: the folder that holds the data.json to check against; the build passes the folder it has just written.
// take: the number of a recorded take that is not chosen yet. Its times and its sound are read from where the takes
// are kept, so the film can be seen as that take would make it while the chosen timing stays as it was.
export function readFilm(app = APP, dataDir = app, take = null) {
  const D = json(path.join(dataDir, 'data.json')), gold = json(path.join(app, 'gold.json'));
  const F = filmFacts(D, gold);
  let timing = json(path.join(app, 'src/film/timing.json')), voice = path.join(app, 'src/film/narration.mp3');
  if (take != null) {
    const base = path.join(app, 'tests/out/film/takes', `take-${take}`);
    if (!/^\d+$/.test(String(take)) || !fs.existsSync(base + '.json')) throw new Error(`There is no take ${take} in tests/out/film/takes.`);
    const note = json(base + '.json');
    if (!note.times) throw new Error(`Take ${note.take} cannot be used: ${note.error}`);
    timing = { take: note.take, voice: `${note.voice_name} (${note.voice})`, model: note.model, times: note.times };
    voice = base + '.mp3';
  }
  const T = buildTimeline(timing.times || estimateTimes()), C = filmCues(T, F);
  return { F, T, C, timing, voice };
}
// The figures a rendered film is compared on. The version of the data is left out: an edition that changes no figure
// of the film needs no new film.
const comparable = figures => Object.fromEntries(Object.entries(figures).filter(([k]) => k !== 'version'));

// The check the build runs. It stops the build when a record no longer says what the film says, when any text of the
// film breaks the copy rules, and when the film in film/ was rendered from figures the data no longer holds.
export function checkFilm({ app = APP, out = app } = {}) {
  const { F, T, timing } = readFilm(app, out);
  const bad = [];
  const texts = [['the narration', plainText(NARRATION)], ...screenStrings(F).map(s => ['on screen', s]), ...T.captions.map(c => ['the captions', c.lines.join(' ')])];
  for (const [where, text] of texts) for (const h of hits(text)) bad.push(`${where}: ${h}`);
  if (bad.length) throw new Error('The film breaks the copy rules:\n  ' + bad.join('\n  '));
  const file = path.join(app, 'film/film.json');
  if (!fs.existsSync(file)) return { rendered: false, time: null, note: 'figures agree with the data; no film is rendered yet' };
  const M = json(file), was = comparable(M.figures), now = comparable(F.figures);
  const differ = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter(k => JSON.stringify(was[k]) !== JSON.stringify(now[k]));
  if (differ.length) throw new Error('The film in film/ shows figures the data no longer holds:\n  ' + differ.map(k => `${k}: the film has ${JSON.stringify(was[k])}, the data ${JSON.stringify(now[k])}`).join('\n  ') + '\nRun npm run film. If a number the voice says has changed, record the voice again first.');
  if (M.take !== timing.take) throw new Error(`The film in film/ was rendered with take ${M.take} and the chosen take is ${timing.take}. Run npm run film.`);
  const vtt = path.join(app, 'film/film.en.vtt');
  if (!fs.existsSync(vtt) || read(vtt) !== toVTT(T.captions)) throw new Error('film/film.en.vtt does not match the narration and its timing. Run npm run film.');
  return { rendered: true, time: runningTime(M.duration), note: `figures agree with the data; ${runningTime(M.duration)}` };
}

/* ---------- ffmpeg ---------- */
export async function findFfmpeg() {
  const tries = [];
  try { const m = await import('ffmpeg-static'); if (m.default) tries.push(m.default); } catch { /* not installed */ }
  if (process.env.FFMPEG) tries.push(process.env.FFMPEG);
  tries.push('ffmpeg');
  for (const bin of tries) { const r = spawnSync(bin, ['-version'], { encoding: 'utf8' }); if (r.status === 0) return bin; }
  throw new Error('No ffmpeg was found. Install it for this project with "npm install --save-dev ffmpeg-static", or set the environment variable FFMPEG to the path of an ffmpeg program.');
}
function ffmpeg(bin, args, { out = false, input } = {}) {
  const r = spawnSync(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 1 << 30, input });
  if (r.status !== 0) throw new Error(`ffmpeg ${args.join(' ')}\n${r.stderr ? r.stderr.toString() : r.error}`);
  return out ? r.stdout : null;
}
// The number of frames a file holds. ffmpeg copies the picture into a list with one line for each frame and the lines
// are counted. Nothing is decoded. The progress line is not read: some builds leave the frame count out of it on a copy.
export function frameCount(bin, file) {
  const r = spawnSync(bin, ['-hide_banner', '-loglevel', 'error', '-i', file, '-map', '0:v:0', '-c', 'copy', '-f', 'framecrc', '-'], { maxBuffer: 1 << 26 });
  const lines = String(r.stdout || '').split('\n').filter(l => /^\s*\d+,/.test(l));
  if (r.status !== 0 || !lines.length) throw new Error(`ffmpeg could not count the frames of ${file}`);
  return lines.length;
}
// One setting for every scene, so the scenes join with no second encode. The picture is still for long stretches and
// all fine dots where it moves; the rate is capped so the whole film stays under the size the brief sets. Every frame
// is coded from the ones before it only, so each scene's first and last frames are its own and the joins lose none.
// A whole frame of dots is dear, about 100 KB. One every two seconds took two fifths of the file and, with the cap,
// starved the moving frames between. So a whole frame comes at the head of each scene and every ten seconds after:
// the film is lighter by a quarter and the moving frames still get more than they did.
const ENCODE = ['-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-crf', '21', '-maxrate', '1200k', '-bufsize', '2400k',
  '-g', String(10 * FPS), '-keyint_min', String(10 * FPS), '-sc_threshold', '0', '-bf', '0', '-pix_fmt', 'yuv420p',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-r', String(FPS), '-video_track_timescale', '15360', '-an'];
const TO_VIDEO = 'scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p';

/* ---------- the picture ---------- */
// every file the picture is drawn from, as one hash: a scene is rendered again only when this or its frames change
function sourceHash() {
  const h = crypto.createHash('sha256'), dirs = ['src/film', 'src/shared', 'plates'], files = ['data.json', 'gold.json', 'world.json', 'plates.json', 'src/app/model.js', 'src/app/strings.js', 'src/app/util.js', 'fonts/bodoni-latin.woff2', 'fonts/archivo-latin.woff2', 'fonts/jetbrains-mono-var.woff2'];
  for (const d of dirs) for (const f of fs.readdirSync(path.join(APP, d)).sort()) if (!/\.mp3$/.test(f)) files.push(d + '/' + f);
  for (const f of files) { h.update(f); h.update(fs.readFileSync(path.join(APP, f))); }
  h.update(ENCODE.join(' ')); h.update(TO_VIDEO);
  return h.digest('hex').slice(0, 16);
}
// take: { n, times } when the picture is timed from a take that is not chosen yet; the page reads the same take.
async function renderPicture(bin, { fresh, take = null }) {
  const { chromium } = await import('playwright-core'), { startServer } = await import('./serve.mjs');
  const server = await startServer(), browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(server.url + 'src/film/index.html?render' + (take ? '&take=' + take.n : ''));
    await page.waitForFunction(() => window.film && 'ready' in window.film, null, { timeout: 120000 });
    const info = await page.evaluate(() => { const f = window.film; return { ready: f.ready, error: f.error, duration: f.duration, frames: f.frames, scenes: f.scenes, holds: f.holds, figures: f.figures }; });
    if (!info.ready) throw new Error('The film page did not start: ' + info.error);
    if (errors.length) throw new Error('The film page reported errors:\n  ' + errors.join('\n  '));
    const short = info.holds.filter(h => h.seconds < 2);
    if (short.length) throw new Error('A figure stands with its source for under two seconds: ' + short.map(h => `${h.name} (${h.seconds.toFixed(2)} s)`).join(', ') + '. Lengthen its pause in src/film/timeline.js.');

    // a take's times are no file of the film yet, so they are added to what a scene is known by; and each take keeps
    // its scenes in a folder of its own, so the sound can be made again over any take without drawing its picture again
    const hash = sourceHash() + (take ? ':' + crypto.createHash('sha256').update(JSON.stringify(take.times)).digest('hex').slice(0, 8) : ''), files = [];
    const dir = take ? path.join(WORK, 'take-' + take.n) : WORK; fs.mkdirSync(dir, { recursive: true });
    for (const s of info.scenes) {
      const f0 = Math.round(s.t0 * FPS), f1 = Math.round(s.t1 * FPS), name = `scene-${String(s.n).padStart(2, '0')}`;
      const file = path.join(dir, name + '.mp4'), note = path.join(dir, name + '.json'), key = `${hash}:${f0}:${f1}`;
      files.push(file);
      if (!fresh && fs.existsSync(file) && fs.existsSync(note) && json(note).key === key) { console.log(`  scene ${s.n}: unchanged`); continue; }
      const began = Date.now();
      const ff = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-vf', TO_VIDEO, ...ENCODE, file], { stdio: ['pipe', 'ignore', 'pipe'] });
      let err = ''; ff.stderr.on('data', d => { err += d; });
      const done = new Promise((ok, fail) => { ff.on('error', fail); ff.on('close', code => code === 0 ? ok() : fail(new Error(`ffmpeg stopped on scene ${s.n}: ${err}`))); });
      for (let f = f0; f < f1; f++) {
        const png = await page.evaluate(i => { window.film.frame(i); return window.film.png(); }, f);
        if (!ff.stdin.write(Buffer.from(png, 'base64'))) await once(ff.stdin, 'drain');
      }
      ff.stdin.end(); await done;
      fs.writeFileSync(note, JSON.stringify({ key, frames: f1 - f0 }));
      console.log(`  scene ${s.n}: ${f1 - f0} frames in ${((Date.now() - began) / 1000).toFixed(0)} s`);
    }
    // the opening frame, for the poster
    const poster = await page.evaluate(() => { window.film.frame(0); return document.getElementById('frame').toDataURL('image/jpeg', .74).split(',')[1]; });
    return { info, files, poster: Buffer.from(poster, 'base64') };
  } finally { await browser.close(); await server.close(); }
}

/* ---------- the sound ---------- */
export const RATE = 48000;
const smooth = k => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
function noise(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1; }; }

// The take, at about minus 16 LUFS, laid along the film: each piece of it where the timeline puts it, with a short fade
// at both ends, and silence where a pause was made longer.
// The loudness is measured first. Where the take's peaks leave the room, it is then set by one even gain, so the take
// keeps its own quiet and loud. Where they do not (a take from ElevenLabs stands some 19 dB from loudness to peak),
// ffmpeg evens the level as it goes and holds the peaks under minus 1.5.
function loudness(bin, file) {
  const want = 'I=-16:TP=-1.5:LRA=20';
  const r = spawnSync(bin, ['-hide_banner', '-nostats', '-i', file, '-af', `loudnorm=${want}:print_format=json`, '-f', 'null', '-'], { maxBuffer: 1 << 26 });
  const m = String(r.stderr || '').match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (r.status !== 0 || !m) return `loudnorm=${want}`;
  const j = JSON.parse(m[0]);
  return `loudnorm=${want}:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`;
}
function layNarration(bin, file, T, n) {
  const raw = ffmpeg(bin, ['-i', file, '-af', loudness(bin, file), '-ar', String(RATE), '-ac', '1', '-f', 'f32le', '-'], { out: true });
  const take = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength - raw.byteLength % 4)), out = new Float32Array(n), fade = Math.round(.008 * RATE);
  for (const c of T.cuts) {
    const a = Math.max(0, Math.round(c.from * RATE)), b = Math.min(take.length, Math.round(c.to * RATE)), at = Math.round(c.at * RATE);
    for (let i = a; i < b; i++) { const o = at + i - a; if (o < 0 || o >= n) continue; out[o] += take[i] * Math.min(1, (i - a) / fade, (b - 1 - i) / fade); }
  }
  return out;
}
// The bed: a low drone, barely there, silent for the second before the turn, and one soft dry hit where each large
// figure lands. Every sample is made here from sines and noise, so nothing in it belongs to anyone else.
// speech: where the voice speaks, as [from, to] in seconds. Only the urgent bed reads it, to go down under the words.
export const BEDS = ['quiet', 'dramatic', 'urgent'];
export function layBed(C, n, kind = 'quiet', speech = []) {
  if (!BEDS.includes(kind)) throw new Error('The bed is quiet, dramatic or urgent, not "' + kind + '".');
  if (kind === 'dramatic') return dramaticBed(C, n);
  if (kind === 'urgent') return urgentBed(C, n, speech);
  const out = new Float32Array(n), turn = C.almost, end = n / RATE;
  const gate = t => Math.min(smooth(t / 2.5), t < turn ? 1 - smooth((t - (turn - 1.75)) / .6) : smooth((t - turn) / 1.8), 1 - smooth((t - (end - 3.2)) / 3));
  const tones = [[27.5, .5, .05, .3], [55, 1, .07, 1.1], [55.31, .8, .061, 2.3], [82.41, .42, .09, .7], [110.2, .2, .11, 4.1], [164.9, .08, .083, 5.2]];
  const hiss = noise(7); let low = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, g = gate(t); if (g <= 0) continue;
    let v = 0; for (const [f, amp, lfo, ph] of tones) v += amp * (1 + .28 * Math.sin(2 * Math.PI * lfo * t + ph)) * Math.sin(2 * Math.PI * f * t + ph);
    low += .012 * (hiss() - low);
    out[i] = g * (.0072 * v + .05 * low);
  }
  const click = noise(19);
  for (const t0 of C.hits) {
    const start = Math.round(t0 * RATE); let phase = 0, lp = 0;
    for (let k = 0; k < .6 * RATE; k++) {
      const i = start + k; if (i < 0 || i >= n) break;
      const t = k / RATE, f = 44 + 46 * Math.exp(-t / .05);
      phase += 2 * Math.PI * f / RATE; lp += .11 * (click() - lp);
      out[i] += .2 * Math.min(1, t / .004) * Math.exp(-t / .12) * Math.sin(phase) + .16 * Math.exp(-t / .016) * lp;
    }
  }
  return out;
}
// The dark chord the dramatic and the urgent bed stand on. For each tone: cycles a second, weight, the pace of its
// swell, where the swell starts, and the side of the turn it sounds on (the minor third before it, the major after).
const CHORD = [[55, 1, .05, .3, 0], [55.31, .7, .061, 2.3, 0], [82.41, .5, .09, .7, 0], [110, .55, .07, 1.1, 0], [110.4, .4, .083, 5.2, 0], [164.81, .42, .11, 4.1, 0],
  [220, .46, .057, 2.9, 0], [220.7, .32, .071, .2, 0], [329.63, .2, .093, 3.3, 0], [261.63, .24, .067, 1.7, -1], [277.18, .19, .067, 1.7, 1]];
// The dramatic bed: the same idea, made to be heard on a small speaker. A dark chord that leans harder scene by scene
// toward the turn. A slow double beat under the scenes that count the money. A breath drawn before each large figure
// and a deep blow on it, with a long tail. One second of nothing before the turn. After it the chord comes back at
// ease, its third raised. It stays well under the voice. Sines and noise only, as the quiet bed is.
function dramaticBed(C, n) {
  const out = new Float32Array(n), turn = C.almost, end = n / RATE, TAU = 2 * Math.PI;
  const hush = t => t < turn ? 1 - smooth((t - (turn - 1.75)) / .6) : 1;
  const gate = t => Math.min(smooth(t / 2.5), t < turn ? hush(t) : smooth((t - turn) / 1.8), 1 - smooth((t - (end - 3.2)) / 3));
  const lean = t => t < turn ? .55 + .45 * smooth(t / (turn - 2)) : .62;
  const hiss = noise(7); let low = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, g = gate(t), side = t < turn ? -1 : 1;
    low += .012 * (hiss() - low);
    if (g <= 0) continue;
    let v = 0; for (const [f, amp, lfo, ph, when] of CHORD) if (!when || when === side) v += amp * (1 + .3 * Math.sin(TAU * lfo * t + ph)) * Math.sin(TAU * f * t + ph);
    out[i] = g * lean(t) * (.027 * v + .06 * low);
  }
  // the double beat, in by degrees from scene 4 and gone before the hush
  const from = C.s4, to = turn - 1.75;
  for (let b = from; b < to; b += 1.4) for (const [dt, w] of [[0, 1], [.27, .68]]) {
    const t0 = b + dt, a = w * .075 * smooth((t0 - from) / 8) * (1 - smooth((t0 - (to - 1.5)) / 1.5)), start = Math.round(t0 * RATE); let phase = 0;
    if (a <= 0) continue;
    for (let k = 0; k < .35 * RATE; k++) {
      const i = start + k; if (i >= n) break;
      const t = k / RATE; phase += TAU * (46 + 30 * Math.exp(-t / .04)) / RATE;
      out[i] += a * hush(i / RATE) * Math.min(1, t / .003) * (Math.exp(-t / .1) * Math.sin(phase) + .3 * Math.exp(-t / .045) * Math.sin(TAU * 185 * t));
    }
  }
  const air = noise(19);
  for (const t0 of C.hits) {
    const start = Math.round(t0 * RATE), rise = Math.round(1.6 * RATE); let lp = 0, phase = 0, body = 0, burst = 0, tail = 0;
    // the breath: noise that opens as it grows and stops dead on the figure
    for (let k = -rise; k < 0; k++) { const i = start + k, u = 1 + k / rise, x = air(); lp += (.004 + .05 * u * u) * (x - lp); if (i >= 0) out[i] += .22 * u * u * u * lp * hush(i / RATE); }
    // the blow: a falling low note, a short burst, and a tail that hangs
    for (let k = 0; k < 2.6 * RATE; k++) {
      const i = start + k; if (i >= n) break;
      const t = k / RATE, x = air();
      phase += TAU * (38 + 70 * Math.exp(-t / .07)) / RATE; body += TAU * (78 + 34 * Math.exp(-t / .1)) / RATE; burst += .2 * (x - burst); tail += .05 * (x - tail);
      out[i] += hush(i / RATE) * (Math.min(1, t / .004) * (.26 * Math.exp(-t / .24) * Math.sin(phase) + .08 * Math.exp(-t / .13) * Math.sin(body)) + .3 * Math.exp(-t / .028) * burst + .11 * Math.exp(-t / .75) * tail);
    }
  }
  // a blow is rounded off before it can top the voice: nothing passes .38 of full scale
  for (let i = 0; i < n; i++) { const a = Math.abs(out[i]); if (a > .28) out[i] = Math.sign(out[i]) * (.28 + .1 * Math.tanh((a - .28) / .1)); }
  return out;
}
// The seconds from one pulse of the urgent bed to the next: eighth notes at 104 beats a minute.
export const PULSE = 60 / 104 / 2;
// How much of each part the urgent bed holds: 1 is the part as it was made, 0 leaves it out. The place to turn to
// when the owner asks for less of the clock or more weight in the hits. The last two are not parts: level is how loud
// the whole of the music is, and under is how much of it is kept while a word is said (more than 1 keeps more).
export const URGENT = { drone: 1, pulse: 1, pluck: 1, tick: 1, beat: 1, strings: 1, riser: 1, hit: 1, drums: 1, quick: 1, brass: 1, accent: 1, hall: 1, level: 1, under: 1 };
// How far the music is turned down, sample by sample, so the words stand clear of it: down to depth a moment before
// a word starts, held there between words, and let back up when the voice stops. spans: [from, to] in seconds.
export function duck(n, spans, { depth = .5, ahead = .12, hold = .1, attack = .04, release = .3 } = {}) {
  const gain = new Float32Array(n).fill(1); if (!spans.length) return gain;
  const down = new Uint8Array(n);
  for (const [t0, t1] of spans) for (let i = Math.max(0, Math.round((t0 - ahead) * RATE)), end = Math.min(n, Math.round((t1 + hold) * RATE)); i < end; i++) down[i] = 1;
  const fall = 1 - Math.exp(-1 / (attack * RATE)), rise = 1 - Math.exp(-1 / (release * RATE)); let v = 1;
  for (let i = 0; i < n; i++) { v += down[i] ? fall * (depth - v) : rise * (1 - v); gain[i] = v; }
  return gain;
}
// A hall: what a sound leaves behind it in a large room. Eight echoes of unlike lengths, each fed back into itself
// and losing its top as it goes round, then four short ones that smear them into one tail. seconds: how long the tail
// takes to fall by 60 decibels. Only the tail comes back, a fiftieth of a second late, and not the sound itself.
export function hall(input, seconds = 2.4) {
  const n = input.length, out = new Float32Array(n), k = RATE / 44100, wait = Math.round(.02 * RATE);
  for (const size of [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]) {
    const len = Math.round(size * k), buf = new Float32Array(len), back = Math.pow(10, -3 * len / (RATE * seconds)); let p = 0, dull = 0;
    for (let i = wait; i < n; i++) { const y = buf[p]; dull += .6 * (y - dull); buf[p] = input[i - wait] + back * dull; out[i] += .125 * y; if (++p === len) p = 0; }
  }
  for (const size of [556, 441, 341, 225]) {
    const len = Math.round(size * k), buf = new Float32Array(len); let p = 0;
    for (let i = 0; i < n; i++) { const b = buf[p], v = out[i] + .5 * b; out[i] = b - .5 * v; buf[p] = v; if (++p === len) p = 0; }
  }
  return out;
}
// The urgent bed: the sound of the first minute of a documentary. The dark chord of the dramatic bed, and over it a
// low pulse that keeps time and opens up scene by scene, a clock that ticks on the beat, a heart under the scenes that
// count the money, strings that shake as the turn comes near, a rise into each large figure and a heavy blow on it.
// The count starts again on every blow, so each one lands on a first beat. Before the turn it is cut off, with one
// second of nothing. After the turn it comes back in the major, at ease, stops for the line about the men with guns,
// and ends on one last blow as the title comes. The music is up in the pauses and down under the words (duck). The
// low fall of each blow is let through as it is, since it covers no word; its crack and the head of its brass are
// eased where a word is being said. Sines, drawn waves and noise only, as the other beds are.
//
// On 5 December 2026 the owner heard that and said "still not dramatic enough". Most of its weight lay in low notes
// that a laptop does not play, and it stood 15 decibels under the voice. So it is now a score, written to the words:
// drums that go from one stroke a bar to three and then fill the bar; quick strings, four notes to a beat; low horns
// that growl on every blow and swell into it; a roll of the drums up to each blow; a stroke of drums and horns on
// each short sentence of the opening, each count of scene 3 and each line of the ledger; and a hall round all of it.
// It steps back where the money "looks ordinary" and comes on again with the stolen herd, and it rises to the moment
// it is cut off. Under a word its low notes stay nearly as they are, its middle goes to half and its top, where the
// consonants are, to under a third, so it is heard all through and the words stay clear.
function urgentBed(C, n, speech) {
  const TAU = 2 * Math.PI, U = URGENT, turn = C.almost, end = n / RATE, [first, , , , last, back] = C.hits, title = C.title;
  // what goes down under the words (under), the low fall of each blow, which covers no word and is let through as it
  // is (over), the crack and the head of the brass, which are eased under a word but less than the rest (edge), and
  // what is sent into the hall (send)
  const under = new Float32Array(n), over = new Float32Array(n), edge = new Float32Array(n), echo = new Float32Array(n), send = new Float32Array(n);
  // the middle and the top of the music are set forward by FORWARD, since that is where a laptop plays and where the
  // ear is sharpest: by that measure (EBU R 128) the gaps between her sentences were still 6 to 10 units under the
  // voice when the weight lay only in the low notes. Under a word the low notes, the middle and the top are held at
  // these parts of their level, and the edge of a blow gives up EASE of its own
  const FORWARD = [1, 2, 1.6], KEPT = [.9, .17, .11].map(k => Math.min(1, k * U.under)), EASE = .6;
  // the harder the music drives, the further its middle and top step down under a word, so what it gains toward the
  // turn is heard between the sentences and does not crowd the words
  const crowd = t => t < turn ? 1 - .45 * smooth((t - first) / (last - first)) : 1;
  // it is cut off as the last word before the turn ends, in a quarter of a second
  const hush = t => t < turn ? 1 - smooth((t - (turn - 1.4)) / .25) : 1;
  // how hard it drives, from 0 to 1: up scene by scene to the turn, lower after it, up again into the title
  const drive = t => t < turn ? .3 + .7 * smooth((t - first) / (last - first)) : .42 + .33 * smooth((t - C.s10) / (title - C.s10));
  // the line about the men with guns is left to the voice: the pulse stops for it and starts again on the ledger
  const grave = t => 1 - smooth((t - (C.nobody - .9)) / .5) * (1 - smooth((t - (C.s10 - .3)) / .4));
  // where the money "looks ordinary" the drums and the quick strings step back, and come on again with the stolen herd
  const ease = t => 1 - .5 * smooth((t - C.s4) / 1.2) * (1 - smooth((t - C.herd) / 4));
  // one turn of a wave drawn from its harmonics, read at any point of the turn: a note with no edge to it
  const wave = (count, weight) => { const w = new Float32Array(2049); for (let k = 1; k <= count; k++) { const a = weight(k); for (let i = 0; i <= 2048; i++) w[i] += a * Math.sin(TAU * k * i / 2048); } return w; };
  const read = (w, turns) => { const x = (turns - Math.floor(turns)) * 2048, i = x | 0; return w[i] + (w[i + 1] - w[i]) * (x - i); };
  const lay = (bus, t0, piece, a) => { if (!(a > 0)) return; const start = Math.round(t0 * RATE); for (let i = Math.max(0, start), stop = Math.min(n, start + piece.length); i < stop; i++) bus[i] += a * piece[i - start]; };
  // a plucked note: its upper harmonics die first, as a string's do. open, from 0 to 1, lets more of them through
  const kept = new Map();
  const note = (f, open, len, tau, sub = 0) => {
    const name = [f, open, len, tau, sub].join(), had = kept.get(name); if (had) return had;
    const m = Math.round(len * RATE), b = new Float32Array(m), top = Math.min(12, Math.floor(1500 / f)), edge = 260 + 900 * open;
    for (let k = 1; k <= top; k++) { const a = Math.exp(-(k - 1) * f / edge) / k, tk = tau / (1 + .3 * (k - 1)); for (let i = 0; i < m; i++) { const t = i / RATE; b[i] += a * Math.exp(-t / tk) * Math.sin(TAU * k * f * t); } }
    for (let i = 0; i < m; i++) { const t = i / RATE; b[i] = (b[i] + sub * Math.exp(-t / (tau * 1.3)) * Math.sin(TAU * f / 2 * t)) * Math.min(1, t / .004, (len - t) / .02); }
    kept.set(name, b); return b;
  };
  const tick = (f, seed) => { const m = Math.round(.03 * RATE), b = new Float32Array(m), air = noise(seed); for (let i = 0; i < m; i++) { const t = i / RATE; b[i] = .8 * Math.exp(-t / .0035) * Math.sin(TAU * f * t) + .5 * Math.exp(-t / .0012) * air(); } return b; };
  const TICK = tick(2100, 31), TOCK = tick(1500, 37), FINE = tick(3200, 41);
  const thump = new Float32Array(Math.round(.35 * RATE));
  for (let i = 0, ph = 0; i < thump.length; i++) { const t = i / RATE; ph += TAU * (46 + 30 * Math.exp(-t / .04)) / RATE; thump[i] = Math.min(1, t / .003) * (Math.exp(-t / .1) * Math.sin(ph) + .3 * Math.exp(-t / .045) * Math.sin(TAU * 185 * t)); }
  // the moments of a count that starts at a, every step seconds, from one time to another: a blow is always on a count
  const count = (a, from, to, step, each) => { for (let k = Math.ceil((from - a) / step - 1e-9); a + k * step < to; k++) each(a + k * step, k); };
  // a full wave, for the quick strings and the horns, and three players a hair apart
  const full = wave(24, k => 1 / k), APART = [1, 1.004, .9965];
  // a quick bowed note: three players, the bow biting at the head of it, bright at first and closing as it dies
  const bowed = (f, bright) => {
    const name = 'bowed' + [f, bright].join(), had = kept.get(name); if (had) return had;
    const len = .32, m = Math.round(len * RATE), b = new Float32Array(m), ph = [0, .37, .71], grit = noise(53 + Math.round(f)); let l1 = 0, l2 = 0, bite = 0;
    for (let i = 0; i < m; i++) {
      const t = i / RATE; let v = 0; for (let j = 0; j < 3; j++) { ph[j] += f * APART[j] / RATE; v += read(full, ph[j]); }
      bite += .3 * (grit() - bite);
      const c = 1 - Math.exp(-TAU * (600 + (1200 + 2600 * bright) * Math.exp(-t / .06)) / RATE); l1 += c * (v / 3 + .6 * Math.exp(-t / .01) * bite - l1); l2 += c * (l1 - l2);
      b[i] = l2 * Math.min(1, t / .004, (len - t) / .03) * Math.exp(-t / .1);
    }
    kept.set(name, b); return b;
  };
  // a drum: a skin that drops in pitch as it rings, its second voice, and the slap of the stick, which is the part a
  // small speaker plays
  const drum = (f, len, slap, seed) => {
    const m = Math.round(len * RATE), b = new Float32Array(m), air = noise(seed); let ph = 0, hi = 0, lo = 0;
    for (let i = 0; i < m; i++) {
      const t = i / RATE, x = air(); ph += f * (1 + .9 * Math.exp(-t / .03)) / RATE; hi += .16 * (x - hi); lo += .03 * (x - lo);
      b[i] = Math.min(1, t / .0015, (len - t) / .03) * (Math.exp(-t / (len * .28)) * Math.sin(TAU * ph) + .45 * Math.exp(-t / (len * .14)) * Math.sin(TAU * 2.27 * ph) + slap * 4.5 * Math.exp(-t / .03) * (hi - lo));
    }
    return b;
  };
  const BIG = drum(60, .9, 1, 61), TOM = drum(98, .5, .8, 67), SMALL = drum(150, .3, .7, 71);
  // a stroke of the drums is three players a hair apart in time, and part of it goes into the hall
  const stroke = (t0, piece, a, far = .5) => { for (const [dt, w] of [[0, 1], [.011, .6], [.024, .42]]) { lay(under, t0 + dt, piece, a * w); lay(send, t0 + dt, piece, a * w * far); } };
  // the horns: six low ones leaning on one note and its fifth until they growl. They open on the stroke and close as
  // they die. The head of the note is eased under a word less than the rest of it is
  const horns = (t0, a, len = 3.4, hold = .8) => {
    if (!(a > 0)) return;
    const start = Math.round(t0 * RATE), m = Math.round(len * RATE), notes = [55, 55.4, 109.7, 110.35, 164.6, 165.3], ph = new Float64Array(6); let l1 = 0, l2 = 0;
    for (let k = 0; k < m; k++) {
      const i = start + k; if (i >= n) break;
      const t = k / RATE; let v = 0; for (let j = 0; j < 6; j++) { ph[j] += notes[j] / RATE; v += read(full, ph[j]); }
      const env = Math.min(1, t / .04, (len - t) / .1) * (t < hold ? 1 : Math.exp(-(t - hold) / (len * .3))), growl = 1 - .3 * (.5 + .5 * Math.sin(TAU * 27.5 * t));
      const c = 1 - Math.exp(-TAU * (420 + 1700 * Math.exp(-t / (len * .28))) / RATE); l1 += c * (Math.tanh(.55 * env * growl * v) - l1); l2 += c * (l1 - l2);
      if (i < 0) continue;
      const head = Math.exp(-t / .25);
      edge[i] += a * head * l2; under[i] += a * (1 - head) * l2; send[i] += .5 * a * l2;
    }
  };

  // the pulse, the upper line, the quick strings, the drums, the heart and the clock, run by run from one blow to the next
  const ACCENT = [1, .5, .72, .5, .86, .5, .72, .6], DARK = [110, 110, 87.31, 98], LIGHT = [110, 110, 73.42, 82.41];
  // the figure the quick strings play, sixteen notes to a bar, as steps above the note of the bar (3 is its third),
  // and how hard each of the sixteen is leant on
  const FIGURE = [1, 1, 3, 1, 1.5, 1, 3, 1, 2, 1, 3, 1, 1.5, 1, 3, 1.5], LEAN = [1, .5, .7, .5, .85, .5, .7, .55, .95, .5, .7, .5, .85, .5, .75, .65];
  const runs = [[first, C.hits[1]], [C.hits[1], C.hits[2]], [C.hits[2], C.hits[3]], [C.hits[3], last], [last, turn - 1.15], [back, title]];
  // where the pulse runs, a stroke on a word falls on the pulse nearest it, so the drums never trip over each other
  const snap = t => { const run = runs.find(([a, b]) => t >= a && t < b); return run ? run[0] + Math.round((t - run[0]) / PULSE) * PULSE : t; };
  runs.forEach(([a, b], r) => count(a, a, b - .3, PULSE, (t0, k) => {
    const d = drive(t0), step = k % 8, bar = (k >> 3) % 4, before = t0 < turn, root = (before ? DARK : LIGHT)[bar], open = Math.round(d * 4) / 4;
    // it steps back before the next blow to leave it room; before the turn it does not step back, it is cut off
    const room = r === 4 ? 1 : 1 - smooth((t0 - (b - 1.1)) / .7), w = room * grave(t0);
    lay(under, t0, note(root, open, .4, .2, step % 4 ? 0 : .7), U.pulse * .23 * ACCENT[step] * (.55 + .45 * d) * w);
    // the upper line: three notes to a bar, counted 3 3 2, with an echo a dotted eighth behind it
    const third = before && bar < 2 ? 1.2 : 1.25, up = step === 0 ? 2 : step === 3 ? 3 : step === 6 ? 2 * third : 0;
    if (up) lay(echo, t0, note(root * up, Math.min(1, open + .25), .26, .08), U.pluck * .12 * (.6 + .4 * d) * (before ? smooth((t0 - C.s3) / 6) : smooth((t0 - C.s8) / 4)) * w);
    // the quick strings: four notes to a beat from scene 2, one figure turned over the note of each bar, and an octave
    // higher as well in the last run before the turn. After the turn they come back with scene 8
    const quick = U.quick * (before ? smooth((t0 - C.s2) / 4) * ease(t0) : smooth((t0 - C.s8) / 5)) * (.45 + .55 * d) * w;
    if (quick > 0) for (const half of [0, 1]) {
      const s = 2 * step + half, f = 2 * root * (FIGURE[s] === 3 ? third : FIGURE[s]), at = t0 + half * PULSE / 2, piece = bowed(f, open);
      lay(under, at, piece, .9 * quick * LEAN[s]); lay(send, at, piece, .28 * quick * LEAN[s]);
      if (r === 4) lay(under, at, bowed(2 * f, open), .45 * quick * LEAN[s]);
    }
    // the drums: one stroke to a bar at first, then three, counted 3 3 2, then smaller drums between the three
    const hard = d * ease(t0), drums = U.drums * (before ? smooth((t0 - C.s2) / 2) : smooth((t0 - C.s8) / 3)) * (.5 + .5 * hard) * w;
    if (drums > 0) {
      if (step === 0) stroke(t0, BIG, .2 * drums);
      else if (hard >= .45 && (step === 3 || step === 6)) stroke(t0, BIG, .14 * drums);
      else if (hard < .45 && step === 4) stroke(t0, TOM, .1 * drums);
      if (hard >= .7 && (step === 2 || step === 5 || step === 7)) stroke(t0, TOM, .1 * drums);
      if (hard >= .7 && step === 7) stroke(t0 + PULSE / 2, SMALL, .08 * drums);
    }
    // the heart: two low beats at the head of every half bar, from the scene that counts the money to the turn
    if (before && step % 4 < 2) lay(under, t0, thump, U.beat * .13 * (step % 4 ? .68 : 1) * smooth((t0 - C.s4) / 8) * room);
    // the clock: a tick on every beat, and from scene 5 a lighter one between the pulses
    if (step % 2 === 0) lay(under, t0, step % 4 ? TOCK : TICK, U.tick * .06 * (before ? 1 : .6) * room);
    if (before) lay(under, t0 + PULSE / 2, FINE, U.tick * .026 * smooth((t0 - C.s5) / 5) * room);
  }));
  // the clock alone where no pulse runs: from the start to the first figure, and from the turn to the way back in
  count(first, .5, first - .3, 2 * PULSE, (t0, k) => lay(under, t0, k & 1 ? TOCK : TICK, U.tick * .06 * (1 - smooth((t0 - (first - 1.1)) / .7))));
  count(back, turn + 1.5, back - .3, 2 * PULSE, (t0, k) => lay(under, t0, k & 1 ? TOCK : TICK, U.tick * .036 * smooth((t0 - turn - 1.5) / 2) * (1 - smooth((t0 - (back - 1.1)) / .7))));
  const gap = Math.round(1.5 * PULSE * RATE);
  for (let i = 0; i < n; i++) under[i] += echo[i] + (i >= gap ? .42 * echo[i - gap] : 0) + (i >= 2 * gap ? .18 * echo[i - 2 * gap] : 0);

  // the chord under it all, leaning harder toward the turn. Each tone is turned a step at a time, which costs far less
  // than asking for its sine at every sample, and its slow swell is set afresh every 64 samples
  const lean = t => t < turn ? .55 + .45 * smooth(t / (turn - 2)) : .62, hiss = noise(7); let low = 0;
  const tones = CHORD.map(([f, amp, lfo, ph, when]) => ({ s: Math.sin(ph), q: Math.cos(ph), c: Math.cos(TAU * f / RATE), d: Math.sin(TAU * f / RATE), amp, lfo, ph, when, swell: 0 }));
  for (let i = 0; i < n; i++) {
    const t = i / RATE, g = Math.min(smooth(t / 2.5), t < turn ? 1 : smooth((t - turn) / 1.8)), side = t < turn ? -1 : 1;
    if (!(i & 63)) for (const o of tones) o.swell = o.amp * (1 + .3 * Math.sin(TAU * o.lfo * t + o.ph));
    low += .012 * (hiss() - low);
    let v = 0; for (const o of tones) { if (!o.when || o.when === side) v += o.swell * o.s; const s = o.s * o.c + o.q * o.d; o.q = o.q * o.c - o.s * o.d; o.s = s; }
    under[i] += U.drone * g * lean(t) * (.035 * v + .078 * low);
  }

  // the strings: three notes, three players to a note. Before the turn they shake in time and grow from scene 5;
  // after it they hold still, the third raised, and swell into the title
  const bow = wave(5, k => Math.exp(-(k - 1) * .45) / k), turns = new Float64Array(9);
  for (let i = Math.max(0, Math.round(C.s5 * RATE)); i < n; i++) {
    const t = i / RATE, before = t < turn, notes = before ? [329.63, 440, 523.25] : [329.63, 440, 554.37];
    const a = t >= last ? last : t >= C.hits[3] ? C.hits[3] : t >= C.hits[2] ? C.hits[2] : t >= C.hits[1] ? C.hits[1] : first;
    const amp = before
      ? .036 * smooth((t - C.s5) / 3) * (.35 + .65 * smooth((t - C.s5) / (turn - 2 - C.s5))) * (1 - .45 * (.5 - .5 * Math.cos(TAU * 2 * (t - a) / PULSE)))
      : .017 * (.5 * smooth((t - turn - .3) / 3) + .5 * smooth((t - back) / 3)) * (1 + .5 * smooth((t - C.s10) / (title - C.s10))) * (1 + .12 * Math.sin(TAU * .11 * t));
    let v = 0; for (let j = 0; j < 9; j++) { turns[j] += notes[j / 3 | 0] * APART[j % 3] / RATE; v += read(bow, turns[j]); }
    under[i] += U.strings * amp * v; send[i] += .4 * U.strings * amp * v;
  }

  // the rise into each blow: noise that opens, a note that climbs an octave and the horns swelling, all stopped dead
  // on the figure, and the drums rolling up to it, quicker and louder. One more rises to the moment the music is cut off
  const air = noise(19), SWELL = [110, 110.4, 164.8];
  // (the rise into the title is held back: it runs under the last words of the film)
  for (const [t0, w] of [[first, 1], [C.hits[1], 1], [C.hits[2], 1], [C.hits[3], 1], [last, 1], [turn - 1.2, .8], [back, .6], [snap(C.records), .6], [title, .55]]) {
    const start = Math.round(t0 * RATE), rise = Math.round(2.4 * RATE), sp = [0, .3, .6]; let lp = 0, ph = 0, l1 = 0, l2 = 0;
    for (let k = -rise; k < 0; k++) {
      const i = start + k, u = 1 + k / rise, x = air(); lp += (.004 + .06 * u * u) * (x - lp); ph += 110 * Math.pow(2, u) / RATE;
      let v = 0; for (let j = 0; j < 3; j++) { sp[j] += SWELL[j] / RATE; v += read(full, sp[j]); }
      const c = 1 - Math.exp(-TAU * (180 + 1900 * u * u) / RATE); l1 += c * (Math.tanh(.8 * u * v) - l1); l2 += c * (l1 - l2);
      if (i < 0) continue;
      const v0 = U.riser * w * u * u * (.3 * u * lp + .045 * read(bow, ph)) + U.brass * w * .1 * u * u * l2;
      under[i] += v0; send[i] += .4 * v0;
    }
    for (let x = 1.3, gap = .2; x > .04; x -= gap, gap = Math.max(.07, gap * .86)) stroke(t0 - x, SMALL, U.drums * w * (.03 + .13 * (1 - x / 1.3) ** 2));
  }
  // the blow: a low note that falls and a crack, let through as they are; under them a slam of noise that closes as
  // it dies, a brass chord, a tail of low noise, the big drums and the horns. Only the head of it is kept clear of the
  // turning down.
  const brass = wave(14, k => 1 / k);
  const blow = (t0, w, { major = false, long = false, crack = 1 } = {}) => {
    const start = Math.round(t0 * RATE), tau = long ? 2 : 1.2, len = Math.round((long ? 4.6 : 3.4) * RATE);
    const notes = [55, 55.33, 110, 110.6, 164.81, 165.7, major ? 277.18 : 261.63], ph = new Float64Array(notes.length);
    let sub = 0, burst = 0, tail = 0, l1 = 0, l2 = 0, s1 = 0, s2 = 0;
    for (let k = 0; k < len; k++) {
      const i = start + k; if (i >= n) break;
      const t = k / RATE, x = air();
      sub += TAU * (36 + 84 * Math.exp(-t / .07)) / RATE; burst += .2 * (x - burst); tail += .05 * (x - tail);
      let v = 0; for (let j = 0; j < notes.length; j++) { ph[j] += notes[j] / RATE; v += (j === 6 ? .5 : 1) * read(brass, ph[j]); }
      const c = 1 - Math.exp(-TAU * (220 + 1100 * Math.exp(-t / .45)) / RATE); l1 += c * (v - l1); l2 += c * (l1 - l2);
      const c2 = 1 - Math.exp(-TAU * (160 + 2400 * Math.exp(-t / .3)) / RATE); s1 += c2 * (x - s1); s2 += c2 * (s1 - s2);
      if (i < 0) continue;
      const body = Math.min(1, t / .025) * .07 * Math.exp(-t / tau) * l2 + .5 * Math.exp(-t / .5) * s2, head = Math.exp(-t / .25);
      over[i] += U.hit * w * Math.min(1, t / .004) * .3 * Math.exp(-t / .32) * Math.sin(sub);
      edge[i] += U.hit * w * (crack * .22 * Math.exp(-t / .03) * burst + head * body);
      under[i] += U.hit * w * ((1 - head) * body + .12 * Math.exp(-t / .9) * tail);
      send[i] += U.hit * w * .7 * body;
    }
    stroke(t0, BIG, U.drums * w * .34, .8); stroke(t0 + .004, TOM, U.drums * w * .2, .8);
    horns(t0, U.brass * w * .2, long ? 4.6 : 3.4, long ? 1.6 : .8);
  };
  blow(.12, .7, { crack: .3 });
  // the first figure is the one the film opens on: its horns are held, to fill the silence the voice leaves after it
  blow(first, 1, { long: true });
  for (const t0 of C.hits.slice(1, 5)) blow(t0, 1);
  blow(back, .7, { major: true });
  blow(title, 1, { major: true, long: true });

  // the strokes on the words: the big drums and a short growl of the horns on each short sentence of the opening, on
  // the cut to scene 3 and each of its counts, on the cut to scene 5, on the gold, and after the turn, more lightly, on
  // each thing within reach, on Cinkassé, on the trade that went up and on each line of the ledger
  const blows = [.12, ...C.hits, title];
  for (const [t, w] of [[C.sept, .5], [C.hostage, .8], [C.ransom, 1], [C.s3, .7], [C.sixteen, .7], [C.continents, .75], [C.ten, .8], [C.five, .9], [C.s5, .8], [C.gold, .8],
    ...C.levers.map((l, k) => [l.t0, .35 + .04 * k]), [C.s8, .45], [C.trade, .5], [C.records, .7], [C.sources, .8], [C.open, .9]]) {
    const t0 = snap(t); if (blows.some(h => Math.abs(t0 - h) < .5)) continue;
    stroke(t0, BIG, U.accent * w * .38, .8); stroke(t0 + .004, TOM, U.accent * w * .22, .8);
    horns(t0, U.accent * U.brass * w * .12, 1.1, .15);
  }

  // the hall: what is sent to it loses its low notes first, which would only boom, and the sound from before the turn
  // and the sound from after it ring apart, so nothing of the first half is left hanging in the second of silence
  const cut = Math.min(n, Math.round(turn * RATE)), kh = 1 - Math.exp(-TAU * 200 / RATE); let boom = 0;
  for (let i = 0; i < n; i++) { boom += kh * (send[i] - boom); send[i] -= boom; }
  const far = new Float32Array(n);
  if (U.hall > 0) { far.set(hall(send.subarray(0, cut), 2.6)); if (cut < n) far.set(hall(send.subarray(cut), 2.6), cut); }

  // down under the words, each part of the music by its own measure; nothing in the second before the turn; out by
  // the end; and no peak past six tenths of full scale
  const gain = duck(n, speech, { depth: 0, hold: .08, release: .22 }), out = new Float32Array(n);
  const ka = 1 - Math.exp(-TAU * 200 / RATE), kb = 1 - Math.exp(-TAU * 1500 / RATE); let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, x = under[i] + U.hall * 1.4 * far[i], down = 1 - gain[i], more = down * (1 - crowd(t));
    a1 += ka * (x - a1); a2 += ka * (a1 - a2); b1 += kb * (x - b1); b2 += kb * (b1 - b2);
    const music = a2 * (1 - down * (1 - KEPT[0])) + (FORWARD[1] * (b2 - a2) * (1 - down * (1 - KEPT[1])) + FORWARD[2] * (x - b2) * (1 - down * (1 - KEPT[2]))) * (1 - more);
    const v = (U.level * (music + edge[i] * (1 - EASE * down)) + over[i]) * hush(t) * (1 - smooth((t - (end - 2.85)) / 2.6)), a = Math.abs(v);
    out[i] = a > .42 ? Math.sign(v) * (.42 + .2 * Math.tanh((a - .42) / .2)) : v;
  }
  return out;
}
// Holds the sound under a ceiling without turning the whole of it down. Only where a peak would pass, the level is
// eased down a few thousandths of a second ahead of it, held over it and let back up after. So a blow of the bed that
// lands on a loud word costs the voice its level for a moment and not for the whole film.
export function limit(samples, ceiling = .89, ahead = .005, release = .12) {
  const n = samples.length, w = Math.max(1, Math.round(ahead * RATE)), least = new Float32Array(n).fill(1);
  let any = false;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(samples[i]); if (a <= ceiling) continue;
    // the gain this peak needs, set on the samples around it so that the easing down is done before it arrives
    const g = ceiling / a; any = true;
    for (let j = Math.max(0, i - 2 * w), end = Math.min(n - 1, i + w); j <= end; j++) if (g < least[j]) least[j] = g;
  }
  if (!any) return samples;
  const out = new Float32Array(n), back = 1 - Math.exp(-1 / (release * RATE));
  let sum = 0, gain = 1;
  for (let i = 0; i < n; i++) {
    // the mean of the last w values: a ramp down in place of a step
    sum += least[i] - (i >= w ? least[i - w] : 1);
    const eased = 1 + sum / w;
    gain = Math.min(eased, gain + (1 - gain) * back);
    out[i] = samples[i] * gain;
  }
  return out;
}
function writeWav(file, samples) {
  let peak = 0; for (let i = 0; i < samples.length; i++) { const a = Math.abs(samples[i]); if (a > peak) peak = a; }
  const k = peak > .89 ? .89 / peak : 1, data = Buffer.alloc(samples.length * 2), head = Buffer.alloc(44);
  for (let i = 0; i < samples.length; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i] * k)) * 32767), i * 2);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([head, data]));
}

/* ---------- a paragraph read again ---------- */
// The words of a take as it was recorded: kept with the take, or read from the alignment it came with.
export const takeWords = note => note.words || spokenWords(note.alignment).map(w => w.text);

// One paragraph read again and set into a take, in place of the reading the take holds. The rest of the take is left
// as it was recorded, so a line can change and the voice that was chosen stays.
// take: { words, times } as the take was recorded, for the script as it then stood. clip: { words: [{ text, a, b }],
// length }, the new reading of the paragraph alone, with its times and its length in seconds. p: the paragraph,
// counted from 0.
// Returns { times, pieces, shared }. times: one [start, end] for each word of the script as it now stands. pieces:
// what to lay end to end, each { of: 'take' or 'clip', from, to } in seconds of that recording (to: null for the end
// of the take), or { of: 'silence', length }. The take is cut in the middle of the pause on each side, the paragraph
// starts when it did, and both pauses keep their length. shared: how many words the two readings of the paragraph
// have in common at its head and at its tail, to compare their pace on.
export function fitPart(take, clip, p, narration = NARRATION) {
  const script = scriptWords(narration), part = script.filter(w => w.p === p);
  if (!part.length) throw new Error(`the narration has no paragraph ${p + 1}`);
  if (!Array.isArray(take.words) || !Array.isArray(take.times) || take.words.length !== take.times.length) throw new Error('the take does not hold one time for each word');
  const head = part[0].i, tail = script.length - head - part.length, n = take.words.length, was = n - head - tail;
  const same = (i, j) => { if (j < 0 || j >= n || norm(take.words[j]) !== script[i].norm) throw new Error(`the take and the script part at word ${i + 1}, outside paragraph ${p + 1}: the script has "${script[i].text}", the take "${j >= 0 && j < n ? take.words[j] : 'nothing'}"`); };
  for (let i = 0; i < head; i++) same(i, i);
  for (let k = 1; k <= tail; k++) same(script.length - k, n - k);
  if (was < 1) throw new Error(`the take holds no words for paragraph ${p + 1}`);
  for (let i = 0; i < Math.max(part.length, clip.words.length); i++) {
    const s = part[i], w = clip.words[i];
    if (!s || !w || s.norm !== norm(w.text)) throw new Error(`the reading and the script part at word ${i + 1} of paragraph ${p + 1}: the script has "${s ? s.text : 'nothing'}", the reading "${w ? w.text : 'nothing'}"`);
  }
  const ms = t => Math.round(t * 1000) / 1000;
  const first = clip.words[0], last = clip.words[clip.words.length - 1], room = Math.max(0, clip.length - last.b);
  const a0 = take.times[head][0], b0 = take.times[head + was - 1][1];
  // the half of the pause on each side that the new reading fills; at an end of the film, all of it
  const lead = head ? (a0 - take.times[head - 1][1]) / 2 : a0;
  const trail = tail ? (take.times[head + was][0] - b0) / 2 : Math.min(.6, room);
  const pieces = [];
  if (head) pieces.push({ of: 'take', from: 0, to: a0 - lead });
  if (lead > first.a + 1e-6) pieces.push({ of: 'silence', length: lead - first.a });
  pieces.push({ of: 'clip', from: Math.max(0, first.a - lead), to: last.b + Math.min(trail, room) });
  if (trail > room + 1e-6) pieces.push({ of: 'silence', length: trail - room });
  if (tail) pieces.push({ of: 'take', from: take.times[head + was][0] - trail, to: null });
  const shift = a0 - first.a, moved = (last.b - first.a) - (b0 - a0);
  const times = [
    ...take.times.slice(0, head).map(([a, b]) => [a, b]),
    ...clip.words.map(w => [ms(w.a + shift), ms(w.b + shift)]),
    ...take.times.slice(head + was).map(([a, b]) => [ms(a + moved), ms(b + moved)])
  ];
  const old = take.words.slice(head, head + was).map(norm), now = part.map(w => w.norm), most = Math.min(old.length, now.length);
  let sh = 0; while (sh < most && old[sh] === now[sh]) sh++;
  let st = 0; while (st < most - sh && old[old.length - 1 - st] === now[now.length - 1 - st]) st++;
  return { times, pieces, shared: { head: sh, tail: st } };
}

// The pieces laid end to end as one recording. take and clip: the two recordings as samples at RATE. gain: what the
// new reading is multiplied by, so that it is as loud as the reading it takes the place of. Each piece of sound fades
// in and out over eight thousandths of a second, so a join makes no click.
export function layPieces(pieces, take, clip, gain = 1) {
  const at = t => Math.round(t * RATE), fade = Math.round(.008 * RATE);
  const laid = pieces.map(x => {
    if (x.of === 'silence') return { n: at(x.length) };
    const src = x.of === 'clip' ? clip : take, a = Math.max(0, at(x.from)), b = Math.min(src.length, x.to == null ? src.length : at(x.to));
    return { src, a, n: Math.max(0, b - a), k: x.of === 'clip' ? gain : 1 };
  });
  const out = new Float32Array(laid.reduce((s, x) => s + x.n, 0)); let o = 0;
  for (const x of laid) {
    if (x.src) for (let i = 0; i < x.n; i++) {
      const v = x.src[x.a + i] * x.k * Math.min(1, i / fade, (x.n - 1 - i) / fade);
      if (x.src === clip && Math.abs(v) > 1) throw new Error('the new reading is set louder than a recording can hold');
      out[o + i] = v;
    }
    o += x.n;
  }
  return out;
}

// The pitch a voice speaks at over a stretch of sound: the middle one of the pitches found, in hertz, or null where
// no voiced sound is found. The sound is thinned to a quarter of its samples. Each 40 thousandths of a second is then
// set against itself a little later, and the first wait at which it is most like itself again is one turn of the voice.
export function pitchOf(samples, lo = 70, hi = 400) {
  const q = 4, r = RATE / q, x = new Float32Array(Math.floor(samples.length / q));
  let peak = 0;
  for (let i = 0; i < x.length; i++) { let s = 0; for (let k = 0; k < q; k++) s += samples[i * q + k]; x[i] = s / q; if (Math.abs(x[i]) > peak) peak = Math.abs(x[i]); }
  if (!peak) return null;
  const win = Math.round(.04 * r), hop = Math.round(.01 * r), l0 = Math.floor(r / hi), l1 = Math.ceil(r / lo), like = new Float32Array(l1 + 2), found = [];
  for (let s = 0; s + win + l1 + 1 <= x.length; s += hop) {
    let e = 0; for (let i = 0; i < win; i++) e += x[s + i] * x[s + i];
    if (Math.sqrt(e / win) < .04 * peak) continue;
    let best = 0;
    for (let l = l0 - 1; l <= l1 + 1; l++) {
      let c = 0, e2 = 0; for (let i = 0; i < win; i++) { const v = x[s + i + l]; c += x[s + i] * v; e2 += v * v; }
      like[l] = e2 ? c / Math.sqrt(e * e2) : 0; if (l >= l0 && l <= l1 && like[l] > best) best = like[l];
    }
    if (best < .6) continue;
    for (let l = l0; l <= l1; l++) if (like[l] >= .9 * best && like[l] >= like[l - 1] && like[l] >= like[l + 1]) { found.push(r / l); break; }
  }
  if (found.length < 5) return null;
  found.sort((a, b) => a - b);
  return found[found.length >> 1];
}

// A recording as samples at RATE, and samples as an mp3.
function samplesOf(bin, file) {
  const raw = ffmpeg(bin, ['-i', file, '-ar', String(RATE), '-ac', '1', '-f', 'f32le', '-'], { out: true });
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength - raw.byteLength % 4));
}
const bytesOf = samples => Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
function writeMp3(bin, file, samples) {
  ffmpeg(bin, ['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '192k', file], { input: bytesOf(samples) });
}
// How loud a stretch of sound is, in LUFS, as ffmpeg measures it.
function loudnessOf(bin, samples) {
  const r = spawnSync(bin, ['-hide_banner', '-nostats', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { maxBuffer: 1 << 26, input: bytesOf(samples) });
  const m = String(r.stderr || '').match(/"input_i"\s*:\s*"(-?[\d.]+)"/);
  if (r.status !== 0 || !m) throw new Error('ffmpeg could not measure how loud a reading is');
  return +m[1];
}
// How far a recording stands from the samples it was made from, in seconds: the wait, within a twentieth of a second
// either way, at which one second of the two is most alike. An encoder may add a little to the head of a file.
function slipOf(made, from, start) {
  const most = Math.round(.05 * RATE); let best = -Infinity, lag = 0;
  for (let l = -most; l <= most; l++) {
    let c = 0;
    for (let i = 0; i < RATE; i += 4) { const j = start + i + l; if (j >= 0 && j < made.length && start + i < from.length) c += from[start + i] * made[j]; }
    if (c > best) { best = c; lag = l; }
  }
  return lag / RATE;
}

// Sets one reading of paragraph p into a take and writes the new take beside it. note: the take's own note. reading:
// the mp3 of the new reading and its alignment. Returns what was measured, for the line the command prints.
function setReading(bin, { note, takeFile, readingFile, alignment, seed, p, n, dir }) {
  const take = samplesOf(bin, takeFile), clip = samplesOf(bin, readingFile), said = spokenWords(alignment);
  const fit = fitPart({ words: takeWords(note), times: note.times }, { words: said, length: clip.length / RATE }, p);
  const script = scriptWords(), head = script.findIndex(w => w.p === p), was = note.times.length - (script.length - said.length);
  const at = t => Math.round(t * RATE), a0 = note.times[head][0], b0 = note.times[head + was - 1][1];
  const before = take.subarray(at(a0), at(b0)), now = clip.subarray(at(said[0].a), at(said[said.length - 1].b));
  // as loud as the reading it takes the place of, and no louder than the recording can hold
  let peak = 0; for (const v of now) if (Math.abs(v) > peak) peak = Math.abs(v);
  const level = { before: loudnessOf(bin, before), now: loudnessOf(bin, now) };
  const gain = Math.min(10 ** ((level.before - level.now) / 20), .98 / peak);
  const laid = layPieces(fit.pieces, take, clip, gain), out = path.join(dir, `take-${n}`);
  writeMp3(bin, out + '.mp3', laid);
  // the file as it will be read back: a head the encoder added would move every word
  const slip = slipOf(samplesOf(bin, out + '.mp3'), laid, at(fit.times[head][0]));
  if (Math.abs(slip) > .003) throw new Error(`the new take stands ${(slip * 1000).toFixed(1)} thousandths of a second from the samples it was made from`);
  const T = buildTimeline(fit.times), k = fit.shared.head;
  const measures = {
    level: { ...level, gain: 20 * Math.log10(gain) },
    pitch: { before: pitchOf(before), now: pitchOf(now) },
    pace: k ? { words: k, before: note.times[head + k - 1][1] - a0, now: said[k - 1].b - said[0].a } : null,
    spoken: { before: b0 - a0, now: said[said.length - 1].b - said[0].a }, slip
  };
  fs.writeFileSync(out + '.json', JSON.stringify({ take: n, voice: note.voice, voice_name: note.voice_name, model: note.model, pauses: note.pauses, settings: note.settings, seed, from: { take: note.take, paragraph: p + 1 }, words: script.map(w => w.text), times: fit.times, measures }));
  return { file: out + '.mp3', measures, T };
}

/* ---------- npm run film ---------- */
// The film stays under this with its sound on it: the brief says under 15 MB.
export const LIMIT = 15 * 1048576;
// What a picture will weigh once the sound is on it: 128 kbit of sound a second, and a little more for the file around it.
export function withSound(pictureBytes, seconds) { return Math.round(pictureBytes + seconds * 128000 / 8 * 1.04); }
// The bed the command asks for: none with --no-bed, the one named after --bed, and the quiet one when nothing is said.
export function bedKind(args) {
  if (args.includes('--no-bed')) return null;
  const kind = args.includes('--bed') ? flag(args, 'bed', '') : 'quiet';
  if (!BEDS.includes(kind)) throw new Error('The bed is quiet, dramatic or urgent, not "' + kind + '". Write --bed quiet, --bed dramatic or --bed urgent.');
  return kind;
}
async function picture(args) {
  const silent = args.includes('--silent'), bed = bedKind(args), fresh = args.includes('--fresh'), take = flag(args, 'take');
  if (args.includes('--take') && !take) throw new Error('Name the take: --take 1, 2 or 3.');
  const { F, T, C, timing, voice } = readFilm(APP, APP, take);
  if (!silent && (!timing.times || !fs.existsSync(voice))) throw new Error('No take is chosen yet. Record takes with "npm run film:voice", choose one, then run this again. To see the picture alone, run "npm run film -- --silent".');
  const bin = await findFfmpeg();
  fs.mkdirSync(WORK, { recursive: true });
  console.log(`film: ${runningTime(T.duration)} (${T.duration.toFixed(2)} s, ${T.frames} frames), timed from ${timing.times ? 'take ' + timing.take : 'an estimate'}`);
  if (T.duration < 100 || T.duration > 110) console.log(`  note: the brief asks for 1 min 40 to 1 min 50, and this runs ${runningTime(T.duration)}`);
  const grown = Object.entries(T.stretched);
  if (grown.length) console.log(`  the reading is quick: ${grown.length} ${grown.length > 1 ? 'pauses were' : 'pause was'} lengthened, by ${grown.reduce((s, [, x]) => s + x, 0).toFixed(2)} s in all, so every figure stands for its two seconds (before ${grown.map(([i, x]) => `"${T.words[i].text}" ${x.toFixed(2)} s`).join(', ')})`);
  // where the voice speaks: the urgent bed goes down under these words and comes up between them
  const speech = T.words.map(w => [w.t0, w.t1]);
  const { info, files, poster } = await renderPicture(bin, { fresh, take: take ? { n: timing.take, times: timing.times } : null });
  if (info.frames !== T.frames) throw new Error(`the page counts ${info.frames} frames and the script ${T.frames}`);

  const list = path.join(WORK, take ? `scenes-take-${timing.take}.txt` : 'scenes.txt'), joined = path.join(WORK, take ? `picture-take-${timing.take}.mp4` : 'picture.mp4');
  fs.writeFileSync(list, files.map(f => `file '${f.replace(/\\/g, '/')}'`).join('\n') + '\n');
  ffmpeg(bin, ['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', joined]);
  // the sound is laid on the clock of the script: a picture one frame short or long would drift from it
  const held = frameCount(bin, joined);
  if (held !== T.frames) throw new Error(`the joined picture holds ${held} frames and the film has ${T.frames}`);
  const n = Math.round(T.duration * RATE);
  const mux = (wav, out) => ffmpeg(bin, ['-i', joined, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-movflags', '+faststart', out]);
  if (silent) {
    // with a bed named, the picture plays over that bed alone, at the level it will have under the voice
    const heard = args.includes('--bed') && bed, out = path.join(WORK, heard ? `preview-${bed}-bed.mp4` : 'preview.mp4');
    if (heard) { const wav = path.join(WORK, `bed-${bed}.wav`); writeWav(wav, layBed(C, n, bed, speech)); mux(wav, out); }
    else ffmpeg(bin, ['-i', joined, '-c', 'copy', '-movflags', '+faststart', out]);
    console.log(`${heard ? `picture over the ${bed} bed` : 'picture alone'}: ${path.relative(APP, out)} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB). Nothing in film/ was changed.`);
    // better to learn it here than after a take is recorded
    const heavy = withSound(fs.statSync(joined).size, T.duration);
    if (heavy >= LIMIT) throw new Error(`With its sound on it the film will weigh about ${(heavy / 1048576).toFixed(1)} MB and the limit is 15 MB. The preview was written. Lower -maxrate in ENCODE.`);
    console.log(`with its sound on it the film will weigh about ${(heavy / 1048576).toFixed(1)} MB; the limit is 15 MB`);
    return;
  }
  const mix = layNarration(bin, voice, T, n);
  const plain = path.join(WORK, take ? `sound-voice-take-${timing.take}.wav` : 'sound-voice.wav'); writeWav(plain, mix);
  if (bed) { const b = layBed(C, n, bed, speech); for (let i = 0; i < n; i++) mix[i] += b[i]; }
  const sound = path.join(WORK, take ? `sound-take-${timing.take}.wav` : 'sound.wav'); writeWav(sound, limit(mix));
  if (take) {
    // the film as this take would make it, to watch before one is chosen; it stays out of the committed folders
    const out = path.join(WORK, `preview-take-${timing.take}.mp4`); mux(sound, out);
    const weight = fs.statSync(out).size;
    console.log(`take ${timing.take}${bed ? ' over the ' + bed + ' bed' : ''}: ${path.relative(APP, out)} (${(weight / 1048576).toFixed(1)} MB, ${runningTime(T.duration)}). Nothing was chosen and nothing in film/ was changed.`);
    if (weight >= LIMIT) throw new Error(`With take ${timing.take} the film weighs ${(weight / 1048576).toFixed(1)} MB and the limit is 15 MB. Lower -maxrate in ENCODE.`);
    return;
  }
  const outDir = path.join(APP, 'film'); fs.mkdirSync(outDir, { recursive: true });
  const film = path.join(outDir, 'film.mp4'); mux(sound, film);
  // the same picture over the voice alone, to compare by ear; it stays out of the committed folders
  if (bed) mux(plain, path.join(WORK, 'film-voice-only.mp4'));
  const bytes = fs.statSync(film).size;
  if (bytes >= LIMIT) throw new Error(`film/film.mp4 is ${(bytes / 1048576).toFixed(1)} MB and the limit is 15 MB. Lower -maxrate or raise -crf in ENCODE.`);
  fs.writeFileSync(path.join(outDir, 'film.jpg'), poster);
  fs.writeFileSync(path.join(outDir, 'film.en.vtt'), toVTT(T.captions));
  fs.writeFileSync(path.join(outDir, 'film.json'), JSON.stringify({
    duration: T.duration, time: runningTime(T.duration), frames: T.frames, fps: FPS, size: SIZE, bytes,
    take: timing.take, voice: timing.voice, model: timing.model, sound: bed === 'quiet' ? 'narration, drone and hits made by scripts/film.mjs' : bed ? `narration over ${bed === 'urgent' ? 'an urgent' : 'a dramatic'} bed made by scripts/film.mjs` : 'narration over silence',
    data: F.version, figures: F.figures
  }, null, 2) + '\n');
  console.log(`film/film.mp4 ${(bytes / 1048576).toFixed(1)} MB, film/film.jpg ${(poster.length / 1024).toFixed(0)} KB, film/film.en.vtt ${T.captions.length} cues`);
  console.log('Run npm run build next: the cover reads the running time from film/film.json.');
}

/* ---------- npm run film:voice ---------- */
const API = 'https://api.elevenlabs.io';
// The owner's direction of 5 December 2026, which takes the place of the one in the brief (a man, West African English):
// a woman, fluent and sharp, for a platform read around the world. The manner of the brief stays.
const DIRECTION = 'A woman. Fluent and sharp: every consonant clean, no hesitation. Level and unhurried, like a court reporter reading evidence, close to the microphone in a quiet room. International English with no one region in it. Grave and calm. She never raises her voice and never sells. She slows down on numbers and leaves silence after them.';
function key() {
  const k = process.env.ELEVENLABS_API_KEY;
  if (!k) throw new Error('ELEVENLABS_API_KEY is not set in the environment of this command. Make a key in the ElevenLabs dashboard (Developers, API keys) and set it as an environment variable. This script reads it and never writes it.');
  return k;
}
async function api(pathname, { method = 'GET', body, query = {} } = {}) {
  const u = new URL(pathname, API); for (const [k, v] of Object.entries(query)) if (v != null && v !== '') u.searchParams.set(k, v);
  const res = await fetch(u, { method, headers: { 'xi-api-key': key(), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) {
    let msg = text.slice(0, 400);
    try { const d = JSON.parse(text).detail; msg = typeof d === 'string' ? d : d && (d.message || d.status) || msg; } catch { /* not JSON */ }
    throw new Error(`ElevenLabs ${method} ${u.pathname}: HTTP ${res.status}. ${msg}`);
  }
  return text ? JSON.parse(text) : {};
}
const flag = (args, name, fallback = null) => { const i = args.indexOf('--' + name); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback; };
// How a model is told to pause: audio tags for the models that take them, and for the others a line break and an
// ellipsis, as the brief sets out.
const pausesFor = model => /^eleven_v[3-9]/.test(model) ? 'tags' : 'plain';
// Three readings of one script in the same voice. The owner's direction of 5 December 2026 is "urgent and serious",
// so each take presses harder than the one before: a little faster, held a little looser, with more weight on the words.
const SETTINGS = [
  { stability: .5, similarity_boost: .8, style: .15, use_speaker_boost: true, speed: 1 },
  { stability: .42, similarity_boost: .8, style: .3, use_speaker_boost: true, speed: 1.06 },
  { stability: .36, similarity_boost: .8, style: .4, use_speaker_boost: true, speed: 1.12 }
];

async function voice(args) {
  const cmd = args[0], TAKES = path.join(WORK, 'takes');
  if (cmd === 'models') {
    for (const m of (await api('/v1/models')).filter(m => m.can_do_text_to_speech)) console.log(`${m.model_id.padEnd(28)} up to ${m.maximum_text_length_per_request || '?'} characters. ${m.name}${m.requires_alpha_access ? ' (alpha access)' : ''}`);
    return;
  }
  if (cmd === 'find') {
    if (args.includes('--mine')) {
      const r = await api('/v2/voices', { query: { page_size: 100, search: flag(args, 'search') } });
      for (const v of r.voices || []) console.log(`${v.voice_id}  ${v.name}  [${v.category || ''}] ${Object.values(v.labels || {}).join(', ')}\n    ${v.preview_url || ''}`);
      return;
    }
    const r = await api('/v1/shared-voices', { query: { page_size: flag(args, 'limit', 20), gender: flag(args, 'gender', 'female'), age: flag(args, 'age'), accent: flag(args, 'accent'), language: flag(args, 'language', 'en'), use_cases: flag(args, 'use'), search: flag(args, 'search') } });
    for (const v of r.voices || []) console.log(`${v.voice_id}  owner ${v.public_owner_id}  ${v.name}\n    ${[v.gender, v.age, v.accent, v.descriptive, v.use_case].filter(Boolean).join(', ')}${v.free_users_allowed ? '' : ' (paid plans)'}\n    ${String(v.description || '').slice(0, 160)}\n    ${v.preview_url || ''}`);
    if (!(r.voices || []).length) console.log('No voice matched.');
    return;
  }
  if (cmd === 'add') {
    const r = await api(`/v1/voices/add/${flag(args, 'owner')}/${flag(args, 'voice')}`, { method: 'POST', body: { new_name: flag(args, 'name', 'Film narrator') } });
    console.log('voice id ' + r.voice_id); return;
  }
  if (cmd === 'design') {
    const sample = plainText(NARRATION).slice(0, 640), dir = path.join(WORK, 'voices'); fs.mkdirSync(dir, { recursive: true });
    const r = await api('/v1/text-to-voice/design', { method: 'POST', body: { voice_description: flag(args, 'describe', DIRECTION), model_id: flag(args, 'model', 'eleven_multilingual_ttv_v2'), text: sample } });
    (r.previews || []).forEach((p, i) => { const f = path.join(dir, `design-${i + 1}.mp3`); fs.writeFileSync(f, Buffer.from(p.audio_base_64, 'base64')); console.log(`${path.relative(APP, f)}  generated id ${p.generated_voice_id}`); });
    return;
  }
  if (cmd === 'keep') {
    const r = await api('/v1/text-to-voice', { method: 'POST', body: { voice_name: flag(args, 'name', 'Film narrator'), voice_description: flag(args, 'describe', DIRECTION), generated_voice_id: flag(args, 'generated') } });
    console.log('voice id ' + r.voice_id); return;
  }
  if (cmd === 'takes') {
    const id = flag(args, 'voice'), model = flag(args, 'model', 'eleven_multilingual_v2'), count = +flag(args, 'n', 3), how = flag(args, 'pauses', pausesFor(model));
    if (!id) throw new Error('Name the voice: --voice <voice id>. List voices with "npm run film:voice -- find".');
    const text = spokenText(how, NARRATION);
    const [who, models] = await Promise.all([api('/v1/voices/' + id), api('/v1/models')]);
    const m = models.find(x => x.model_id === model);
    if (!m || !m.can_do_text_to_speech) throw new Error(`The model ${model} is not among the text to speech models of this key. See "npm run film:voice -- models".`);
    console.log(`voice: ${who.name} (${id})${who.labels ? ', ' + Object.values(who.labels).join(', ') : ''}`);
    console.log(`model: ${model}, pauses written as ${how === 'tags' ? 'audio tags' : how === 'breaks' ? 'break tags' : 'a line break and an ellipsis'}`);
    console.log(`characters: ${text.length} a take, ${text.length * count} for ${count} takes`);
    if (!args.includes('--yes')) { console.log('Nothing was sent. Add --yes to record the takes.'); return; }
    fs.mkdirSync(TAKES, { recursive: true });
    for (let i = 0; i < count; i++) {
      const settings = SETTINGS[i % SETTINGS.length], seed = crypto.randomInt(0, 4294967295);
      const r = await api(`/v1/text-to-speech/${id}/with-timestamps`, { method: 'POST', query: { output_format: 'mp3_44100_128' }, body: { text, model_id: model, voice_settings: settings, seed } });
      const base = path.join(TAKES, `take-${i + 1}`), note = { take: i + 1, voice: id, voice_name: who.name, model, pauses: how, settings, seed, alignment: r.alignment };
      fs.writeFileSync(base + '.mp3', Buffer.from(r.audio_base64, 'base64'));
      try {
        note.times = takeTimes(r.alignment, NARRATION);
        const T = buildTimeline(note.times);
        console.log(`take ${i + 1}: ${path.relative(APP, base + '.mp3')}, ${note.times[note.times.length - 1][1].toFixed(1)} s spoken, the film would run ${runningTime(T.duration)} (speed ${settings.speed}, stability ${settings.stability})`);
      } catch (e) { note.error = e.message; console.log(`take ${i + 1}: ${path.relative(APP, base + '.mp3')} cannot be used as it is: ${e.message}`); }
      fs.writeFileSync(base + '.json', JSON.stringify(note));
    }
    console.log('Listen to the three files, then run: npm run film:voice -- choose <n>');
    return;
  }
  if (cmd === 'choose') {
    const base = path.join(TAKES, `take-${+args[1]}`);
    if (!fs.existsSync(base + '.json')) throw new Error(`There is no take ${args[1]} in ${path.relative(APP, TAKES)}.`);
    const note = json(base + '.json');
    if (!note.times) throw new Error(`Take ${note.take} cannot be used: ${note.error}`);
    buildTimeline(note.times);
    fs.copyFileSync(base + '.mp3', path.join(APP, 'src/film/narration.mp3'));
    fs.writeFileSync(path.join(APP, 'src/film/timing.json'), JSON.stringify({ take: note.take, voice: `${note.voice_name} (${note.voice})`, model: note.model, times: note.times }) + '\n');
    console.log(`Take ${note.take} is the voice of the film. Run npm run film.`);
    return;
  }
  if (cmd === 'again') {
    const from = flag(args, 'take'), para = +flag(args, 'paragraph', NaN), p = para - 1, kept = flag(args, 'reading'), count = kept ? 1 : +flag(args, 'n', 1);
    if (!from || !NARRATION[p]) throw new Error(`Name the take and the paragraph: --take <n> --paragraph <1 to ${NARRATION.length}>.`);
    const base = path.join(TAKES, `take-${from}`);
    if (!/^\d+$/.test(from) || !fs.existsSync(base + '.json') || !fs.existsSync(base + '.mp3')) throw new Error(`There is no take ${from} in ${path.relative(APP, TAKES)}.`);
    const note = json(base + '.json');
    if (!note.times) throw new Error(`Take ${note.take} cannot be used: ${note.error}`);
    note.pauses = note.pauses || pausesFor(note.model);
    const text = spokenText(note.pauses, [NARRATION[p]]), beside = i => NARRATION[i] ? plainText([NARRATION[i]]) : undefined;
    // before a character is spent: outside this paragraph the take says the words of the script
    const standIn = scriptWords([NARRATION[p]]).map((w, i) => ({ text: w.text, a: i, b: i + .5 }));
    fitPart({ words: takeWords(note), times: note.times }, { words: standIn, length: standIn.length }, p);
    console.log(`take ${note.take}: ${note.voice_name} (${note.voice}), ${note.model}, speed ${note.settings.speed}, stability ${note.settings.stability}, style ${note.settings.style}`);
    console.log(`paragraph ${para}: ${text}`);
    console.log(`characters: ${text.length} a reading${count > 1 ? `, ${text.length * count} for ${count} readings` : ''}`);
    if (!kept && !args.includes('--yes')) { console.log('Nothing was sent. Add --yes to record.'); return; }
    const bin = await findFfmpeg(), numbers = fs.readdirSync(TAKES).map(f => +(f.match(/^take-(\d+)(-reading)?\.(json|mp3)$/) || [])[1] || 0);
    const hz = v => v == null ? 'no pitch found' : v.toFixed(0) + ' Hz';
    for (let k = 0, n = kept ? +kept : Math.max(...numbers) + 1; k < count; k++, n++) {
      const reading = path.join(TAKES, `take-${n}-reading`);
      if (kept) { if (!fs.existsSync(reading + '.json') || !fs.existsSync(reading + '.mp3')) throw new Error(`There is no reading ${kept} in ${path.relative(APP, TAKES)}.`); }
      else {
        const seed = crypto.randomInt(0, 4294967295);
        const r = await api(`/v1/text-to-speech/${note.voice}/with-timestamps`, { method: 'POST', query: { output_format: 'mp3_44100_128' }, body: { text, model_id: note.model, voice_settings: note.settings, seed, previous_text: beside(p - 1), next_text: beside(p + 1) } });
        // the reading is kept as it came, so one that cannot be set in at once is still there to set in later
        fs.writeFileSync(reading + '.mp3', Buffer.from(r.audio_base64, 'base64'));
        fs.writeFileSync(reading + '.json', JSON.stringify({ paragraph: para, of: note.take, seed, alignment: r.alignment }));
      }
      const got = json(reading + '.json');
      const { file, measures: m, T } = setReading(bin, { note, takeFile: base + '.mp3', readingFile: reading + '.mp3', alignment: got.alignment, seed: got.seed, p, n, dir: TAKES });
      console.log(`take ${n}: ${path.relative(APP, file)}, take ${note.take} with paragraph ${para} read again; the film would run ${runningTime(T.duration)}`);
      console.log(`  spoken in ${m.spoken.now.toFixed(2)} s; the earlier words took ${m.spoken.before.toFixed(2)} s`);
      if (m.pace) console.log(`  pace: the first ${m.pace.words} words, which both readings say, took ${m.pace.now.toFixed(2)} s, and ${m.pace.before.toFixed(2)} s in take ${note.take}`);
      console.log(`  level: read at ${m.level.now.toFixed(1)} LUFS where take ${note.take} has ${m.level.before.toFixed(1)}, so it was set ${Math.abs(m.level.gain).toFixed(1)} dB ${m.level.gain < 0 ? 'down' : 'up'}`);
      console.log(`  pitch: ${hz(m.pitch.now)}, and ${hz(m.pitch.before)} in take ${note.take}`);
    }
    console.log('Watch it with "npm run film -- --take <n>", then run: npm run film:voice -- choose <n>');
    return;
  }
  throw new Error('Say what to do: models, find, add, design, keep, takes, choose or again. The head of scripts/film.mjs lists each.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [what, ...args] = process.argv.slice(2);
  try {
    if (what === 'picture') await picture(args);
    else if (what === 'voice') await voice(args);
    else if (what === 'check') console.log('film: ' + checkFilm().note);
    else throw new Error('Run it as "npm run film" or "npm run film:voice".');
  } catch (e) { console.error(e.message); process.exit(1); }
}
