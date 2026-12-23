// Browser test harness: one static server and one Chrome per flavour for the whole test process.
import { chromium } from 'playwright-core';
import { startServer } from '../../scripts/serve.mjs';

const GL_ARGS = ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];
const NO_WEBGL = "(() => { const g0 = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g0.call(this, t, ...a); }; })();";
const CSP_WATCH = "document.addEventListener('securitypolicyviolation', e => { try { window.__cspReport(e.violatedDirective + ' ' + e.blockedURI); } catch (err) { /* page closing */ } });";

let server = null;
const browsers = {};

export async function serverInfo() {
  if (!server) server = await startServer({ port: 0 });
  return server;
}
async function browserFor(gl) {
  const k = gl ? 'gl' : 'plain';
  if (!browsers[k]) browsers[k] = await chromium.launch({ channel: 'chrome', args: gl ? GL_ARGS : [] });
  return browsers[k];
}

// Opens one of the eight pages (a page id, as in src/app/nav.js) with an address, and waits until it has rendered its parts.
// An address that belongs to another page sends the browser there first; the wait follows it.
// slash: false opens the page's folder without its closing slash. before(page), when given, runs ahead of the first load,
// so a test can set its routes there (a file served in place of one of the feed, say).
export async function open({ page: id = 'overview', hash = '', slash = true, width = 1440, height = 900, gl = false, reducedMotion = false, mobile = false, before = null } = {}) {
  const srv = await serverInfo(), browser = await browserFor(gl);
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width, height },
    isMobile: mobile, hasTouch: mobile, reducedMotion: reducedMotion ? 'reduce' : 'no-preference', acceptDownloads: true
  });
  const page = await ctx.newPage();
  const errors = [], requests = [], csp = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  watchRequests(page, errors);
  page.on('response', r => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });
  page.on('request', r => requests.push(r.url()));
  await page.exposeFunction('__cspReport', v => csp.push(v));
  await page.addInitScript(CSP_WATCH);
  if (!gl) await page.addInitScript(NO_WEBGL);
  if (before) await before(page);
  await page.goto(srv.url + (id === 'overview' ? '' : id + (slash ? '/' : '')) + hash);
  await ready(page);
  return { page, errors, requests, csp, origin: srv.origin, url: srv.url, close: () => ctx.close() };
}

// Reports the requests of a page that failed into errors. A request the browser cuts short (net::ERR_ABORTED) because the
// page is going on to another document, or is closing, is no failure. A request aborted on a page that stays is reported,
// including one made before DOMContentLoaded.
// navs counts the navigation requests of the main frame; committed is the number of the one whose document is showing.
// A navigation is under way while navs is above committed. A request belongs to the document that shows when it is made, which
// is the one before the newest navigation request while that navigation is under way (the browser aborts the request when the
// new document commits). It is cut short by navigation when a newer document has been asked for since.
export function watchRequests(page, errors) {
  let navs = 0, committed = 0, closed = false;
  const docOf = new Map(), navNo = new Map();
  const isNav = r => r.isNavigationRequest() && r.frame() === page.mainFrame();
  page.on('request', r => {
    if (isNav(r)) { navNo.set(r, ++navs); return; }
    docOf.set(r, navs > committed ? navs - 1 : navs);
  });
  // a navigation that commits, finishes (a download) or fails is no longer under way
  const over = r => { if (isNav(r) && navNo.get(r) === navs) committed = navs; };
  page.on('framenavigated', f => { if (f === page.mainFrame()) committed = navs; });
  page.on('requestfinished', over);
  page.on('close', () => { closed = true; });
  page.on('requestfailed', r => {
    const why = (r.failure() || {}).errorText;
    // a navigation that ends in ERR_ABORTED (a download, or one replaced by another) is no failed request either
    if (isNav(r)) { over(r); if (why === 'net::ERR_ABORTED') return; }
    else if (why === 'net::ERR_ABORTED' && (closed || docOf.get(r) < navs || navs > committed)) return;
    // A film is fetched in parts. The browser ends a part itself once it holds what it asked for: the head of the
    // file for a video that only preloads its metadata, and the part it left when the film is moved. A film that does
    // not arrive answers with a status, which the page's response watch reports.
    else if (why === 'net::ERR_ABORTED' && r.resourceType() === 'media') return;
    errors.push('requestfailed: ' + r.url() + ' ' + why);
  });
}

// Waits until the page in the tab has rendered (html[data-ready]), across a forward to another page, and turns smooth
// scrolling off so a test reads where a scroll ends.
export async function ready(page) {
  for (let n = 0; ; n++) {
    try { await page.waitForFunction(() => document.documentElement.dataset.ready === '1'); break; }
    catch (e) { if (n > 4 || !/context was destroyed|navigation/i.test(e.message)) throw e; }
  }
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
}

export async function text(page, selector) {
  return page.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : null; }, selector);
}

// The page's own words: the text of the body as it shows, with every node that holds words of a feed file left out.
// The Signals page marks such nodes data-from-file (OFAC's names and wording, from the wallet files); the copy rules
// govern the tracker's copy, never what an authority wrote. The nodes are hidden only for the reading.
export async function ownText(page) {
  return page.evaluate(() => {
    const s = document.createElement('style');
    s.textContent = '[data-from-file]{display:none!important}';
    document.head.append(s);
    try { return document.body.innerText; } finally { s.remove(); }
  });
}

// A page in a context open() cannot make: one that ignores the page's Content-Security-Policy (so a test can inject a script
// file), or one with JavaScript switched off. The page is static, as open() makes it: WebGL is blocked, so an audit never reads a live scene. It does not wait for the page to render, since a page without script never does.
// before(page) runs ahead of the load, as in open().
export async function openApart({ page: id = 'overview', hash = '', width = 1440, height = 900, bypassCSP = false, javaScriptEnabled = true, before = null } = {}) {
  const srv = await serverInfo(), browser = await browserFor(false);
  const ctx = await browser.newContext({ viewport: { width, height }, bypassCSP, javaScriptEnabled });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.addInitScript(NO_WEBGL);
  if (before) await before(page);
  await page.goto(srv.url + (id === 'overview' ? '' : id + '/') + hash);
  return { page, ctx, errors, origin: srv.origin, url: srv.url, close: () => ctx.close() };
}

// The ledger and its register open with a first run of rows. These bring in the rest, as a reader's press does.
export async function allRows(page) { const b = await page.$('#ledgerAfter [data-more="all"]'); if (b) await b.evaluate(e => e.click()); }
export async function allSources(page) { const b = await page.$('#srcAfter [data-more="sources"]'); if (b) await b.evaluate(e => e.click()); }

// closes Chrome and the server so the test process can exit
export async function shutdown() {
  for (const k of Object.keys(browsers)) { await browsers[k].close(); delete browsers[k]; }
  if (server) { await server.close(); server = null; }
}
