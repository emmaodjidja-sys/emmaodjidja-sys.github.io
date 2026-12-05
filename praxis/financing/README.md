# Terrorism Financing Tracker

A static site of eight pages for PRAXIS, published at `/praxis/financing/`: an overview and seven sections, each in its own folder (`sources/`, `places/`, `mechanisms/`, `signals/`, `ledger/`, `limits/`, `elsewhere/`). It shows how armed groups in Africa and Asia raise and move money, where a programme can reach it, and how good the evidence is. The site has no framework and no server. GitHub Pages serves the folder as it is, so the built files are committed beside their sources.

## Layout

```
index.html                 built: the overview
sources/index.html  places/index.html  mechanisms/index.html  signals/index.html
ledger/index.html  limits/index.html  elsewhere/index.html   built: the seven sections
app.css  app.js  stage.js  built from src/
data.json  plates.json     built from src/data and src/plates
plates/NN.bin              built tone grids, one per plate
og/<page id>.jpg           the share picture of each page, written by scripts/og.mjs
world.json  land.json  gold.json   map geometry
fonts/                     Bodoni Moda, Archivo, JetBrains Mono
src/
  data/data.mjs            groups, methods, sources, the gold chart credit, records, cells, hubs, flows, movements, gaps
  data/neighbours.mjs      the five neighbouring resources and the frame credit
  data/chapters.mjs        the chapters, the plate each one uses, and the pages (id, chapter, description)
  pages/layout.html        the head, section bar, footer and shared tail of every page
  pages/<page id>.html     one partial per page: its openers and its body
  plates/NN-*.jpg          the ten source plates
  plates/plates.config.mjs crop anchor, title position and text of each plate
  plates/palettes.json     palettes, written once and then frozen
  styles/*.css             joined in file name order into app.css; 35-hud.css is the overlay of the live scene,
                           65-contents.css the contents on the overview, 90-small.css the narrow screens
  app/*.js                 the pages: state, router, ledger, matrix, map, gold, store and the rest; nav.js names
                           the pages and which addresses each one shows, main.js starts what a page holds, and
                           scene.js and hosts.js run the live scene over the plates and place it in the picture in view
  stage/*.js               the three.js scene (entry.js, stage.js), bundled into stage.js
  shared/plate-layout.js   crop and text placement shared by the page and the scene
scripts/                   build, build-data, build-pages, build-plates, build-world, check-links, og, serve, shots, preview-plates
tests/unit/                the data, the model, the router, the page list, the page builder, the plates, the copy rules, the share pictures
tests/browser/             pages, static, live, hardening, stage, praxis-nav (helpers.mjs opens a page in Chrome)
```

## Setup and commands

Node is the only tool. From this folder:

```
npm install
```

| Command | What it does |
| --- | --- |
| `npm run build` | Builds `data.json`, the feed in `feed/`, `llms.txt`, `app.js`, `stage.js`, `app.css` and the eight pages from `src/`. |
| `npm run build:data` | Validates the evidence. |
| `npm run build:plates` | Turns the ten source plates into `plates/NN.bin`, `plates.json` and `src/styles/05-palettes.css`. |
| `npm run build:world` | Rebuilds `world.json` from world-atlas. |
| `npm run serve` | Serves the repository root on port 8765. The tracker is at `http://localhost:8765/praxis/financing/`. |
| `npm test` | Runs the unit tests. |
| `npm run test:browser` | Runs the browser tests in the installed Chrome. |
| `npm run og` | Writes the eight share pictures to `og/`. |
| `npm run check:links` | Opens every source and neighbour link in Chrome and writes `tests/out/links.json`. |

`node scripts/build.mjs --out <dir>` builds into another folder and leaves the committed files alone. `node scripts/shots.mjs [--w 1440 --h 900]` takes a screen of every opener, body and footer of the eight pages into `tests/out/shots/`, for looking at.

## Pages

Each page is built from `src/pages/layout.html` and its partial in `src/pages/` by `scripts/build-pages.mjs`, which `npm run build` calls. Edit the layout or a partial, never a built page. A partial may use `{{root}}`, which is `./` on the overview and `../` on a section page; every address in a page is relative to it. The overview's partial marks with a line `<!--bar-->` where the section bar goes, after the PRAXIS site nav and the cover.

