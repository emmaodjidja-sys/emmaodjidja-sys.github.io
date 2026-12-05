// Opens every source URL, neighbour link, the frame credit link and the gold chart credit link in Chrome and reports what answers.
// One page at a time, 30 s timeout, a desktop user agent. It reports and never judges: the exit code is 0.
// A page on a host that challenges automated browsers is reported as OK when its title is an ordinary one, and as CHALLENGED
// when its title is the host's challenge page: the link was not read, and nothing is known about it.
// Output: a table on screen and tests/out/links.json.
// Usage: node scripts/check-links.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const TIMEOUT = 30000;
// Sites that challenge automated browsers: a page that loads with a normal title counts as OK.
const CHALLENGE_HOSTS = ['washingtoninstitute.org', 'dataverse.harvard.edu', 'doi.org', 'academic.oup.com'];
// A title that is a host's challenge page.
export const CHALLENGE_TITLE = /^\s*(just a moment|attention required)/i;
// A title that is an error page: made of the error words (and a site name after a bar or a hyphen), and nothing else.
// A longer title that holds one of the words, such as a paper on error rates, is no error page.
const ERROR_WORDS = '(?:error|http|404|403|410|500|502|503|page not found|not found|access denied|forbidden|service unavailable|unavailable|bad gateway)';
export const ERROR_TITLE = new RegExp(`^\\s*(?:${ERROR_WORDS}\\b[\\s:.]*)+(?:[|-].*)?$`, 'i');

const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const onList = u => { const h = hostOf(u); return CHALLENGE_HOSTS.some(c => h === c || h.endsWith('.' + c)); };

// What a row's answer comes to: { ok, challenged, note }. A status under 400 is OK. Past that, only a page on the list is
// read by its title.
export function classify({ url, status, title }) {
  const listed = onList(url);
  // a challenge page can be served with a 200, so on a listed host its title is read before the status is
  if (listed && title && CHALLENGE_TITLE.test(title)) return { ok: false, challenged: true, note: 'challenge host, the page is its challenge' };
  if (status !== null && status < 400) return { ok: true, challenged: false, note: '' };
  if (listed && title) {
    if (!ERROR_TITLE.test(title)) return { ok: true, challenged: false, note: 'challenge host, page title is not an error' };
  }
  return { ok: false, challenged: false, note: '' };
}

async function main() {
  const data = JSON.parse(fs.readFileSync(path.join(APP, 'data.json'), 'utf8'));
  const items = [];
  for (const [id, s] of Object.entries(data.sources || {})) if (s.url) items.push({ kind: 'source', label: id, url: s.url });
  for (const n of data.neighbours || []) for (const l of n.links || []) items.push({ kind: 'neighbour', label: n.id, url: l.u });
  if (data.frame && data.frame.u) items.push({ kind: 'frame', label: 'credit', url: data.frame.u });
  if (data.goldCredit && data.goldCredit.url) items.push({ kind: 'gold', label: 'credit', url: data.goldCredit.url });

  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 }, locale: 'en-GB' });
  const rows = [];
  for (const it of items) {
    const row = { ...it, status: null, finalUrl: '', title: '', ok: false, challenged: false, note: '' };
    const page = await ctx.newPage();
    try {
      const res = await page.goto(it.url, { timeout: TIMEOUT, waitUntil: 'domcontentloaded' });
      row.status = res ? res.status() : null;
      row.finalUrl = page.url();
      try { row.title = (await page.title()).trim(); } catch { row.title = ''; }
      Object.assign(row, classify(row));
    } catch (e) {
      row.note = String(e.message || e).split('\n')[0].slice(0, 120);
      try { row.finalUrl = page.url() === 'about:blank' ? '' : page.url(); } catch { /* page closed */ }
    } finally { await page.close(); }
    rows.push(row);
  }
  await ctx.close();
  await browser.close();

  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '~' : s);
  console.log(['result', 'status', 'kind', 'url', 'final url', 'title'].join(' | '));
  for (const r of rows) {
    console.log([r.ok ? 'OK' : r.challenged ? 'CHALLENGED' : 'NOT OK', r.status ?? '-', r.kind + ':' + r.label, clip(r.url, 70), r.finalUrl === r.url ? 'same' : clip(r.finalUrl || '-', 70), clip(r.title || r.note || '-', 60)].join(' | '));
  }
  const good = rows.filter(r => r.ok).length, chal = rows.filter(r => r.challenged).length;
  console.log(`\n${rows.length} links checked, ${good} OK, ${chal} challenged, ${rows.length - good - chal} not OK.`);

  fs.mkdirSync(path.join(APP, 'tests/out'), { recursive: true });
  fs.writeFileSync(path.join(APP, 'tests/out/links.json'), JSON.stringify({ checked: new Date().toISOString(), rows }, null, 2) + '\n');
}

// the file can be imported (for its classifier) without opening any page
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
