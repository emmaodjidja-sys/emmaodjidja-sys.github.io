// The film on the cover: what it says and shows against the data, its clock, its captions, the check the build runs on
// it, and the block the page builder writes for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { filmFacts, screenStrings } from '../../src/film/facts.js';
import { NARRATION, LEDGER_SAID, TABLE_SAID, EDITION_SAID, plainText, spokenText, scriptWords, numberWords } from '../../src/film/script.js';
import { buildTimeline, estimateTimes, takeTimes, spokenWords, toVTT, runningTime, FPS } from '../../src/film/timeline.js';
import { filmCues } from '../../src/film/cues.js';
import { spawnSync } from 'node:child_process';
import { checkFilm, readFilm, findFfmpeg, frameCount, layBed, bedKind, duck, limit, hall, withSound, fitPart, layPieces, takeWords, pitchOf, LIMIT, RATE, PULSE, URGENT } from '../../scripts/film.mjs';
import { film } from '../../scripts/build-pages.mjs';
import { hits } from '../../scripts/copy-rules.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => JSON.parse(fs.readFileSync(path.join(APP, f), 'utf8'));
const D = read('data.json'), GOLD = read('gold.json');
const F = filmFacts(D, GOLD), T = buildTimeline(estimateTimes()), C = filmCues(T, F);

// A folder laid out as this one is, with what the film check reads, for a check against other data or another film.
function tempApp({ data = D, manifest = null, vtt = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'financing-film-'));
  fs.mkdirSync(path.join(dir, 'src/film'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(data));
  fs.copyFileSync(path.join(APP, 'gold.json'), path.join(dir, 'gold.json'));
  fs.writeFileSync(path.join(dir, 'src/film/timing.json'), JSON.stringify({ take: null, voice: null, model: null, times: null }));
  if (manifest) {
    fs.mkdirSync(path.join(dir, 'film'));
    fs.writeFileSync(path.join(dir, 'film/film.json'), JSON.stringify(manifest));
    fs.writeFileSync(path.join(dir, 'film/film.en.vtt'), vtt == null ? toVTT(T.captions) : vtt);
  }
  return dir;
}
const gone = dir => fs.rmSync(dir, { recursive: true, force: true });
const MANIFEST = { duration: T.duration, take: null, figures: F.figures };

test('the figures of the film are read from the data', () => {
  assert.equal(F.version, D.version);
  assert.deepEqual([F.ledger.records, F.ledger.sources], [LEDGER_SAID.records, LEDGER_SAID.sources]);
  assert.equal(F.ledger.held.records, D.records.length);
  assert.equal(F.ledger.held.sources, new Set(D.records.map(r => r.s)).size);
  assert.ok(F.ledger.held.records >= F.ledger.records && F.ledger.held.sources >= F.ledger.sources);
  // the film counts the table as it stood on the day it was recorded, and its picture leaves out the groups and methods added since
  assert.equal(F.matrix.groups, TABLE_SAID.groups);
  assert.equal(F.matrix.groups + TABLE_SAID.sinceGroups.length, D.groups.length);
  assert.deepEqual(F.model.groups.map(g => g.id), D.groups.map(g => g.id).filter(id => !TABLE_SAID.sinceGroups.includes(id)));
  assert.equal(F.matrix.raise + TABLE_SAID.since.length + F.matrix.move, D.methods.length);
  assert.equal(F.model.src.length, F.matrix.raise);
  assert.deepEqual([F.reach.links, F.tax.taxers], [TABLE_SAID.links, TABLE_SAID.taxers]);
  assert.ok(Object.values(D.cells).filter(c => c.w > 0).length >= TABLE_SAID.links);
  assert.equal(F.ransom.fig, D.records.find(r => r.id === 'R002').fig);
  const usd = v => '$' + Math.round(v).toLocaleString('en-US');
  assert.equal(F.gold.last, usd(GOLD.monthly[GOLD.monthly.length - 1]));
  assert.equal(F.gold.peak, usd(Math.max(...GOLD.monthly)));
  assert.equal(F.gold.first, usd(GOLD.monthly[0]));
  assert.equal(F.reach.direct.length, 5);
  // every figure the picture shows is in the list a rendered film is compared on
  for (const k of ['records', 'sources', 'groups', 'links', 'direct']) assert.ok(Object.hasOwn(F.figures, k), k);
});

test('the gold price is credited to the one who supplies it, and no credit on screen is left without a name', () => {
  assert.ok(D.goldCredit.org.length > 3);
  assert.ok(F.gold.source.startsWith(D.goldCredit.org + ', to '), F.gold.source);
  // a comma with nothing before it is a name that went missing
  for (const s of screenStrings(F)) assert.equal(/(^|[.:] )\s*,|^\s*$/.test(s), false, JSON.stringify(s));
  // data that names nobody for the gold price stops the check
  const none = structuredClone(D); delete none.goldCredit;
  assert.throws(() => filmFacts(none, GOLD), /the gold price has no credit/);
});

test('every count the voice says is the count in the data, in words', () => {
  const said = plainText(NARRATION).toLowerCase();
  for (const n of [F.ledger.records, F.ledger.sources]) assert.ok(said.includes(numberWords(n)), numberWords(n));
  assert.equal(numberWords(467), 'four hundred and sixty-seven');
  assert.equal(numberWords(476), 'four hundred and seventy-six');
  assert.equal(numberWords(177), 'a hundred and seventy-seven');
  assert.equal(numberWords(184), 'a hundred and eighty-four');
  assert.equal(numberWords(191), 'a hundred and ninety-one');
  assert.equal(numberWords(487), 'four hundred and eighty-seven');
  assert.equal(numberWords(190), 'a hundred and ninety');
  for (const phrase of F.spoken) assert.ok(said.includes(String(phrase).toLowerCase()), phrase);
});

test('data that no longer says what the film says stops the check', () => {
  // fewer records than the film says: the voice gives a count the data does not hold
  const fewer = structuredClone(D); fewer.records.length = LEDGER_SAID.records - 1;
  assert.throws(() => filmFacts(fewer, GOLD), /The film and the data differ/);
  // a way to raise money the film does not count and TABLE_SAID does not name
  const more = structuredClone(D); more.methods.push({ ...more.methods[0], id: 'extra' });
  assert.throws(() => filmFacts(more, GOLD), /ways to raise money besides loot/);
  // a group the film does not count and TABLE_SAID does not name
  const wide = structuredClone(D); wide.groups.push({ ...wide.groups[0], id: 'extra' });
  assert.throws(() => filmFacts(wide, GOLD), /groups besides islibya/);
  // fewer links than the film shows
  const thin = structuredClone(D); for (const k of Object.keys(thin.cells).filter(k => k.startsWith('isil:')).concat(Object.keys(thin.cells).filter(k => /^(shabaab|jas|aqap|iskp|ttp):/.test(k)))) thin.cells[k].w = 0;
  assert.throws(() => filmFacts(thin, GOLD), /links, fewer than the 132/);
  // the ransom is given another figure
  const other = structuredClone(D), r = other.records.find(x => x.id === 'R002');
  r.fig = '$40M'; r.big.fig = '$40M'; r.big.v = 40e6;
  assert.throws(() => filmFacts(other, GOLD), /The film and the data differ/);
  // a record the film stands on is withdrawn
  const without = structuredClone(D); without.records = without.records.filter(x => x.id !== 'R023');
  assert.throws(() => filmFacts(without, GOLD), /The film and the data differ/);
});

