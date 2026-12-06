/* The film on the cover of the overview. The page holds a plain video with the browser's controls, its poster and its
   captions track; that is what a reader without this script gets. With it the film waits on its opening frame under one
   play button. A click plays it in place with its sound. A bar of controls shows while the pointer or the keyboard is
   on the film, and while it is stopped part way. The film stops when the cover leaves the screen, and goes back to its
   opening frame when it ends. A film that cannot play is taken out of the page, and the cover shows its own plate. */
const IDLE = 2600;  // ms the bar stays after the pointer or a key last moved
const STEP = 5;     // seconds an arrow key moves the film
const SEEN = .4;    // the share of the frame that has to be on screen for the film to go on playing
const clock = s => { const n = Math.max(0, Math.floor(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };

export function initFilm() {
  const box = document.getElementById('film'), v = box && box.querySelector('video');
  if (!v) return;
  const by = id => document.getElementById(id);
  const play = by('filmPlay'), toggle = by('filmToggle'), seek = by('filmSeek'), time = by('filmTime'), cc = by('filmCc'), full = by('filmFull'), cap = by('filmCap');
  const source = v.querySelector('source'), trackEl = v.querySelector('track'), track = trackEl && trackEl.track;
  let captions = false, idle = 0;

  /* ---------- full screen ---------- */
  const fullEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  const quiet = p => { if (p && p.catch) p.catch(() => {}); };
  function leaveFull() { const f = document.exitFullscreen || document.webkitExitFullscreen; if (f) quiet(f.call(document)); }
  function toFull() {
    if (fullEl() === box) return leaveFull();
    const f = box.requestFullscreen || box.webkitRequestFullscreen;
    if (f) quiet(f.call(box));
    // an iPhone shows a film full screen in its own player, which draws the captions itself
    else if (v.webkitEnterFullscreen) { if (track) track.mode = captions ? 'showing' : 'hidden'; v.webkitEnterFullscreen(); }
  }

  // A browser that cannot play the film, or a file that does not arrive: the film leaves the page.
  function gone() { if (fullEl() === box) leaveFull(); clearTimeout(idle); box.remove(); }
  if (!v.canPlayType || !v.canPlayType('video/mp4')) return gone();
  v.addEventListener('error', gone);
  if (source) source.addEventListener('error', gone);

  /* ---------- state ---------- */
  const length = () => (isFinite(v.duration) && v.duration > 0 ? v.duration : +box.dataset.seconds || 0);
  const set = state => { box.dataset.state = state; toggle.setAttribute('aria-label', state === 'playing' ? 'Pause' : 'Play'); };
  function tell() {
    const t = v.currentTime || 0, d = length();
    seek.max = d; seek.value = t;
    seek.style.setProperty('--p', (d ? 100 * t / d : 0) + '%');
    seek.setAttribute('aria-valuetext', `${clock(t)} of ${clock(d)}`);
    time.textContent = `${clock(t)} / ${clock(d)}`;
  }
  // the bar comes up, and goes once nothing has moved for a while; it stays while the keyboard is on it
  function wake() {
    box.dataset.ui = '';
    clearTimeout(idle);
    idle = setTimeout(() => { if (box.querySelector(':focus-visible')) wake(); else delete box.dataset.ui; }, IDLE);
  }
  // The captions are read from the track and set in the frame's own type, at its head, where the film holds no type.
  // The browser draws none of its own: the track is hidden, never showing.
  function showCue() {
    const cues = captions && track && box.dataset.state !== 'rest' ? track.activeCues : null, text = cues && cues.length ? cues[0].text : '';
    cap.textContent = text; cap.hidden = !text;
  }
  function setCaptions(on) {
    captions = on; cc.setAttribute('aria-pressed', String(on));
    if (on && track.mode === 'disabled') track.mode = 'hidden';
    showCue();
  }
  function start() {
    if (track && track.mode === 'disabled') track.mode = 'hidden';
    v.muted = false;
    quiet(v.play());
  }
  const flip = () => { if (v.paused) start(); else v.pause(); };
  // back to the opening frame, which is the poster
  function rest() {
    if (fullEl() === box) leaveFull();
    const inside = box.contains(document.activeElement);
    v.pause(); if (v.currentTime) v.currentTime = 0;
    set('rest'); clearTimeout(idle); delete box.dataset.ui;
    showCue(); tell();
    if (inside) play.focus({ preventScroll: true });
  }

  v.addEventListener('play', () => {
    const fromButton = document.activeElement === play;
    set('playing'); wake();
    // the play button goes; the keyboard is handed the button that stops the film
    if (fromButton) toggle.focus({ preventScroll: true });
  });
  v.addEventListener('pause', () => { if (!v.ended && box.dataset.state === 'playing') set('paused'); });
  v.addEventListener('ended', rest);
  for (const ev of ['timeupdate', 'durationchange', 'seeking']) v.addEventListener(ev, tell);
  v.addEventListener('click', flip);
  play.addEventListener('click', start);
  toggle.addEventListener('click', flip);
  seek.addEventListener('input', () => { v.currentTime = +seek.value; tell(); wake(); });
  full.addEventListener('click', toFull);
  if (track) { track.addEventListener('cuechange', showCue); cc.addEventListener('click', () => setCaptions(!captions)); } else cc.hidden = true;
  if (!(box.requestFullscreen || box.webkitRequestFullscreen || v.webkitEnterFullscreen)) full.hidden = true;
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => {
    const on = fullEl() === box;
    box.toggleAttribute('data-full', on); full.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen');
  });
  v.addEventListener('webkitendfullscreen', () => { if (track) track.mode = 'hidden'; });

  for (const ev of ['pointermove', 'pointerdown', 'focusin']) box.addEventListener(ev, wake);
  box.addEventListener('pointerleave', () => { if (!box.querySelector(':focus-visible')) { clearTimeout(idle); idle = setTimeout(() => { delete box.dataset.ui; }, 500); } });
  // on the film a key does what it does in any player: space or k plays and stops, the arrows move it, f and c
  box.addEventListener('keydown', e => {
    if (box.dataset.state === 'rest' || e.altKey || e.ctrlKey || e.metaKey) return;
    wake();
    const onButton = !!e.target.closest('button'), onSeek = e.target === seek;
    if (e.key === 'k' || (e.key === ' ' && !onButton)) { e.preventDefault(); flip(); }
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !onSeek) { e.preventDefault(); v.currentTime = Math.min(length(), Math.max(0, v.currentTime + (e.key === 'ArrowRight' ? STEP : -STEP))); }
    else if (e.key === 'f' && !full.hidden) toFull();
    else if (e.key === 'c' && track) setCaptions(!captions);
  });
  // the film stops when the cover is scrolled off the screen, and waits there
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { for (const e of es) if (e.intersectionRatio < SEEN && !v.paused && fullEl() !== box) v.pause(); }, { threshold: [0, SEEN] }).observe(box);
  }

  // the browser's own controls go last, so a script that stops above leaves the film playable
  v.controls = false;
  set('rest'); tell();
}
