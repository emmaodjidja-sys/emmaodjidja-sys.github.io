// Writes data.json and the feed on every build. The feed published on origin/main is the base, read with git show.
// A version that differs from the base stays pending, byte for byte, until `node scripts/build-feed.mjs --release` dates it on push day.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from './build-data.mjs';
import { planFeed, feedFiles, lf, WALLET_DATA, WALLET_FILES } from './feed-version.mjs';
import { assertHeld, heldEventIds, holdEvents, holdLog, holdMetrics } from './feed-hold.mjs';
import { notes as NOTES } from '../src/data/notes.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REF = 'origin/main';

export const runGit = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] });
export const utcToday = () => new Date().toISOString().slice(0, 10);

// Where each wallet file of the feed is kept in the sources, and the schema each data file is checked against.
const WALLET_SOURCE = f => f.endsWith('.schema.json') ? `src/wallets/schemas/${f}` : `src/wallets/${f}`;
const SCHEMA_OF = f => f.replace(/\.json$/, '.schema.json');
// A copy of the register or the measures as a version published it.
const WALLET_COPY = /^versions\/[^/]+\.(wallets|wallet_metrics)\.json$/;

// The six wallet files from src/wallets, after LF, or null when there are none. They come all six or not at all,
// and each data file must pass its schema, so a file the engine did not write whole never reaches the feed.
export async function readWallets(app) {
  const at = f => path.join(app, WALLET_SOURCE(f));
  const missing = WALLET_FILES.filter(f => !fs.existsSync(at(f)));
  if (missing.length === WALLET_FILES.length) return null;
  if (missing.length) {
    throw new Error(`src/wallets lacks ${missing.map(f => WALLET_SOURCE(f).slice('src/wallets/'.length)).join(', ')}. The wallet files join the feed all six together: copy the whole export of the engine with its schemas, or remove src/wallets.`);
  }
  const texts = Object.fromEntries(WALLET_FILES.map(f => [f, lf(fs.readFileSync(at(f), 'utf8'))]));
  const parsed = f => { try { return JSON.parse(texts[f]); } catch { throw new Error(`${WALLET_SOURCE(f)} is not valid JSON. Copy it again from the engine's export.`); } };
  const { default: Ajv2020 } = await import('ajv/dist/2020.js');
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  for (const f of WALLET_DATA) {
    const schema = parsed(SCHEMA_OF(f)), doc = parsed(f);
    if (!ajv.validate(schema, doc)) throw new Error(`${WALLET_SOURCE(f)} does not match its schema: ${ajv.errorsText(ajv.errors.slice(0, 5))}`);
  }
  return texts;
}

export async function buildDataAndFeed({ app, out = app, today = utcToday(), release = false, data = build(), git = runGit, notes = NOTES, hold = true }) {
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

  // the wallet data files a manifest hashed, read from the same place as the manifest, or null when it hashed none
  const walletsOf = (manifest, read) => manifest.files?.['wallets.json'] ? Object.fromEntries(WALLET_DATA.map(f => [f, read(`feed/${f}`)])) : null;
  const wallets = await readWallets(app);
  if (hold && wallets) assertHeld(wallets);

  let base, pending = null, history, copies;
  if (published) {
    const manifest = JSON.parse(show('feed/manifest.json'));
    base = { tracker: JSON.parse(show('feed/tracker.json')), changes: JSON.parse(show('feed/changes.json')), manifest, wallets: walletsOf(manifest, show) };
    if (fs.existsSync(path.join(app, 'feed/tracker.json'))) {
      const onDisk = { tracker: diskJSON('feed/tracker.json'), changes: diskJSON('feed/changes.json') };
      if (!base.changes.some(c => c.version === onDisk.tracker.about.version)) {
        pending = { ...onDisk, manifest: fs.existsSync(path.join(app, 'feed/manifest.json')) ? diskJSON('feed/manifest.json') : null };
      }
    }
    history = v => show(`feed/versions/${v}.json`);
    // ls-tree lists nothing when the folder is absent at the ref; any other failure is an error and stops the build
    copies = () => git(['ls-tree', '--name-only', REF, '--', 'feed/versions/'], app).split('\n').map(f => f.trim().replace(/^feed\//, ''));
  } else {
    if (!fs.existsSync(path.join(app, 'feed/tracker.json'))) throw new Error('No feed is published yet and none is on disk. Run node scripts/feed-bootstrap.mjs.');
    const manifest = fs.existsSync(path.join(app, 'feed/manifest.json')) ? diskJSON('feed/manifest.json') : {};
    base = { tracker: diskJSON('feed/tracker.json'), changes: diskJSON('feed/changes.json'), manifest, wallets: walletsOf(manifest, disk) };
    history = v => disk(`feed/versions/${v}.json`);
    copies = () => fs.existsSync(path.join(app, 'feed/versions')) ? fs.readdirSync(path.join(app, 'feed/versions')).map(f => `versions/${f}`) : [];
  }

  // what the tracker leaves out of the wallet files leaves the log of the base too, so its events are not asked for again
  if (hold && base.wallets) {
    const events = base.wallets['wallet_changes.json'];
    base = { ...base, changes: holdLog(base.changes, heldEventIds(events)), wallets: { ...base.wallets, 'wallet_changes.json': holdEvents(events) } };
  }

  const plan = planFeed({ data, base, pending, today, release, notes, wallets });
  if (!published && plan.status !== 'unchanged') {
    throw new Error(`${REF} has no feed yet, and the evidence differs from the last version in feed/. Fetch origin and run node scripts/feed-bootstrap.mjs again.`);
  }
  if (release && pending && plan.status !== 'unchanged' && plan.version !== pending.tracker.about.version) {
    const old = pending.tracker.about.version;
    if (notes[old] !== undefined && notes[plan.version] === undefined) {
      throw new Error(`notes.mjs has a note under ${old}. Move it to ${plan.version}, then run the release again.`);
    }
  }

  const files = feedFiles({ plan, data, guide: disk('src/feed/guide.md'), schema: disk('src/feed/schema.json'), wallets });
  for (const c of plan.changes) {
    const rel = `versions/${c.version}.json`;
    if (!(rel in files)) files[rel] = history(c.version);
  }
  // every older copy of the wallet files stays as the base published it, as the tracker's own version files do, save for
  // the figures the tracker leaves out (scripts/feed-hold.mjs)
  for (const rel of copies().filter(f => WALLET_COPY.test(f))) {
    if (rel in files) continue;
    const copy = published ? show(`feed/${rel}`) : disk(`feed/${rel}`);
    files[rel] = hold && rel.endsWith('.wallet_metrics.json') ? holdMetrics(copy) : copy;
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
