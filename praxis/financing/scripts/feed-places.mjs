// Which statements name which country or region, for the feed. The rules are a public contract:
// whole words, folded accents and case, `not` phrases blanked first, a group's name never names a place,
// and a region never stands for its countries.
import { GROUP_ALIASES } from './feed-aliases.mjs';

export const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").toLowerCase();

const C = (words, not) => (not ? { words, not } : { words });
export const COUNTRIES = {
  Afghanistan: C(['Afghanistan', 'Afghan', 'Kabul', 'Jalalabad', 'Badakhshan']),
  Algeria: C(['Algeria', 'Algerian']),
  Australia: C(['Australia', 'Australian']),
  Austria: C(['Austria']),
  Bangladesh: C(['Bangladesh']),
  Belgium: C(['Belgium']),
  Benin: C(['Benin', 'Beninese']),
  'Burkina Faso': C(['Burkina Faso', 'Burkina', 'Burkinabe', 'Pô', 'Ouagadougou', 'Djibo']),
  Burundi: C(['Burundi']),
  Cameroon: C(['Cameroon', 'Cameroonian']),
  Canada: C(['Canada']),
  Chad: C(['Chad', 'Chadian', "N'Djamena"], ['Lake Chad']),
  China: C(['China', 'Chinese', 'Xinjiang']),
  "Côte d'Ivoire": C(["Côte d'Ivoire", 'Ivory Coast', 'Ivorian']),
  'DR Congo': C(['DR Congo', 'DRC', 'Democratic Republic of the Congo', 'Congolese', 'Ituri', 'North Kivu', 'Kivu', 'Beni', 'Congo'], ['Congo-Brazzaville']),
  // Known limit: the text 'Republic of the Congo' also names DR Congo, through the bare word Congo.
  'Republic of the Congo': C(['Republic of the Congo', 'Congo-Brazzaville', 'Brazzaville'], ['Democratic Republic of the Congo']),
  Cyprus: C(['Cyprus']),
  Egypt: C(['Egypt', 'Egyptian']),
  France: C(['France']),
  Germany: C(['Germany']),
  Ghana: C(['Ghana', 'Ghanaian', 'Hamile', 'Bawku', 'Paga']),
  India: C(['India']),
  Indonesia: C(['Indonesia', 'Indonesian', 'Java', 'Jakarta', 'Sulawesi', 'Poso']),
  Iran: C(['Iran', 'Iranian']),
  Iraq: C(['Iraq', 'Iraqi', 'Mosul', 'Anbar']),
  Kazakhstan: C(['Kazakhstan', 'Kazakh']),
  Kenya: C(['Kenya', 'Kenyan', 'Nairobi', 'Mombasa', 'Garissa', 'Lamu']),
  Libya: C(['Libya', 'Libyan']),
  Malaysia: C(['Malaysia', 'Malaysian', 'Kuala Lumpur', 'Sabah', 'Selangor', 'Johor']),
  Madagascar: C(['Madagascar']),
  Maldives: C(['Maldives', 'Maldivian']),
  Mali: C(['Mali', 'Malian', 'Kidal', 'Timbuktu', 'Mopti', 'Ségou', 'Sikasso', 'inner Niger delta'], ['Timbuktu Institute']),
  Mauritania: C(['Mauritania', 'Mauritanian']),
  Mozambique: C(['Mozambique', 'Mozambican', 'Cabo Delgado', 'Niassa', 'Nampula', 'Macomia', 'Montepuez', 'Mocímboa da Praia', 'Palma']),
  Myanmar: C(['Myanmar']),
  Netherlands: C(['Netherlands']),
  Niger: C(['Niger', 'Nigerien', 'Niamey', 'Tillabéri', 'Tahoua'], ['Niger State', 'Niger states', 'Niger Delta', 'River Niger', 'Niger River']),
  Nigeria: C(['Nigeria', 'Nigerian', 'Borno', 'Yobe', 'Adamawa', 'Zamfara', 'Katsina', 'Kebbi', 'Kaduna', 'Lagos', 'Abuja', 'Maiduguri', 'Niger State', 'Niger states', 'Niger Delta'], ['inner Niger delta']),
  Norway: C(['Norway']),
  Pakistan: C(['Pakistan', 'Pakistani', 'Khyber', 'Peshawar', 'Karachi', 'Waziristan', 'Balochistan']),
  Philippines: C(['Philippines', 'Philippine', 'Filipino', 'Sulu', 'Basilan', 'Marawi', 'Quezon City'], ["ISIL's Philippine branch"]),
  Qatar: C(['Qatar', 'Qatari']),
  Russia: C(['Russia', 'Russian']),
  Rwanda: C(['Rwanda']),
  'Saudi Arabia': C(['Saudi Arabia', 'Saudi'], ['Saudi riyal', 'Saudi riyals']),
  Senegal: C(['Senegal', 'Senegalese']),
  Serbia: C(['Serbia']),
  Somalia: C(['Somalia', 'Somali', 'Kismayo', 'Puntland', 'Jubaland']),
  'South Africa': C(['South Africa', 'South African']),
  Spain: C(['Spain', 'Spanish']),
  Sudan: C(['Sudan', 'Sudanese'], ['South Sudan']),
  Sweden: C(['Sweden']),
  Syria: C(['Syria', 'Syrian', 'al-Roj', 'Idlib', 'Raqqa'], ['Syrian pound', 'Syrian pounds', 'Syrians for Truth and Justice']),
  Tajikistan: C(['Tajikistan', 'Tajik', 'Dushanbe']),
  Tanzania: C(['Tanzania', 'Tanzanian']),
  Togo: C(['Togo', 'Togolese']),
  Türkiye: C(['Türkiye', 'Turkey', 'Turkish', 'Istanbul']),
  Uganda: C(['Uganda', 'Ugandan', 'Kampala']),
  'United Arab Emirates': C(['United Arab Emirates', 'UAE', 'Emirati', 'Dubai', 'Abu Dhabi']),
  'United Kingdom': C(['United Kingdom']),
  'United States': C(['United States']),
  Yemen: C(['Yemen', 'Yemeni', 'Aden', 'Marib', 'Hadramawt', 'Mukalla', 'Shabwa'], ['Gulf of Aden', 'IS Yemen']),
  Zambia: C(['Zambia', 'Zambian']),
};