test('the narration, the type on screen and the captions obey the copy rules', () => {
  assert.deepEqual(hits(plainText(NARRATION)), []);
  const strings = screenStrings(F);
  assert.ok(strings.length > 30);
  for (const s of strings) assert.deepEqual(hits(s), [], s);
  for (const c of T.captions) assert.deepEqual(hits(c.lines.join(' ')), []);
});

test('a contested figure says so on screen, and a believed one is marked as believed', () => {
  const strings = screenStrings(F).join('\n');
  assert.match(strings, /Estimates differ/);
  assert.match(strings, /LIKELY/);
  assert.match(strings, /presumed stolen/);
  assert.equal(/\$30 ?(M|million)/.test(strings), false);
});

test('the range under the contested figure is the gap note in its own words, with no figure the note does not give', () => {
  const note = D.gaps.find(g => (g.cells || []).includes('iswap:tax')).t;
  assert.ok(F.iswap.range.length > 20);
  const figures = F.iswap.range.match(/\$[\d,.]+(?: million)?/g);
  assert.equal(figures.length, 2);
  for (const f of figures) assert.ok(note.includes(f), f);
  // the note says how each end is hedged, and the film keeps both hedges
  assert.ok(note.includes(F.iswap.range.replace(/^Estimates run from /, '')), F.iswap.range);
  assert.match(F.iswap.range, /up to \$/); assert.match(F.iswap.range, /more than \$\d+ million a year$/);
  // a note whose upper end is no longer the record's figure stops the check
  const other = structuredClone(D), g = other.gaps.find(x => (x.cells || []).includes('iswap:tax'));
  g.t = g.t.replace(/more than \$\d+ million/, 'more than $150 million');
  assert.throws(() => filmFacts(other, GOLD), /gap note on ISWAP/);
});

test('the cues of the last scene are found by the counts the data gives, whatever they are', () => {
  assert.ok(C.records >= T.scene(10).t0 && C.sources > C.records && C.open > C.sources);
  const src = fs.readFileSync(path.join(APP, 'src/film/cues.js'), 'utf8');
  assert.equal(/Four hundred|seventy|eighty/.test(src), false);
});

