// The narration of the film, one entry per paragraph, with the scene each one plays under.
// Square brackets hold a direction for timing. A direction never reaches the voice as a word: spokenText turns it into
// the pause the chosen model understands. No document access, so the build and the film page both read this file.
export const NARRATION = [
  { scene: 1, text: 'September 2025. One hostage. One ransom. [beat] Fifty million dollars.' },
  { scene: 2, text: 'Seven months later, UN monitors say, that money helped pay for an offensive in Mali. A share, they believe, moved on toward Yemen.' },
  { scene: 3, text: 'This is how armed groups get paid. [beat] Sixteen groups. Two continents. Ten ways to raise money. Five ways to move it.' },
  { scene: 4, text: 'Most of it looks ordinary. A tax on a fishing boat. A toll on a road. A stolen herd, sold at half price in a market across the border.' },
  { scene: 5, text: "On Lake Chad, one estimate puts a single group's tax take above a hundred and ninety-one million dollars a year. In Somalia, Al-Shabaab took in more than a hundred and fifty million in twelve months." },
  { scene: 6, text: 'Then there is gold. In Mali, when the price climbs ten per cent, jihadist events in districts that have gold rise by about a third.' },
  { scene: 7, text: 'Almost all of this money is beyond the reach of any programme. [long beat] Almost.' },
  { scene: 7, text: 'In a few places it has to pass through civilian hands, in towns the state still holds. A cattle market. A gold buyer. A phone. A charity box.' },
  { scene: 8, text: 'In Cinkassé, Togo, one market cut its brokers by half and put a receipt on every sale. Trade went up.' },
  { scene: 9, text: 'Nobody has yet measured what that cost the men with guns.' },
  { scene: 10, text: '[beat] Four hundred and seventy-six records. A hundred and eighty-four sources. Every one graded. The ledger is open.' }
];

// The size of the ledger on the day the last line was read: the count the voice says and the closing frame shows.
// The ledger grows between readings, and the film keeps the count it was recorded with. To bring the film up to
// date, change the last line and these two numbers together, read the line again and render the film.
export const LEDGER_SAID = { records: 476, sources: 184 };

// The edition the film's figures come from, which two of its frames name as their source. It moves only when the film is
// rendered from a later edition with the two counts above brought up to date.
export const EDITION_SAID = '2026-12-01';

// The counts of the table as the film was recorded: the ways to raise money the voice says, and the links, the links
// within indirect reach and the groups that tax, which the picture shows. since names the methods the tracker has gained
// after that day, and sinceGroups the groups, which the film's picture of the table leaves out so that it still shows ten
// columns and sixteen rows. The build stops when the data holds fewer than any of these, or gains a way to raise money
// or a group that the two lists do not name.
export const TABLE_SAID = { groups: 16, raise: 10, links: 132, indirect: 21, taxers: 13, since: ['loot'], sinceGroups: ['islibya'] };

// Words of the narration that belong together, which the captions keep on one line.
export const TOGETHER = ['that have gold'];

const DIRECTION = /\[(long beat|beat)\]/g;
// what is left of a word once its punctuation is gone: the form two word lists are matched on
export const norm = w => String(w).toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');

// The narration with no direction in it: what the captions and the copy rules read.
export const plainText = (narration = NARRATION) => narration.map(p => p.text.replace(DIRECTION, '').replace(/\s+/g, ' ').trim()).join('\n\n');

// The text sent to the voice. how is 'tags' for a model that takes audio tags in square brackets, 'breaks' for one
// that takes SSML break tags, and 'plain' for any other: a line break and an ellipsis, as the brief sets out.
export function spokenText(how = 'plain', narration = NARRATION) {
  const pause = {
    tags: { beat: '[pause]', 'long beat': '[long pause]' },
    breaks: { beat: '<break time="0.7s" />', 'long beat': '<break time="1.2s" />' },
    plain: { beat: '\n...', 'long beat': '\n...' }
  }[how];
  if (!pause) throw new Error(`spokenText: unknown way "${how}"`);
  return narration.map(p => p.text.replace(DIRECTION, (all, d) => pause[d]).replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim()).join('\n\n');
}

// Every spoken word in order. p is the paragraph, s the sentence in the film, first marks the first word of a
// paragraph, and beat holds the direction that stands before the word, if one does.
export function scriptWords(narration = NARRATION) {
  const out = []; let s = 0;
  narration.forEach((para, p) => {
    let beat = null, first = true;
    // a direction is set apart as one token of its own, its words joined, so none of them is ever taken for speech
    for (const tok of para.text.replace(DIRECTION, (all, d) => ` \u0001${d.replace(/ /g, '_')}\u0001 `).split(/\s+/).filter(Boolean)) {
      const d = tok.match(/^\u0001(.+)\u0001$/);
      if (d) { beat = d[1].replace(/_/g, ' '); continue; }
      out.push({ i: out.length, p, s, scene: para.scene, text: tok, norm: norm(tok), first, beat });
      first = false; beat = null;
      if (/[.?!]$/.test(tok)) s++;
    }
  });
  return out;
}

// The words of a number as the narration says them: "four hundred and sixty-seven", and "a hundred" for one hundred.
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
// the words a figure is said in, for the captions, which keep a figure whole where a line has room for it
export const FIGURE_WORDS = new Set([...ONES, ...TENS.filter(Boolean), 'hundred', 'thousand', 'million', 'per', 'cent']);
function under1000(n) {
  const h = Math.floor(n / 100), r = n % 100, parts = [];
  if (h) parts.push((h === 1 ? 'a' : ONES[h]) + ' hundred');
  if (r) parts.push(r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? '-' + ONES[r % 10] : ''));
  return parts.join(' and ');
}
export function numberWords(n) {
  if (!Number.isInteger(n) || n < 0 || n >= 1e9) throw new Error(`numberWords: ${n} is out of range`);
  if (n === 0) return ONES[0];
  const m = Math.floor(n / 1e6), k = Math.floor(n % 1e6 / 1000), r = n % 1000, parts = [];
  if (m) parts.push(under1000(m) + ' million');
  if (k) parts.push(under1000(k) + ' thousand');
  if (r) parts.push((parts.length && r < 100 ? 'and ' : '') + under1000(r));
  return parts.join(' ');
}