// Nationality words get a plural too ('Nigerians'). Names of countries and places, and words whose plural is the
// same word (Chinese, Congolese, Sudanese, Togolese, Beninese, Burkinabe, Turkish), are left out.
const NATIONALITY_WORDS = ['Afghan', 'Cameroonian', 'Chadian', 'Ivorian', 'Egyptian', 'Ghanaian', 'Indonesian', 'Iranian', 'Iraqi', 'Kazakh', 'Kenyan', 'Libyan',
  'Malaysian', 'Maldivian', 'Malian', 'Mozambican', 'Nigerien', 'Nigerian', 'Pakistani', 'Filipino', 'Qatari', 'Saudi', 'Somali', 'South African',
  'Syrian', 'Tajik', 'Tanzanian', 'Ugandan', 'Emirati', 'Yemeni', 'Zambian'];
for (const v of Object.values(COUNTRIES)) {
  for (const w of v.words.slice()) if (NATIONALITY_WORDS.includes(w)) v.words.push(w + 's');
}

export const REGIONS = {
  Sahel: C(['Sahel', 'Sahelian']),
  'Lake Chad Basin': C(['Lake Chad', 'Lake Chad Basin']),
  'Liptako-Gourma': C(['Liptako-Gourma', 'Liptako']),
  'Gulf of Aden': C(['Gulf of Aden']),
  'Gulf states': C(['Gulf'], ['Gulf of Aden', 'Gulf of Guinea']),
  'West Africa': C(['West Africa', 'West African']),
  'East Africa': C(['East Africa', 'East African']),
  'Central Africa': C(['Central Africa', 'Central African'], ['Central African Republic']),
  'Southern Africa': C(['Southern Africa']),
  'Horn of Africa': C(['Horn of Africa']),
  'Middle East': C(['Middle East']),
  Sahara: C(['Sahara']),
  'South Asia': C(['South Asia']),
  'Central Asia': C(['Central Asia', 'Central Asian']),
  'South-East Asia': C(['South-East Asia', 'Southeast Asia']),
  Europe: C(['Europe']),
  // A territory, listed by the name the statements use. It is on this list because it is no country of the feed.
  Gaza: C(['Gaza', 'Gaza Strip']),
};

