# Terrorism Financing Tracker: field guide to the data feed

This guide is for developers and for agents that read the feed. It is plain Markdown, served as it is written.

Address of the feed: `https://www.emmanuelneneodjidja.org/praxis/financing/feed/`
Address of the page: `https://www.emmanuelneneodjidja.org/praxis/financing/`

## 1. What the tracker is

The tracker shows how armed groups raise and move money, where prevention can reach it, and how good the evidence is. It covers the groups the UN Monitoring Team reports on in Africa and Asia. PRAXIS publishes it.

Five rules hold for every answer you build from the feed. Keep them when you quote it.

- **One statement, one source.** Every record is one statement tied to one graded source. Never merge two records into one claim, and never attach a record to a source other than its own.
- **Only records and movements are sourced facts.** A record or a movement is a fact with its own source and grade. Every other descriptive text in the feed summarises records and has no source or grade of its own: a place `description`, a group-method `basis`, `lever`, `precedent`, `indicator` or `note`, the texts of a method, a flow `statement` and a gap `detail`. To repeat a figure from one of them, find the record behind it and cite that record's source and grade.
- **A weight is a reading.** A weight is this edition's reading of the sources. It is never a dollar amount, and it is never a share of a total.
- **A place is the place it names.** A `named` match means the statement mentions the place by a word in `place_names`, and `word` shows which. A tied `place` is where the record happened. Never restate either as a fact about a wider area.
- **A region never stands for its countries.** A record about the Sahel is about the Sahel. Never read it as a fact about each country in it.

Group-method assessments are readings made for this edition. Where the evidence is thin, the record says so in `caution` and in `evidence`.

## 2. The files and when each changes

| File | What it holds | Changes |
| --- | --- | --- |
| `manifest.json` | The current version, the previous version, counts, the sha256 and size of the six other files in `feed/`, the licence, the citation line, and links to all of them and to `llms.txt`. It is small. This is the one file to poll. | Every version |
| `tracker.json` | The whole current dataset, in readable field names. | Every version |
| `versions/<version>.json` | A copy of `tracker.json` as it was at that version. Never rewritten. | Added once per version |
| `changes.json` | The change log, newest version first. | Every version |
| `records.csv` | One row per record with its source on the same row, for spreadsheets and notebooks. | Every version |
| `schema.json` | A JSON Schema (draft 2020-12) for `tracker.json`. | When the format changes |
| `guide.md` | This guide. | When the format changes |
| `llms.txt` | A short index for language models, at `https://www.emmanuelneneodjidja.org/praxis/financing/llms.txt`. | When the format changes |

All addresses are under the feed address above, except `llms.txt`.

## 3. Staying current

1. Poll `manifest.json` at most once every ten minutes. Send `If-None-Match` with the last ETag you saw. A `304` answer means nothing changed.
2. The site caches every file for up to ten minutes and ignores the query string, so adding `?x=1` to an address does nothing. A new version reaches the manifest within about ten minutes of a push. Each file is cached on its own, so just after a push the manifest can be new while `tracker.json` and `changes.json` are still old.
3. When `version` in the manifest differs from the one you hold, fetch `versions/<version>.json` with that version. It is a new address, so no old copy of it is cached. Fetch `changes.json` to see what moved.
4. Check both before you use them. The sha256 of the version file must equal its entry in the manifest's `files`, its `about.version` must equal the manifest's `version`, and so must the `version` of the first entry in `changes.json`. On any mismatch keep the data you hold and try again after ten minutes.

The version an agent last saw is the exact way to ask what changed. Find that version in `changes.json` and read every entry above it. Keep the version with every answer you give, so the next question can start from it.

## 4. Versions and dates

