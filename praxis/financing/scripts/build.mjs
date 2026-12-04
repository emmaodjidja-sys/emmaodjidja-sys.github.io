// Builds data.json, the feed, llms.txt, app.js, stage.js, app.css and the eight pages.
// A part is skipped, with a note, when its input does not exist yet.
// --out <dir> writes everything to another folder, which the build freshness test uses.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build as bundle, transform } from 'esbuild';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const oi = args.indexOf('--out');
const OUT = oi >= 0 ? path.resolve(args[oi + 1]) : APP;
fs.mkdirSync(OUT, { recursive: true });

const has = rel => fs.existsSync(path.join(APP, rel));
const size = f => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + ' KB';

if (has('scripts/build-feed.mjs')) {
  const { buildDataAndFeed } = await import(pathToFileURL(path.join(APP, 'scripts/build-feed.mjs')).href);
  const { status, version } = await buildDataAndFeed({ app: APP, out: OUT });
  console.log('data.json ' + size('data.json'));
  console.log('feed ' + status + ' ' + version);
} else console.log('skip data.json and feed: no scripts/build-feed.mjs');

const common = { bundle: true, format: 'iife', minify: true, target: 'es2020', legalComments: 'eof', logLevel: 'warning' };
for (const [entry, outfile] of [['src/app/main.js', 'app.js'], ['src/stage/entry.js', 'stage.js']]) {
  if (!has(entry)) { console.log('skip ' + outfile + ': no ' + entry); continue; }
  await bundle({ ...common, entryPoints: [path.join(APP, entry)], outfile: path.join(OUT, outfile) });
  console.log(outfile + ' ' + size(outfile));
}

const cssDir = path.join(APP, 'src/styles');
const cssFiles = fs.existsSync(cssDir) ? fs.readdirSync(cssDir).filter(f => f.endsWith('.css')).sort() : [];
if (cssFiles.length) {
  const src = cssFiles.map(f => fs.readFileSync(path.join(cssDir, f), 'utf8')).join('\n');
  const { code } = await transform(src, { loader: 'css', minify: true });
  fs.writeFileSync(path.join(OUT, 'app.css'), code);
  console.log('app.css ' + size('app.css') + ' from ' + cssFiles.length + ' files');
} else console.log('skip app.css: no src/styles/*.css');

const { buildPages } = await import(pathToFileURL(path.join(APP, 'scripts/build-pages.mjs')).href);
console.log('pages ' + buildPages({ out: OUT }).length);
