// Other names the feed knows each group and method by. The id, the short name and the full name match too.
import { fold } from './feed-places.mjs';

export const GROUP_ALIASES = {
  jnim: ["Jama'at Nusrat al-Islam wal-Muslimin", 'GSIM'],
  issahel: ['ISGS', 'ISSP', 'Islamic State Sahel', 'Islamic State Sahel Province'],
  iswap: ['ISWA', 'IS West Africa', 'Islamic State West Africa'],
  jas: ['Boko Haram', 'JAS', "Jama'atu Ahlis Sunna"],
  lakurawa: [],
  shabaab: ['Al Shabaab', 'Al-Shabab', 'Shabaab', 'Harakat al-Shabaab'],
  issom: ['Islamic State Somalia'],
  adf: ['Allied Democratic Forces', 'ISIL Central Africa', 'IS Central Africa'],
  ism: ['ASWJ', 'Ansar al-Sunna', "Ahlu Sunna wal Jama'a", 'Ahlu Sunna wa Jamaah', 'ISIL in Mozambique', 'ISIS-Mozambique'],
  islibya: ['Islamic State in Libya', 'Islamic State Libya', 'ISIS in Libya', 'ISIS-Libya', 'ISIL-Libya', 'Daesh in Libya'],
  aqap: ['Al-Qaeda in the Arabian Peninsula'],
  isil: ['ISIL', 'ISIS', 'Islamic State', 'Daesh', 'IS core'],
  iskp: ['ISKP', 'ISIS-K', 'IS-K', 'Islamic State Khorasan', 'Islamic State Khorasan Province'],
  ttp: ['Pakistani Taliban'],
  etim: ['ETIM', 'TIP', 'Turkistan Islamic Party'],
  ji: ['JI'],
  issea: ['ISEA', 'IS East Asia'],
};

export const METHOD_ALIASES = {
  tax: ['taxation', 'taxes', 'zakat', 'extortion', 'levies'],
  toll: ['tolls', 'road tolls', 'sea tolls', 'checkpoints'],
  kfr: ['kidnap for ransom', 'kidnapping', 'kidnapping for ransom', 'ransom', 'KFR'],
  gold: ['gold', 'mining', 'artisanal mining', 'gems', 'minerals'],
  herd: ['livestock', 'cattle', 'cattle rustling', 'rustling'],
  loot: ['looting', 'robbery', 'robberies', 'bank robbery', 'bank robberies', 'cash in transit robbery', 'pillage', 'plunder', 'war spoils', 'spoils of war', 'antiquities'],
  trade: ['contraband', 'smuggling', 'charcoal', 'fuel'],
  drug: ['drugs', 'narcotics', 'drug trafficking', 'cocaine', 'opium', 'poppy'],
  biz: ['businesses', 'business', 'property', 'front companies'],
  gift: ['donations', 'charity', 'charities', 'crowdfunding', 'fundraising'],
  net: ['network', 'transfers from allies', 'affiliate transfers'],
  ch_cash: ['cash', 'couriers', 'cash couriers'],
  ch_hawala: ['hawala', 'money service businesses', 'informal transfer'],
  ch_momo: ['mobile money'],
  ch_crypto: ['crypto', 'cryptocurrency', 'virtual assets', 'bitcoin', 'USDT', 'Tether'],
  ch_bank: ['banks', 'bank', 'banking', 'bank transfers'],
  scale: ['scale of income', 'income', 'revenue'],
  spending: ['spending', 'expenditure', 'salaries'],
};

// The folded name with every run of non-letters and non-digits as one space.
export const aliasKey = s => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
