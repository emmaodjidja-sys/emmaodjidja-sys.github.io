// Writes data.json and the feed on every build. The feed published on origin/main is the base, read with git show.
// A version that differs from the base stays pending, byte for byte, until `node scripts/build-feed.mjs --release` dates it on push day.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from './build-data.mjs';
import { planFeed, feedFiles, lf } from './feed-version.mjs';
import { notes as NOTES } from '../src/data/notes.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REF = 'origin/main';

export const runGit = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] });
export const utcToday = () => new Date().toISOString().slice(0, 10);

export async function buildDataAndFeed({ app, out = app, today = utcToday(), release = false, data = build(), git = runGit, notes = NOTES }) {
  if (release) {
    try { git(['fetch', 'origin', 'main'], app); } catch { throw new Error('Could not fetch origin. Check the connection and run the release again.'); }
  }
  try { git(['rev-parse', '--verify', REF], app); } catch { throw new Error(`Cannot read ${REF}. Run git fetch origin, then build again.`); }

  const show = rel => git(['show', `${REF}:./${rel}`], app);
  const disk = rel => fs.readFileSync(path.join(app, rel), 'utf8');
  // ls-tree exits 0 with no output when the file is absent at the ref; any other failure is an error and stops the build
  const published = git(['ls-tree', '--name-only', REF, '--', 'feed/manifest.json'], app).trim() !== '';
  // a feed file on disk that does not parse is most often a merge conflict: it is never merged by hand
  const fix = published ? `Take origin/main's copy (git checkout origin/main -- feed), then run node scripts/build.mjs.`
    : 'Run node scripts/feed-bootstrap.mjs to write the feed again, then run node scripts/build.mjs.';
  const diskJSON = rel => { const text = disk(rel); try { return JSON.parse(text); } catch { throw new Error(`${rel} is not valid JSON, perhaps from a merge. ${fix}`); } };

  let base, pending = null, history;
  if (published) {
    base = { tracker: JSON.parse(show('feed/tracker.json')), changes: JSON.parse(show('feed/changes.json')) };
    if (fs.existsSync(path.join(app, 'feed/tracker.json'))) {
      const onDisk = { tracker: diskJSON('feed/tracker.json'), changes: diskJSON('feed/changes.json') };
      if (!base.changes.some(c => c.version === onDisk.tracker.about.version)) pending = onDisk;
    }
    history = v => show(`feed/versions/${v}.json`);
  } else {
    if (!fs.existsSync(path.join(app, 'feed/tracker.json'))) throw new Error('No feed is published yet and none is on disk. Run node scripts/feed-bootstrap.mjs.');
    base = { tracker: diskJSON('feed/tracker.json'), changes: diskJSON('feed/changes.json') };
    history = v => disk(`feed/versions/${v}.json`);
  }

  const plan = planFeed({ data, base, pending, today, release, notes });
  if (!published && plan.status !== 'unchanged') {
    throw new Error(`${REF} has no feed yet, and the evidence differs from the last version in feed/. Fetch origin and run node scripts/feed-bootstrap.mjs again.`);
  }
  if (release && pending && plan.status !== 'unchanged' && plan.version !== pending.tracker.about.version) {
    const old = pending.tracker.about.version;
    if (notes[old] !== undefined && notes[plan.version] === undefined) {
      throw new Error(`notes.mjs has a note under ${old}. Move it to ${plan.version}, then run the release again.`);
    }
  }

  const files = feedFiles({ plan, data, guide: disk('src/feed/guide.md'), schema: disk('src/feed/schema.json') });
  for (const c of plan.changes) {
    const rel = `versions/${c.version}.json`;
    if (!(rel in files)) files[rel] = history(c.version);
  }
  const llms = lf(disk('src/feed/llms.txt'));
  const dataText = JSON.stringify({ ...data, version: plan.version });

  fs.mkdirSync(path.join(out, 'feed/versions'), { recursive: true });
  for (const f of fs.readdirSync(path.join(out, 'feed/versions'))) {
    if (f.endsWith('.json') && !(`versions/${f}` in files)) fs.rmSync(path.join(out, 'feed/versions', f));
  }
  for (const [rel, text] of Object.entries(files)) fs.writeFileSync(path.join(out, 'feed', rel), text);
  fs.writeFileSync(path.join(out, 'llms.txt'), llms);
  fs.writeFileSync(path.join(out, 'data.json'), dataText);
  return { status: plan.status, version: plan.version };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { status, version } = await buildDataAndFeed({ app: APP, release: process.argv.includes('--release') });
    console.log(`feed ${status} ${version}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
