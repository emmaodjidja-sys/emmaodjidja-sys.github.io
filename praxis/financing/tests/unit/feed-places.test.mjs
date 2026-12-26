import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from '../../scripts/build-data.mjs';
import { fold, COUNTRIES, REVIEWED_HUBS, hubPlace, placeNames, namedIn } from '../../scripts/feed-places.mjs';

const D = build();
const N = placeNames(D.hubs, D.groups);
const named = t => namedIn(t, N).map(x => x.place);
const hub = id => D.hubs.find(h => h.id === id);
const rec = id => D.records.find(r => r.id === id);

test('the Niger traps never name Niger', () => {
  assert.deepEqual(named('two mass abductions in Borno and Niger states'), ['Nigeria']);
  assert.deepEqual(named('moved from Sokoto to Niger State'), ['Nigeria']);
  assert.deepEqual(named('oil theft in the Niger Delta'), ['Nigeria']);
  assert.deepEqual(named('the bourgou pastures of the inner Niger delta'), ['Mali']);
  assert.deepEqual(named('boats on the River Niger'), []);
  assert.deepEqual(named('fuel from the Niger-Benin pipelines'), ['Benin', 'Niger']);
});
test('Lake Chad and the Gulf of Aden name their regions only', () => {
  assert.deepEqual(named('fishing permits in the Lake Chad Basin'), ['Lake Chad Basin']);
  assert.deepEqual(named('Diffa in Niger and Lac in Chad'), ['Chad', 'Niger']);
  assert.deepEqual(named('smuggled across the Gulf of Aden'), ['Gulf of Aden']);
  assert.deepEqual(named('a member of a Gulf royal family'), ['Gulf states']);
});
test('a group name never names a place, and a region never stands for its countries', () => {
  assert.deepEqual(named('JNIM and IS Sahel tax miners in Mali'), ['Mali']);
  assert.deepEqual(named('Islamic State West Africa Province taxes fishers'), []);
  assert.deepEqual(named('drones used in the Sahel'), ['Sahel']);
});
test('the other names of IS Mozambique never name Mozambique, as whole phrases only', () => {
  assert.deepEqual(named('among them ISIL in Mozambique and elements in DR Congo'), ['DR Congo']);
  assert.deepEqual(named('ISIL in Mozambique'), []);
  assert.deepEqual(named('ISIL in Mozambique, then Mozambique itself'), ['Mozambique']);
  assert.deepEqual(named('listed as ISIS-Mozambique'), []);
  assert.deepEqual(named('ISIS-Mozambique fighters left Mozambique'), ['Mozambique']);
  assert.deepEqual(named('also known as Ahlu Sunna wa Jamaah'), []);
});
test('IS Yemen never names Yemen, and the phrase matches whole words only', () => {
  assert.deepEqual(named('designating AQAP and IS Yemen leaders'), []);
  assert.deepEqual(named('IS Yemen leaders in Yemen'), ['Yemen']);
  assert.deepEqual(named('this Yemen office'), ['Yemen']);
});
test('a Saudi riyal or a Syrian pound never names its country, and the phrases match whole words only', () => {
  assert.deepEqual(named('a payment of 250,000 Saudi riyals'), []);
  assert.deepEqual(named('one Saudi riyal'), []);
  assert.deepEqual(named('a Saudi riyal-denominated sum'), []);
  assert.deepEqual(named('Saudi riyals reached Saudi Arabia'), ['Saudi Arabia']);
  assert.deepEqual(named('toward the Saudi and Omani borders'), ['Oman', 'Saudi Arabia']);
  assert.deepEqual(named('pipes sold for 5,000 Syrian pounds each'), []);
  assert.deepEqual(named('one Syrian pound'), []);
  assert.deepEqual(named('Syrian pounds paid in Syria'), ['Syria']);
});
test('accents, apostrophes and case fold to one place', () => {
  for (const t of ['Ménaka', 'Menaka', 'MENAKA']) assert.deepEqual(named(t), ['Mali'], t);
  for (const t of ["Côte d'Ivoire", "Cote d'Ivoire", 'Côte d’Ivoire', 'Ivory Coast']) assert.deepEqual(named(t), ["Côte d'Ivoire"], t);
});
test('whole words only', () => {
  assert.deepEqual(named('Somalia'), ['Somalia']);
  assert.deepEqual(named('South Sudan'), []);
  assert.deepEqual(named('Central African Republic'), []);
});
test('the live statements', () => {
  for (const id of ['R050', 'R188', 'R325']) assert.equal(named(rec(id).t).includes('Niger'), false, id);
  assert.ok(named(rec('R050').t).includes('Nigeria'));
  assert.deepEqual(named(rec('R358').t).filter(p => p === 'Mali' || p === 'Nigeria'), ['Mali']);
  assert.equal(named(rec('R037').t).includes('Chad'), false);
  assert.deepEqual(named(rec('R014').t), ['Burkina Faso', 'Mali', 'Niger']);
  // a group's name and a currency's name name no place
  assert.deepEqual(named(rec('R082').t), ['DR Congo']);
  for (const id of ['R085', 'R415', 'R120']) assert.deepEqual(named(rec(id).t), [], id);
  // since 2026-12-22 R308 also places a listed supermarket in Shabwah and Hadramawt, which name Yemen; 'IS Yemen' alone still names no place
  assert.deepEqual(named(rec('R308').t), ['Yemen', 'Gulf states']);
  assert.equal(named(rec('R317').t).includes('Saudi Arabia'), false);
  // since the fourth evidence batch R346 says where the listed groups are held responsible for acts
  assert.deepEqual(named(rec('R346').t), ['Burkina Faso', 'Mali']);
});
test('the three border places', () => {
  assert.deepEqual(hubPlace(hub('lakechad')), { countries: [], region: 'Lake Chad Basin', border: false });
  assert.deepEqual(hubPlace(hub('aden')), { countries: [], region: 'Gulf of Aden', border: false });
  assert.deepEqual(hubPlace(hub('paga')), { countries: ['Ghana', 'Burkina Faso'], region: null, border: true });
  assert.deepEqual(hubPlace(hub('bamako')), { countries: ['Mali'], region: null, border: false });
});
test('a place not yet reviewed may not name a second country', () => {
  const second = h => named(h.n + '. ' + h.d).filter(p => p in COUNTRIES && !hubPlace(h).countries.includes(p));
  for (const h of D.hubs) if (!REVIEWED_HUBS.includes(h.id)) assert.deepEqual(second(h), [], h.id + ': add it to HUB_PLACES or REVIEWED_HUBS');
  assert.deepEqual(second({ id: 'newx', n: 'Kulungugu', cc: 'Ghana', d: 'Cattle cross into Togo here.' }), ['Togo']);
  assert.deepEqual(REVIEWED_HUBS.slice().sort(), D.hubs.map(h => h.id).sort(),
    'REVIEWED_HUBS in scripts/feed-places.mjs must list every hub id: read a new hub\'s description, add its id there, and add it to HUB_PLACES too when it is a region or a border place');
});
test('every country a statement names is on the list', () => {
  const all = fold(D.records.map(r => r.t).join(' \n '));
  const listed = new Set(N.flatMap(e => [e.place, ...e.words]).map(fold));
  for (const c of JSON.parse(fs.readFileSync(new URL('../fixtures/countries.json', import.meta.url)))) {
    if (new RegExp('(?<![\\p{L}\\p{N}])' + fold(c).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'u').test(all)) assert.ok(listed.has(fold(c)), c);
  }
});
test('Gaza is a place of its own, named by the two statements that name it', () => {
  assert.deepEqual(named('a Gaza-based money transfer business'), ['Gaza']);
  assert.deepEqual(named('aid sent to the Gaza Strip'), ['Gaza']);
  assert.deepEqual(named('a campaign that claimed to support Palestinians'), []);
  assert.equal(N.find(e => e.place === 'Gaza').kind, 'region');
  for (const id of ['R318', 'R630']) assert.ok(named(rec(id).t).includes('Gaza'), id);
  assert.deepEqual(D.records.filter(r => !r.withdrawn && named(r.t).includes('Gaza')).map(r => r.id), ['R318', 'R630']);
});
test('bare Congo names DR Congo and the Republic has its own entry', () => {
  assert.deepEqual(named('eastern Congo and Ituri'), ['DR Congo']);
  assert.deepEqual(named('the Democratic Republic of the Congo'), ['DR Congo']);
  assert.deepEqual(named('Congo-Brazzaville'), ['Republic of the Congo']);
});
test('the plural of a nationality word names the country, and never matches inside a longer word', () => {
  const plurals = { Nigerians: 'Nigeria', Somalis: 'Somalia', Yemenis: 'Yemen', Mozambicans: 'Mozambique', Syrians: 'Syria', Iranians: 'Iran',
    Pakistanis: 'Pakistan', Filipinos: 'Philippines', Malians: 'Mali', Afghans: 'Afghanistan', Iraqis: 'Iraq', Kenyans: 'Kenya',
    Ugandans: 'Uganda', Saudis: 'Saudi Arabia', 'South Africans': 'South Africa', Nigeriens: 'Niger', Emiratis: 'United Arab Emirates',
    Ghanaians: 'Ghana', Tajiks: 'Tajikistan', Qataris: 'Qatar' };
  for (const [w, place] of Object.entries(plurals)) {
    assert.deepEqual(named('the ' + w + ' were paid'), [place], w);
    assert.deepEqual(named('a ' + w + 'x list'), [], w + 'x');
    assert.deepEqual(named('a pre' + w), [], 'pre' + w);
  }
  assert.deepEqual(named('Saudi riyals paid to Saudis'), ['Saudi Arabia']);
  assert.deepEqual(named('Congolese and Chinese traders'), ['China', 'DR Congo']);
});
test('Syrians for Truth and Justice names no place, and Quezon City, Shabwa and the Philippine branch of ISIL are placed', () => {
  assert.deepEqual(named('reported by Syrians for Truth and Justice'), []);
  assert.deepEqual(named('Syrians for Truth and Justice in northern Syria'), ['Syria']);
  assert.deepEqual(named('Syrians in Raqqa'), ['Syria']);
  assert.deepEqual(named('a raid in Shabwa'), ['Yemen']);
  assert.deepEqual(named('Shabwani'), []);
  assert.deepEqual(named('a flat in Quezon City'), ['Philippines']);
  assert.deepEqual(named('Quezon Cityscape'), []);
  assert.deepEqual(named("ISIL's Philippine branch"), []);
  assert.deepEqual(named('ISIL’s Philippine branch'), []);
  assert.deepEqual(named("ISIL's Philippine branch and a Philippines-based cell"), ['Philippines']);
  assert.deepEqual(named('a Philippine bank'), ['Philippines']);
});
test('the Timbuktu Institute names no place, and Senegal is placed', () => {
  assert.deepEqual(named('The Timbuktu Institute reports'), []);
  assert.deepEqual(named('a raid near Timbuktu'), ['Mali']);
  assert.deepEqual(namedIn(rec('R468').t, N).map(x => [x.place, x.word]), [['China', 'Chinese'], ['Mali', 'Kayes']]);
  assert.deepEqual(named(rec('R472').t), ['Senegal']);
  assert.deepEqual(named('Senegalese traders'), ['Senegal']);
});
test('nationality words, currencies and publishers of the fourth evidence batch', () => {
  for (const [w, p] of Object.entries({ Danish: 'Denmark', Dutch: 'Netherlands', German: 'Germany', Uzbek: 'Uzbekistan', Kuwaiti: 'Kuwait', Lebanese: 'Lebanon', Swiss: 'Switzerland', Moroccan: 'Morocco' })) assert.deepEqual(named('a ' + w + ' court'), [p], w);
  for (const t of ['50,000 Jordanian dinars', '17,000 Singapore dollars', 'The Irish Times reported', "the Sana'a Center says", 'a George Washington University study', 'piracy in the Gulf of Guinea', 'Swiss Radio and Television']) assert.deepEqual(named(t).filter(p => p in COUNTRIES), [], t);
  assert.deepEqual(named('Bosnia and Herzegovina'), ['Bosnia and Herzegovina']);
});
test('Hong Kong, Kosovo and Taiwan are places of their own on the region list', () => {
  for (const p of ['Hong Kong', 'Kosovo', 'Taiwan']) { assert.deepEqual(named('a man in ' + p), [p]); assert.equal(N.find(e => e.place === p).kind, 'region'); }
});
test('the newspaper Sabah names no place, and the Malaysian state still does', () => {
  for (const t of ['the newspaper Sabah reported', 'The newspaper Sabah splits the sum', 'the newspaper Sabah reports', "in ISIL's name, Sabah reported", 'as Sabah reported it']) assert.deepEqual(named(t), [], t);
  assert.deepEqual(named('three men working in oil palm fields in Sabah'), ['Malaysia']);
  assert.deepEqual(named('seized in Kunak, Sabah, the newspaper Sabah reported'), ['Malaysia']);
  for (const id of ['R1044', 'R1051', 'R1202', 'R1211', 'R1214', 'R1240', 'R1276', 'R1944', 'R1974', 'R2087', 'R2097', 'R2103', 'R2104', 'R2132', 'R2138', 'R2195', 'R1342']) assert.equal(named(rec(id).t).includes('Malaysia'), false, id);
  for (const id of ['R1005', 'R1033']) assert.ok(named(rec(id).t).includes('Malaysia'), id);
});
test('IBTimes UK names no place, and the United Kingdom still does', () => {
  assert.deepEqual(named('IBTimes UK reported'), []); assert.deepEqual(named('IBTimes UK reported from the UK'), ['United Kingdom']);
  assert.deepEqual(named(rec('R1227').t), ['India']);
});