One `app.js` serves the eight pages and starts only what the page it runs on holds. An address the page cannot show (`#record/R042` on the overview) is sent on to the page that can, the ledger here, in place of the first so Back is not trapped.

## Changing the data

The evidence lives in `src/data/data.mjs`. Edit it, then run:

```
npm run build:data
npm run build
```

`scripts/build-data.mjs` checks every id, the vocabularies, the step and mechanism rules, the dates, that links start with `https://`, and the copy rules in `scripts/copy-rules.mjs`. It stops with a list of what is wrong, so a bad edit never reaches `data.json` or the feed. `npm run build:data` validates; `npm run build` writes `data.json` and the feed. The five neighbouring resources are in `src/data/neighbours.mjs`.

## Feed

The feed is the evidence as open data for people and agents: static files under `feed/`, and `llms.txt` at the root of the site. It is built with the site and published with it. Data licence CC BY 4.0; code stays AGPL-3.0-only.

| File | What it holds |
| --- | --- |
| `feed/manifest.json` | The current version, its counts, the licence and a SHA-256 and size for each file. Read this first. |
| `feed/tracker.json` | The whole tracker at the current version. |
| `feed/versions/<version>.json` | The tracker as each version published it. |
| `feed/changes.json` | The change log, newest first: what each version added, changed, withdrew and why. |
| `feed/records.csv` | The records as a spreadsheet. Its rows end in CRLF, and `.gitattributes` marks it `-text` so git leaves them. |
| `feed/schema.json` | The JSON Schema of `tracker.json`. |
| `feed/guide.md` | The field guide. |
| `llms.txt` | A short entry note for agents, copied from `src/feed/llms.txt`. |

The sources of the guide, the schema and `llms.txt` are in `src/feed/`. Edit those, never the copies.

### Versions

A version id is the UTC day, `YYYY-MM-DD`, then `YYYY-MM-DD.2` and `.3` for a second or third version on the same day. The base of every build is the feed published on `origin/main`, read with `git show`, never the working folder. A build with the same evidence as the base is `unchanged` and writes the same files. A build with different evidence is `new`: a pending version. Rebuilding the same evidence keeps the pending version byte for byte (`kept`), whatever the day. `node scripts/build-feed.mjs --release` is the one step that gives the pending version the push day's id (`released`). `data.json` holds the version, and the page footer shows it.

Until the feed is on `origin/main`, the build reads `feed/` on disk and stops if the evidence differs from it.

### Adding and removing a record

Add a record to `src/data/data.mjs` with the next free id, which comes first in `R(...)`, before the groups. When an id is missing or out of place the build names the next free one. A record is never deleted once published. To remove one, set `withdrawn: "<reason>"` on it; it leaves the ledger and stays in the feed under `withdrawn`, and the build stops if a published id has gone.

### Places, groups and methods

The feed matches statements to places from four lists in `scripts/feed-places.mjs` (`COUNTRIES`, `REGIONS`, `HUB_PLACES` and `REVIEWED_HUBS`), and names to groups and methods from two in `scripts/feed-aliases.mjs` (`GROUP_ALIASES` and `METHOD_ALIASES`). For a new hub, group, method or country a unit test fails until its entry is there; for a new region none does:

- A new hub: add its id to `REVIEWED_HUBS` in `scripts/feed-places.mjs`, and to `HUB_PLACES` as well when it is a region or a border place. `tests/unit/feed-places.test.mjs` fails on "a place not yet reviewed may not name a second country", with a message naming `REVIEWED_HUBS`, or naming the hub when its description names a second country.
- A new group or method: add an entry under its id to `GROUP_ALIASES` or `METHOD_ALIASES` in `scripts/feed-aliases.mjs`, an empty list when it has no other name. `tests/unit/feed-aliases.test.mjs` fails on "every group and method has an entry", naming the id.
- A country a statement names for the first time: add it to `COUNTRIES` in `scripts/feed-places.mjs` with the words that name it. `tests/unit/feed-places.test.mjs` fails on "every country a statement names is on the list", naming the country. The test knows the countries in `tests/fixtures/countries.json`, so add one missing from that file there too.
- A region has no test. Add it to `REGIONS` in `scripts/feed-places.mjs` when a statement names one the list lacks.

### Notes

A note for a version is a line in `src/data/notes.mjs`, keyed by the version id, and shows in `changes.json`. The release stops if a note is under the pending id and none is under the new id; move it to the new one and run the release again.

