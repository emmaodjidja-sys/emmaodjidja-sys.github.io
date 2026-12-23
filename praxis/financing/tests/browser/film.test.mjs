// The film on the cover of the overview: the video with its poster and its captions, the one play button, what a click
// does, and how the cover holds with the film on it. With no film rendered yet the cover holds none, and the tests that
// need one are skipped with a note.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { open, openApart, shutdown } from './helpers.mjs';
import { runningTime } from '../../src/film/timeline.js';

const at = f => new URL('../../' + f, import.meta.url);
const RENDERED = fs.existsSync(at('film/film.json'));
const M = RENDERED ? JSON.parse(fs.readFileSync(at('film/film.json'), 'utf8')) : null;
const skip = RENDERED ? false : 'no film is rendered yet: run npm run film, then npm run build';
// the text of every caption, in order
const CUES = RENDERED ? fs.readFileSync(at('film/film.en.vtt'), 'utf8').split(/\r?\n\r?\n/).slice(1).map(c => c.trim().split(/\r?\n/).slice(2).join('\n')).filter(Boolean) : [];
const LONG = 30000;

after(shutdown);

// Runs in the page: where the film stands and what state it is in.
const state = () => {
  const box = document.querySelector('#film'), v = box && box.querySelector('video');
  if (!v) return null;
  const r = e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
  const shown = e => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
  return {
    state: box.dataset.state, paused: v.paused, t: v.currentTime, muted: v.muted, volume: v.volume, controls: v.controls,
    track: v.querySelector('track').track.mode, full: !!document.fullscreenElement, focus: document.activeElement && document.activeElement.id,
    playShown: shown(document.querySelector('#filmPlay')), barShown: shown(document.querySelector('.film-bar')),
    cap: document.querySelector('#filmCap').hidden ? '' : document.querySelector('#filmCap').textContent,
    film: r(box), video: r(v), pic: r(document.querySelector('#top > .pic'))
  };
};
const playing = page => page.waitForFunction(() => { const v = document.querySelector('#film video'); return v && !v.paused && v.currentTime > .3; }, null, { timeout: LONG });

test('with no film rendered the cover holds none and keeps its plate', { skip: RENDERED ? 'a film is rendered' : false }, async () => {
  const A = await open();
  try {
    assert.equal(await A.page.$('#film'), null);
    assert.equal(await A.page.$('#top video'), null);
    await A.page.waitForFunction(() => !!document.querySelector('#top canvas.still').dataset.drawn);
    assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []);
  } finally { await A.close(); }
});

test('the cover holds the film: a video with its poster and its captions track, waiting under one play button', { skip }, async () => {
  const A = await open();
  try {
    const p = A.page;
    const tags = await p.evaluate(() => {
      const v = document.querySelector('#top > .pic > #film > video'), tr = v.querySelector('track'), src = v.querySelector('source');
      return {
        playsinline: v.hasAttribute('playsinline'), preload: v.getAttribute('preload'), autoplay: v.hasAttribute('autoplay'), loop: v.hasAttribute('loop'),
        poster: v.getAttribute('poster'), src: src.getAttribute('src'), type: src.getAttribute('type'), label: v.getAttribute('aria-label'),
        track: { kind: tr.getAttribute('kind'), lang: tr.getAttribute('srclang'), src: tr.getAttribute('src'), label: tr.getAttribute('label') },
        button: document.querySelector('#filmPlay').innerText.replace(/\s+/g, ' ').trim()
      };
    });
    assert.deepEqual(tags.track, { kind: 'captions', lang: 'en', src: './film/film.en.vtt', label: 'English' });
    assert.equal(tags.playsinline, true); assert.equal(tags.preload, 'metadata'); assert.equal(tags.autoplay, false); assert.equal(tags.loop, false);
    assert.equal(tags.poster, './film/film.jpg'); assert.equal(tags.src, './film/film.mp4'); assert.equal(tags.type, 'video/mp4');
    // the button and the video's name both give the running time the film has
    const time = runningTime(M.duration);
    assert.match(tags.button, /^Play the film /i);
    assert.ok(tags.button.toLowerCase().includes(time), tags.button);
    assert.ok(tags.label.includes(time), tags.label);
    // the poster and the captions are there to be had, and the poster is the size of the film
    const files = await p.evaluate(async () => {
      const v = document.querySelector('#film video'), img = new Image();
      img.src = v.poster; await img.decode();
      const vtt = await fetch(v.querySelector('track').src);
      return { w: img.naturalWidth, h: img.naturalHeight, vtt: vtt.ok && (await vtt.text()).startsWith('WEBVTT'), type: vtt.headers.get('content-type') };
    });
    assert.deepEqual(files, { w: M.size, h: M.size, vtt: true, type: 'text/vtt; charset=utf-8' });
    // it waits: nothing plays, the browser's own controls are gone, and the play button shows
    const s = await p.evaluate(state);
    assert.equal(s.state, 'rest'); assert.equal(s.paused, true); assert.equal(s.t, 0); assert.equal(s.controls, false);
    assert.equal(s.playShown, true); assert.equal(s.barShown, false);
    assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []);
  } finally { await A.close(); }
});

