// Builds the eight pages from src/pages/layout.html and one partial per page: index.html for the overview and
// <page id>/index.html for each section. build.mjs calls buildPages; run alone it writes into this folder.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chapters, pages } from '../src/data/chapters.mjs';
import { PAGES, SLUG, rootOf } from '../src/app/nav.js';
import { runningTime } from '../src/film/timeline.js';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(APP, 'src/pages');
const SITE = 'https://www.emmanuelneneodjidja.org/praxis/financing/';
const BAR_MARK = '<!--bar-->';

// what goes into an attribute, and what goes into text
const attr = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const txt = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const chapterOf = id => chapters.find(c => c.id === pages.find(p => p.id === id).chapter);
const sections = PAGES.filter(p => p !== 'overview');

// Fills every {{name}} in text from values. A name values does not hold, or holds no value for, stops the build.
export function fillTokens(text, values, where) {
  const out = text.replace(/\{\{([^{}]*)\}\}/g, (all, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`${where}: unknown token {{${name}}}`);
    if (values[name] == null) throw new Error(`${where}: token {{${name}}} is not filled`);
    return values[name];
  });
  const left = text.match(/\{\{[^}]*$/m);
  if (left) throw new Error(`${where}: unclosed token ${left[0]}`);
  return out;
}

// The section bar: the PRAXIS landing page, the overview, then the seven sections. This page's item is current.
function bar(page, root) {
  const cur = id => id === page ? ' aria-current="page"' : '';
  return [
    '<nav class="chapbar" aria-label="Sections">',
    `  <a class="brand" href="${attr(root + '../')}"><span class="dot"></span>PRAXIS.</a>`,
    `  <a class="here" href="${attr(root)}"${cur('overview')}>Financing</a>`,
    '  <ol class="chaps">',
    ...sections.map(id => { const c = chapterOf(id); return `    <li><a href="${attr(root + SLUG[id])}"${cur(id)}><span class="n">${txt(c.no)}</span> ${txt(c.short)}</a></li>`; }),
    '  </ol>',
    '</nav>'
  ].join('\n');
}

// The contents of the overview: one entry per section, in page order. An entry is one link and a thumbnail host
// (data-host data-thumb): it prints in its section's palette (data-ch) and holds one picture box for a strip of the
// section's plate, then its number, title and line. list: the chapters to enter, each on the page it names. A page with no address stops the build.
export function contents(root, list = sections.map(chapterOf)) {
  for (const c of list) if (!Object.hasOwn(SLUG, c.page)) throw new Error(`contents: no address for the page "${c.page}"`);
  return [
    '<ol class="entries">',
    ...list.map(c => [
      `  <li><a class="entry" data-host data-thumb data-ch="${attr(c.id)}" data-plate="${attr(c.plate)}" href="${attr(root + SLUG[c.page])}">`,
      '<span class="pic" data-pic><canvas class="still" aria-hidden="true"></canvas></span>',
      `<span class="words"><span class="n">${txt(c.no)}</span> <span class="t">${txt(c.title)}</span> <span class="s">${txt(c.sub)}</span></span>`,
      '</a></li>'
    ].join('')),
    '</ol>'
  ].join('\n');
}

// The film on the cover of the overview, once one is rendered: film/film.json holds its length. It is a plain video with
// its poster and its captions, which is what a reader without script gets. src/app/film.js takes the browser's controls
// away and gives it the play button, the bar and the captions set out here. With no film rendered the cover holds none.
export function film(root, app = APP) {
  const file = path.join(app, 'film/film.json');
  if (!fs.existsSync(file)) return '';
  const { duration } = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!(duration > 0)) throw new Error('film/film.json holds no duration');
  const time = runningTime(duration), whole = Math.floor(duration), at = f => attr(root + 'film/' + f);
  const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  return [
    '',
    `    <div class="film" id="film" data-seconds="${attr(duration.toFixed(2))}">`,
    `      <video controls playsinline preload="metadata" poster="${at('film.jpg')}" aria-label="${attr(`Film. How armed groups get paid, in ${time}. Narrated, with captions.`)}">`,
    `        <source src="${at('film.mp4')}" type="video/mp4">`,
    `        <track kind="captions" srclang="en" label="English" src="${at('film.en.vtt')}">`,
    '      </video>',
    `      <button type="button" class="film-play" id="filmPlay">${icon('<path d="M8.5 5v14l11-7z" fill="currentColor"/>')}<span class="w"><span class="l">Play the film</span><span class="t">${txt(time)}, with sound</span></span></button>`,
    '      <p class="film-cap" id="filmCap" hidden></p>',
    '      <div class="film-bar" role="group" aria-label="Film controls">',
    `        <button type="button" id="filmToggle" aria-label="Pause">${icon('<path class="i-pause" d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/><path class="i-play" d="M8.5 5v14l11-7z" fill="currentColor"/>')}</button>`,
    `        <input type="range" id="filmSeek" min="0" max="${attr(duration.toFixed(2))}" step="0.1" value="0" aria-label="Position in the film">`,
    `        <span class="num" id="filmTime">0:00 / ${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}</span>`,
    '        <button type="button" class="txt" id="filmCc" aria-pressed="false">Captions</button>',
    `        <button type="button" id="filmFull" aria-label="Full screen">${icon('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" stroke="currentColor" stroke-width="2" fill="none"/>')}</button>`,
    '      </div>',
    '    </div>',
    '  '
  ].join('\n');
}