### Pushing

Run every command from `praxis/financing`.

1. `git fetch origin`, then `git rebase origin/main`, so the release builds on what is live.
2. If the rebase stops on a conflict in a built file (anything in `feed/`, `data.json`, `llms.txt`, `app.js`, `app.css`, `stage.js` or a built page), never merge it by hand. Take origin/main's copy of each one (`git checkout origin/main -- feed data.json llms.txt`, adding any other built file in conflict), `git add` them and `git rebase --continue`. Resolve a conflict in `src/` as usual. When the rebase is done, `npm run build` writes every built file again from the sources; commit what it changed. A build that finds a feed file it cannot parse stops and says the same.
3. The owner approves the batch.
4. `npm run build`, `npm test` and the browser suites (`npm run test:browser`).
5. `node scripts/build-feed.mjs --release` as the last build step. It prints `feed released <version>`, or `feed unchanged <version>` when nothing is pending. `feed kept <version>` means the pending version already has today's id, so go on. `feed new <version>` means the evidence changed since the last build or the base moved, so check that the change log entry is what the owner approved before committing.
6. `npm test`, commit with the message "Release version <version>", and push.
7. Check every file live against the manifest, in Git Bash, with `<version>` the released one:

   ```
   feed=https://www.emmanuelneneodjidja.org/praxis/financing/feed
   curl -s $feed/manifest.json
   for f in tracker.json changes.json records.csv schema.json guide.md versions/<version>.json; do echo "$(curl -s $feed/$f | sha256sum | cut -c1-64)  $f"; done
   ```

   The manifest must show the released version, and each hash printed must equal that file's `sha256` under `files` in the manifest. The site caches each file for up to ten minutes, so when one differs, wait ten minutes and run the check again.

## Recasting a plate

Each chapter shows one plate. `src/data/chapters.mjs` names the plate for a chapter in its `plate` field. Change that value to another plate id and rebuild.

`src/plates/plates.config.mjs` holds one entry per plate:

- `src` is the source image in `src/plates/`.
- `pos` is the crop anchor, `[x, y]` from 0 to 1, for the part of the plate that stays in view when the picture box is narrower or lower than the plate.
- `strip` is optional. It is the anchor for the wide, low strip of a contents entry, when `pos` would crop the subject out of it. Without it the strip uses `pos`.
- `gain` is the brightness of the plate's dots, where 1 is full. A light plate takes a lower value (0.8 to 0.9) so its dots do not wash out. The live scene and the printed stills both apply it, so the two agree.
- `fixed`, when true, gives the plate the teal palette and keeps it there when palettes are derived again.
- `text` places the chapter title. `side` is `left` or `right`. `v` is `top`, `middle` or `bottom` to lay the words on the plate, with `keep` the share of the plate's width its subject fills; or `foot` to stand them below the picture, with `base` the share of the plate's height from its lower edge that may run on under the words. `small` says where the words go on a narrow screen: `above` or `below` the picture.
- `alt` is the description read out for the plate.

After changing the config or a source image, run:

```
npm run build:plates
npm run build
```

Palettes are read from `src/plates/palettes.json`. `node scripts/build-plates.mjs --refresh-palettes` derives them again from the plates; do that only when a plate image changes. `node scripts/preview-plates.mjs` renders every plate to `tests/out/plates/` for looking at.

## Share pictures

`node scripts/og.mjs` (or `npm run og`) opens each of the eight pages in Chrome, in static mode, in a window of 1200 by 630. It waits until the first still is printed and the fonts have loaded, and saves the window as `og/<page id>.jpg`. The JPEG quality starts at 86 and goes down in steps of 4 until the file is under 250 KB. A page's picture is written only when that page reported no error and fits the limit; otherwise the earlier picture stays, the errors are listed and the script exits with 1 after the last page. Each built page names its own picture in `og:image`. Run it again after a change to a page's top, a plate or the fonts, and commit the new pictures.

## Adding a page

