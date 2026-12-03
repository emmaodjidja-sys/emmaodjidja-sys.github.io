// The request filter of the browser helpers (watchRequests): which failed requests it reports and which it lets pass.
// Pages here are served by page.route, so every wait is on a request or a navigation, never on a fixed time.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serverInfo, watchRequests, shutdown } from './helpers.mjs';

let browser;
after(async () => { if (browser) await browser.close(); await shutdown(); });

const html = body => ({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body>' + body + '</body></html>' });
// a request held by a route: held.get(name) is its route once the browser has asked for it
async function rig(fn) {
  const srv = await serverInfo();
  browser = browser || await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [], held = new Map(), waiters = new Map();
  watchRequests(page, errors);
  const url = p => srv.url + 'x-filter/' + p;
  const asked = name => held.has(name) ? Promise.resolve(held.get(name)) : new Promise(res => waiters.set(name, res));
  const hold = name => page.route(url(name), route => { held.set(name, route); const w = waiters.get(name); if (w) w(route); });
  const failed = name => page.waitForEvent('requestfailed', r => r.url() === url(name));
  try { await fn({ page, errors, url, hold, asked, failed }); } finally { await ctx.close(); }
}

test('an aborted request on a page that stays is reported, after the page has loaded', () => rig(async ({ page, errors, url }) => {
  await page.route(url('a.html'), r => r.fulfill(html('<p>a</p>')));
  await page.route(url('p.bin'), r => r.abort('aborted'));
  await page.goto(url('a.html'));
  const f = page.waitForEvent('requestfailed', r => r.url() === url('p.bin'));
  await page.evaluate(u => fetch(u).catch(() => {}), url('p.bin'));
  await f;
  assert.deepEqual(errors, ['requestfailed: ' + url('p.bin') + ' net::ERR_ABORTED']);
}));

test('an aborted request made before DOMContentLoaded is reported, on the first page and on a later one', () => rig(async ({ page, errors, url }) => {
  for (const name of ['a.html', 'b.html']) {
    await page.route(url(name), r => r.fulfill(html(`<script src="${url('early-' + name + '.js')}"></script>`)));
    await page.route(url('early-' + name + '.js'), r => r.abort('aborted'));
  }
  await page.goto(url('a.html'));
  await page.goto(url('b.html'));
  assert.deepEqual(errors, ['requestfailed: ' + url('early-a.html.js') + ' net::ERR_ABORTED', 'requestfailed: ' + url('early-b.html.js') + ' net::ERR_ABORTED']);
}));

test('a request cut off by the next navigation is not reported', () => rig(async ({ page, errors, url, hold, failed }) => {
  await page.route(url('a.html'), r => r.fulfill(html('<p>a</p>')));
  await page.route(url('b.html'), r => r.fulfill(html('<p>b</p>')));
  await hold('slow.bin');
  await page.goto(url('a.html'));
  const f = failed('slow.bin');
  await page.evaluate(u => { fetch(u).catch(() => {}); }, url('slow.bin'));
  await page.goto(url('b.html'));
  await f;
  assert.deepEqual(errors, []);
}));

test('a request of the old page cut off when a navigation that was already under way commits is not reported', () => rig(async ({ page, errors, url, hold, asked, failed }) => {
  // the old page asks for one more file when a second page of the same site sends it a message, which it can do while the first is mid-navigation
  await page.route(url('a.html'), r => r.fulfill(html(`<script>new BroadcastChannel('t').onmessage = () => fetch(${JSON.stringify(url('late.bin'))}).catch(() => {});</script>`)));
  await page.route(url('other.html'), r => r.fulfill(html('<p>other</p>')));
  await hold('b.html'); await hold('late.bin');
  await page.goto(url('a.html'));
  const other = await page.context().newPage();
  await other.goto(url('other.html'));
  const nav = page.goto(url('b.html'));
  const bRoute = await asked('b.html');
  await other.evaluate(() => new BroadcastChannel('t').postMessage('go'));
  await asked('late.bin');
  const f = failed('late.bin');
  await bRoute.fulfill(html('<p>b</p>'));
  await nav; await f;
  assert.deepEqual(errors, []);
}));

test('a request cut off by closing the page is not reported', () => rig(async ({ page, errors, url, hold, asked }) => {
  await page.route(url('a.html'), r => r.fulfill(html('<p>a</p>')));
  await hold('slow.bin');
  await page.goto(url('a.html'));
  await page.evaluate(u => { fetch(u).catch(() => {}); }, url('slow.bin'));
  await asked('slow.bin');
  await page.close();
  assert.deepEqual(errors, []);
}));

test('a navigation that never reaches a document (a download) does not hide a later abort on the page that stays', () => rig(async ({ page, errors, url }) => {
  await page.route(url('a.html'), r => r.fulfill(html('<p>a</p>')));
  await page.route(url('file.bin'), r => r.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'Content-Disposition': 'attachment; filename=f.bin' }, body: 'x' }));
  await page.route(url('p.bin'), r => r.abort('aborted'));
  await page.goto(url('a.html'));
  await page.goto(url('file.bin')).catch(() => {});
  const f = page.waitForEvent('requestfailed', r => r.url() === url('p.bin'));
  await page.evaluate(u => fetch(u).catch(() => {}), url('p.bin'));
  await f;
  assert.deepEqual(errors, ['requestfailed: ' + url('p.bin') + ' net::ERR_ABORTED']);
}));
