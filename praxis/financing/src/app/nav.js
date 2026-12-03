/* Pages, the home page of each kind of address, and which kinds a page can show itself. Pure. */
export const PAGES = ['overview', 'sources', 'places', 'mechanisms', 'signals', 'ledger', 'limits', 'elsewhere'];
export const SLUG = { overview: '', sources: 'sources/', places: 'places/', mechanisms: 'mechanisms/', signals: 'signals/', ledger: 'ledger/', limits: 'limits/', elsewhere: 'elsewhere/' };
// kinds are the types parseHash returns; 'hub' is a place
export const HOME = { cell: 'sources', group: 'sources', method: 'sources', hub: 'places', record: 'ledger', source: 'ledger', filter: 'ledger', square: 'mechanisms' };
export const SHOWS = {
  overview: [], sources: ['cell', 'group', 'method'], places: ['hub', 'cell', 'group', 'method'], mechanisms: ['square'],
  signals: [], ledger: ['record', 'source', 'filter'], limits: [], elsewhere: []
};
export const CHAPTER_PAGE = { top: 'overview', edition: 'overview', sources: 'sources', places: 'places', mechanisms: 'mechanisms', signals: 'signals', ledger: 'ledger', limits: 'limits', neighbours: 'elsewhere' };
// root is './' on the overview and '../' on a section page
export const rootOf = page => page === 'overview' ? './' : '../';
export const pageUrl = (page, root) => root + SLUG[page];
// where a parsed address belongs when it is opened on page: here, or on the home page of its kind.
// A chapter belongs on the page it stands on.
export function routeFor(page, parsed) {
  const t = parsed && parsed.type;
  if (t === 'chapter') { const p = Object.hasOwn(CHAPTER_PAGE, parsed.id) ? CHAPTER_PAGE[parsed.id] : page; return p === page ? { stay: true } : { go: p }; }
  if (!t || t === 'none' || !Object.hasOwn(HOME, t)) return { stay: true };
  return SHOWS[page].includes(t) ? { stay: true } : { go: HOME[t] };
}
