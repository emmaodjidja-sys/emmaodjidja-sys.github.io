// The film page: loads the tracker's own files, builds the film and hands it to whoever asks for a frame.
// window.film.seek(t) draws the frame for the second t. scripts/film.mjs calls it once for every frame it renders.
import { filmFacts } from './facts.js';
import { buildTimeline, estimateTimes, FPS, SIZE } from './timeline.js';
import { filmCues } from './cues.js';
import { makeFilm } from './scenes.js';

const ROOT = new URL('../../', import.meta.url);
const get = async (file, bytes) => {
  const r = await fetch(new URL(file, ROOT));
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return bytes ? new Uint8Array(await r.arrayBuffer()) : r.json();
};
const FACES = ['500 80px "Bodoni Moda"', '600 80px "Bodoni Moda"', '500 40px Archivo', '600 40px Archivo', '800 40px Archivo', '500 20px "JetBrains Mono"', '600 20px "JetBrains Mono"'];
const PLATES = ['16', '08', '03', '09'];

async function boot() {
  const q = new URLSearchParams(location.search), canvas = document.getElementById('frame');
  if (q.has('render')) document.body.classList.add('render');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { alpha: false });
  // ?take=2 times the film from a recorded take that is not chosen yet, read from where the takes are kept
  const take = /^\d+$/.test(q.get('take') || '') ? q.get('take') : null;
  const [D, gold, world, plates, timing] = await Promise.all(['data.json', 'gold.json', 'world.json', 'plates.json', take ? `tests/out/film/takes/take-${take}.json` : 'src/film/timing.json'].map(f => get(f)));
  const tones = Object.fromEntries(await Promise.all(PLATES.map(async id => [id, await get(plates.plates[id].file, true)])));
  // the film is set in the site's own faces; a frame drawn before they load would be set in a stand-in
  await Promise.all(FACES.map(f => document.fonts.load(f, 'Cinkassé $1,284 Mm')));
  for (const f of FACES) if (!document.fonts.check(f)) throw new Error(`the face ${f} did not load`);

  const F = filmFacts(D, gold), T = buildTimeline(timing.times || estimateTimes()), C = filmCues(T, F);
  const film = makeFilm({ ctx, F, C, D, world, plates, tones });
  let now = 0;
  const seek = t => { now = Math.min(T.duration, Math.max(0, t)); film.draw(now); return now; };

  /* looking at it by hand */
  const scrub = document.getElementById('scrub'), clock = document.getElementById('clock'), button = document.getElementById('play');
  scrub.max = T.duration;
  const tell = () => { scrub.value = now; clock.textContent = `${now.toFixed(2)} of ${T.duration.toFixed(2)} s, scene ${(T.scenes.filter(s => now >= s.t0).pop() || T.scenes[0]).n}`; };
  let running = false, base = 0;
  const tick = stamp => { if (!running) return; seek((stamp - base) / 1000); tell(); if (now >= T.duration) { running = false; button.textContent = 'Play'; return; } requestAnimationFrame(tick); };
  const play = on => { running = on; button.textContent = on ? 'Stop' : 'Play'; if (on) { if (now >= T.duration) now = 0; base = performance.now() - now * 1000; requestAnimationFrame(tick); } };
  button.addEventListener('click', () => play(!running));
  scrub.addEventListener('input', () => { play(false); seek(+scrub.value); tell(); });
  addEventListener('keydown', e => {
    if (e.key === ' ') { e.preventDefault(); play(!running); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { play(false); seek(now + (e.key === 'ArrowRight' ? 1 : -1)); tell(); }
  });

  seek(+q.get('t') || 0); tell();
  if (q.has('play')) play(true);
  window.film = {
    ready: true, fps: FPS, size: SIZE, duration: T.duration, frames: T.frames, timed: timing.times ? 'take' : 'estimate',
    scenes: T.scenes.map(s => ({ n: s.n, t0: s.t0, t1: s.t1 })), hits: C.hits, steps: film.steps, holds: film.holds, figures: F.figures,
    seek, frame: i => seek(i / FPS),
    // the frame on the canvas as a PNG, in base64
    png: () => canvas.toDataURL('image/png').slice('data:image/png;base64,'.length)
  };
}

boot().catch(err => {
  document.getElementById('note').textContent = String(err && err.stack || err);
  window.film = { ready: false, error: String(err && err.message || err) };
});
