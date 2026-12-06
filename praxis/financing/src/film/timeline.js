// The clock of the film. It takes the time of every spoken word from the chosen take and gives back the film's own
// times: when each word is heard, where each scene starts, what the captions say and when, and how the take is cut
// so that every pause has the length the film needs. No document access: the film page and the build both run it.
import { NARRATION, TOGETHER, FIGURE_WORDS, scriptWords, norm } from './script.js';

export const FPS = 30;
export const SIZE = 1080;
export const LEAD = 1.6;    // seconds of picture before the first word, while the cover plate lets go
export const TAIL = 5.0;    // seconds after the last word: the title, then the cover plate alone
export const LEAD_IN = .35; // a scene's picture changes this long before its first word
// A scene that has to stand for a while before a word that comes later opens early. Scene 7 shows every link, with its
// count and source, for two seconds before the links go dark on "beyond the reach".
const EARLY = { 7: { phrase: 'beyond the reach', before: 3.55 } };

// The pause before a word, as [least, most] seconds. A take that pauses for less is given silence, one that pauses
// for more is trimmed inside the pause. Before the first word of a paragraph the pause holds the figure on screen.
const BEFORE_PARAGRAPH = { 1: [2.3, 2.8], 2: [1.4, 1.9], 3: [1.1, 1.6], 4: [2.3, 2.8], 5: [1.8, 2.3], 6: [2.6, 3.1], 7: [.9, 1.3], 8: [1.2, 1.7], 9: [2.4, 2.9], 10: [1.9, 2.4] };
export function pauseRule(w) {
  if (w.beat === 'long beat') return [1.25, 1.4];
  if (w.first) return BEFORE_PARAGRAPH[w.p] || [1, 1.6];
  if (w.beat === 'beat') return [.7, 1.1];
  return [0, 1.3];
}

// The words of an ElevenLabs alignment with their times. Anything in square or angle brackets is a direction, and a
// run of punctuation on its own is no word.
export function spokenWords(alignment) {
  const ch = alignment.characters, a = alignment.character_start_times_seconds, b = alignment.character_end_times_seconds;
  if (!Array.isArray(ch) || ch.length !== a.length || ch.length !== b.length) throw new Error('the alignment does not hold one time for each character');
  const out = []; let cur = null, depth = 0;
  const close = () => { if (cur && norm(cur.text)) out.push(cur); cur = null; };
  ch.forEach((piece, i) => {
    for (const c of String(piece)) {
      if (c === '[' || c === '<') { close(); depth++; continue; }
      if (c === ']' || c === '>') { depth = Math.max(0, depth - 1); continue; }
      if (depth) continue;
      if (/\s/.test(c)) { close(); continue; }
      if (!cur) cur = { text: '', a: a[i], b: b[i] };
      cur.text += c; cur.b = b[i];
    }
  });
  close();
  return out;
}

// The times of a take as the timing file keeps them: one [start, end] for each word of the script, in order.
export function takeTimes(alignment, narration = NARRATION) {
  const script = scriptWords(narration), spoken = spokenWords(alignment);
  for (let i = 0; i < Math.max(script.length, spoken.length); i++) {
    const s = script[i], w = spoken[i];
    if (!s || !w || s.norm !== norm(w.text)) throw new Error(`the take and the script part at word ${i + 1}: the script has "${s ? s.text : 'nothing'}", the take "${w ? w.text : 'nothing'}"`);
  }
  return spoken.map(w => [Math.round(w.a * 1000) / 1000, Math.round(w.b * 1000) / 1000]);
}