// Places that are not one country under the hub's own country.
export const HUB_PLACES = {
  lakechad: { region: 'Lake Chad Basin' },
  aden: { region: 'Gulf of Aden' },
  paga: { countries: ['Ghana', 'Burkina Faso'], border: true },
};

// Every hub was read on 4 December. Those whose description names a second country (gao, ngold, kano, sokoto,
// n380, jnb) name a trade partner or a route, so they stay under one country. Kayes, read again on 5 December,
// names the country of the companies whose sites were attacked there, and stays under Mali.
export const REVIEWED_HUBS = ['bamako', 'kayes', 'gao', 'menaka', 'swbf', 'hamile', 'bawku', 'cink', 'ngold', 'paga', 'lakechad', 'kano', 'diffa', 'ngoshe', 'sokoto', 'mog', 'lshab', 'bosaso', 'aden', 'yemen', 'irumu', 'n380', 'meluco', 'jnb', 'iraq', 'alhol', 'nafg', 'kabul', 'dushanbe', 'badakh', 'java', 'kl', 'mindanao'];

export function hubPlace(hub) {
  const h = HUB_PLACES[hub.id];
  if (!h) return { countries: [hub.cc], region: null, border: false };
  return { countries: h.countries || [], region: h.region || null, border: !!h.border };
}

const bySeen = list => { const seen = new Set(); return list.filter(w => { const k = fold(w); if (seen.has(k)) return false; seen.add(k); return true; }); };
const wordRe = w => new RegExp('(?<![\\p{L}\\p{N}])' + fold(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'gu');

// The text folded one character at a time, so that every position in it is a position in the original.
function foldedLike(text) {
  let out = '';
  for (const ch of text) { const f = fold(ch); out += f.length === ch.length ? f : ' '.repeat(ch.length); }
  return out;
}

export function namedIn(text, names) {
  const src = text.normalize('NFC');
  const base = foldedLike(src);
  const found = [];
  for (const e of names) {
    let s = base;
    for (const p of e.not || []) s = s.replace(wordRe(p), m => ' '.repeat(m.length));
    let best = null;
    for (const w of e.words) {
      const re = wordRe(w); const m = re.exec(s);
      if (m && (!best || m.index < best.index)) best = { index: m.index, len: m[0].length };
    }
    if (best) found.push({ place: e.place, word: src.slice(best.index, best.index + best.len) });
  }
  return found;
}

const groupPhrases = g => bySeen([g.n, g.full, ...String(g.full || '').split(/[()]/), ...(GROUP_ALIASES[g.id] || [])]
  .filter(Boolean).map(s => s.trim()).filter(Boolean));

export function placeNames(hubs, groups) {
  const byName = (a, b) => a.place.localeCompare(b.place, 'en');
  const entries = [];
  for (const [kind, table] of [['country', COUNTRIES], ['region', REGIONS]]) {
    const hubWords = place => hubs.filter(h => { const p = hubPlace(h); return kind === 'region' ? p.region === place : !p.region && p.countries.length === 1 && p.countries[0] === place; }).map(h => h.n);
    entries.push(...Object.entries(table).map(([place, v]) => ({ place, kind, words: bySeen([...v.words, ...hubWords(place)]), not: [...(v.not || [])] })).sort(byName));
  }
  const hand = entries.map(e => ({ ...e, not: [...e.not] }));
  for (const g of groups) for (const phrase of groupPhrases(g)) {
    for (const f of namedIn(phrase, hand))entries.find(e => e.place === f.place).not.push(phrase);
  }
  for (const e of entries) e.not = bySeen(e.not);
  return entries;
}
