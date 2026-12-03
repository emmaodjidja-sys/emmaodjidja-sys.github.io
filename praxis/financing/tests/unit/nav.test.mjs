// Pages, homes and which page shows which kind of address.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, SLUG, HOME, SHOWS, CHAPTER_PAGE, rootOf, pageUrl, routeFor } from '../../src/app/nav.js';

test('every kind has a home page that shows it, so no page forwards to itself', () => {
  for (const kind of Object.keys(HOME)) {
    assert.ok(PAGES.includes(HOME[kind]), kind);
    assert.ok(SHOWS[HOME[kind]].includes(kind), kind);
    assert.deepEqual(routeFor(HOME[kind], { type: kind }), { stay: true }, kind);
  }
});

test('an address opened on a page that cannot show it goes to its home', () => {
  assert.deepEqual(routeFor('overview', { type: 'record', id: 'R042' }), { go: 'ledger' });
  assert.deepEqual(routeFor('sources', { type: 'source', s: 'fatf' }), { go: 'ledger' });
  assert.deepEqual(routeFor('places', { type: 'group', g: 'jnim' }), { stay: true });
  assert.deepEqual(routeFor('ledger', { type: 'filter', f: { g: 'jnim' } }), { stay: true });
});

test('a chapter goes to the page it stands on, and stays on that page', () => {
  assert.deepEqual(routeFor('overview', { type: 'chapter', id: 'ledger' }), { go: 'ledger' });
  assert.deepEqual(routeFor('limits', { type: 'chapter', id: 'sources' }), { go: 'sources' });
  assert.deepEqual(routeFor('sources', { type: 'chapter', id: 'edition' }), { go: 'overview' });
  assert.deepEqual(routeFor('ledger', { type: 'chapter', id: 'neighbours' }), { go: 'elsewhere' });
  assert.deepEqual(routeFor('overview', { type: 'chapter', id: 'edition' }), { stay: true });
  assert.deepEqual(routeFor('sources', { type: 'chapter', id: 'sources' }), { stay: true });
  // no chapter sends a page to itself, and a chapter that stands on no page (the footer) stays wherever it is opened
  for (const [id, page] of Object.entries(CHAPTER_PAGE)) assert.deepEqual(routeFor(page, { type: 'chapter', id }), { stay: true }, id);
  for (const page of PAGES) for (const id of ['foot', 'constructor', 'toString']) assert.deepEqual(routeFor(page, { type: 'chapter', id }), { stay: true }, page + ' ' + id);
});

test('none and an unknown kind stay', () => {
  for (const page of PAGES) {
    for (const parsed of [{ type: 'none' }, { type: 'nope' }, { type: 'constructor' }, null, undefined]) {
      assert.deepEqual(routeFor(page, parsed), { stay: true }, page + ' ' + JSON.stringify(parsed));
    }
  }
});

test('page addresses from either root', () => {
  assert.equal(pageUrl('ledger', '../'), '../ledger/');
  assert.equal(pageUrl('overview', '../'), '../');
  assert.equal(pageUrl('sources', './'), './sources/');
  assert.equal(rootOf('overview'), './');
  assert.equal(rootOf('limits'), '../');
  assert.deepEqual(Object.keys(SLUG), PAGES);
});

test('every chapter that stands on a page names a page that exists', () => {
  for (const p of Object.values(CHAPTER_PAGE)) assert.ok(PAGES.includes(p), p);
  assert.deepEqual(Object.keys(SHOWS), PAGES);
});
