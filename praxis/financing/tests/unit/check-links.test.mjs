// How the link checker reads a page's title: an error page, a host's challenge page, or an ordinary page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, ERROR_TITLE, CHALLENGE_TITLE, onList } from '../../scripts/check-links.mjs';

const LISTED = 'https://www.washingtoninstitute.org/policy-analysis/x';
const OPEN = 'https://example.org/x';

test('a challenge title on a listed host is challenged, a word of its own', () => {
  for (const title of ['Just a moment...', 'Attention Required! | Cloudflare']) {
    assert.match(title, CHALLENGE_TITLE);
    assert.deepEqual(classify({ url: LISTED, status: 403, title }), { ok: false, challenged: true, note: 'challenge host, the page is its challenge' });
  }
});

test('a challenge page served with a 200 on a listed host is challenged, off the list it is OK', () => {
  assert.equal(classify({ url: LISTED, status: 200, title: 'Just a moment...' }).challenged, true);
  assert.equal(classify({ url: LISTED, status: 200, title: 'Just a moment...' }).ok, false);
  assert.equal(classify({ url: OPEN, status: 200, title: 'Just a moment...' }).ok, true);
});

test('an ordinary title on a listed host that answered 403 is OK', () => {
  const r = classify({ url: LISTED, status: 403, title: 'Financing of terrorism in the Sahel' });
  assert.equal(r.ok, true);
  assert.equal(r.challenged, false);
});

test('error words inside a longer title no longer make an error page', () => {
  for (const title of ['Measurement error in conflict data', 'Service unavailable bias in survey sampling', 'Error rates of sanctions lists']) {
    assert.doesNotMatch(title, ERROR_TITLE, title);
    assert.equal(classify({ url: LISTED, status: 403, title }).ok, true, title);
  }
});

test('a title made of error words is an error page', () => {
  for (const title of ['Error', '404', '404 Not Found', 'Error 403 | Site name', 'Access Denied', 'Page not found - Site', 'Service Unavailable', '403 Forbidden']) {
    assert.match(title, ERROR_TITLE, title);
    assert.deepEqual(classify({ url: LISTED, status: 403, title }), { ok: false, challenged: false, note: '' }, title);
  }
});

test('a page off the list is read by its status alone', () => {
  assert.equal(onList(OPEN), false);
  assert.equal(classify({ url: OPEN, status: 200, title: '' }).ok, true);
  assert.deepEqual(classify({ url: OPEN, status: 403, title: 'Just a moment...' }), { ok: false, challenged: false, note: '' });
  assert.deepEqual(classify({ url: OPEN, status: 404, title: 'A fine title' }), { ok: false, challenged: false, note: '' });
  assert.equal(classify({ url: OPEN, status: null, title: '' }).ok, false);
});

test('a listed host is matched by its domain and its subdomains only', () => {
  assert.equal(onList('https://doi.org/10.1/x'), true);
  assert.equal(onList('https://dataverse.harvard.edu/x'), true);
  assert.equal(onList('https://notdoi.org/x'), false);
});