- A version is named by its release day: `YYYY-MM-DD`. A second version on the same day is `YYYY-MM-DD.2`, a third is `YYYY-MM-DD.3`. The history starts at version `2026-12-03`, the first publication.
- Every change to the published content makes a new version. A rebuild with no change makes none.
- A version may be prepared before it is pushed. The release step (`--release`) re-dates the pending version to the day of the push. The fields `about.cite`, `added`, `updated` and `withdrawn_in` that equal the pending id move with it. So a version id can change before it is pushed, and never after.
- Content in a version file never changes once it is pushed.
- `added` is the version that first published a record. `updated` is the last version that changed one of its compared fields. `withdrawn_in` is the version that withdrew it.
- `edition` is the named edition of the data, set by hand. `version` says when the feed last changed. Both are reported.
- Source dates can be partial. `date` is `YYYY-MM-DD`, `YYYY-MM` or `YYYY`, and `date_precision` says which: `day`, `month` or `year`. Never read a month or a year as its first day. A movement `date` can be partial in the same way, so `2025-03` is March 2025 and never 1 March.

## 5. Fields

Types: `string`, `number`, `boolean`, `null`, `array`, `object`. A field that may be empty is `null`, never an empty string.

### 5.1 Top level of `tracker.json`

| Field | Type | Meaning |
| --- | --- | --- |
| `about` | object | Version, dates, licence, citation and counts. |
| `scales` | object | Every label in words: weights, reach, grades, evidence ink, cautions, steps. |
| `groups` | array | The groups. |
| `methods` | array | The ways a group raises or moves money. |
| `mechanisms` | array | The six mechanisms and the response. |
| `mechanism_source` | object | The framework the six mechanisms follow. |
| `sources` | array | Every graded source. |
| `places` | array | The places records are tied to. |
| `place_names` | array | The names a statement is matched against, one entry per country or region. |
| `group_methods` | array | One assessment for each group and method. |
| `records` | array | The statements. |
| `withdrawn` | array | Records taken out of the page. They keep their ids. |
| `movements` | array | Dated events in the money trail. |
| `flows` | array | Lines of money between two ends. |
| `gaps` | array | What the evidence leaves unanswered. |
| `limits` | object | The "how to read it" text of the Limits page, and two lists of group-methods. |

Ids are the ones the page uses (`jnim`, `kfr`, `mt37`, `bamako`), so feed and page addresses agree.

### 5.2 `about`

| Field | Type | Meaning |
| --- | --- | --- |
| `title` | string | The name of the tracker. |
| `publisher` | string | PRAXIS. |
| `version` | string | The version of this file. |
| `previous` | string or null | The version before it. `null` for the first. |
| `published` | string | The day of the version, `YYYY-MM-DD`. |
| `edition` | string | The named edition, a date. |
| `format` | number | The feed format number. |
| `licence` | string | CC BY 4.0. |
| `licence_url` | string | Address of the licence. |
| `cite` | string | The line to cite the tracker with, version included. |
| `home` | string | Address of the page. |
| `feed` | string | Address of the feed. |
| `counts` | object | The counts below. |

### 5.3 `about.counts`

| Field | Type | Meaning |
| --- | --- | --- |
| `records` | number | Records on the page. |
| `withdrawn` | number | Withdrawn records. |
| `sources` | number | Sources. |
| `sources_cited` | number | Sources that at least one record cites. |
| `groups` | number | Groups. |
| `methods` | number | Methods, group-level ones included. |
| `group_methods` | number | Group-method assessments. |
| `places` | number | Places. |
| `tied_to_place` | number | Records tied to a place. Places coverage is `tied_to_place` of `records`. Many records are tied to no place, so a place search finds a part of the evidence. Never read a short list of results as the whole of it. |
| `movements` | number | Movements. |
| `flows` | number | Flows. |
| `gaps` | number | Gaps. |