// Times for a film with no voice yet, from the length of the words. They stand in until a take is chosen.
export function estimateTimes(narration = NARRATION) {
  const out = []; let t = .2;
  for (const w of scriptWords(narration)) {
    if (out.length) t += w.first ? .7 : w.beat ? .6 : 0;
    const letters = w.norm.replace(/\d/g, 'xxx').length, d = .07 + .05 * letters;
    out.push([Math.round(t * 1000) / 1000, Math.round((t + d) * 1000) / 1000]);
    t += d + (/[.?!]$/.test(w.text) ? .4 : /,$/.test(w.text) ? .2 : .03);
  }
  return out;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const frame = t => Math.round(t * FPS) / FPS;

// What has to stand on screen for two seconds, whatever the pace of the reader. A quick reader says the words under a
// figure in less time, so the pause after them grows by what is missing. Each rule gives the moment the figure comes
// on, the moment the picture moves on, the least seconds between the two (two seconds, what the scene takes to bring
// the figure on and off, and a twentieth to spare) and the word whose pause grows: the first of the next scene, or
// the first of the next sentence. The film page measures the same holds as it draws, and the render stops on one that
// is short, so a rule that falls behind the scenes is found there.
const said = (p, phrase, end) => T => T.at(p, phrase)[end ? 't1' : 't0'], opens = n => T => T.scene(n).t0;
const firstOf = n => T => T.scene(n).first, wordOf = (p, phrase) => T => T.at(p, phrase).i;
const STANDS = [
  { name: 'ransom', from: said(0, 'Fifty million'), to: opens(2), least: 2.87, grow: firstOf(2) },
  { name: 'offensive', from: said(1, 'offensive'), to: opens(3), least: 2.57, grow: firstOf(3) },
  { name: 'taxes', from: said(3, 'A tax'), to: said(3, 'half price'), least: 2.72, grow: wordOf(3, 'A stolen herd') },
  { name: 'livestock gone', from: said(3, 'in a market'), to: opens(5), least: 3.62, grow: firstOf(5) },
  { name: 'ISWAP', from: said(4, 'a hundred and ninety-one million'), to: said(4, 'In Somalia'), least: 2.92, grow: wordOf(4, 'In Somalia') },
  { name: 'Al-Shabaab', from: said(4, 'a hundred and fifty million'), to: opens(6), least: 3.22, grow: firstOf(6) },
  { name: 'gold prices', from: said(5, 'Then there is gold'), to: opens(7), least: 7.47, grow: firstOf(7) },
  { name: 'gold prices', from: said(5, 'ten per cent', true), to: opens(7), least: 3.92, grow: firstOf(7) },
  { name: 'gold and events', from: said(5, 'jihadist events'), to: opens(7), least: 3.37, grow: firstOf(7) },
  { name: 'direct reach', from: said(7, 'still holds', true), to: opens(8), least: 2.87, grow: firstOf(8) },
  { name: 'brokers', from: said(8, 'cut its brokers'), to: said(8, 'Trade went up'), least: 2.79, grow: wordOf(8, 'Trade went up') },
  { name: 'animals sold', from: said(8, 'Trade went up'), to: opens(9), least: 2.72, grow: firstOf(9) }
];

// times: one [start, end] per word of the script, in seconds of the take.
// Returns { words, cuts, scenes, captions, duration, frames, stretched, at(paragraph, phrase), scene(n) }.
// words: the script's words with t0 and t1 in seconds of the film. cuts: the pieces of the take to lay end to end,
// each { from, to, at }: seconds of the take, and where the piece starts in the film. stretched: the seconds added
// to the pause before a word so that a figure stands for its two seconds, by the number of the word.
export function buildTimeline(times, narration = NARRATION) {
  const extra = {}; let T = layTimeline(times, narration, extra);
  // one rule at a time, in the order of the film: a pause that grows moves all that comes after it
  for (const r of STANDS) {
    const short = r.least - (r.to(T) - r.from(T));
    if (short <= 1e-9) continue;
    const i = r.grow(T); extra[i] = Math.ceil(((extra[i] || 0) + short) * 1000) / 1000;
    T = layTimeline(times, narration, extra);
  }
  return T;
}
function layTimeline(times, narration, extra) {
  const script = scriptWords(narration);
  if (!Array.isArray(times) || times.length !== script.length) throw new Error(`the timing holds ${Array.isArray(times) ? times.length : 0} words and the script ${script.length}`);
  const words = script.map((w, i) => ({ ...w, a: times[i][0], b: times[i][1] }));
  for (let i = 0; i < words.length; i++) if (!(words[i].b > words[i].a) || (i && words[i].a < words[i - 1].a)) throw new Error(`the timing of word ${i + 1}, "${words[i].text}", is out of order`);

  const cuts = [], pauses = [];
  let from = Math.max(0, words[0].a - .12), at = LEAD - (words[0].a - from);
  words.forEach((w, i) => {
    if (!i) { w.t0 = LEAD; w.t1 = LEAD + (w.b - w.a); return; }
    const prev = words[i - 1], natural = Math.max(0, w.a - prev.b), [least, most] = pauseRule(w);
    let pause = clamp(natural, least, most) + (extra[i] || 0);
    // the long beat is cut even when the take paused long enough: all but a breath of the take's own pause is left
    // out, so the second before the turn is silence and nothing else
    const long = w.beat === 'long beat';
    if (!long && Math.abs(pause - natural) <= .02) pause = natural;
    else {
      const keep = Math.min(natural / 2, pause / 2, long ? .12 : Infinity);
      cuts.push({ from, to: prev.b + keep, at });
      from = w.a - keep; at = prev.t1 + pause - keep;
    }
    w.t0 = prev.t1 + pause; w.t1 = w.t0 + (w.b - w.a);
    if (w.first || w.beat) pauses.push({ before: w.i, natural, pause });
  });
  const last = words[words.length - 1];
  cuts.push({ from, to: last.b + .45, at });
  const duration = Math.ceil((last.t1 + TAIL) * FPS) / FPS;

  // a scene runs from its cut to the next one; the first starts the film
  const scenes = [];
  const opens = w => { const e = EARLY[w.scene]; return frame(Math.min(w.t0 - LEAD_IN, e ? atPhrase(w.p, e.phrase).t0 - e.before : Infinity)); };
  for (const w of words) if (w.first && !scenes.some(s => s.n === w.scene)) scenes.push({ n: w.scene, t0: scenes.length ? opens(w) : 0, first: w.i });
  scenes.forEach((s, k) => { s.t1 = k + 1 < scenes.length ? scenes[k + 1].t0 : duration; s.last = (k + 1 < scenes.length ? scenes[k + 1].first : words.length) - 1; s.spokenEnd = words[s.last].t1; });

  // phrase: words as the script has them, case and punctuation aside. Returns { t0, t1 } of its nth use in the paragraph.
  function atPhrase(p, phrase, nth = 1) {
    const want = phrase.split(/\s+/).map(norm).filter(Boolean), list = words.filter(w => w.p === p);
    let seen = 0;
    for (let i = 0; i + want.length <= list.length; i++) {
      if (want.every((n, k) => list[i + k].norm === n) && ++seen === nth) return { t0: list[i].t0, t1: list[i + want.length - 1].t1, i: list[i].i };
    }
    throw new Error(`paragraph ${p + 1} of the narration does not say "${phrase}"`);
  }

  return {
    words, cuts, pauses, scenes, duration, frames: Math.round(duration * FPS), captions: captionsOf(words, duration), stretched: { ...extra },
    at: atPhrase, scene: n => { const s = scenes.find(x => x.n === n); if (!s) throw new Error(`no scene ${n}`); return s; },
    paragraph: p => { const list = words.filter(w => w.p === p); return { t0: list[0].t0, t1: list[list.length - 1].t1 }; }
  };
}

/* ---------- captions ---------- */
const LINE = 37, CUE = 2 * LINE, SHOWN = 1;  // SHOWN: seconds a caption should stand before the next takes its place
const ARTICLE = new Set(['a', 'an', 'the']), LINK = new Set(['to', 'of', 'in', 'on', 'at', 'by', 'for', 'and', 'its', 'than']);
const bare = w => w.text.toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, '');
const stops = w => /[.?!,;:]$/.test(w.text);
// which words of a run belong to a figure said in words: "a hundred and fifty million", "ten per cent", "2025"
function figureWords(list) {
  const f = list.map(w => { const b = bare(w); return !!b && b.split('-').every(p => FIGURE_WORDS.has(p) || /^\d+$/.test(p)); });
  list.forEach((w, i) => {
    const b = bare(w), next = list[i + 1];
    if (b === 'and' && f[i - 1] && f[i + 1]) f[i] = true;
    if (b === 'a' && next && /^(hundred|thousand|million)$/.test(bare(next))) f[i] = true;
  });
  return f;
}
// The break nearest the middle of a run of words, where the words allow one. A break is welcome after a full stop or
// a comma, and before a figure of three words or more. It is unwelcome inside a figure or a name, and after a word
// that leans on the next one: a line does not end on "a" or "the", and rather not on "to" or "of". max: the most a
// side may hold, when the two sides are the lines of one caption.
function splitNear(list, max = Infinity) {
  const len = (a, b) => list.slice(a, b).map(w => w.text).join(' ').length, total = len(0, list.length), fig = figureWords(list);
  const figureFrom = k => { let n = 0; while (fig[k + n] && (!n || !stops(list[k + n - 1]))) n++; return n; };
  let best = 1, score = Infinity;
  for (let k = 1; k < list.length; k++) {
    const prev = list[k - 1], p = bare(prev), pair = p + ' ' + bare(list[k]);
    let s = Math.abs(len(0, k) - total / 2) - (/[.?!]$/.test(prev.text) ? 14 : /[,;:]$/.test(prev.text) ? 9 : 0);
    if (!stops(prev)) {
      if (fig[k - 1] && fig[k]) s += 30; else if (figureFrom(k) >= 3) s -= 7;
      if (TOGETHER.some(name => (' ' + name + ' ').includes(' ' + pair + ' '))) s += 30;
      s += ARTICLE.has(p) ? 12 : LINK.has(p) ? 5 : 0;
    }
    if (len(0, k) > max || len(k, list.length) > max) s += 100;
    if (s < score) { score = s; best = k; }
  }
  return best;
}
function chunks(list) {
  if (list.map(w => w.text).join(' ').length <= CUE || list.length < 2) return [list];
  const k = splitNear(list);
  return [...chunks(list.slice(0, k)), ...chunks(list.slice(k))];
}
function lines(list) {
  const text = list.map(w => w.text).join(' ');
  if (text.length <= LINE || list.length < 2) return [text];
  const k = splitNear(list, LINE);
  return [list.slice(0, k).map(w => w.text).join(' '), list.slice(k).map(w => w.text).join(' ')];
}
function captionsOf(words, duration) {
  const out = [];
  const sentences = []; for (const w of words) (sentences[w.s] = sentences[w.s] || []).push(w);
  // A sentence that would be gone in under a second shares its caption with the one after it, when the two are of one
  // paragraph, no beat stands between them and they fit the two lines.
  const groups = [];
  for (const s of sentences) {
    const g = groups[groups.length - 1], text = g && g.concat(s).map(w => w.text).join(' ');
    if (g && g[0].p === s[0].p && !s[0].beat && s[0].t0 - g[0].t0 < SHOWN && text.length <= CUE) g.push(...s); else groups.push(s.slice());
  }
  for (const s of groups) for (const part of chunks(s)) out.push({ t0: part[0].t0 - .04, t1: part[part.length - 1].t1 + .35, lines: lines(part) });
  out.forEach((c, i) => {
    c.t0 = Math.max(0, c.t0);
    // a caption of a word or two stands a little longer than its words, where the next one leaves it the time
    if (c.t1 - c.t0 < 1.2) c.t1 = c.t0 + 1.2;
    const next = out[i + 1];
    c.t1 = Math.min(c.t1, next ? next.t0 - .04 : duration);
  });
  return out;
}

const stamp = t => { const ms = Math.round(t * 1000), p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`; };
// The captions as a WebVTT file.
export const toVTT = captions => 'WEBVTT\n\n' + captions.map((c, i) => `${i + 1}\n${stamp(c.t0)} --> ${stamp(c.t1)}\n${c.lines.join('\n')}\n`).join('\n');

// The running time as the play button gives it: "1 min 44".
export const runningTime = seconds => { const s = Math.round(seconds); return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`; };
