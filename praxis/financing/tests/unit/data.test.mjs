import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build, assemble } from '../../scripts/build-data.mjs';
import * as DM from '../../src/data/data.mjs';
import * as NM from '../../src/data/neighbours.mjs';
import { chapters, pages } from '../../src/data/chapters.mjs';

import { RECORDS, SOURCES, CITED, CELLS, WITHDRAWN } from '../counts.mjs';

const fx = JSON.parse(fs.readFileSync(new URL('../fixtures/statements.json', import.meta.url), 'utf8'));
const D = build();
const mods = () => structuredClone({ D: { ...DM }, N: { ...NM }, chapters, pages });
const SIX = ['raise', 'use', 'move', 'store', 'manage', 'obscure'];

// The first 155 records are the handoff's, recoded. Records added since are appended after them.
const IMPORTED = fx.length;
// Statements corrected on 2026-12-03 after two sources reviews and an independent check of that update, then after a source sweep whose second readers checked five more against their sources; every other imported statement is unchanged.
// On 2026-12-05 R037 lost its last sentence, a yearly sum the tracker worked out; the gap on ISWAP's income now holds it as the tracker's own.
// On 2026-12-22 R102 and R104 each gained one sentence from a third reading of their source, and R014, R093, R098 and R108 each gained a clause or a sentence.
// Also on 2026-12-22, on the owner's ruling, R090 took the Long War Journal article that the UN Panel's own footnote cites, with its detail.
// With the fourth evidence batch, R035, R050 and R152 gained a sentence or a clause from a further reading.
const CORRECTED = {
  // 25 December 2026: what the courts did next
  R149: "Police froze the foundation's bank accounts in 2021. Indonesia's financial intelligence unit says that its national chairman was sentenced that year to five years in prison and its national treasurer to three, each with a fine of Rp100 million. In December 2021 a Jakarta court ordered the foundation and its branches, 16 entities in all, onto the national list of suspected terrorists and terrorist organisations. What became of the frozen accounts is not stated.",
  R002: 'A single ransom of about $50 million was reported for the September 2025 abduction of a member of a Gulf royal family. The UN report does not say how the money was handed over, and no public account of the handover was found by December 2026.',
  R035: "Holds the key corridors of the Ménaka region alone since late 2023. Cocaine is reportedly handed to it for transit east, which may give it a growing share of passage fees. A trafficker told GI-TOC in Gao of one shipment, bound for Ubari in Libya, that passed through the village of Indagouba, near Inkadewane, on 29 December 2025. No payment for it is stated.",
  R050: "About 90% of the ransom recorded, ₦7 billion, went to the JAS faction and allied cells, almost all of it from two mass abductions. ₦5 billion, the full demand, was reportedly paid for 416 people taken at Ngoshe in Borno State, and ₦2 billion for 315 children and staff of a school at Papiri in Niger State. Over eight cases they got 76.1% of what they asked for; other kidnappers got 5.3%. In June 2026 Borno State denied that a ransom was paid to free 360 captives taken around Ngoshe.",
  R152: "An Indonesia-linked network sent bank, remittance and crypto transfers to camps in Syria. One case totals about $5,192. Another man in the network, arrested in August 2023, ran several e-commerce accounts under aliases and received funds through platforms known to facilitate weapons sales.",
  R090: "FDD's Long War Journal reported on 26 July 2025 that a US ground raid in northern Somalia the day before had captured the group's finance emir. It draws on Puntland officials, who named him as the target of the raid, announced his capture near Laag in Puntland's Iskushuban district, and say he also oversaw the finances of Islamic State's al-Karrar regional office. US Africa Command confirmed only an operation against the group. The UN Panel of Experts' final report of November 2025 (S/2025/777, para. 38) cites this article and says he was reportedly captured in July.",
  R014: "JNIM and IS Sahel tax small-scale gold miners in Mali, Burkina Faso and Niger; FATF names Kidal in northern Mali and Bongou and Soum in Burkina Faso among the affected areas.",
  R093: "Timber trafficking, rosewood above all, brings in about $3 million a year, and FATF, citing the UN Group of Experts, notes that some cocoa growing, sale and smuggling linked to the group was reported in 2020.",
  R098: "Mobile money reaches members in prison. In a Uganda case it paid for recruitment and transport from May 2018 to July 2019, and in 2023 the High Court convicted four people of terrorist financing and other offences and sentenced them to seven years in prison.",
  R102: "Bus passengers paid up to $600 each, by one victim's account. One truck was held for 250,000 meticais, about $4,000. In March 2025 a Muslim religious leader taken at a roadblock said he was freed for $600, while non-Muslim captives had to pay five times as much.",
  R104: "More than a third of 2025's ransom and extortion actions took place on the N380 road, mostly between Macomia and Awasse. ACLED says that in one week in March 2025 the group may have raised over $3,000 from kidnapping and extortion at roadblocks there.",
  R036: 'A press investigation, drawn from interviews with fishers, traders and former members, conservatively puts ISWAP\'s tax take at more than $191 million a year, largely from fishers and livestock owners on the Lake Chad islands.',
  R037: 'FATF repeats a 2022 UN estimate of income from fishing permits of up to $116,000 a day in the Lake Chad Basin.',
  R108: "FATF gives an estimate, naming no source, that it made about $30 million from ruby mining alone. ACLED calls the figure likely significantly exaggerated. FATF also says Mozambican forces have recorded members found in possession of metals and precious stones.",
  R124: 'FATF, relaying a 2022 TRM Labs study cited by the UN, says online campaigns for ISIL families in Syrian camps raised from twenty to tens of thousands of dollars each, taking many kinds of crypto. Some networks sent funds to al-Hol by hawala.',
  R141: 'Pakistan told FATF that the group has a central financial manager.',
  R130: "On 1 July 2026 the US Treasury added 134 crypto wallet addresses to the group's sanctions entry: 131 on TRON and 3 on Monero. It added no Bitcoin address.",
  R131: "Chainalysis says Tether froze the balances on all 131 TRON addresses after the listing.",
  R137: "Chainalysis has collected historical donation addresses for the group on TRON, Monero and Bitcoin. It says several of the listed wallets sent funds to crypto exchangers based in Syria.",
  R140: "A 2021 car bombing claimed on its behalf was allegedly paid for with cash withdrawn from a reactivated dormant account. The key suspect, who owned the vehicle, had also received about $900 in two remittances from abroad and about $3,590 in cash from an associate.",
  R145: "Regional states report that its leader ordered purchases of weapons and military equipment, and that the group stressed investing in and developing drones. One state judged it small, militarily inactive and without access to advanced drones.",
  R153: "The Philippines' third national risk assessment rates terrorism financing risk as medium and names no group. It lists small cash donations, local fundraising, family networks, remittances, cash couriers and occasional abuse of non-profits, concentrated in parts of Mindanao."
};
// Years corrected on purpose: R124's range comes from a 2022 study that FATF relays.
const CORRECTED_YEAR = { R124: 2022 };
// Sources corrected on purpose: R130's listing is OFAC's own notice; its flow figures moved to a new Chainalysis record.
// R090's capture is the article's fact: the UN Panel's sentence cites it, so the record now cites the article.
const CORRECTED_SOURCE = { R130: 'ofacra260701', R090: 'lwj25som' };
// The corrections of 2026-12-05: cautions added, headline labels kept to what the statement says, and figures that keep
// the statement's bound or quote its numbers in place of a share worked out from them. A review of those found ten more
// figures without the "up to", "nearly" or "almost" their statements hold, and R002's label read as the year of the report.
const CORRECTED_FIELDS = {
  R002: { lab: 'One ransom reported for a 2025 abduction' },
  R006: { fig: '1,776 of 1,835' },
  R009: { fig: 'over 90%' },
  R037: { fig: 'up to $116k a day', flag: 'contested' },
  R041: { flag: 'old' },
  R049: { lab: 'Ransom confirmed paid in Nigeria in a year' },
  R052: { fig: 'over 416' },
  R089: { fig: 'up to $1,000' },
  R098: { flag: 'old' },
  R102: { fig: 'up to $600', flag: 'single' },
  R158: { flag: 'single' },
  R169: { fig: 'nearly $2M a half-year' },
  R203: { fig: 'up to $20k a month' },
  R205: { fig: 'over $185k' },
  R312: { fig: 'nearly $300k' },
  R385: { fig: 'nearly $1.2M' },
  R402: { fig: 'nearly $800k, whole trade' },
  R410: { fig: 'over 24,000 USDT' },
  R437: { fig: 'over $1.4M' },
  R444: { fig: 'up to $107k' },
  R446: { fig: 'nearly $1,000' },
  R461: { fig: 'almost $9,000' }
};

