// The built files must match what the sources build to. The build runs into a temp folder and each file is compared byte for byte.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAGES = ['index.html', ...['sources', 'places', 'mechanisms', 'signals', 'ledger', 'limits', 'elsewhere'].map(p => p + '/index.html')];
const FEED = fs.readdirSync(path.join(APP, 'feed'), { recursive: true }).map(f => f.split(path.sep).join('/')).filter(f => fs.statSync(path.join(APP, 'feed', f)).isFile()).map(f => 'feed/' + f);
const BUILT = ['data.json', 'llms.txt', ...FEED, 'app.js', 'app.css', 'stage.js', ...PAGES];

let tmp;
before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'financing-build-'));
  execFileSync(process.execPath, [path.join(APP, 'scripts/build.mjs'), '--out', tmp], { cwd: APP, stdio: 'pipe' });
});
after(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

for (const file of BUILT) {
  test(`${file} is the build of the current sources`, () => {
    const fresh = path.join(tmp, file), committed = path.join(APP, file);
    assert.ok(fs.existsSync(fresh), `${file} was not built`);
    assert.ok(fs.existsSync(committed), `${file} is missing from the folder`);
    assert.ok(fs.readFileSync(fresh).equals(fs.readFileSync(committed)), `${file} differs from a fresh build; run node scripts/build.mjs`);
  });
}

test('the feed folder holds exactly the files the build writes', () => {
  const built = fs.readdirSync(path.join(tmp, 'feed'), { recursive: true }).map(f => f.split(path.sep).join('/')).filter(f => fs.statSync(path.join(tmp, 'feed', f)).isFile()).map(f => 'feed/' + f).sort();
  assert.deepEqual(built, [...FEED].sort());
});
