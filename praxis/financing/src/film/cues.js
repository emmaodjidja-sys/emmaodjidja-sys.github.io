// When things happen in the film: every moment a scene acts on, as a time read from the words of the narration.
// No document access. The film page draws by these times, and the build places the sound by them.
// T: the timeline. F: the facts of the film, for the month the gold price peaks in.
import { numberWords } from './script.js';

export function filmCues(T, F) {
  const at = (p, phrase, nth) => T.at(p, phrase, nth), start = n => T.scene(n).t0;
  const C = { end: T.duration };
  for (let n = 1; n <= 10; n++) C['s' + n] = start(n);

  /* 1: the ransom */
  C.sept = at(0, 'September 2025').t0;
  C.hostage = at(0, 'One hostage').t0;
  C.ransom = at(0, 'One ransom').t0;
  C.fifty = at(0, 'Fifty million').t0;

  /* 2: the offensive and the share passed on */
  C.monitors = at(1, 'UN monitors say').t0;
  C.offensive = at(1, 'offensive').t0;
  C.share = at(1, 'A share').t0;
  C.believe = at(1, 'they believe').t0;
  C.yemen = at(1, 'Yemen').t1;

  /* 3: the matrix */
  C.sixteen = at(2, 'Sixteen groups').t0;
  C.continents = at(2, 'Two continents').t0;
  C.ten = at(2, 'Ten ways').t0;
  C.five = at(2, 'Five ways').t0;

  /* 4: tax, the stolen herd, the markets */
  C.tax = at(3, 'A tax').t0;
  C.herd = at(3, 'A stolen herd').t0;
  C.half = at(3, 'half price').t0;
  C.market = at(3, 'in a market').t0;
  C.border = at(3, 'across the border').t0;

  /* 5: the two yearly figures */
  C.m191 = at(4, 'a hundred and ninety-one million').t0;
  C.somalia = at(4, 'In Somalia').t0;
  C.m150 = at(4, 'a hundred and fifty million').t0;

  /* 6: gold */
  C.gold = at(5, 'Then there is gold').t0;
  C.climbs = at(5, 'ten per cent').t1;
  C.events = at(5, 'jihadist events').t0;
  C.third = at(5, 'about a third').t0;

  /* 7: the links, the dark, and the five within reach */
  C.beyond = at(6, 'beyond the reach').t0;
  C.almost = at(6, 'Almost', 2).t0;
  C.holds = at(7, 'still holds').t1;
  // each lever the narration names, in the order it names them, with the moment it does
  C.levers = [...new Set(F.reach.direct.map(d => d.heard))].map(heard => ({ heard, t0: at(7, heard).t0 })).sort((a, b) => a.t0 - b.t0);

  /* 8: Cinkassé */
  C.brokers = at(8, 'cut its brokers').t0;
  C.trade = at(8, 'Trade went up').t0;

  /* 9 and 10: the gap, the ledger */
  C.nobody = at(9, 'Nobody').t0;
  C.gapWords = T.words.filter(w => w.p === 9).map(w => ({ text: w.text, t0: w.t0 }));
  // the two counts as the data gives them today, so a new edition moves the cues with the words
  C.records = at(10, `${numberWords(F.ledger.records)} records`).t0;
  C.sources = at(10, `${numberWords(F.ledger.sources)} sources`).t0;
  C.open = at(10, 'The ledger is open').t0;
  C.title = at(10, 'The ledger is open').t1 + .25;
  C.typeOut = T.duration - 1.75;

  // the line of gold: it starts with the word, reaches its end as the price is said to climb, then the view opens
  C.rideStart = C.gold + .35;
  C.rideEnd = Math.max(C.climbs, C.rideStart + 3.2);
  C.pullEnd = C.rideEnd + 1.25;
  C.goldLine = Math.max(C.events + .5, C.pullEnd - .2);
  // how far along the series the line has come at time t, from 0 to 1, and the moment it stands on its peak
  C.ride = t => { const u = Math.min(1, Math.max(0, (t - C.rideStart) / (C.rideEnd - C.rideStart))); return u * u * (3 - 2 * u); };
  const peak = F.gold.peakIndex / (F.gold.monthly.length - 1);
  let lo = C.rideStart, hi = C.rideEnd;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (C.ride(mid) < peak) lo = mid; else hi = mid; }
  C.peak = (lo + hi) / 2;

  // the five links come back one by one, the first on the word and the last as the sentence ends
  C.returns = [0, 1, 2, 3, 4].map(i => C.almost + (C.holds - .35 - C.almost) * i / 4);
  C.reach = C.returns[4] + .45;

  // one soft hit where a large figure lands
  C.links = C.s7 + 1.05;
  if (C.beyond - C.links < 2.3) throw new Error('the links of scene 7 stand for under two seconds before they go dark');
  C.hits = [C.fifty + .1, C.m191 + .08, C.m150 + .08, C.peak, C.links, C.reach];
  return C;
}