1. Add the id to `PAGES` and `SLUG` in `src/app/nav.js`, and, if the page shows an address kind, to `SHOWS`. If a chapter id leads to it, add that to `CHAPTER_PAGE`.
2. Add a chapter to `src/data/chapters.mjs` (its plate, ground and title) and the page to `pages` there, with its description.
3. Write the partial `src/pages/<page id>.html`: one `h1`, the opener, the body. Use `{{root}}` in every address.
4. List the parts the page starts in `PAGE_PARTS` in `src/app/main.js`.
5. Run `npm run build`, then `npm run og` for its share picture, and update the tests that list the pages: `tests/unit/nav.test.mjs`, `tests/unit/pages.test.mjs`, `tests/unit/og.test.mjs` and the browser suites. The page list is read from `nav.js`, so the hardening cases, the share picture check and the shots cover a new page once it is named there.
6. Add the page to `sitemap.xml` at the root of the site.

## Tests

```
npm test
npm run test:browser
```

The unit tests cover the data, the model, the router, the page list, the page builder, the store, the CSV, the layout, the plates, the copy rules, and whether the committed built files match a fresh build. The browser tests start the static server on a free port and drive Chrome through `playwright-core`; they cover each of the eight pages, the pages without WebGL and the ways they lead to one another, the live scene (`live.test.mjs`), small screens, hostile addresses, import, accessibility and fonts (`hardening.test.mjs`), the stage, and the nav links in the other PRAXIS pages. Cases with WebGL on run on software rendering at about ten frames a second, so they wait on the state of the stage and `hardening.test.mjs` takes several minutes. To run one suite on its own:

```
node --test --test-concurrency=1 tests/browser/praxis-nav.test.mjs
```

Scratch output of scripts and tests goes to `tests/out/`, which git ignores.

## Measured frame times

Measured with the pixel budget below on an AMD Radeon 680M, renderer `ANGLE (AMD, AMD Radeon(TM) 680M (0x00001681) Direct3D11 vs_5_0 ps_5_0, D3D11)`, in Chrome with a window, at 1440 by 900, with `?perf`. Each figure is the stage's frame time in milliseconds (`debug().ms`, an average that eases over about twenty frames); the display runs at 60 Hz, so 16.7 is the floor. Each state was read after at least 180 further frames. Device pixel ratio 1 and 2, two runs each:

| State | ratio 1, run 1 | ratio 1, run 2 | ratio 2, run 1 | ratio 2, run 2 |
| --- | --- | --- | --- | --- |
| Overview cover at rest | 16.7 | 16.7 | 17.7 | 16.8 |
| Pixel ratio drawn, bloom | 1.00, on | 1.00, on | 1.67, on | 1.67, on |
| Cover to This edition, mean of samples (n) | 18.0 (33) | 17.5 (28) | 18.6 (29) | 17.1 (31) |
| Cover to This edition, worst sample | 24.3 | 20.4 | 24.2 | 18.7 |
| This edition at rest | 16.7 | 16.7 | 16.7 | 16.7 |
| Sources, columns idle | 16.7 | 16.7 | 16.7 | 16.7 |
| Places, globe idle | 16.7 | 16.9 | 16.7 | 16.7 |
| Places, globe dragged, mean and worst (n) | 16.7, 16.9 (28) | 16.7, 16.8 (28) | 16.7, 16.7 (29) | 16.8, 17.8 (28) |

Settings in force (`src/stage/stage.js`):

- Pixel budget: 3.4 million pixels a picture box. The pixel ratio drawn is the smallest of the device pixel ratio, the cap and the square root of 3.4 million over the box's area, and never under 1. At ratio 2 the cover (1425 by 856) draws at 1.67; the shorter boxes of This edition, Sources and Places draw at 1.93 to 1.97.
- Pixel ratio cap: 2.
- Bloom: on (`UnrealBloomPass`, strength 0.4, radius 0.5, threshold 1.0).
- Slow guard: every 90 frames it averages the frame time, and over 45 ms it caps the pixel ratio 0.5 below the one drawn (while that is above 1), then turns bloom off, then makes the page static. It is on everywhere but localhost, and on localhost with `?perf`.

The slow guard did not fire in any of the four runs: no step was taken, bloom stayed on, and every page ended live. No page error, console error or context loss was seen.

## Licence

The code is AGPL-3.0, as in `package.json`. The plates were supplied by the owner and cleared for public use. Map shapes come from Natural Earth through the `world-atlas` package. The fonts (Bodoni Moda, Archivo and JetBrains Mono) are under the SIL Open Font License, whose text and the fonts' copyright lines are in `fonts/OFL.txt`.
