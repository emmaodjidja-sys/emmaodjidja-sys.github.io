// Writes the feed's history once, by replaying the states that were published on the live site, oldest first.
// Each state is the data.json its commit held. Run once: `node scripts/feed-bootstrap.mjs`.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { planFeed, feedFiles, lf } from './feed-version.mjs';
import { notes } from '../src/data/notes.mjs';

// built is the GitHub Pages build time, kept as a record of fact. It is never written into a feed file.
export const PUBLISHED = [
  { commit: '10f9102', version: '2026-12-03', built: '2026-12-03T12:10:15Z' },
  { commit: '8c7ba34', version: '2026-12-03.2', built: '2026-12-03T17:57:21Z' },
  { commit: '57f86ab', version: '2026-12-03.3', built: '2026-12-03T20:43:03Z' },
  { commit: '35068df', version: '2026-12-04', built: '2026-12-04T04:15:12Z' },
  { commit: '55f9299', version: '2026-12-04.2', built: '2026-12-04T04:42:42Z' }
];

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (app, ...args) => execFileSync('git', args, { cwd: app, encoding: 'utf8', maxBuffer: 1 << 28 });
const show = (app, rev, file) => git(app, 'show', `${rev}:./${file}`);
const exists = (app, rev, file) => { try { execFileSync('git', ['cat-file', '-e', `${rev}:./${file}`], { cwd: app, stdio: 'ignore' }); return true; } catch { return false; } };

export function bootstrap({ app = APP, ref = 'origin/main' } = {}) {
  if (exists(app, ref, 'feed/manifest.json')) throw new Error(`The feed is already published on ${ref}. The bootstrap runs once.`);
  const last = PUBLISHED.at(-1);
  if (JSON.stringify(JSON.parse(show(app, last.commit, 'data.json'))) !== JSON.stringify(JSON.parse(show(app, ref, 'data.json')))) {
    throw new Error(`${ref} holds a data.json that no row of PUBLISHED matches. Add the missing push from the GitHub Pages build log (gh api repos/emmaodjidja-sys/emmaodjidja-sys.github.io/pages/builds) and run again.`);
  }
  let base = null, files = null;
  const versions = {};
  for (const row of PUBLISHED) {
    const data = JSON.parse(show(app, row.commit, 'data.json'));
    const plan = planFeed({ data, base, version: row.version, notes });
    versions[`versions/${row.version}.json`] = JSON.stringify(plan.tracker);
    base = { tracker: plan.tracker, changes: plan.changes };
    files = feedFiles({ plan, data, guide: fs.readFileSync(path.join(app, 'src/feed/guide.md'), 'utf8'), schema: fs.readFileSync(path.join(app, 'src/feed/schema.json'), 'utf8') });
  }
  const out = { ...files, ...versions };
  const written = [];
  for (const [rel, text] of Object.entries(out)) {
    const p = path.join(app, 'feed', rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text);
    written.push('feed/' + rel);
  }
  fs.writeFileSync(path.join(app, 'llms.txt'), lf(fs.readFileSync(path.join(app, 'src/feed/llms.txt'), 'utf8')));
  written.push('llms.txt');
  return written.sort();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const written = bootstrap();
    console.log(written.join('\n') + `\n${written.length} files`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
