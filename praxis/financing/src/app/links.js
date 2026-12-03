/* Addresses as this page must write them. */
import { HOME, SHOWS, pageUrl } from './nav.js';
import { formatHash } from './router.js';
export const PAGE = document.body.dataset.page;
export const ROOT = document.documentElement.dataset.root || './';
export const shows = type => SHOWS[PAGE].includes(type);
// a bare hash when this page shows the thing (or page names this page), the other page's address when it does not
export function hrefFor(sel, page) { const p = page || (shows(sel.type) ? PAGE : HOME[sel.type]); return (p === PAGE ? '' : pageUrl(p, ROOT)) + formatHash(sel); }
export const pageHref = page => pageUrl(page, ROOT);
// the address of one of the app's own files, whatever folder the page is in
export const asset = file => new URL(file, new URL(ROOT, location.href)).href;