// The band before the footer of a section page, in that page's inks: the page after this one, or the way back to the
// start from the last.
function next(page, root) {
  if (page === 'overview') return '';
  const to = sections[sections.indexOf(page) + 1], c = to && chapterOf(to);
  return [
    `<nav class="next" aria-label="Next section" data-ch="${attr(chapterOf(page).id)}">`,
    '  <div class="wrap">',
    `    <p class="no">${txt(to ? `NEXT / ${c.no} ${c.short.toUpperCase()}` : 'BACK TO THE START')}</p>`,
    `    <p class="to"><a href="${attr(root + (to ? SLUG[to] : ''))}">${txt(to ? c.title : 'Overview')}</a></p>`,
    `    <p class="all"><a href="${attr(root + '#contents')}">Contents</a></p>`,
    '  </div>',
    '</nav>'
  ].join('\n');
}

const footTracker = root => [`<a href="${attr(root)}">Overview</a>`, ...sections.map(id => `<a href="${attr(root + SLUG[id])}">${txt(chapterOf(id).title)}</a>`)].map(l => '      ' + l).join('\n');

// The instrument overlay, on the two pages with an instrument host. The ticker holds one item at a time: a button
// when the item opens a file on this page, a link when it leads to another page.
const HUD = `<!-- Kept off the page until the live scene places it in an instrument host. -->
<div id="hudStore" hidden>
  <div class="slabs" id="stageLabels" aria-hidden="true"></div>
  <div class="hud" id="hud">
    <nav class="rail" id="rail" aria-label="Groups"></nav>
    <div class="chips" id="chips" role="group" aria-label="Methods"></div>
    <aside class="drawer file" id="stageFile" aria-label="File"></aside>
    <div class="ctl">
      <button type="button" id="zoomIn" aria-label="Zoom in"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1v10M1 6h10" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></button>
      <button type="button" id="zoomOut" aria-label="Zoom out"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 6h10" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></button>
      <button type="button" class="txt" id="zoomReset">Reset</button>
    </div>
    <div class="ticker" id="ticker"></div>
  </div>
</div>`;

function page(p, layout) {
  const root = rootOf(p.id), where = `src/pages/${p.id}.html`;
  const partial = fillTokens(fs.readFileSync(path.join(SRC, p.id + '.html'), 'utf8'), { root, contents: contents(root).replace(/^/gm, '    '), film: p.id === 'overview' ? film(root) : '' }, where);
  const lines = partial.split('\n'), cut = lines.indexOf(BAR_MARK);
  const title = p.id === 'overview' ? 'Terrorism Financing Tracker | PRAXIS' : `${chapterOf(p.id).title} | Terrorism Financing Tracker | PRAXIS`;
  const built = fillTokens(layout, {
    root, page: p.id, ch: p.chapter, title: attr(title), description: attr(p.description),
    canonical: SITE + SLUG[p.id], og_image: `${SITE}og/${p.id}.jpg`,
    before_bar: cut < 0 ? '' : lines.slice(0, cut).join('\n'),
    bar: bar(p.id, root),
    main: (cut < 0 ? lines : lines.slice(cut + 1)).join('\n'),
    next: next(p.id, root),
    foot_tracker: footTracker(root),
    hud: ['sources', 'places'].includes(p.id) ? HUD : ''
  }, 'src/pages/layout.html for ' + p.id);
  // on the overview the root is './', and './../' is written the short way
  return built.replaceAll('"./../', '"../');
}

export function buildPages({ out = APP } = {}) {
  const layout = fs.readFileSync(path.join(SRC, 'layout.html'), 'utf8'), written = [];
  for (const p of pages) {
    const rel = p.id === 'overview' ? 'index.html' : p.id + '/index.html';
    fs.mkdirSync(path.dirname(path.join(out, rel)), { recursive: true });
    fs.writeFileSync(path.join(out, rel), page(p, layout));
    written.push(rel);
  }
  return written;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log('pages ' + buildPages().join(', ')); } catch (e) { console.error(e.message); process.exit(1); }
}