test('the directions are taken out of what is sent to be spoken, and written as the model takes its pauses', () => {
  assert.equal(/\[/.test(plainText(NARRATION)), false);
  assert.match(spokenText('tags'), /\[pause\]/); assert.match(spokenText('tags'), /\[long pause\]/);
  assert.match(spokenText('breaks'), /<break time="[\d.]+s" \/>/);
  const plain = spokenText('plain');
  assert.equal(/[[\]<>]/.test(plain), false); assert.match(plain, /\n\.\.\./);
  // whatever the pauses are written as, the words are the script's
  for (const how of ['tags', 'breaks', 'plain']) {
    const text = spokenText(how), a = [...text].map((c, i) => i * .05), b = a.map(t => t + .05);
    assert.equal(takeTimes({ characters: [...text], character_start_times_seconds: a, character_end_times_seconds: b }).length, scriptWords().length, how);
  }
});

test('a take is matched to the script word for word, and one that says other words is refused', () => {
  const text = spokenText('tags'), chars = [...text], a = chars.map((c, i) => i * .05), b = a.map(t => t + .05);
  const align = { characters: chars, character_start_times_seconds: a, character_end_times_seconds: b };
  const times = takeTimes(align), words = scriptWords();
  assert.equal(times.length, words.length);
  assert.equal(spokenWords(align)[0].text, 'September');
  for (let i = 1; i < times.length; i++) assert.ok(times[i][0] >= times[i - 1][1], 'word ' + i);
  const wrong = text.replace('Fifty', 'Sixty');
  assert.throws(() => takeTimes({ characters: [...wrong], character_start_times_seconds: a, character_end_times_seconds: b }), /part at word/);
  assert.throws(() => spokenWords({ characters: chars, character_start_times_seconds: a.slice(1), character_end_times_seconds: b }), /one time for each character/);
  assert.throws(() => buildTimeline(times.slice(1)), /words and the script/);
});

test('the clock: ten scenes in order, whole frames, and a film of 1 min 40 to 1 min 50 on the estimate', () => {
  assert.deepEqual(T.scenes.map(s => s.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(T.scenes[0].t0, 0); assert.equal(T.scenes[9].t1, T.duration);
  for (let i = 1; i < 10; i++) assert.equal(T.scenes[i].t0, T.scenes[i - 1].t1);
  for (const s of T.scenes) { assert.ok(Math.abs(s.t0 * FPS - Math.round(s.t0 * FPS)) < 1e-6, 'scene ' + s.n); assert.ok(s.t1 - s.t0 >= 4, 'scene ' + s.n); }
  assert.equal(T.frames, Math.round(T.duration * FPS));
  assert.ok(T.duration >= 100 && T.duration <= 110, String(T.duration));
  assert.equal(runningTime(108.27), '1 min 48'); assert.equal(runningTime(104), '1 min 44'); assert.equal(runningTime(59.6), '1 min 00');
});

test('the take is laid along the film so each word is heard when the clock says', () => {
  for (const w of T.words) {
    const cut = T.cuts.find(c => w.a >= c.from - 1e-9 && w.b <= c.to + 1e-9);
    assert.ok(cut, w.text);
    assert.ok(Math.abs(cut.at + (w.a - cut.from) - w.t0) < 1e-6, w.text);
  }
  // no two pieces of the take overlap in the film
  for (let i = 1; i < T.cuts.length; i++) assert.ok(T.cuts[i].at >= T.cuts[i - 1].at + (T.cuts[i - 1].to - T.cuts[i - 1].from) - 1e-6, 'cut ' + i);
});

test('a quick reader still leaves every figure its two seconds: the pause after it grows by what is missing, and a slower reader is left as read', () => {
  // the holds as the scenes measure them: from the figure coming on to the picture changing, less the fade
  const holds = c => ({
    ransom: c.s2 - .2 - (c.fifty + .3), offensive: c.s3 - .2 - c.offensive, taxes: c.half - .1 - (c.tax + .25), 'half price': c.s5 - .2 - (c.half + .25),
    'livestock gone': c.s5 - .2 - (c.market + 1.05), ISWAP: c.somalia - .1 - (c.m191 + .45), 'Al-Shabaab': c.s6 - .65 - (c.m150 + .2),
    'gold prices': c.s7 - .2 - c.pullEnd, 'gold and events': c.s7 - .2 - (c.goldLine + .3), links: c.beyond + .32 - c.links,
    'direct reach': c.s8 - .2 - (c.reach + .2), brokers: c.trade - .12 - (c.brokers + .3), 'animals sold': c.s9 - .35 - c.trade
  });
  const read = pace => estimateTimes().map(([a, b]) => [Math.round(a / pace * 1000) / 1000, Math.round(b / pace * 1000) / 1000]);
  for (const pace of [1.2, 1.45, 1.8]) {
    const Q = buildTimeline(read(pace));
    for (const [name, s] of Object.entries(holds(filmCues(Q, F)))) assert.ok(s - .32 >= 2, `read ${pace} times as fast, ${name} stands for ${(s - .32).toFixed(2)} s`);
    // the take is still laid so each word is heard when the clock says, and no two pieces of it overlap
    for (const w of Q.words) {
      const cut = Q.cuts.find(c => w.a >= c.from - 1e-9 && w.b <= c.to + 1e-9);
      assert.ok(cut && Math.abs(cut.at + (w.a - cut.from) - w.t0) < 1e-6, `${pace}: ${w.text}`);
    }
    for (let i = 1; i < Q.cuts.length; i++) assert.ok(Q.cuts[i].at >= Q.cuts[i - 1].at + (Q.cuts[i - 1].to - Q.cuts[i - 1].from) - 1e-6, `${pace}: cut ${i}`);
    assert.ok(Q.duration < T.duration, `${pace}: the quicker film is no shorter`);
  }
  // what was added is told, word by word, and it is only what was missing
  const quick = buildTimeline(read(1.45)), added = Object.values(quick.stretched).reduce((s, x) => s + x, 0);
  assert.ok(Object.keys(quick.stretched).length >= 2 && added > .3 && added < 6, JSON.stringify(quick.stretched));
  assert.ok(Math.min(...Object.values(holds(filmCues(quick, F)))) - .32 < 2.12, 'more was added than the two seconds need');
  assert.deepEqual(buildTimeline(read(.9)).stretched, {});
});

test('one full second of nothing stands before the turn, and no piece of the take runs into it', () => {
  const almost = T.words.filter(w => w.norm === 'almost').pop(), before = T.words[almost.i - 1];
  assert.equal(almost.beat, 'long beat');
  assert.ok(almost.t0 - before.t1 >= 1.2, String(almost.t0 - before.t1));
  // what the film plays between the two words: the tail of one piece and the head of the next, a breath each
  const heard = T.cuts.filter(c => c.at < almost.t0 && c.at + (c.to - c.from) > before.t1).reduce((s, c) => s + Math.max(0, Math.min(almost.t0, c.at + c.to - c.from) - Math.max(before.t1, c.at)), 0);
  assert.ok(almost.t0 - before.t1 - heard >= 1, String(heard));
  assert.equal(C.almost, almost.t0);
});

test('captions: two lines of 37 characters at most, in order, each on screen long enough to read', () => {
  assert.ok(T.captions.length >= 25);
  const said = T.captions.map(c => c.lines.join(' ')).join(' ');
  assert.equal(said, plainText(NARRATION).replace(/\s+/g, ' '));
  T.captions.forEach((c, i) => {
    assert.ok(c.lines.length <= 2 && c.lines.every(l => l.length <= 37 && l.length > 0), JSON.stringify(c.lines));
    assert.ok(c.t1 - c.t0 >= .8, JSON.stringify(c));
    if (i) assert.ok(c.t0 >= T.captions[i - 1].t1, JSON.stringify(c));
  });
  const vtt = toVTT(T.captions);
  assert.match(vtt, /^WEBVTT\n\n1\n00:00:0\d\.\d{3} --> 00:00:0\d\.\d{3}\nSeptember 2025\.\n/);
  assert.equal(vtt.split('\n\n').length - 1, T.captions.length);
  assert.equal(/-->.*\n.*-->/.test(vtt), false);
});

test('captions: a figure said in words and a name stand whole on one line, and no line ends on an article', () => {
  const all = T.captions.flatMap(c => c.lines), low = all.map(l => l.toLowerCase());
  const whole = [
    `${numberWords(F.ransom.millions)} million dollars`, `${numberWords(F.iswap.millions)} million`, `${numberWords(F.shabaab.millions)} million`,
    `${numberWords(F.ledger.records)} records`, `${numberWords(F.ledger.sources)} sources`, 'ten per cent', 'that have gold', 'september 2025'
  ];
  for (const w of whole) assert.ok(low.some(l => l.includes(w)), `"${w}" is parted by a line or a caption`);
  for (const l of low) assert.equal(/(^|\s)(a|an|the)$/.test(l), false, `a line ends on an article: "${l}"`);
  // a caption of one word still stands for a second
  const almost = T.captions.find(c => c.lines.join(' ') === 'Almost.');
  assert.ok(almost && almost.t1 - almost.t0 >= 1, JSON.stringify(almost));
});

test('the hits land on the large figures, and the links stand two seconds before they go dark', () => {
  assert.equal(C.hits.length, 6);
  for (let i = 1; i < C.hits.length; i++) assert.ok(C.hits[i] > C.hits[i - 1]);
  assert.ok(C.hits.every(t => t > 0 && t < T.duration));
  assert.ok(C.beyond - C.links >= 2.3);
});

test('the build check passes with no film rendered, and with one rendered from these figures', () => {
  const none = tempApp(), one = tempApp({ manifest: MANIFEST });
  try {
    assert.deepEqual(checkFilm({ app: none, out: none }).rendered, false);
    const r = checkFilm({ app: one, out: one });
    assert.equal(r.rendered, true); assert.equal(r.time, runningTime(T.duration));
  } finally { gone(none); gone(one); }
});

test('the build check stops on a film rendered from other figures, another take or other captions', () => {
  const figures = tempApp({ manifest: { ...MANIFEST, figures: { ...F.figures, records: F.figures.records - 1 } } });
  const take = tempApp({ manifest: { ...MANIFEST, take: 2 } });
  const captions = tempApp({ manifest: MANIFEST, vtt: toVTT(T.captions).replace('Fifty', 'Sixty') });
  const fewer = structuredClone(D); fewer.records.length = LEDGER_SAID.records - 1;
  const data = tempApp({ data: fewer, manifest: MANIFEST });
  try {
    assert.throws(() => checkFilm({ app: figures, out: figures }), /figures the data no longer holds:\n {2}records: the film has \d+, the data \d+/);
    assert.throws(() => checkFilm({ app: take, out: take }), /rendered with take 2/);
    assert.throws(() => checkFilm({ app: captions, out: captions }), /film\.en\.vtt does not match/);
    assert.throws(() => checkFilm({ app: data, out: data }), /The film and the data differ/);
  } finally { for (const d of [figures, take, captions, data]) gone(d); }
});

test('a new edition that changes no figure of the film needs no new film', () => {
  const next = structuredClone(D); next.version = '2099-01-01'; next.edition = '2099-01-01';
  const dir = tempApp({ data: next, manifest: MANIFEST });
  try { assert.equal(checkFilm({ app: dir, out: dir }).rendered, true); } finally { gone(dir); }
});

test('the film names the edition its figures come from, and no data can be older', () => {
  assert.equal(F.figures.edition, '1 Dec 2026');
  assert.ok(F.tax.source.endsWith(F.figures.edition) && F.reach.source.endsWith(F.figures.edition));
  const old = structuredClone(D); old.edition = '2026-11-30';
  const dir = tempApp({ data: old, manifest: MANIFEST });
  try { assert.throws(() => checkFilm({ app: dir, out: dir }), new RegExp(`older than the film's, ${EDITION_SAID}`)); } finally { gone(dir); }
});

test('the page builder writes the film on the cover only once one is rendered', () => {
  const none = tempApp(), one = tempApp({ manifest: MANIFEST });
  try {
    assert.equal(film('./', none), '');
    const h = film('./', one);
    const time = runningTime(T.duration);
    assert.match(h, /<video controls playsinline preload="metadata" poster="\.\/film\/film\.jpg" aria-label="([^"]*)">/);
    assert.ok(h.match(/aria-label="([^"]*)"/)[1].includes(time));
    assert.match(h, /<source src="\.\/film\/film\.mp4" type="video\/mp4">/);
    assert.match(h, /<track kind="captions" srclang="en" label="English" src="\.\/film\/film\.en\.vtt">/);
    assert.match(h, /<button type="button" class="film-play" id="filmPlay">.*Play the film/);
    assert.ok(h.includes(time + ', with sound'));
    assert.equal(/autoplay|loop|muted|youtube|vimeo|https?:/i.test(h), false);
    assert.equal((h.match(/<button /g) || []).length, (h.match(/<button type="button"/g) || []).length);
    assert.deepEqual(hits(h), []);
    fs.writeFileSync(path.join(one, 'film/film.json'), JSON.stringify({ duration: 0 }));
    assert.throws(() => film('./', one), /holds no duration/);
  } finally { gone(none); gone(one); }
});

// how loud a stretch of sound is, and the part of a sound that a small speaker can play
const level = (a, from, to) => { const i0 = Math.round(from * RATE), i1 = Math.round(to * RATE); let e = 0; for (let i = i0; i < i1; i++) e += a[i] * a[i]; return Math.sqrt(e / (i1 - i0)); };
function middle(a, lo = 180, hi = 900) {
  const out = new Float32Array(a.length), kl = 1 - Math.exp(-2 * Math.PI * lo / RATE), kh = 1 - Math.exp(-2 * Math.PI * hi / RATE); let l = 0, h = 0;
  for (let i = 0; i < a.length; i++) { l += kl * (a[i] - l); h += kh * (a[i] - h); out[i] = h - l; }
  return out;
}

test('the bed, quiet or dramatic: nothing in the second before the turn, a hit on every large figure, the same every time', () => {
  const n = Math.round(T.duration * RATE);
  for (const kind of ['quiet', 'dramatic']) {
    const bed = layBed(C, n, kind);
    assert.equal(bed.length, n, kind);
    assert.ok(level(bed, C.almost - 1, C.almost - .05) < 1e-4, `${kind}: sound in the second before the turn`);
    for (const t of C.hits) assert.ok(level(bed, t, t + .12) > 2.5 * level(bed, t - 3, t - 2), `${kind}: no hit at ${t.toFixed(1)} s`);
    assert.equal(Buffer.compare(Buffer.from(layBed(C, n, kind).buffer), Buffer.from(bed.buffer)), 0, `${kind}: differs between two runs`);
    assert.ok(level(bed, T.duration - .2, T.duration) < 1e-3, `${kind}: does not end in silence`);
  }
  assert.throws(() => layBed(C, n, 'loud'), /quiet, dramatic or urgent/);
});

// where the voice speaks on the estimated clock, the long pauses between its paragraphs, and what stands clear of a hit
const SPEECH = T.words.map(w => [w.t0, w.t1]);
const peakIn = (a, from, to) => { let p = 0; for (let i = Math.round(from * RATE), end = Math.round(to * RATE); i < end; i++) { const v = Math.abs(a[i]); if (v > p) p = v; } return p; };
const clearOfHits = (a, b) => [...C.hits, C.title].every(h => b < h - 2.6 || a > h + 3) && (b < C.almost - 2 || a > C.almost + 3) && a > C.hits[0];
const PAUSES = T.words.filter(w => w.first && w.i).map(w => [T.words[w.i - 1].t1 + .7, w.t0 - .2]).filter(([a, b]) => b - a > .3 && clearOfHits(a, b));
const WORDS = T.words.map(w => [w.t0 + .05, w.t1]).filter(([a, b]) => b - a > .15 && clearOfHits(a, b));
// each bed is made once for the tests that measure it
const made = new Map(), bedOf = (kind, speech = []) => { const k = kind + (speech.length ? ':speech' : ''); if (!made.has(k)) made.set(k, layBed(C, Math.round(T.duration * RATE), kind, speech)); return made.get(k); };
const over = (a, spans) => { let e = 0, k = 0; for (const [from, to] of spans) for (let i = Math.round(from * RATE), end = Math.round(to * RATE); i < end; i++) { e += a[i] * a[i]; k++; } return Math.sqrt(e / k); };

test('the urgent bed keeps the rules of every bed: nothing in the second before the turn, silence at the end, the same every time', () => {
  const n = Math.round(T.duration * RATE), bed = bedOf('urgent', SPEECH);
  assert.equal(bed.length, n);
  assert.ok(level(bed, C.almost - 1, C.almost - .05) < 1e-4, 'sound in the second before the turn');
  assert.ok(level(bed, T.duration - .2, T.duration) < 1e-3, 'does not end in silence');
  assert.equal(Buffer.compare(Buffer.from(layBed(C, n, 'urgent', SPEECH).buffer), Buffer.from(bed.buffer)), 0, 'differs between two runs');
  for (const v of bed) if (!Number.isFinite(v)) assert.fail('a sample is not a number');
});

// how like itself a stretch of the bed is when it is set against itself some seconds on: its loudness is read every
// five thousandths of a second, and 1 is the same, 0 no likeness
function likeness(bed, from, to) {
  const hop = Math.round(.005 * RATE), env = [];
  for (let i = Math.round(from * RATE); i + hop < to * RATE; i += hop) { let e = 0; for (let k = 0; k < hop; k++) e += bed[i + k] * bed[i + k]; env.push(Math.sqrt(e / hop)); }
  const mean = env.reduce((s, x) => s + x, 0) / env.length, d = env.map(x => x - mean);
  return seconds => { const lag = Math.round(seconds / .005); let a = 0, b = 0; for (let i = 0; i + lag < d.length; i++) { a += d[i] * d[i + lag]; b += d[i] * d[i]; } return a / b; };
}
// the part of a sound a laptop plays: its speaker gives little under 250 Hz
const laptop = a => middle(a, 250, 3000);

test('the urgent bed drives: it keeps time bar by bar, with a heavy hit on every large figure and on the title, heavier than the dramatic bed', () => {
  const bed = bedOf('urgent'), drama = bedOf('dramatic');
  // between the first figure and the second the bed is like itself one bar on, and on every pulse more than between two
  const alike = likeness(bed, C.hits[0] + 4, C.s5 - 2);
  assert.ok(alike(PULSE * 8) > .4, `the bed is not alike from one bar to the next (${alike(PULSE * 8).toFixed(2)})`);
  assert.ok(alike(PULSE) > alike(PULSE * .75) + .1, `no pulse stands out: ${[.75, 1].map(k => alike(PULSE * k).toFixed(2)).join(', ')}`);
  assert.ok(Math.abs(PULSE - 60 / 104 / 2) < 1e-9, 'eighth notes at 104 beats a minute');
  // the hits, and one more where the title comes
  for (const t of [...C.hits, C.title]) {
    assert.ok(peakIn(bed, t, t + .3) > .3, `no heavy hit at ${t.toFixed(1)} s (${peakIn(bed, t, t + .3).toFixed(2)})`);
    assert.ok(level(bed, t, t + .12) > 1.8 * level(bed, t - 3.4, t - 2.6), `the hit at ${t.toFixed(1)} s does not stand out`);
  }
  for (const t of C.hits.slice(0, 5)) assert.ok(level(bed, t, t + 1.5) > 1.3 * level(drama, t, t + 1.5), `the hit at ${t.toFixed(1)} s is no heavier than the dramatic one`);
  // it grows toward the turn and comes back lighter after it
  assert.ok(level(bed, C.almost - 8, C.almost - 2.2) > 1.2 * level(bed, 12, 18), 'it does not grow toward the turn');
  assert.ok(level(bed, C.reach + 4, C.reach + 9) < level(bed, C.almost - 8, C.almost - 2.2), 'it does not come back lighter after the turn');
  assert.ok(peakIn(bed, 0, T.duration) < .7, `it peaks at ${peakIn(bed, 0, T.duration).toFixed(2)}`);
});

test('the urgent bed is made to be heard on a laptop: quick strings, four notes to a beat, and most of its weight where a small speaker plays', () => {
  const bed = bedOf('urgent'), drama = bedOf('dramatic');
  // the quick strings in scene 3: a note on every half pulse, so the bed is more like itself half a pulse on than a quarter
  const alike = likeness(laptop(bed), C.s3 + 1, C.s4 - 1);
  assert.ok(alike(PULSE / 2) > alike(PULSE / 4) + .15, `no note stands on the half pulse: ${[.25, .5].map(k => alike(PULSE * k).toFixed(2)).join(', ')}`);
  // loud where a laptop plays, as the money is counted: a voice runs at about .16
  const heard = level(laptop(bed), C.s5, C.s7);
  assert.ok(heard > .1, `in scenes 5 and 6 a laptop plays the bed at ${heard.toFixed(3)}`);
  assert.ok(heard > 6 * level(laptop(drama), C.s5, C.s7), `${heard.toFixed(3)} against the dramatic bed's ${level(laptop(drama), C.s5, C.s7).toFixed(3)}`);
  assert.ok(heard > .55 * level(bed, C.s5, C.s7), `only ${(heard / level(bed, C.s5, C.s7)).toFixed(2)} of the bed is where a laptop plays`);
});

test('the score is written to the words: a drum on each short sentence of the opening, on each count of scene 3 and on each line of the ledger', () => {
  const n = Math.round(T.duration * RATE), bed = bedOf('urgent');
  // before the first figure nothing keeps time, so each stroke stands alone on its sentence
  for (const [name, t] of [['One hostage', C.hostage], ['One ransom', C.ransom]])
    assert.ok(level(bed, t, t + .1) > 3 * level(bed, t - .6, t - .1), `no stroke on "${name}" (${level(bed, t, t + .1).toFixed(3)} against ${level(bed, t - .6, t - .1).toFixed(3)} before it)`);
  // after it the strokes fall on the pulse nearest the words; with the strokes left out the bed is lighter there
  URGENT.accent = 0;
  let plain; try { plain = layBed(C, n, 'urgent'); } finally { URGENT.accent = 1; }
  for (const [name, t] of [['Sixteen groups', C.sixteen], ['Two continents', C.continents], ['Ten ways', C.ten], ['Five ways', C.five], ['records', C.records], ['sources', C.sources], ['The ledger is open', C.open]]) {
    const a = t - PULSE / 2, b = t + PULSE / 2 + .15;
    assert.ok(level(bed, a, b) > 1.2 * level(plain, a, b), `no stroke near "${name}" (${level(bed, a, b).toFixed(3)} with the strokes, ${level(plain, a, b).toFixed(3)} without)`);
  }
});

test('each new part of the score is one number: at nothing the part is gone, and put back the bed is as it was', () => {
  // the first four scenes hold every part
  const n = Math.round(C.s5 * RATE), full = layBed(C, n, 'urgent');
  for (const part of ['drums', 'quick', 'brass', 'accent', 'hall']) {
    assert.equal(URGENT[part], 1, `"${part}" is not a part of the urgent bed`);
    URGENT[part] = 0;
    let less; try { less = layBed(C, n, 'urgent'); } finally { URGENT[part] = 1; }
    assert.ok(level(less, 0, C.s5) < .99 * level(full, 0, C.s5), `without "${part}" the bed is no lighter (${level(less, 0, C.s5).toFixed(4)} against ${level(full, 0, C.s5).toFixed(4)})`);
  }
  assert.equal(Buffer.compare(Buffer.from(layBed(C, n, 'urgent').buffer), Buffer.from(full.buffer)), 0, 'the bed is not as it was');
});

test('the hall rings on after a sound, dies away, and adds nothing to silence', () => {
  const clap = new Float32Array(RATE * 5); clap[100] = 1;
  const rung = hall(clap, 2.4);
  assert.equal(rung.length, clap.length);
  for (const v of rung) if (!Number.isFinite(v)) assert.fail('a sample is not a number');
  const head = level(rung, .1, .6);
  assert.ok(head > 0, 'nothing rings');
  // still there after a second, lower than it was, and gone after four
  assert.ok(level(rung, 1, 1.5) > .02 * head, `after a second ${(level(rung, 1, 1.5) / head).toFixed(4)} of what it was`);
  assert.ok(level(rung, 1, 1.5) < .5 * head, `after a second it has not died down (${(level(rung, 1, 1.5) / head).toFixed(2)})`);
  assert.ok(level(rung, 4, 5) < .002 * head, `after four seconds ${(level(rung, 4, 5) / head).toFixed(4)} of what it was`);
  // a longer hall rings longer
  assert.ok(level(hall(clap, 4), 2, 3) > 2 * level(rung, 2, 3), 'a hall of four seconds rings no longer than one of 2.4');
  assert.ok(hall(new Float32Array(2000), 2.4).every(v => v === 0), 'silence rings');
  assert.equal(Buffer.compare(Buffer.from(hall(clap, 2.4).buffer), Buffer.from(rung.buffer)), 0, 'differs between two runs');
});

test('the urgent bed comes up in the pauses and goes down under the words, so the voice is never covered', () => {
  const bed = bedOf('urgent', SPEECH), flat = bedOf('urgent'), drama = bedOf('dramatic');
  assert.ok(PAUSES.length >= 3 && WORDS.length > 60, `${PAUSES.length} pauses and ${WORDS.length} words to measure on`);
  const under = over(bed, WORDS), up = over(bed, PAUSES);
  // a voice at minus 16 LUFS runs at about .16 while it speaks: the bed is heard under it and stays some 8 decibels
  // or more below it, and in the pauses it comes up to the level of the voice and a little past it
  assert.ok(under < .065, `under the words the bed runs at ${under.toFixed(3)}`);
  assert.ok(under > .035, `under the words the bed is too far down to be heard (${under.toFixed(3)})`);
  assert.ok(up > 1.5 * under, `in the pauses ${up.toFixed(3)}, under the words ${under.toFixed(3)}`);
  assert.ok(up > .13 && up < .26, `in the pauses the bed runs at ${up.toFixed(3)}`);
  assert.ok(up > 3 * over(drama, PAUSES), `in the pauses ${up.toFixed(3)} against the dramatic bed's ${over(drama, PAUSES).toFixed(3)}`);
  // where a laptop plays, too: under the words it is held to about an eighth of the voice, which measurement on a
  // take showed is as far up as it goes before short words sink into it, and in the pauses it comes up
  assert.ok(over(laptop(bed), WORDS) > .02 && over(laptop(bed), WORDS) < .03, `under the words a laptop plays the bed at ${over(laptop(bed), WORDS).toFixed(3)}`);
  assert.ok(over(laptop(bed), PAUSES) > .07, `in the pauses a laptop plays the bed at ${over(laptop(bed), PAUSES).toFixed(3)}`);
  // it is the same bed, turned down where a word is and left alone where none is
  assert.ok(over(bed, WORDS) < .8 * over(flat, WORDS) && over(bed, WORDS) > .35 * over(flat, WORDS), `${(over(bed, WORDS) / over(flat, WORDS)).toFixed(2)} of its level under the words`);
  assert.ok(over(bed, PAUSES) > .85 * over(flat, PAUSES), `${(over(bed, PAUSES) / over(flat, PAUSES)).toFixed(2)} of its level in the pauses`);
  // the top of the music, where the consonants of a word are, goes down further than its low notes do
  const top = a => middle(a, 1500, 6000), low = a => middle(a, 50, 200);
  const topKept = over(top(bed), WORDS) / over(top(flat), WORDS), lowKept = over(low(bed), WORDS) / over(low(flat), WORDS);
  assert.ok(topKept < lowKept - .15, `under the words the top keeps ${topKept.toFixed(2)} of its level and the low notes ${lowKept.toFixed(2)}`);
  // the low fall of a blow is not turned down with the rest: it lands on the figure as it is said, and only its edge is eased
  for (const t of C.hits) assert.ok(peakIn(bed, t, t + .1) > .7 * peakIn(flat, t, t + .1), `the hit at ${t.toFixed(1)} s is turned down with the rest (${(peakIn(bed, t, t + .1) / peakIn(flat, t, t + .1)).toFixed(2)})`);
});

test('the music is turned down a moment before a word, held between words, and let back up in a pause, with no step', () => {
  const n = RATE * 6, g = duck(n, [[1, 1.4], [1.5, 2.2], [4, 4.3]], { depth: .5 });
  assert.equal(g.length, n);
  const at = t => g[Math.round(t * RATE)];
  assert.ok(Math.abs(at(.3) - 1) < .01, `before any word ${at(.3)}`);
  assert.ok(at(1) < .6, `as the first word starts ${at(1).toFixed(2)}`);
  assert.ok(at(1.45) < .56 && Math.abs(at(1.8) - .5) < .03, `between two words ${at(1.45).toFixed(2)}, inside the second ${at(1.8).toFixed(2)}`);
  assert.ok(at(3.6) > .95, `in the pause ${at(3.6).toFixed(2)}`);
  assert.ok(at(4.1) < .6);
  let least = 1; for (let i = 1; i < n; i++) { if (g[i] < least) least = g[i]; assert.ok(Math.abs(g[i] - g[i - 1]) < .001, `a step at sample ${i}`); }
  assert.ok(least >= .5 - 1e-6 && least < .52, `the least is ${least}`);
  assert.ok(duck(n, []).every(v => v === 1), 'with no word, nothing is turned down');
});

test('a peak is eased under the ceiling where it stands, and the rest of the sound keeps its level', () => {
  const n = RATE * 3, a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = .5 * Math.sin(2 * Math.PI * 220 * i / RATE);
  // a blow of a fifth of a second lands on it one second in, as a hit of the bed lands on a word
  for (let k = 0; k < .2 * RATE; k++) a[RATE + k] += .6 * Math.exp(-k / RATE / .08) * Math.sin(2 * Math.PI * 60 * k / RATE);
  let before = 0; for (const v of a) before = Math.max(before, Math.abs(v));
  assert.ok(before > 1, String(before));
  const out = limit(a, .89);
  assert.equal(out.length, n);
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
  assert.ok(peak <= .89 + 1e-6, `the peak is ${peak}`);
  // away from the blow the sound is as it was: the whole is not turned down for one peak
  for (const i of [1000, RATE >> 1, Math.round(RATE * .9), Math.round(RATE * 2.5), n - 1000]) assert.ok(Math.abs(out[i] - a[i]) < 1e-3, `changed at ${(i / RATE).toFixed(2)} s`);
  // the gain moves smoothly: no step between two samples larger than the sound itself makes
  for (let i = RATE - 2000; i < RATE + 20000; i++) assert.ok(Math.abs(out[i] - out[i - 1]) < Math.abs(a[i] - a[i - 1]) + .002, `a step at sample ${i}`);
  // a sound with no peak comes back as it is
  const calm = a.map(v => v * .5);
  assert.deepEqual(limit(calm, .89), calm);
});

test('a take not yet chosen can make the film: its own times set the clock, and the chosen timing stays as it was', () => {
  const dir = tempApp(), takes = path.join(dir, 'tests/out/film/takes');
  fs.mkdirSync(takes, { recursive: true });
  const times = estimateTimes().map(([a, b]) => [Math.round(a * 1150) / 1000, Math.round(b * 1150) / 1000]);
  fs.writeFileSync(path.join(takes, 'take-2.json'), JSON.stringify({ take: 2, voice: 'abc', voice_name: 'A voice', model: 'm', times }));
  fs.writeFileSync(path.join(takes, 'take-3.json'), JSON.stringify({ take: 3, voice: 'abc', voice_name: 'A voice', model: 'm', error: 'the take and the script part at word 4' }));
  try {
    const film = readFilm(dir, dir, 2);
    assert.equal(film.timing.take, 2);
    assert.equal(film.timing.voice, 'A voice (abc)');
    assert.deepEqual(film.timing.times, times);
    assert.equal(film.T.duration, buildTimeline(times).duration);
    assert.ok(film.T.duration > T.duration);
    assert.equal(film.voice, path.join(takes, 'take-2.mp3'));
    const chosen = readFilm(dir, dir);
    assert.equal(chosen.timing.take, null);
    assert.equal(chosen.T.duration, T.duration);
    assert.equal(chosen.voice, path.join(dir, 'src/film/narration.mp3'));
    assert.throws(() => readFilm(dir, dir, 3), /cannot be used/);
    assert.throws(() => readFilm(dir, dir, 9), /no take 9/);
    assert.throws(() => readFilm(dir, dir, 'x'), /no take x/);
  } finally { gone(dir); }
});

test('the gold line says where in plain words: the districts that have gold', () => {
  const said = plainText(NARRATION);
  assert.ok(said.includes('In Mali, when the price climbs ten per cent, jihadist events in districts that have gold rise by about a third.'));
  // the owner's ruling of 6 December 2026: "gold country" left a listener asking which country
  assert.equal(/gold country/i.test(said), false);
  // the record the line stands on still names the place the same way
  assert.match(D.records.find(r => r.id === 'R016').t, /gold-suitable areas/);
});

// The script as it stood when a take was recorded, with paragraph 6 in its earlier words, and a take of it.
const P6 = 5;
const BEFORE = NARRATION.map((para, i) => i === P6 ? { ...para, text: para.text.replace('districts that have gold', 'gold country') } : para);
const takeOf = narration => ({ words: scriptWords(narration).map(w => w.text), times: estimateTimes(narration) });
// One paragraph read alone: its words with their times, and the length of the recording. lead and tail are the
// silence the recording holds before its first word and after its last.
function readingOf(p, { lead = .2, tail = .3, pace = 1 } = {}) {
  const words = scriptWords([NARRATION[p]]), times = estimateTimes([NARRATION[p]]), t0 = times[0][0];
  const list = words.map((w, i) => ({ text: w.text, a: lead + (times[i][0] - t0) / pace, b: lead + (times[i][1] - t0) / pace }));
  return { words: list, length: list[list.length - 1].b + tail };
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 2e-3, `${what}: ${a} against ${b}`);
// where a word of a recording is heard once the pieces are laid: the pieces before its own, and its place in that one
function heardAt(pieces, of, t) {
  let at = 0;
  for (const x of pieces) {
    if (x.of === of && t >= x.from - 1e-9 && (x.to == null || t <= x.to + 1e-9)) return at + t - x.from;
    at += x.of === 'silence' ? x.length : x.to - x.from;
  }
  return NaN;
}

test('a paragraph read again is set into a take: the words before keep their times, both pauses keep their length, and the words after move by what the reading adds', () => {
  const old = takeOf(BEFORE), clip = readingOf(P6), fit = fitPart(old, clip, P6);
  const script = scriptWords(), head = script.findIndex(w => w.p === P6), part = script.filter(w => w.p === P6).length, was = old.words.length - (script.length - part);
  assert.equal(was, part - 2, 'the earlier words of the paragraph were two fewer');
  assert.equal(fit.times.length, script.length);
  assert.deepEqual(fit.times.slice(0, head), old.times.slice(0, head));
  // the paragraph starts when it did and is read at the pace of the new reading
  near(fit.times[head][0], old.times[head][0], 'the first word');
  for (let i = 0; i < part; i++) { near(fit.times[head + i][0] - fit.times[head][0], clip.words[i].a - clip.words[0].a, clip.words[i].text); near(fit.times[head + i][1] - fit.times[head + i][0], clip.words[i].b - clip.words[i].a, clip.words[i].text); }
  // the pause after it is as long as it was, and every word after has moved by one and the same time
  near(fit.times[head + part][0] - fit.times[head + part - 1][1], old.times[head + was][0] - old.times[head + was - 1][1], 'the pause after');
  const moved = fit.times[head + part][0] - old.times[head + was][0];
  assert.ok(moved > .2, `two words more move the rest by ${moved}`);
  for (let k = 0; head + part + k < script.length; k++) for (const e of [0, 1]) near(fit.times[head + part + k][e] - old.times[head + was + k][e], moved, script[head + part + k].text);
  // the clock of the film takes the new times as it takes those of any take
  const Q = buildTimeline(fit.times);
  assert.equal(Q.words.length, script.length);
  // the two readings share the words up to the place and the words after it, to compare their pace on
  assert.deepEqual(fit.shared, { head: 16, tail: 5 });
});

test('the take is cut in the middle of the pause on each side, and a reading with too little silence round it is given what is missing', () => {
  const old = takeOf(BEFORE), script = scriptWords(), head = script.findIndex(w => w.p === P6), part = script.filter(w => w.p === P6).length, was = old.words.length - (script.length - part);
  for (const lead of [.02, .2, 1.5]) for (const tail of [.02, .3, 2]) {
    const clip = readingOf(P6, { lead, tail }), { pieces, times } = fitPart(old, clip, P6), what = `lead ${lead}, tail ${tail}`;
    const first = pieces[0], last = pieces[pieces.length - 1], mid = pieces.filter(x => x.of === 'clip');
    assert.equal(mid.length, 1, what);
    assert.deepEqual([first.of, first.from, last.of, last.to], ['take', 0, 'take', null], what);
    // no cut inside a word of the take, and none inside a word of the reading
    assert.ok(first.to > old.times[head - 1][1] && first.to < old.times[head][0], what);
    assert.ok(last.from > old.times[head + was - 1][1] && last.from < old.times[head + was][0], what);
    assert.ok(mid[0].from >= 0 && mid[0].from <= clip.words[0].a && mid[0].to >= clip.words[part - 1].b && mid[0].to <= clip.length + 1e-9, what);
    // each word is heard when the times say
    near(heardAt(pieces, 'take', old.times[head - 1][0]), times[head - 1][0], what + ', the word before');
    near(heardAt(pieces, 'clip', clip.words[0].a), times[head][0], what + ', the first word');
    near(heardAt(pieces, 'clip', clip.words[part - 1].b), times[head + part - 1][1], what + ', the last word');
    near(heardAt(pieces, 'take', old.times[head + was][0]), times[head + part][0], what + ', the word after');
    // on the estimated clock a paragraph stands 1.1 s from the next, so each side of the reading needs .55 s
    assert.equal(pieces.some(x => x.of === 'silence'), lead < .5 || tail < .5, what);
  }
});

test('the first and the last paragraph can be read again too, and a reading or a take that says other words is refused', () => {
  const end = NARRATION.length - 1, script = scriptWords();
  const short = NARRATION.map((para, i) => i === end ? { ...para, text: '[beat] Four hundred records. The ledger is open.' } : para);
  const last = fitPart(takeOf(short), readingOf(end), end), head = script.findIndex(w => w.p === end);
  assert.equal(last.times.length, script.length);
  assert.deepEqual(last.times.slice(0, head), takeOf(short).times.slice(0, head));
  assert.equal(last.pieces[last.pieces.length - 1].of, 'clip');
  buildTimeline(last.times);
  const opening = NARRATION.map((para, i) => i ? para : { ...para, text: 'September 2025. One ransom. [beat] Fifty million dollars.' });
  const first = fitPart(takeOf(opening), readingOf(0), 0);
  assert.equal(first.times.length, script.length);
  assert.notEqual(first.pieces[0].of, 'take');
  near(first.times[0][0], takeOf(opening).times[0][0], 'the first word of the film');
  buildTimeline(first.times);

  const old = takeOf(BEFORE), clip = readingOf(P6);
  assert.throws(() => fitPart(old, { ...clip, words: clip.words.map((w, i) => i === 3 ? { ...w, text: 'silver.' } : w) }, P6), /the reading and the script part at word 4 of paragraph 6/);
  assert.throws(() => fitPart(old, { ...clip, words: clip.words.slice(0, -1) }, P6), /the reading and the script part/);
  const other = NARRATION.map((para, i) => i === 2 ? { ...para, text: para.text.replace('get paid', 'are paid') } : para);
  assert.throws(() => fitPart(takeOf(other), clip, P6), /the take and the script part at word \d+, outside paragraph 6/);
  assert.throws(() => fitPart(old, clip, 99), /no paragraph 100/);
  assert.throws(() => fitPart({ words: old.words, times: old.times.slice(1) }, clip, P6), /one time for each word/);
});

test('the words of a take are kept with it, or read from the alignment it was recorded with', () => {
  const text = spokenText('plain'), chars = [...text], a = chars.map((c, i) => i * .05), b = a.map(t => t + .05);
  const words = scriptWords().map(w => w.text);
  assert.deepEqual(takeWords({ alignment: { characters: chars, character_start_times_seconds: a, character_end_times_seconds: b } }), words);
  assert.deepEqual(takeWords({ words: ['One', 'word.'], alignment: null }), ['One', 'word.']);
});

test('the pieces are laid end to end at the level asked, and each fades in and out so a join makes no click', () => {
  const take = new Float32Array(RATE * 4).fill(.5), clip = new Float32Array(RATE * 2).fill(.25);
  const out = layPieces([{ of: 'take', from: 0, to: 1 }, { of: 'silence', length: .25 }, { of: 'clip', from: .5, to: 1.5 }, { of: 'take', from: 3, to: null }], take, clip, 2);
  assert.ok(Math.abs(out.length - RATE * 3.25) <= 2, String(out.length));
  const at = t => out[Math.round(t * RATE)];
  near(at(.5), .5, 'inside the first piece'); assert.equal(at(1.1), 0); near(at(1.75), .5, 'the reading, twice as loud'); near(at(2.75), .5, 'the take again');
  for (const t of [0, 1 - 1 / RATE, 1.25, 2.25 - 1 / RATE, 2.25]) assert.ok(Math.abs(at(t)) < .01, `no fade at ${t} s (${at(t)})`);
  for (let i = 1; i < out.length; i++) assert.ok(Math.abs(out[i] - out[i - 1]) < .01, `a step at sample ${i}`);
  // a reading set so loud that it would clip is refused
  assert.throws(() => layPieces([{ of: 'clip', from: 0, to: 1 }], take, clip, 5), /louder than a recording can hold/);
});

test('the pitch of a voice is found from its sound, and none is found in silence or in noise', () => {
  const n = RATE * 2, voice = new Float32Array(n), hiss = new Float32Array(n);
  let s = 7; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1; };
  for (const hz of [132, 205]) {
    for (let i = 0; i < n; i++) voice[i] = [1, .6, .4, .2].reduce((s, k, h) => s + k * Math.sin(2 * Math.PI * hz * (h + 1) * i / RATE), 0) * .2;
    const found = pitchOf(voice);
    assert.ok(Math.abs(found - hz) < .03 * hz, `${hz} Hz was heard as ${found}`);
  }
  for (let i = 0; i < n; i++) hiss[i] = .2 * rnd();
  assert.equal(pitchOf(hiss), null);
  assert.equal(pitchOf(new Float32Array(n)), null);
});

test('the weight of the film is known before the sound is on it, so a picture too heavy is caught on the silent cut', () => {
  // the silent cut of 5 December 2026: a picture of 16,609,864 bytes that came to 18,405,712 once a bed was on it
  const guess = withSound(16609864, 108.4);
  assert.ok(Math.abs(guess - 18405712) < 30000, String(guess));
  assert.ok(guess >= LIMIT);
  assert.ok(withSound(12 * 1048576, 108.4) < LIMIT);
  assert.equal(LIMIT, 15 * 1048576);
});

test('the command names its bed: quiet unless asked, dramatic or urgent when asked, none with --no-bed', () => {
  assert.equal(bedKind([]), 'quiet');
  assert.equal(bedKind(['--fresh']), 'quiet');
  assert.equal(bedKind(['--bed', 'dramatic']), 'dramatic');
  assert.equal(bedKind(['--take', '2', '--bed', 'urgent']), 'urgent');
  assert.equal(bedKind(['--silent', '--bed', 'quiet']), 'quiet');
  assert.equal(bedKind(['--no-bed']), null);
  assert.throws(() => bedKind(['--bed', 'loud']), /quiet, dramatic or urgent/);
  assert.throws(() => bedKind(['--bed']), /quiet, dramatic or urgent/);
});

test('the dramatic bed is heard on a small speaker, grows toward the turn, and stays well under the voice', () => {
  const n = Math.round(T.duration * RATE), quiet = layBed(C, n, 'quiet'), drama = layBed(C, n, 'dramatic');
  const heard = a => level(middle(a), 12, 40);
  assert.ok(heard(drama) > .004, `the middle of the dramatic bed is at ${heard(drama).toFixed(4)}`);
  assert.ok(heard(drama) > 4 * heard(quiet));
  // a voice at minus 16 LUFS runs at about .16; between its hits the bed stays some 12 decibels under that, and its hits under the voice's peaks
  assert.ok(level(drama, 12, 40) < .04, `the dramatic bed runs at ${level(drama, 12, 40).toFixed(3)}`);
  let peak = 0; for (let i = 0; i < n; i++) { const v = Math.abs(drama[i]); if (v > peak) peak = v; }
  assert.ok(peak < .4, `the dramatic bed peaks at ${peak.toFixed(2)}`);
  assert.ok(level(drama, C.almost - 8, C.almost - 2.2) > 1.15 * level(drama, 12, 18), 'it does not grow toward the turn');
  assert.ok(level(drama, C.almost + 6, C.almost + 6.5) < level(drama, C.almost - 8, C.almost - 2.2), 'it does not come back lighter after the turn');
});

test('the frames of a picture are counted from the file as it stands, with no second encode', async t => {
  let bin;
  try { bin = await findFfmpeg(); } catch { return t.skip('no ffmpeg on this machine'); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-frames-'));
  try {
    const file = path.join(dir, 'seven.mp4');
    const r = spawnSync(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=64x64:r=30', '-frames:v', '7', '-c:v', 'libx264', '-bf', '0', '-pix_fmt', 'yuv420p', file]);
    assert.equal(r.status, 0, String(r.stderr));
    assert.equal(frameCount(bin, file), 7);
    assert.throws(() => frameCount(bin, path.join(dir, 'none.mp4')), /could not count the frames/);
  } finally { gone(dir); }
});

test('the key is read from the environment and from nowhere else, and no part of the film script writes it', () => {
  const src = fs.readFileSync(path.join(APP, 'scripts/film.mjs'), 'utf8');
  assert.equal((src.match(/process\.env\.ELEVENLABS_API_KEY/g) || []).length, 1);
  // the one function that holds it hands it to the request header and to nothing that writes
  const uses = [...src.matchAll(/(?<!function )\bkey\(\)/g)].length;
  assert.equal(uses, 1);
  assert.match(src, /headers: \{ 'xi-api-key': key\(\)/);
  for (const f of fs.readdirSync(path.join(APP, 'src/film'))) assert.equal(/ELEVENLABS_API_KEY|xi-api-key|sk_[0-9a-f]{20,}/.test(fs.readFileSync(path.join(APP, 'src/film', f), 'latin1')), false, f);
});