### 5.4 `records`

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | `R` and three or more digits. An id never changes meaning. |
| `url` | string | The record on the page. |
| `statement` | string | The one statement. |
| `groups` | array | Group ids the statement is about. |
| `method` | string | Method id. `scale` and `spending` are the group-level kinds. |
| `mechanism` | string | A mechanism id, from `mechanisms`. |
| `second_mechanism` | string or null | A second mechanism the same act also serves. |
| `mechanism_for_group` | object or null | A map from group id to mechanism, for a record whose mechanism differs for one of its groups. |
| `step` | string or null | `take` or `convert`, where the record shows a step. |
| `figure` | string or null | The figure as the source gives it. |
| `period` | string or null | The period the figure covers. |
| `evidence_year` | number | The year of the evidence, used to judge how recent it is. |
| `headline` | object or null | A headline figure in US dollars: `value` (a number), `figure` (the short text) and `label` (what it is). |
| `caution` | string or null | `single`, `contested` or `old`. Labels are in `scales`. |
| `place` | object or null | The place the record is tied to: `id`, `name`, `countries` (array), `region` (string or null) and `border` (boolean). |
| `named` | array | Every country or region the statement names by a word in `place_names`, as `{ place, word }`: the entry in `place_names` and the word that matched. |
| `source` | string | The id of the one source. |
| `grade` | string | `A`, `B` or `C`. The grade of the source. |
| `added` | string | The version that first published the record. |
| `updated` | string | The last version that changed the record. |

Objects inside a record:

| Object | Field | Type | Meaning |
| --- | --- | --- | --- |
| `headline` | `value` | number | The figure in US dollars, approximate. When `figure` ends in `+` it is a lower bound. Never add values across records: each is its own estimate, of its own thing and period. |
| `headline` | `figure` | string | The short text of the figure, in US dollars, as the page shows it. |
| `headline` | `label` | string | What the figure is. |
| `place` | `id` | string | Place id. |
| `place` | `name` | string | Place name. |
| `place` | `countries` | array | The countries it is tied to. |
| `place` | `region` | string or null | The region, for a place tied to no country. |
| `place` | `border` | boolean | True for a place that straddles a border. |
| each item of `named` | `place` | string | The country or region, as in `place_names`. |
| each item of `named` | `word` | string | The word in the statement that matched. |

`place` is a tie made by hand. `named` is a match made by rule. They can differ, and both are stated. See section 7.

### 5.5 `group_methods`

One assessment of one method for one group. The page calls it a cell.

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | `group:method`, for example `jnim:kfr`. |
| `group` | string | Group id. |
| `method` | string | Method id. |
| `weight` | number | 0 to 4, the reading of how much the sources show. See section 6. |
| `weight_label` | string | The weight in words. |
| `evidence` | string | The evidence ink: `solid`, `screen` or `ring`. |
| `evidence_label` | string | The ink in words. |
| `newest_evidence_year` | number | The year of the newest record. Every assessment holds at least one record, so it is never null. |
| `reach` | number | 0 to 3, community reach. See section 6. |
| `reach_label` | string | The reach in words. |
| `reach_from` | string | `assessed` when the reach was set for this group and method, `method default` when it comes from the method. |
| `basis` | string | Why the weight is what it is. |
| `lever` | string or null | Where prevention can act. At reach 0 this holds the page's "Why" text: why prevention cannot reach it there. |
| `precedent` | string or null | A case where the lever was tried. Null at reach 0, as the page hides it. |
| `indicator` | string or null | What to watch. Null at reach 0, as the page hides it. |
| `note` | string or null | A note on the assessment. |
| `pays_out` | boolean | True where the group pays out to other groups. |
| `records` | array | Ids of the records behind the assessment. |
| `url` | string | The assessment on the page. |

`basis`, `lever`, `precedent`, `indicator` and `note` summarise the records in `records` and have no source or grade of their own. Cite one of those records for any figure in them.

