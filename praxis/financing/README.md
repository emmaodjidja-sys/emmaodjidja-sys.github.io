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
film/                      built: the film on the cover (film.mp4), its poster, its captions and film.json, its manifest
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
  film/                    the film on the cover: its narration, its figures, its clock, its scenes and the page that
                           draws one frame for a given second (see The film)
  stage/*.js               the three.js scene (entry.js, stage.js), bundled into stage.js
  shared/plate-layout.js   crop and text placement shared by the page and the scene
  wallets/                 the wallet engine's export and its schemas, when there is one (see Listed wallets)
scripts/                   build, build-data, build-pages, build-plates, build-world, check-links, film, og, serve, shots, preview-plates
tests/unit/                the data, the model, the router, the page list, the page builder, the plates, the copy rules, the share pictures
tests/browser/             pages, static, live, hardening, stage, praxis-nav, film, wallets (helpers.mjs opens a page in Chrome)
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
| `npm run film` | Renders the film on the cover into `film/`. Needs a chosen take and ffmpeg (see The film). |
| `npm run film:voice` | Records takes of the narration with ElevenLabs and makes one of them the film's voice. |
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
| `feed/wallets.json`, `feed/wallet_metrics.json`, `feed/wallet_changes.json` | The listed wallets, with a schema each (`feed/<name>.schema.json`) and the copies `feed/versions/<version>.wallets.json` and `feed/versions/<version>.wallet_metrics.json`. Present only when `src/wallets/` is (see Listed wallets). |
| `llms.txt` | A short entry note for agents, copied from `src/feed/llms.txt`. |

The sources of the guide, the schema and `llms.txt` are in `src/feed/`. Edit those, never the copies.

### Listed wallets

The wallet files come from the private wallet engine. Its export goes into `src/wallets/` as `wallets.json`, `wallet_metrics.json`, `wallet_changes.json` and `schemas/<name>.schema.json` for each of the three. Never edit them by hand. After copying an export, run `node scripts/feed-hold.mjs`: it takes out every TRX figure and every `reactivated` event, which the tracker does not publish, and the build stops when either is still there. The build publishes all six in `feed/`, or none when the folder is absent, and stops on a partial set, on a file its schema refuses, and on a wallet or event id that origin/main published and the new files lack. A change to one of the three data files makes a new version even when the evidence is the same, and its change log entry lists the wallets added and changed and the new events. A schema change alone makes none, as with `schema.json`. Section 10 of the guide describes the files.

The Signals page shows them in its Listed wallets section (`src/app/wallets.js`, with the pure helpers in `src/app/wallet-format.js`): each group's listed addresses, then for each of its OFAC entries the USDT in dollars and the median days from listing to freeze (the figures of two entries are never added together, since an entry's totals leave out only the transfers between its own wallets), then every address with its listing, its freeze and its last check, then the method. Words that come from the wallet files are in elements marked `data-from-file`; the browser tests check the page's own copy against the copy rules and pass those over. The section starts hidden. It reads `feed/manifest.json` first and fetches the manifest's version copies, `feed/versions/<version>.wallets.json` and `feed/versions/<version>.wallet_metrics.json` (the pair that never changes, so both come from one run), only when the manifest lists the files, so a feed without wallet files asks for nothing more. A file that fails to load or parse leaves the section hidden; without `wallet_metrics.json` the register shows with no figures. `tests/browser/wallets.test.mjs` serves the fictitious fixtures in place of the feed's files.

### Versions

A version id is the UTC day, `YYYY-MM-DD`, then `YYYY-MM-DD.2` and `.3` for a second or third version on the same day. The base of every build is the feed published on `origin/main`, read with `git show`, never the working folder. A build with the same evidence as the base is `unchanged` and writes the same files. A build with different evidence is `new`: a pending version. Rebuilding the same evidence keeps the pending version byte for byte (`kept`), whatever the day. `node scripts/build-feed.mjs --release` is the one step that gives the pending version the push day's id (`released`). `data.json` holds the version, and the page footer shows it.

Until the feed is on `origin/main`, the build reads `feed/` on disk and stops if the evidence differs from it.

### Adding and removing a record

Add a record to `src/data/data.mjs` with the next free id, which comes first in `R(...)`, before the groups. When an id is missing or out of place the build names the next free one. A record is never deleted once published. To remove one, set `withdrawn: "<reason>"` on it; it leaves the ledger and stays in the feed under `withdrawn`, and the build stops if a published id has gone.

### Places, groups and methods

The feed matches statements to places from four lists in `scripts/feed-places.mjs` (`COUNTRIES`, `REGIONS`, `HUB_PLACES` and `REVIEWED_HUBS`), and names to groups and methods from two in `scripts/feed-aliases.mjs` (`GROUP_ALIASES` and `METHOD_ALIASES`). For a new hub, group, method or country a unit test fails until its entry is there; for a new region none does:

- A new hub: add its id to `REVIEWED_HUBS` in `scripts/feed-places.mjs`, and to `HUB_PLACES` as well when it is a region or a border place. `tests/unit/feed-places.test.mjs` fails on "a place not yet reviewed may not name a second country", with a message naming `REVIEWED_HUBS`, or naming the hub when its description names a second country.
- A new group or method: add an entry under its id to `GROUP_ALIASES` or `METHOD_ALIASES` in `scripts/feed-aliases.mjs`, an empty list when it has no other name. `tests/unit/feed-aliases.test.mjs` fails on "every group and method has an entry", naming the id.
- A new method also needs its verb in `VERB` in `src/app/strings.js`, a column in the `.mx` grid of `src/styles/40-sections.css` and `src/styles/90-small.css`, and the number of methods in words in `src/data/chapters.mjs` and `src/pages/sources.html`. `tests/unit/data.test.mjs` fails until they agree. The film says and shows the number of methods it was recorded with, so the build stops at the film until the new method is named in `TABLE_SAID` in `src/film/script.js`, or that paragraph is read again (see The film). `npm run og` then draws the share picture of Sources again.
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

   When the feed holds the wallet files, add `wallets.json wallet_metrics.json wallet_changes.json wallets.schema.json wallet_metrics.schema.json wallet_changes.schema.json versions/<version>.wallets.json versions/<version>.wallet_metrics.json` to the list. The manifest must show the released version, and each hash printed must equal that file's `sha256` under `files` in the manifest. The site caches each file for up to ten minutes, so when one differs, wait ten minutes and run the check again.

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

## The film

The cover of the overview holds one narrated film. `film/film.mp4` is the film, `film/film.jpg` its poster (the opening frame), `film/film.en.vtt` its captions and `film/film.json` its manifest: its length, the take it was made with and every figure it shows. All four are built files. The page builder puts the film on the cover once `film/film.json` exists; `src/app/film.js` gives it its play button, its bar and its captions, and `src/styles/32-film.css` lays it out. A film that cannot play leaves the page and the cover shows plate 16 as it did before.

The sources are in `src/film/`:

| File | What it holds |
| --- | --- |
| `script.js` | The narration, one entry per paragraph, with the scene each plays under. Square brackets hold a timing direction, which never reaches the voice as a word. `TOGETHER` lists the words that belong together, which a caption keeps on one line; a figure said in words is kept whole without being listed. |
| `facts.js` | Every figure the film says or shows, read from `data.json` and `gold.json`, and the check that the records still say it. |
| `timeline.js` | The clock. From the time of each spoken word in the chosen take it sets the scene cuts, the captions and the edit of the take that gives every pause its length. A quick reader says the words under a figure in less time, so where a figure would stand for under two seconds the pause after it grows by what is missing (`STANDS`); `npm run film` says which pauses grew. |
| `cues.js` | The moments the picture moves on, each one named after the word it follows. |
| `engine.js`, `pictures.js`, `scenes.js` | The pool of dots, the map, the matrix, the gold line, and the ten scenes. |
| `index.html`, `main.js` | The film page. It draws the frame for one second of the film: `src/film/index.html?t=42.5` shows that frame, `?play` runs it with a scrub bar. |
| `timing.json`, `narration.mp3` | The chosen take: the time of each word, and the recording. |

To make the film, or make it again:

1. Set the key of an ElevenLabs account in the environment variable `ELEVENLABS_API_KEY`. The script reads it there and nowhere else, and never writes it.
2. Choose a voice. `npm run film:voice -- models` lists the models the key can use, `npm run film:voice -- find --search "..."` lists library voices, and `npm run film:voice -- design` makes three voices from the description in the script and saves a sample of each to `tests/out/film/voices/`.
3. `npm run film:voice -- takes --voice <voice id>` prints the voice, the model and the number of characters, and sends nothing. Add `--yes` to record three takes to `tests/out/film/takes/`.
4. Listen to the three, then `npm run film:voice -- choose <n>`. That writes `src/film/narration.mp3` and `src/film/timing.json`.
5. `npm run film`. It needs ffmpeg: the dev dependency `ffmpeg-static`, or the path of an ffmpeg program in the environment variable `FFMPEG`, or `ffmpeg` on the path. It steps the film page frame by frame in Chrome, encodes one file per scene with one setting, joins them with no second encode, lays the take along the film, adds the bed and writes the four files. It stops if a figure stands with its source for under two seconds, or if the film is 15 MB or more.
6. `npm run build`, `npm test`, `npm run test:browser`.

`npm run film -- --silent` renders the picture alone to `tests/out/film/preview.mp4`, timed from an estimate when no take is chosen, and leaves `film/` as it is. It says what the film will weigh with its sound on it and stops if that is 15 MB or more, so a picture too heavy is caught before a take is recorded. The bed under the voice comes in three kinds. The quiet one, used when nothing is said, is a low drone and a soft hit on each large figure. `npm run film -- --bed dramatic` lays the dramatic one: a dark chord that grows toward the turn, a slow double beat, and a breath and a deep blow on each large figure. `npm run film -- --bed urgent` lays the urgent one, a score written to the words and made to sound like the first minute of a documentary: over the same dark chord a low pulse that keeps time, a clock on the beat, drums that go from one stroke a bar to three and then fill the bar, quick strings with four notes to a beat, a heart under the scenes that count the money, strings that shake as the turn comes near, a rise and a roll of the drums into each large figure and a heavy blow on it with low horns, a stroke of drums and horns on each short sentence of the opening, each count of scene 3 and each line of the ledger, and a hall round all of it. It steps back where the money looks ordinary, is cut off for the second of nothing before the turn, comes back in the major, stops for the line about the men with guns and ends on a last blow as the title comes. In the gaps between the sentences it comes up to the level of the voice and past it. Under a word its low notes stay and its middle and top step down, further as the music builds, so the words stay clear. The weight of each of its parts is one number in `URGENT` in `scripts/film.mjs`, where `level` sets the whole of the music and `under` how much of it is kept while a word is said. With `--silent` as well as `--bed`, the picture is written over that bed alone to `tests/out/film/preview-<bed>-bed.mp4`, to judge it by ear. `npm run film -- --no-bed` leaves the bed out. All three beds are made by the script from sines, drawn waves and noise, so the film holds no sound from anywhere else. `npm run film -- --take 2` renders the film as take 2 would make it, with its sound, to `tests/out/film/preview-take-2.mp4`: a way to watch each take as a film before one is chosen. It chooses nothing and leaves `film/` and `src/film/` as they are. Each take keeps its scenes in `tests/out/film/take-<n>/`, so its sound can be made again without drawing its picture again. Where a blow of the bed lands on a loud word, the level is eased down for that moment only, so the narration keeps its minus 16 LUFS through the film.

Every `npm run build` checks the film against the data it has just built, before a page is written. It stops when a record no longer says what the film says, when the film's words break the copy rules, and when the film in `film/` was rendered from figures the data no longer holds. A figure that is only shown (a gold price, a count on screen) is put right by `npm run film` and a build. A figure the voice says (the number of groups, a sum of money) is put right in `script.js` first, then by a new take. The size of the ledger and of the table are the exceptions: the film keeps the counts it was recorded with. `LEDGER_SAID` in `script.js` holds the records and sources, and `TABLE_SAID` the ways to raise money, the links, the links within indirect reach and the groups that tax. The build stops only when the data holds fewer than that. A batch of new records or links therefore needs no new reading and no new picture. To bring the film up to date, change the last line of the script and `LEDGER_SAID` together, the third line and `TABLE_SAID` together, read those paragraphs again and run `npm run film`.

When one paragraph of the script changes, the chosen take need not be recorded whole again. `npm run film:voice -- again --take <n> --paragraph <k>` prints that paragraph and its character count and sends nothing. With `--yes` it reads the one paragraph again in the voice and with the settings of take n, hands the model the paragraphs on both sides so the reading follows on from them, and sets it into take n as a new take with the next free number. The rest of the take stays as it was recorded: the take is cut in the middle of the pause on each side of the paragraph, both pauses keep their length, the new reading is set as loud as the one it takes the place of, and the words after it move by what the new reading adds. The command prints how the new reading compares with the old one in pace, level and pitch. `--n 3` records three readings, each as its own take. A reading is kept as it came in `tests/out/film/takes/take-<m>-reading.mp3`, and `--reading <m>` sets it in again with nothing sent. Watch the new take with `npm run film -- --take <m>`, then `npm run film:voice -- choose <m>` and `npm run film`.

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

The unit tests cover the data, the wallet files in the feed and the pure side of the Listed wallets view (`feed-wallets.test.mjs`, `wallets.test.mjs`), including a gate that every address-shaped string in the built wallet files is a listed address or a counted contract, the model, the router, the page list, the page builder, the store, the CSV, the layout, the plates, the copy rules, the film (its figures, its clock, its captions and the build check), and whether the committed built files match a fresh build. The browser tests start the static server on a free port and drive Chrome through `playwright-core`; they cover each of the eight pages, the pages without WebGL and the ways they lead to one another, the live scene (`live.test.mjs`), the Listed wallets section on Signals (`wallets.test.mjs`, served from the fictitious fixtures), small screens, hostile addresses, import, accessibility and fonts (`hardening.test.mjs`), the stage, and the nav links in the other PRAXIS pages. Cases with WebGL on run on software rendering at about ten frames a second, so they wait on the state of the stage and `hardening.test.mjs` takes several minutes. To run one suite on its own:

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
