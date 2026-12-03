// The FINANCING link in the nav of the seven PRAXIS pages.
// These pages load a CDN stylesheet and fonts. Those requests are allowed and nothing is asserted on them.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serverInfo, shutdown } from './helpers.mjs';

const PAGES = ['/praxis/', '/praxis/ews/', '/praxis/evaluation/', '/praxis/360/', '/praxis/research/', '/praxis/research/methods/', '/praxis/tools/'];
const DESKTOP_NAV = '.nav-links-desktop, .navlinks, .nav-links';
const MOBILE_MENU = '#mobile-menu';
const HAS_MOBILE_MENU = ['/praxis/', '/praxis/ews/', '/praxis/evaluation/', '/praxis/360/', '/praxis/research/methods/'];
const WIDTHS = [768, 1024, 1440];

let srv, browser;
before(async () => {
  srv = await serverInfo();
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => {
  if (browser) await browser.close();
  await shutdown();
});

// Opens one page at one width, runs fn(page), and closes the context.
async function withPage(route, width, fn) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  try {
    const page = await ctx.newPage();
    await page.goto(srv.origin + route, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(DESKTOP_NAV, { state: 'attached' });
    return await fn(page);
  } finally { await ctx.close(); }
}

// The links of the desktop nav: text, resolved href, visibility and offsetTop.
const readDesktop = page => page.evaluate(sel => {
  const nav = document.querySelector(sel);
  const shown = !!nav && getComputedStyle(nav).display !== 'none';
  const links = nav ? [...nav.querySelectorAll('a')].map(a => ({
    text: a.textContent.trim(), href: a.href, top: a.offsetTop, visible: !!(a.offsetWidth || a.offsetHeight)
  })) : [];
  return { shown, links };
}, DESKTOP_NAV);

for (const route of PAGES) {
  test(`${route} has FINANCING once in the desktop nav at 1440`, async () => {
    await withPage(route, 1440, async page => {
      const { shown, links } = await readDesktop(page);
      assert.equal(shown, true, 'desktop nav is displayed');
      const fin = links.filter(l => l.text.toLowerCase() === 'financing');
      assert.equal(fin.length, 1, JSON.stringify(links.map(l => l.text)));
      assert.equal(fin[0].visible, true);
      assert.ok(new URL(fin[0].href).pathname.endsWith('/praxis/financing/'), fin[0].href);
    });
  });

  test(`${route} keeps its nav links on one line at 768, 1024 and 1440`, async () => {
    for (const w of WIDTHS) {
      await withPage(route, w, async page => {
        const { shown, links } = await readDesktop(page);
        if (!shown) return;
        // The GitHub link is a padded button, so its box starts higher than the text links on the same line.
        const tops = new Set(links.filter(l => l.visible && l.text !== 'GitHub').map(l => l.top));
        if (tops.size === 0) return; // the page shows its mobile menu at this width and no desktop links
        assert.equal(tops.size, 1, `${route} at ${w}: offsetTop values ${[...tops].join(', ')}`);
      });
    }
  });

  test(`${route} has FINANCING in the mobile menu where there is one`, async () => {
    await withPage(route, 390, async page => {
      const menu = await page.evaluate(sel => {
        const m = document.querySelector(sel);
        return m ? [...m.querySelectorAll('a')].map(a => ({ text: a.textContent.trim(), href: a.href })) : null;
      }, MOBILE_MENU);
      // the five pages that have a mobile menu keep it under this id; a rename fails here and cannot pass unseen
      if (HAS_MOBILE_MENU.includes(route)) assert.notEqual(menu, null, `${route} has no ${MOBILE_MENU}`);
      if (menu === null) return;
      const fin = menu.filter(l => l.text.toLowerCase() === 'financing');
      assert.equal(fin.length, 1, JSON.stringify(menu.map(l => l.text)));
      assert.ok(new URL(fin[0].href).pathname.endsWith('/praxis/financing/'), fin[0].href);
    });
  });
}