### 5.6 `sources`

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Source id. |
| `org` | string | The publishing organisation. |
| `title` | string | The title. |
| `date` | string | Publication date, possibly partial. |
| `date_precision` | string | `day`, `month` or `year`. |
| `grade` | string | `A`, `B` or `C`. |
| `grade_label` | string | The grade in words. |
| `url` | string | Where the source is. |
| `records` | number | Records that cite it. |
| `movements` | number | Movements that cite it. |
| `cite` | string | The line to cite the source with. |
| `tracker_url` | string | The source on the page. |

### 5.7 `places`

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Place id. |
| `name` | string | Name. |
| `countries` | array | The countries it is tied to. Empty for a region. |
| `region` | string or null | The region, for a place tied to no country. |
| `border` | boolean | True for a place that straddles a border. |
| `kind` | string | The role the page gives the place: `take`, `convert` or `move`. |
| `lat` | number | Latitude. |
| `lon` | number | Longitude. |
| `description` | string or null | What the evidence shows there. |
| `group_methods` | array | Ids of the assessments tied to it. |
| `records` | number | Records tied to it. |
| `url` | string | The place on the page. |

`description` summarises records and has no source or grade of its own. The records behind it are those whose `place.id` is the place's `id`.

### 5.8 `place_names`

The list a statement is matched against. It is published so you can see why a record matched.

| Field | Type | Meaning |
| --- | --- | --- |
| `place` | string | The country or region the entry stands for. |
| `kind` | string | `country` or `region`. |
| `words` | array | The words that count as naming it. |
| `not` | array | Phrases blanked before matching. |

### 5.9 `groups`, `methods`, `mechanisms`, `mechanism_source`

**`groups`**

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Group id. |
| `name` | string | Short name. |
| `full_name` | string or null | Full name. |
| `affiliation` | string or null | The network it belongs to. |
| `theatre` | string or null | Where it operates. |
| `region` | string | `africa` or `asia`. |
| `aliases` | array | Other names a reader may search with. |
| `records` | number | Records about it. |
| `url` | string | The group on the page. |

**`methods`**

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Method id. |
| `name` | string | Name. |
| `short` | string or null | Short name. |
| `kind` | string | `source`, `channel`, or `group_level` for `scale` and `spending`. |
| `default_reach` | number or null | The reach used where an assessment sets none. |
| `take` | string or null | How the method takes money in. |
| `convert` | string or null | How the money is turned into use. |
| `lever` | string or null | The usual place prevention can act. |
| `precedent` | null | Always `null`. The page shows no precedent for a method on its own. A precedent shows only on an assessment in `group_methods`, from reach 1. |
| `indicator` | string or null | The usual indicator. |
| `aliases` | array | Other names a reader may search with. |
| `records` | number | Records under it. |

`take`, `convert`, `lever` and `indicator` describe the method in general and have no source of their own.

**`mechanisms`**

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | `raise`, `use`, `move`, `store`, `manage`, `obscure` or `response`. |
| `name` | string | Name. |
| `definition` | string | What it means here. |

**`mechanism_source`**

| Field | Type | Meaning |
| --- | --- | --- |
| `text` | string | How the framework is used. |
| `label` | string | The title of the source that defines the six. |
| `url` | string | Where it is. |

### 5.10 `movements`, `flows`, `gaps`, `limits`

**`movements`**

| Field | Type | Meaning |
| --- | --- | --- |
| `date` | string | Date of the event: `YYYY-MM-DD`, `YYYY-MM` or `YYYY`. Never read a partial date as its first day. |
| `statement` | string | What happened. |
| `source` | string | Source id. |
| `grade` | string | Grade of the source. |
| `group_methods` | array | Assessment ids it bears on. |

**`flows`**

| Field | Type | Meaning |
| --- | --- | --- |
| `from` | object | The start: `{ place }` for a place id, or `{ name, lat, lon }`. |
| `to` | object | The end, in the same form. |
| `group_method` | string | The assessment id. |
| `statement` | string | What moves. A summary with no source of its own: the records behind it are those of its `group_method`. |

**`gaps`**

