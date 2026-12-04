import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME, citeText, editionLine } from '../../src/app/cite.js';

test('the cite line names the edition and the version', () => {
  assert.equal(HOME, 'https://www.emmanuelneneodjidja.org/praxis/financing/');
  assert.equal(citeText({ edition: '2026-12-01', version: '2026-12-04' }),
    'PRAXIS. Terrorism Financing Tracker, edition of 1 December 2026, version 2026-12-04. https://www.emmanuelneneodjidja.org/praxis/financing/');
});
test('a second version of a day keeps its suffix in the cite line', () => {
  assert.match(citeText({ edition: '2026-12-01', version: '2026-12-04.2' }), /version 2026-12-04\.2\. https/);
});
test('without a version the cite line is the line of today', () => {
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(citeText({ edition: '2026-12-01' }),
    `PRAXIS. Terrorism Financing Tracker, edition of 1 December 2026, version ${today}. https://www.emmanuelneneodjidja.org/praxis/financing/`);
});
test('the edition line adds the update date only when it differs', () => {
  assert.equal(editionLine({ edition: '2026-12-01', version: '2026-12-04' }), 'Edition of 1 Dec 2026, updated 4 Dec 2026');
  assert.equal(editionLine({ edition: '2026-12-01', version: '2026-12-04.3' }), 'Edition of 1 Dec 2026, updated 4 Dec 2026');
  assert.equal(editionLine({ edition: '2026-12-01', version: '2026-12-01' }), 'Edition of 1 Dec 2026');
  assert.equal(editionLine({ edition: '2026-12-01' }), 'Edition of 1 Dec 2026');
});