test('counts', () => {
  assert.equal(IMPORTED, 155);
  assert.equal(D.records.length, RECORDS);
  assert.equal(Object.keys(D.sources).length, SOURCES);
  assert.equal(Object.keys(D.cells).length, CELLS);
  assert.equal(D.hubs.length, 34);
  assert.equal(D.flows.length, 30);
  assert.equal(D.movements.length, 28);
  assert.equal(D.gaps.length, 13);
  assert.equal(new Set(D.records.flatMap(r => [r.s, ...(r.s2 || [])])).size, CITED);
  assert.equal(D.withdrawn.length, WITHDRAWN);
});

test('every imported statement, group, method, source and year is unchanged, bar the listed corrections', () => {
  fx.forEach(f => {
    const r = D.records.find(x => x.id === f.id);
    assert.ok(r, f.id + ' is missing');
    assert.equal(r.t, CORRECTED[r.id] ?? f.t, r.id + ' text changed');
    assert.deepEqual(r.g, f.g); assert.equal(r.m, f.m); assert.equal(r.s, CORRECTED_SOURCE[r.id] ?? f.s, r.id + ' source changed'); assert.equal(r.y, CORRECTED_YEAR[r.id] ?? f.y, r.id + ' year changed');
  });
});

test('the corrections of 5 December 2026 hold: cautions, headline labels and figures', () => {
  for (const [id, want] of Object.entries(CORRECTED_FIELDS)) {
    const r = D.records.find(x => x.id === id);
    assert.ok(r, id + ' is missing');
    if ('fig' in want) assert.equal(r.fig, want.fig, id + ' figure');
    if ('flag' in want) assert.equal(r.flag, want.flag, id + ' caution');
    if ('lab' in want) assert.equal(r.big && r.big.lab, want.lab, id + ' headline label');
  }
  // the yearly sum worked out from R037 is the tracker's own, in the gap on ISWAP's income, keeps the daily figure's ceiling,
  // claims nothing about sources outside the tracker, and no title gives it
  const gap = D.gaps.find(g => g.cells.includes('iswap:tax') && /ISWAP's income/.test(g.t));
  assert.ok(gap && /up to about \$42 million, a sum this tracker works out from the daily figure; no source in this tracker gives it\./.test(gap.d), 'the gap names the sum as the tracker\'s');
  assert.equal(/no source states/.test(gap.d), false);
  // every bounded figure corrected here keeps the bound its statement holds ("over" stands for "over" or "more than")
  const HELD = { 'up to': /\bup to\b/, nearly: /\bnearly\b/, almost: /\balmost\b/, over: /\b(over|more than)\b/i };
  for (const [id, want] of Object.entries(CORRECTED_FIELDS)) {
    const bound = /^(up to|nearly|almost|over) /.exec(want.fig || '');
    if (bound) assert.match(D.records.find(x => x.id === id).t, HELD[bound[1]], id + ' statement holds ' + bound[1]);
  }
  assert.equal(D.gaps.some(g => /\$42 million/.test(g.t)), false);
  assert.equal(D.records.some(r => /\$42 million/.test(r.t)), false);
});

// The owner's rule of 4 December 2026: every fact in the summary texts rests on a source. A gap quotes only what a record holds.
test('every phrase a gap quotes is held by a record', () => {
  const all = D.records.map(r => r.t).join('\n');
  const quoted = D.gaps.flatMap(g => [...(g.t + ' ' + g.d).matchAll(/(?<!\p{L})'([^']+)'(?!\p{L})/gu)].map(m => m[1]));
  assert.ok(quoted.length >= 3);
  for (const q of quoted) assert.ok(all.includes(q), q);
});
// cut on 5 December 2026 because no saved source holds them; none may come back in a summary text
test('the cut claims stay out of the summary texts', () => {
  const walk = (o, acc = []) => { if (typeof o === 'string') acc.push(o); else if (o && typeof o === 'object') for (const v of Object.values(o)) walk(v, acc); return acc; };
  const texts = ['groups', 'methods', 'cells', 'hubs', 'flows', 'movements', 'gaps', 'mechanisms'].flatMap(k => walk(D[k]));
  assert.ok(texts.length > 300);
  const CUT = [/UNICRI's 2026 guide/i, /copies to police/i, /Sidwaya/i, /former head of state/i, /move upstream/i, /upstream into Burkinabe markets/i, /arrives informally/i];
  for (const cut of CUT) assert.deepEqual(texts.filter(t => cut.test(t)), [], String(cut));
  // what the cuts left: the kidnapping precedent and the Cinkassé precedent
  assert.equal(D.methods.find(m => m.id === 'kfr').precedent, 'No measured effect on ransom income.');
  assert.match(D.cells['jnim:herd'].precedent, /^Cinkassé, Togo: brokers cut from more than 40 to 21 and a receipt for every sale\./);
});
// counts from financial intelligence units and evaluations that name no group are filed under JNIM, as R339 to R342 are, and say so
test('the groupless counts filed under JNIM say that no group is named', () => {
  for (const id of ['R469', 'R470', 'R471', 'R472', 'R473', 'R474']) {
    const r = D.records.find(x => x.id === id);
    assert.deepEqual([r.g, r.m, r.st], [['jnim'], '_scale', 'response'], id);
    assert.match(r.t, /names no group|No group is named/, id);
  }
});

test('the gold price vendor is a credit on the gold chart and no graded source', () => {
  assert.deepEqual(D.goldCredit, { org: 'Alpha Vantage', url: 'https://www.alphavantage.co/' });
  assert.equal(Object.hasOwn(D.sources, 'av'), false);
  assert.equal(Object.values(D.sources).some(s => /alpha ?vantage/i.test(s.org + ' ' + s.url)), false);
});

test('mechanism vocabulary and step rules', () => {
  for (const r of D.records) {
    assert.ok([...SIX, 'response'].includes(r.st), r.id + ' st ' + r.st);
    assert.equal(r.st === 'raise', r.step === 'take' || r.step === 'convert', r.id + ' step');
    if (r.also) { assert.ok(SIX.includes(r.also), r.id); assert.notEqual(r.also, r.st, r.id); }
    for (const v of Object.values(r.stg || {})) assert.ok(SIX.includes(v), r.id + ' stg');
  }
});

test('mechanical rules hold wherever no judgment applied', () => {
  const MAP = { take: 'raise', convert: 'raise', move: 'move', spend: 'use', response: 'response' };
  const judged = new Set(['R073', 'R085', 'R128', 'R130', 'R138', 'R141']);
  D.records.slice(0, IMPORTED).forEach((r, i) => {
    if (judged.has(r.id)) return;
    assert.equal(r.st, MAP[fx[i].oldSt], r.id);
    if (r.st === 'raise') assert.equal(r.step, fx[i].oldSt, r.id);
  });
});

test('judged records hold the agreed coding', () => {
  const by = Object.fromEntries(D.records.map(r => [r.id, r]));
  assert.deepEqual([by.R073.st, by.R073.also], ['obscure', 'move']);
  assert.deepEqual([by.R085.st, by.R085.stg], ['manage', undefined]);
  assert.deepEqual([by.R128.st, by.R128.also], ['store', 'move']);
  assert.deepEqual([by.R138.st, by.R138.also], ['store', undefined]);
  assert.equal(by.R141.st, 'manage');
  assert.deepEqual([by.R130.st, by.R130.step], ['response', undefined]);
  assert.equal(by.R005.stg.aqap, 'raise');
});

test('of the imported records, exactly these 24 name a second mechanism', () => {
  const expected = {
    R003: 'manage', R020: 'obscure', R038: 'manage', R043: 'manage', R067: 'manage', R072: 'obscure',
    R073: 'move', R074: 'store', R083: 'move', R090: 'manage', R098: 'use', R099: 'manage',
    R100: 'use', R110: 'move', R111: 'obscure', R113: 'obscure', R118: 'obscure', R123: 'use',
    R124: 'move', R128: 'move', R134: 'store', R137: 'obscure', R140: 'use', R146: 'obscure'
  };
  const actual = Object.fromEntries(D.records.slice(0, IMPORTED).filter(r => r.also).map(r => [r.id, r.also]));
  assert.deepEqual(actual, expected);
});

// the overview's lede names the three ways of raising money most groups use, each by its verb
test('every way of raising money a record or the method list names has a verb for the lede', async () => {
  const { VERB } = await import('../../src/app/strings.js');
  const kind = Object.fromEntries(D.methods.map(m => [m.id, m.kind]));
  const ids = new Set([...D.methods.filter(m => m.kind === 'source').map(m => m.id), ...D.records.map(r => r.m).filter(m => kind[m] === 'source')]);
  assert.ok(ids.size >= 11);
  for (const id of ids) assert.ok(typeof VERB[id] === 'string' && VERB[id].length > 0, id);
});

// the pages say the number of methods in words and the matrix gives each one a column, so a new method shows up here
test('the pages and the matrix hold as many methods as the data', async () => {
  const { word } = await import('../../src/app/util.js');
  const read = f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
  const n = kind => D.methods.filter(m => m.kind === kind).length, raise = n('source'), move = n('channel');
  const said = [read('src/pages/sources.html'), D.chapters.find(c => c.id === 'sources').sub, D.pages.find(p => p.id === 'sources').description];
  for (const s of said) {
    assert.ok(s.includes(`${word(raise)} ways of raising money`), s.slice(0, 90));
    assert.ok(s.includes(`${word(move)} ways of moving it`), s.slice(0, 90));
  }
  for (const f of ['src/styles/40-sections.css', 'src/styles/90-small.css']) {
    const m = read(f).match(/\.mx\{[^}]*?repeat\((\d+),\d+px\) \d+px repeat\((\d+),/);
    assert.deepEqual(m && [+m[1], +m[2]], [raise, move], f);
  }
  assert.match(read('src/styles/40-sections.css'), new RegExp(`\\.mx \\.span\\{grid-column:span ${raise};`));
});

test('validator rejects bad input', async () => {
  const { validate } = await import('../../scripts/build-data.mjs');
  const bad = structuredClone(D); bad.records[0].st = 'take';
  assert.throws(() => validate(bad), /R001/);
  const bad2 = structuredClone(D); bad2.records[1].s = 'nope';
  assert.throws(() => validate(bad2), /bad source/);
  const bad3 = structuredClone(D); bad3.sources.mt38.url = 'http://x';
  assert.throws(() => validate(bad3), /url mt38/);
  const back = structuredClone(D); back.sources.av = { org: 'Alpha Vantage', title: 'Gold', date: '2026-11-30', grade: 'A', url: 'https://www.alphavantage.co/' };
  assert.throws(() => validate(back), /source av is the gold chart credit, which is never a graded source/);
  const plain = structuredClone(D); plain.goldCredit.url = 'http://www.alphavantage.co/';
  assert.throws(() => validate(plain), /goldCredit needs an org and an https url/);
});

test('malformed input gives one aggregated error, never a TypeError', async () => {
  const { validate } = await import('../../scripts/build-data.mjs');
  const noKey = structuredClone(D); delete noKey.hubs; delete noKey.gaps;
  assert.throws(() => validate(noKey), e => e instanceof Error && !(e instanceof TypeError) && /missing key hubs\nmissing key gaps/.test(e.message));
  const dup = structuredClone(D); dup.records[1].id = dup.records[0].id;
  assert.throws(() => validate(dup), /duplicate record id R001/);
});

test('data.json lists the eight pages beside the chapters, and each chapter stands on one of them', async () => {
  const { PAGES, CHAPTER_PAGE } = await import('../../src/app/nav.js');
  assert.deepEqual(D.pages.map(p => p.id), PAGES);
  for (const p of D.pages) assert.equal(D.chapters.find(c => c.id === p.chapter).page, p.id, p.id);
  for (const c of D.chapters) if (c.page) assert.equal(CHAPTER_PAGE[c.id], c.page, c.id);
  const { validate } = await import('../../scripts/build-data.mjs');
  const bad = structuredClone(D); bad.pages[1].chapter = 'nope';
  assert.throws(() => validate(bad), /page sources names no chapter nope/);
});

test('every record has an id of the form R and three or more digits, used once', () => {
  const ids = [...D.records, ...D.withdrawn].map(r => r.id);
  for (const id of ids) assert.match(id, /^R\d{3,}$/);
  assert.equal(new Set(ids).size, ids.length);
});
// the id after the highest in data.mjs, withdrawn records included
const nextFree = () => 'R' + String(Math.max(...DM.records.map(r => Number(r.id.slice(1)))) + 1).padStart(3, '0');
test('a record without an id stops the build and names the next free id', () => {
  const m = mods(); delete m.D.records[3].id;
  assert.throws(() => assemble(m), new RegExp('record 4 \\(jnim/kfr\\) has no id; the next free id is ' + nextFree() + '$'));
});
test('a record added the old way, with no id first, stops the build and names the next free id', () => {
  // R("jnim", "kfr", "raise", "mt37", 2025, "A.") read by the helper that takes the id first
  const m = mods(), n = m.D.records.length;
  m.D.records.push({ id: 'jnim', g: ['kfr'], m: 'raise', st: 'mt37', s: 2025, y: 'A.', t: undefined });
  assert.throws(() => assemble(m), e => e.message === `record ${n + 1} has a bad id "jnim". The id comes first in R(...); the next free id is ${nextFree()}.`);
});
test('a withdrawn record keeps its source checked, counted and allowed to cite GCERF', async () => {
  const { validate } = await import('../../scripts/build-data.mjs');
  // R016 cites gcerf; R020 is the one record that cites cling
  const m = mods();
  for (const id of ['R016', 'R020']) m.D.records.find(r => r.id === id).withdrawn = 'Superseded by a later reading.';
  const out = assemble(m);
  assert.deepEqual(out.withdrawn.slice(0, 2).map(r => [r.id, r.s]), [['R016', 'gcerf'], ['R020', 'cling']]);
  assert.equal(out.records.some(r => r.s === 'cling') || out.movements.some(x => x.s === 'cling'), false);
  const { warn, used } = validate(out);
  assert.ok(used.has('cling')); assert.equal(warn.some(w => w.includes('cling')), false);
  const bad = structuredClone(out); bad.withdrawn[0].s = 'nope';
  assert.throws(() => validate(bad), /R016 bad source nope/);
  const leak = structuredClone(out); leak.withdrawn[0].withdrawn = 'GCERF asked for it.';
  assert.throws(() => validate(leak), /GCERF appears outside the source that cites it/);
  const other = structuredClone(out); other.withdrawn[1].t = 'GCERF says so.';
  assert.throws(() => validate(other), /GCERF appears outside the source that cites it/);
});
test('a withdrawn record leaves the page data and keeps its reason', () => {
  const m = mods(); m.D.records[5].withdrawn = 'Repeats R005.';
  const out = assemble(m);
  assert.equal(out.records.some(r => r.id === 'R006'), false);
  assert.deepEqual(out.withdrawn.slice(0, 1).map(r => [r.id, r.withdrawn]), [['R006', 'Repeats R005.']]);
});
test('a withdrawn record needs its reason in words', () => {
  const m = mods(); m.D.records[5].withdrawn = '';
  assert.throws(() => assemble(m), /R006 withdrawn needs a reason/);
});
test('a record is marked as a single case with true or not at all', async () => {
  const { validate } = await import('../../scripts/build-data.mjs');
  for (const v of [false, 'yes', 1, null]) { const bad = structuredClone(D); bad.records[4].case = v; assert.throws(() => validate(bad), /R005 bad case/, String(v)); }
  const good = structuredClone(D); good.records[4].case = true; validate(good);
});
// The outcome check of 24 December 2026: courts had quashed or dropped cases that the tracker still told as they first stood.
// R1344 went out with the fifth search round: the complaint shows that the money went to the FBI. Its reason says why no page is linked.
test('the records that later rulings or papers undid are withdrawn, each with its reason and, where it can be linked, the page behind it', () => {
  assert.deepEqual(D.withdrawn.map(r => [r.id, r.s2]), [['R797', ['shahidi211127']], ['R923', ['trib1622476']], ['R926', ['nation240723']], ['R1104', ['andrialive241012']],
    ['R1129', ['ecojur26dec']], ['R1251', ['arabtimes180130', 'arabtimes180412']], ['R1252', ['almonitor250902']], ['R1344', undefined]]);
  assert.match(D.withdrawn.find(r => r.id === 'R1344').withdrawn, /confidential FBI source/);
  assert.match(D.withdrawn.find(r => r.id === 'R1251').withdrawn, /^The six people this record reported as accused were acquitted\./);
  assert.match(D.withdrawn.find(r => r.id === 'R923').withdrawn, /set aside by the Sindh High Court on 30 January 2018/);
  assert.match(D.withdrawn.find(r => r.id === 'R1129').withdrawn, /cleared both men of terrorism on 26 November 2026/);
});
test('the four corrected cases say what the courts did next and name the source for it', () => {
  const r = id => D.records.find(x => x.id === id);
  assert.match(r('R805').t, /acquitted the man accused of sending \$150/); assert.deepEqual(r('R805').s2, ['rbrot4789']); assert.match(r('R805').fig, /alleged$/);
  assert.match(r('R1222').t, /Neither was tried for financing terrorism/); assert.deepEqual(r('R1222').s2, ['rbrot8698', 'rbrot8699']); assert.match(r('R1222').fig, /suspected$/);
  assert.match(r('R1289').t, /dropped the case against four of the seven/); assert.deepEqual(r('R1289').s2, ['ku344023', 'ku350180', 'ku347225']); assert.match(r('R1289').fig, /alleged$/);
  assert.match(r('R1058').t, /ordered his acquittal on that charge/); assert.deepEqual(r('R1058').s2, ['ca9_2610155']);
});
test('an outcome source exists, appears once and is another source than the record\'s own', async () => {
  const { validate } = await import('../../scripts/build-data.mjs');
  const wrong = (v, msg) => { const bad = structuredClone(D); bad.records[4].s2 = v; assert.throws(() => validate(bad), msg); };
  wrong(['nope'], /R005 bad outcome source nope/); wrong(['toString'], /R005 bad outcome source toString/); wrong([], /R005 bad s2/); wrong('gcerf', /R005 bad s2/);
  wrong([D.records[4].s], /R005 s2 repeats a source/); wrong(['gcerf', 'gcerf'], /R005 s2 repeats a source/);
});
test('only a source for what happened next can be newer than the edition, and never later than today', async () => {
  const { validate } = await import('../../scripts/build-data.mjs');
  // the source is moved two days past the edition, and the clock with it, so the rule is tested whatever the edition is
  const day = n => new Date(Date.parse(D.edition) + n * 864e5).toISOString().slice(0, 10), newer = () => { const d = structuredClone(D); d.sources.ecojur26dec.date = day(2); return d; };
  mock.timers.enable({ apis: ['Date'], now: Date.parse(day(3)) });
  try {
    validate(newer());
    const stated = newer(); stated.records[0].s = 'ecojur26dec'; assert.throws(() => validate(stated), new RegExp(`date ecojur26dec ${day(2)} is after the edition ${D.edition}`));
  } finally { mock.timers.reset(); }
  const late = structuredClone(D); late.sources.ecojur26dec.date = '2999-01-01'; assert.throws(() => validate(late), /date ecojur26dec 2999-01-01 is after today/);
});
test('the thirty records of the second release each name a source for what happened next', () => {
  const ids = ['R344', 'R425', 'R449', 'R462', 'R487', 'R527', 'R543', 'R615', 'R637', 'R663', 'R694', 'R753', 'R804', 'R899', 'R916', 'R1023', 'R1080', 'R1100', 'R1203', 'R1207', 'R1221', 'R1226', 'R1235', 'R1267', 'R1311', 'R1321', 'R1322', 'R1329', 'R1336', 'R1342'];
  assert.equal(ids.length, 30);
  for (const id of ids) assert.ok(D.records.find(r => r.id === id).s2?.length, id);
  const fig = id => D.records.find(r => r.id === id).fig;
  assert.deepEqual(['R804', 'R1226', 'R1336', 'R637'].map(fig), ['$10,900', '€2,500', '$100 named by the court', '12 months each on appeal']);
});
// The fifth search round: 47 live records changed with its first release, 34 of them with a later page behind the change.
test('the changes of the fifth search round hold', () => {
  const r = id => D.records.find(x => x.id === id);
  assert.equal(r('R682').s, 'lesahel250408_s3'); assert.match(r('R682').t, /5,032,900 CFA francs\. APAnews, relaying state television, gave 5\.32 million/);
  assert.equal(r('R635').flag, 'contested'); assert.deepEqual(r('R635').s2, ['elespanol251111']);
  assert.match(r('R424').t, /Svea Court of Appeal convicted one of the three/); assert.deepEqual(r('R424').s2, ['aklagare251209']);
  assert.match(r('R664').t, /convicted 19 people/); assert.equal(r('R862').flag, 'contested');
  assert.deepEqual([r('R610').fig, r('R756').fig, r('R804').y, r('R1298').y], ['$360,000 a month', '$20,000 or nearly $30,000', 2008, 2016]);
  assert.equal(Object.hasOwn(D.sources, 'apa_tilla25'), false);
});
// The case endings search of 25 December 2026: 38 live records changed.
test('the case endings of 25 December hold, people cleared or released first', () => {
  const r = id => D.records.find(x => x.id === id), says = (id, re, s2) => { assert.match(r(id).t, re, id); assert.deepEqual(r(id).s2, s2, id); };
  says('R1197', /In June 2019 the Svea Court of Appeal cleared the third, the main accused/, ['euronews190612', 'ap190612']);
  says('R344', /46 of the 72 were tried/, ['koaci211222', 'ecofaso220404']);
  says('R893', /the accused in the case had been released/, ['yemeneco59403']);
  says('R1410', /Whether .* tried at all/, ['koaci211222', 'ecofaso220404']);
  says('R2097', /released all 22 under judicial control/, ['birgun230819']);
  says('R2323', /released the two others under precautionary measures/, ['que220204']);
  says('R1265', /lifted the freeze on one of the 17/, ['birgun25']);
  says('R2059', /gave him three years in June 2020/, ['ku350361']);
  says('R1737', /cut two of the sentences/, ['khabar130506']);
  says('R1267', /convicted five defendants of financing terrorism/, ['sol241223', 'bne250610', 'birgun250626', 'kisadalga260611']);
  says('R2197', /no evidence that either had left to commit terrorist offences/, ['mti160109']);
  assert.equal(r('R1860').s2, undefined); assert.match(r('R1860').t, /whom they called TTP members/);
});