| Field | Type | Meaning |
| --- | --- | --- |
| `title` | string | The gap. |
| `detail` | string | Why it is a gap. |
| `group_methods` | array | Assessment ids it bears on. |

**`limits`**

| Field | Type | Meaning |
| --- | --- | --- |
| `how_to_read` | array | The reading notes: `term` and `text`. |
| `press_or_single` | array | Assessments with a weight above 0 whose evidence ink is `screen`. |
| `nothing_newer_than_2023` | array | Assessments with a weight above 0 whose evidence ink is `ring`. |

### 5.11 `scales`

| Field | Type | Meaning |
| --- | --- | --- |
| `weight_note` | string | The line that a weight is a reading and never a dollar amount. |
| `weights` | array | `value`, `label` and `channel_label` for each of the five weights. |
| `pays_out_label` | string | The label for `pays_out`. |
| `reach` | array | `value` and `label` for each of the four reach levels. |
| `grades` | array | `grade`, `label` and `means`. |
| `evidence` | array | `id`, `label` and `means` for each ink. |
| `cautions` | array | `id` and `label`. |
| `steps` | array | `id` and `label`. |

### 5.12 `withdrawn`

A withdrawn record keeps its id and its address. The page leaves it out, and the feed lists it here. The build stops if it would delete an id the feed has published, so a withdrawn id stays answerable.

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | The record id. |
| `reason` | string | Why it was withdrawn. |
| `withdrawn_in` | string | The version that withdrew it. |
| `statement` | string | The statement as it stood. |
| `groups` | array | Group ids. |
| `method` | string | Method id. |
| `source` | string | Source id. |

Do not quote a withdrawn statement as current evidence.

### 5.13 `manifest.json`

| Field | Type | Meaning |
| --- | --- | --- |
| `version` | string | The current version. |
| `previous` | string or null | The version before it. |
| `published` | string | Its day. |
| `edition` | string | The named edition. |
| `format` | number | The feed format number. |
| `licence` | string | CC BY 4.0. |
| `licence_url` | string | Address of the licence. |
| `cite` | string | The citation line. |
| `home` | string | Address of the page. |
| `counts` | object | The same as `about.counts`. |
| `files` | object | For each file: `sha256` and `bytes`. |
| `links` | object | Full addresses of the files and the page. |

### 5.14 `changes.json`

An array, newest version first. One entry for each version.

| Field | Type | Meaning |
| --- | --- | --- |
| `version` | string | The version. |
| `previous` | string or null | The version before it. |
| `date` | string | Its day. |
| `note` | string or null | A line from the owner, where there is one. |
| `summary` | object | Counts of what moved, for each kind of row. |
| `records` | object | `added` (ids), `changed` (each with `id`, `source` and `fields`) and `withdrawn` (each with `id` and `reason`). |
| `sources` | object | `added`, `changed` (a grade change comes first) and `removed`. |
| `group_methods` | object | `added`, `changed` and `removed`. Weight, reach and evidence ink show the old and the new. |
| `places` | object | `added`, `changed` and `removed`. |
| `movements` | object | `added`, `changed` and `removed`. |
| `gaps` | object | `added`, `changed` and `removed`. |
| `other` | array | The names of the other top-level sections of `tracker.json` whose content changed, in tracker order: `scales`, `groups`, `methods`, `mechanisms`, `mechanism_source`, `place_names`, `withdrawn`, `flows` or `limits`. They have no row by row list, so compare the section in the two version files. Record counts in `groups` and `methods` and the two assessment lists in `limits` follow the rows above, so they never name a section on their own. The first version names every one. |

In `fields`, each changed field is an object with `old` (the value before) and `new` (the value now). A record's compared fields are `statement`, `groups`, `method`, `mechanism`, `second_mechanism`, `mechanism_for_group`, `step`, `figure`, `period`, `evidence_year`, `headline`, `caution`, `place` (its id), `named` and `source`. So a change to `place_names` that changes a record's matches lists the record as changed and moves its `updated`. A change in `added` or `updated` alone is never an entry. The first version lists every record as added.