test('one click plays the film in place with its sound, and nothing is reported against the policy', { skip }, async () => {
  const A = await open();
  try {
    const p = A.page;
    await p.click('#filmPlay');
    await playing(p);
    const s = await p.evaluate(state);
    assert.equal(s.state, 'playing'); assert.equal(s.muted, false); assert.equal(s.volume, 1);
    // in place: the film fills the cover's picture box, and nothing went full screen
    assert.equal(s.full, false);
    for (const k of ['x', 'y', 'w', 'h']) { assert.ok(Math.abs(s.film[k] - s.pic[k]) <= 1, k + ' ' + JSON.stringify(s)); assert.ok(Math.abs(s.video[k] - s.pic[k]) <= 1, k + ' ' + JSON.stringify(s)); }
    assert.equal(s.playShown, false);
    // the keyboard is handed the button that stops the film
    assert.equal(s.focus, 'filmToggle');
    assert.equal(await p.getAttribute('#filmToggle', 'aria-label'), 'Pause');
    // captions are off until asked for; once on they are set by the page, and the browser draws none of its own
    assert.equal(s.cap, '');
    // a reader's pointer brings the bar up first; a click sent at a bar that has gone scrolls the film away, which pauses it
    await p.hover('#film video', { position: { x: 40, y: 40 } });
    await p.click('#filmCc');
    assert.equal(await p.getAttribute('#filmCc', 'aria-pressed'), 'true');
    await p.waitForFunction(() => !document.querySelector('#filmCap').hidden, null, { timeout: LONG })
      .catch(async e => { throw new Error(e.message + ' ' + JSON.stringify(await p.evaluate(() => { const v = document.querySelector('#film video'), e = v.querySelector('track'), t = e.track; return { t: v.currentTime, paused: v.paused, ready: v.readyState, net: v.networkState, track: e.readyState, mode: t.mode, cues: t.cues && t.cues.length, active: t.activeCues && t.activeCues.length, state: document.querySelector('#film').dataset.state }; }))); });
    const c = await p.evaluate(state);
    assert.ok(CUES.includes(c.cap), JSON.stringify(c.cap));
    assert.equal(c.track, 'hidden');
    // the bar stops it part way and starts it again
    await p.click('#filmToggle');
    await p.waitForFunction(() => document.querySelector('#film').dataset.state === 'paused');
    assert.equal((await p.evaluate(state)).paused, true);
    assert.equal(await p.getAttribute('#filmToggle', 'aria-label'), 'Play');
    await p.click('#filmToggle');
    await p.waitForFunction(() => document.querySelector('#film').dataset.state === 'playing');
    // the file holds sound, and the browser is decoding it
    await p.waitForFunction(() => document.querySelector('#film video').webkitAudioDecodedByteCount > 0, null, { timeout: LONG });
    assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []);
  } finally { await A.close(); }
});

test('the film stops when the cover is scrolled off the screen, and goes back to its opening frame when it ends', { skip }, async () => {
  const A = await open();
  try {
    const p = A.page;
    await p.click('#filmPlay');
    await playing(p);
    await p.evaluate(() => document.querySelector('#edition').scrollIntoView());
    await p.waitForFunction(() => document.querySelector('#film video').paused, null, { timeout: LONG });
    assert.equal((await p.evaluate(state)).state, 'paused');
    // back on the cover it waits where it stopped; it does not start again by itself
    await p.evaluate(() => scrollTo(0, 0));
    await p.waitForTimeout(400);
    const back = await p.evaluate(state);
    assert.equal(back.paused, true); assert.ok(back.t > 0);
    // played to its end, it is at its opening frame again with the play button on it
    await p.evaluate(() => { const v = document.querySelector('#film video'); v.currentTime = Math.max(0, v.duration - 1.2); });
    await p.click('#filmToggle');
    await p.waitForFunction(() => document.querySelector('#film').dataset.state === 'rest', null, { timeout: LONG });
    const end = await p.evaluate(state);
    assert.equal(end.paused, true); assert.equal(end.t, 0); assert.equal(end.playShown, true); assert.equal(end.barShown, false); assert.equal(end.cap, '');
    assert.equal(end.focus, 'filmPlay');
    assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []);
  } finally { await A.close(); }
});

test('the cover holds at 1440 and at 390 wide: the film is square, and the title and the button are whole and clear of it', { skip }, async () => {
  for (const o of [{ width: 1440, height: 900 }, { mobile: true }]) {
    const A = await open(o);
    try {
      const p = A.page;
      await p.evaluate(() => document.fonts.ready);
      const m = await p.evaluate(() => {
        const r = s => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
        return { vw: innerWidth, vh: innerHeight, wide: document.documentElement.scrollWidth, film: r('#film'), play: r('#filmPlay'), h1: r('#top h1'), btn: r('#top a.btn'), nav: r('.sitenav'), cover: r('#top') };
      });
      const where = JSON.stringify(m), apart = (a, b) => a.r <= b.x || b.r <= a.x || a.b <= b.y || b.b <= a.y, inside = (a, b) => a.x >= b.x - .5 && a.r <= b.r + .5 && a.y >= b.y - .5 && a.b <= b.b + .5;
      assert.ok(Math.abs(m.film.w - m.film.h) <= 1 && m.film.w >= 300, where);
      assert.ok(m.wide <= m.vw, where);
      // the film stands clear of the site nav, inside the cover and the screen's width
      assert.ok(m.film.y >= m.nav.b && m.film.x >= 0 && m.film.r <= m.vw && m.film.b <= m.cover.b, where);
      assert.ok(inside(m.play, m.film), where);
      // the title and the way in are whole, on the first screen, and no part of either lies under the film
      for (const k of ['h1', 'btn']) {
        assert.ok(m[k].x >= 0 && m[k].r <= m.vw && m[k].y >= m.nav.b && m[k].b <= m.vh, k + ' ' + where);
        assert.ok(apart(m[k], m.film), k + ' ' + where);
      }
      assert.equal(await p.isVisible('#top h1'), true); assert.equal(await p.isVisible('#top a.btn'), true); assert.equal(await p.isVisible('#filmPlay'), true);
      assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []);
    } finally { await A.close(); }
  }
});

test('a film that cannot play leaves the page, and the cover shows its plate across its whole width', { skip }, async () => {
  const A = await open();
  try {
    const p = A.page;
    assert.ok(await p.$('#film'));
    // what the browser sends when the file does not arrive
    await p.evaluate(() => document.querySelector('#film source').dispatchEvent(new Event('error')));
    assert.equal(await p.$('#film'), null);
    await p.waitForFunction(() => {
      const top = document.querySelector('#top').getBoundingClientRect(), pic = document.querySelector('#top > .pic').getBoundingClientRect(), still = document.querySelector('#top canvas.still');
      return Math.abs(pic.width - top.width) <= 1 && Math.abs(pic.height - top.height) <= 1 && !!still.dataset.drawn && still.width > 0;
    }, null, { timeout: LONG });
    assert.deepEqual(A.errors, []); assert.deepEqual(A.csp, []);
  } finally { await A.close(); }
});

test('without script the film is a plain video with the browser controls, and no button of the page shows', { skip }, async () => {
  const A = await openApart({ javaScriptEnabled: false });
  try {
    const s = await A.page.evaluate(() => {
      const v = document.querySelector('#film video'), shown = e => getComputedStyle(e).display !== 'none';
      return { controls: v.hasAttribute('controls'), video: shown(v), play: shown(document.querySelector('#filmPlay')), bar: shown(document.querySelector('.film-bar')), cap: shown(document.querySelector('#filmCap')) };
    });
    assert.deepEqual(s, { controls: true, video: true, play: false, bar: false, cap: false });
  } finally { await A.close(); }
});