A movement is matched by its `date` and `source`, and a gap by its `title`. So a corrected date or source shows as one movement removed and one added, and a corrected title as one gap removed and one added.

## 6. The scales

A weight is a reading of the sources. It is never a dollar amount. The five weights, in `scales.weights`, run from 0 (No income recorded) to 4 (Main source). Never turn a weight into money, and never add weights across rows.

Reach says whether prevention can reach the money in the community. In `scales.reach` the four levels run from 0 to 3. Reach 0 means out of community reach (the label is "Out of community reach"). For an assessment with reach 0, `lever` holds the page's "Why" text, which says why prevention cannot reach it there and may name a response that does act, and `precedent` and `indicator` are `null`. Say so when you answer. Never suggest a lever for it.

Grades grade the source, never the claim. `A` is official (UN bodies, FATF, governments). `B` is research. `C` is press or a single account.

Evidence ink grades a whole assessment. `solid` means at least one official or research record not flagged `single` or `contested`, with evidence from 2024 or later. `screen` means evidence from 2024 or later that rests on press or a single account. `ring` means nothing newer than 2023. `newest_evidence_year` is the year behind it.

Cautions flag one record: `single` (a single account), `contested` (estimates differ) or `old` (older evidence). Repeat a caution when you repeat the record.

## 7. Places

- `place` on a record is the place it is tied to: `id`, `name`, `countries`, `region` and `border`. A record is tied to a place by hand. Many records are tied to none. Coverage is `about.counts.tied_to_place` of `about.counts.records`.
- `named` lists `{ place, word }` for every country or region the statement names by a word in `place_names`. It is matched by rule. A match means the statement mentions the place, and `word` shows which word; where the record happened is its `place`.
- The rule: the word must match as a whole word. Accents, curly apostrophes and case are folded, so `Cote d'Ivoire` and `Côte d’Ivoire` match the same entry. Each entry's `not` phrases are blanked first, so "Niger" does not match "Niger State" or "River Niger", and "Chad" does not match "Lake Chad".
- A group's name never names a place. "Boko Haram" and "al-Shabaab" are not places.
- A region never stands for its countries. A record that names the Sahel is not listed under Mali. If you need a country, ask for records whose `named` or `place` names it.
- Three places are not one country. Lake Chad Basin and Gulf of Aden are regions, tied to no country (`countries` is empty and `region` is set). Paga and Pô is tied to Ghana and Burkina Faso and has `border: true`.
- Known limit: the text "Republic of the Congo" also names DR Congo, because the bare word Congo matches DR Congo. A record that names the Republic of the Congo lists both.

## 8. Licence and citing

The data is open under CC BY 4.0 (`https://creativecommons.org/licenses/by/4.0/`). Credit PRAXIS, give the address, and say what you changed. The code is AGPL-3.0-only.

Cite two things. Cite the record's own source, from its `source` and that source's `cite`. Cite the tracker with `about.cite`, which names the edition and the version. Always give the version, so a reader can fetch `versions/<version>.json` and see what you saw.

Example, built from R001:

> More than 20 foreigners were abducted around Bamako and in southern Mali. Foreign kidnappings from May to October 2025 nearly doubled to 22 cases.
>
> Source: UN Monitoring Team. 37th report (S/2026/44). 4 February 2026. https://www.ecoi.net/en/file/local/2136535/n2600041.pdf
>
> Tracker: PRAXIS. Terrorism Financing Tracker, edition of 1 December 2026, version <version>. https://www.emmanuelneneodjidja.org/praxis/financing/

Replace `<version>` with the `version` you read from the manifest. The record is at `https://www.emmanuelneneodjidja.org/praxis/financing/ledger/#record/R001`.

## 9. Search API and MCP

A search API and an MCP server are planned. Their addresses go here when the service is live (no address yet).
