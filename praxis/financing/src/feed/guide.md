# Terrorism Financing Tracker: field guide to the data feed

This guide is for developers and for agents that read the feed. It is plain Markdown, served as it is written.

Address of the feed: `https://www.emmanuelneneodjidja.org/praxis/financing/feed/`
Address of the page: `https://www.emmanuelneneodjidja.org/praxis/financing/`

## 1. What the tracker is

The tracker shows how armed groups raise and move money, where prevention can reach it, and how good the evidence is. It covers the groups the UN Monitoring Team reports on in Africa and Asia. PRAXIS publishes it.

These rules hold for every answer you build from the feed. Keep them when you quote it.

- **One statement, one source.** Every record is one statement tied to one graded source. Never merge two records into one claim, and never attach a record to a source other than its own.
- **Only records and movements are sourced facts.** A record or a movement is a fact with its own source and grade. These texts are the tracker's own summaries, with no source or grade of their own: a place `description`; a group-method `basis`, `lever`, `precedent`, `indicator` and `note`; a method's `take`, `convert`, `lever` and `indicator`; a flow `statement`; a gap `title` and `detail`; a record's `headline.label`; a group's `affiliation` and `theatre`; the texts of `limits.how_to_read`; and `mechanism_source.text`. To repeat a fact from one of them, find the record or movement that holds it and cite that record's or movement's source and grade. If no record or movement holds it, the fact is the tracker's own summary: attribute it to the tracker with `about.cite`, never to a source, and give it no grade.
- **A group filing is the tracker's.** `groups` lists the groups the tracker files a record under. Where the statement says no group is named, or the amount is not split between groups, the filing is the tracker's reading. Never state the filing as the source's claim, and when the statement names no group, say so.
- **A weight is a reading.** A weight is this edition's reading of the sources. It is never a dollar amount, and it is never a share of a total.
- **`named` is what the statement mentions; `place` is the tracker's filing.** A `named` match means the statement mentions the place by a word in `place_names`, and `word` shows which. A tied `place` is the place the tracker files the record under: most often where it happened or the area the source covers, and not always named in the statement. Never restate either as a fact about a wider area.
- **A region never stands for its countries.** A record about the Sahel is about the Sahel. Never read it as a fact about each country in it.

Group-method assessments are readings made for this edition. Where the evidence is thin, a record says so in its `caution`, and an assessment says so in its `evidence`. That field is the evidence ink: how the page inks the assessment's dot, `solid`, `screen` or `ring` (section 6).

## 2. The files and when each changes

| File | What it holds | Changes |
| --- | --- | --- |
| `manifest.json` | The current version, the previous version, counts, the sha256 and size of the current files (`tracker.json`, the current version's file under `versions/`, `changes.json`, `records.csv`, `schema.json` and `guide.md`), the licence, the citation line, and links to all of them and to `llms.txt`. It is small. This is the one file to poll. | Every version |
| `tracker.json` | The whole current dataset, in readable field names. | Every version |
| `versions/<version>.json` | A copy of `tracker.json` as it was at that version. It never changes once the feed has served it. The manifest hashes only the current one, so keep the hash of an older one from when you first fetched it. | Added once per version |
| `changes.json` | The change log, newest version first. | Every version |
| `records.csv` | One row per record with its source on the same row, for spreadsheets and notebooks. Its columns are in section 5.15. | Every version |
| `schema.json` | A JSON Schema (draft 2020-12) for `tracker.json`. | When the format changes |
| `guide.md` | This guide. | When the format changes |
| `llms.txt` | A short index for language models, at `https://www.emmanuelneneodjidja.org/praxis/financing/llms.txt`. | When the format changes |

All addresses are under the feed address above, except `llms.txt`.

## 3. Staying current

1. Poll `manifest.json` at most once every ten minutes. Send `If-None-Match` with the last ETag you saw. A `304` answer means nothing changed.
2. The site caches every file for up to ten minutes and ignores the query string, so adding `?x=1` to an address does nothing. A new version reaches the manifest within about ten minutes of a push. Each file is cached on its own, so just after a push the manifest can be new while `tracker.json` and `changes.json` are still old.
3. When `version` in the manifest differs from the one you hold, fetch `versions/<version>.json` with that version. It is a new address, so no old copy of it is cached. Fetch `changes.json` to see what moved.
4. Check both before you use them. The sha256 of the version file must equal its entry in the manifest's `files`, its `about.version` must equal the manifest's `version`, and so must the `version` of the first entry in `changes.json`. On any mismatch keep the data you hold and try again after ten minutes.

The version an agent last saw is the exact way to ask what changed. Find that version in `changes.json` and read every entry above it. To ask what changed since a date, read every entry whose `date` is on or after that date. The last entry is the first version and lists every record as added, so a date on or before its `date` covers the whole history. Keep the version with every answer you give, so the next question can start from it.

## 4. Versions and dates

- A version is named by the day it was published: `YYYY-MM-DD`. A second version on the same day is `YYYY-MM-DD.2`, a third is `YYYY-MM-DD.3`. The history starts at version `2026-12-03`, the first publication.
- Order versions by their position in `changes.json`. Never sort the ids as strings: `.10` would sort before `.2`.
- Every change to the published content makes a new version. A rebuild with no change makes none.
- Content in a version file never changes once the feed has served it.
- `added` is the version that first published a record. `updated` is the last version that changed one of its compared fields (section 5.14). `withdrawn_in` is the version that withdrew it.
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
| `cite` | string | The line to cite the tracker with, this file's version included. |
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
| `id` | string | `R` and three or more digits. An id always names the same record. A correction can change its wording, its figure and its source, and a new source can bring a new grade. The change log lists each changed field of section 5.14 with its old and new values; `grade` is not one of them, so read it from the version file. |
| `url` | string | The record on the page. |
| `statement` | string | The one statement. |
| `groups` | array | The ids of the groups the tracker files the record under. Where the statement says no group is named, or the amount is not split between groups, the filing is the tracker's reading: never state it as the source's claim (section 1). |
| `method` | string | Method id. `scale` and `spending` are the group-level kinds. |
| `mechanism` | string | A mechanism id, from `mechanisms`. |
| `second_mechanism` | string or null | A second mechanism the same act also serves. |
| `mechanism_for_group` | object or null | A map from group id to mechanism, for a record whose mechanism differs for one of its groups. |
| `step` | string or null | `take` or `convert`, where the record shows a step. |
| `figure` | string or null | A short display form of the figure in the statement. It can drop a qualifier such as "more than" or "up to", or give a share worked out from the statement's numbers. Quote the statement when the bound matters. |
| `period` | string or null | The period the figure covers. |
| `evidence_year` | number | The year of the evidence, used to judge how recent it is. |
| `headline` | object or null | Set on seven records only: the amounts the page features, chosen by its editors. Most amounts are only in `statement` and `figure`, so never read `headline` as a list of the amounts. It holds `value` (a number), `figure` (the short text) and `label` (the page's caption). |
| `caution` | string or null | `single`, `contested` or `old`. A record holds at most one caution, so check `evidence_year` too: evidence from 2023 or earlier is older evidence whether or not the record is flagged `old`. Labels are in `scales`. |
| `place` | object or null | The place the tracker files the record under: `id`, `name`, `countries` (array), `region` (string or null) and `border` (boolean). Most often where it happened or the area the source covers, and not always named in the statement. |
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
| `headline` | `label` | string | The page's caption for the amount. It is a summary text and can say more than the statement: quote the statement for the fact. |
| `place` | `id` | string | Place id. |
| `place` | `name` | string | Place name. |
| `place` | `countries` | array | The countries it is tied to. |
| `place` | `region` | string or null | The region, for a place tied to no country. |
| `place` | `border` | boolean | True for a place that straddles a border. |
| each item of `named` | `place` | string | The country or region, as in `place_names`. |
| each item of `named` | `word` | string | The word in the statement that matched. |

`place` is a tie made by hand. `named` is a match made by rule. They can differ, and both are stated. See section 7.

Before the feed went public, six records were re-sourced in place: R203, R221 and R226 in version `2026-12-03.2`, and R130, R205 and R241 in version `2026-12-03.3`.

### 5.5 `group_methods`

One assessment of one method for one group. On the page it is a dot in the Sources grid, and picking the dot opens the assessment at `url`.

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | `group:method`, for example `jnim:kfr`. |
| `group` | string | Group id. |
| `method` | string | Method id. |
| `weight` | number | 0 to 4, the reading of how much the sources show. See section 6. |
| `weight_label` | string | The weight in words: its `label` in `scales.weights`, its `channel_label` there for a channel method (one whose `kind` in `methods` is `channel`), or `scales.pays_out_label` where `pays_out` is true. |
| `evidence` | string | The evidence ink, as the page inks the dot: `solid`, `screen` or `ring`. See section 6. |
| `evidence_label` | string | The ink in words. |
| `newest_evidence_year` | number | The year of the newest record. Every assessment holds at least one record, so it is never null. |
| `reach` | number | 0 to 3, community reach. See section 6. |
| `reach_label` | string | The reach in words. |
| `reach_from` | string | `assessed` when the reach was set for this group and method, `method default` when it comes from the method. |
| `basis` | string | Why the weight is what it is. |
| `lever` | string or null | Where prevention can act. At reach 0 it holds the text the page shows under the heading Why: why prevention cannot reach it there. |
| `precedent` | string or null | A case where the lever was tried. Null at reach 0, as the page hides it. |
| `indicator` | string or null | What to watch. Null at reach 0, as the page hides it. |
| `note` | string or null | A note on the assessment. |
| `pays_out` | boolean | True where the group pays out to other groups. The row then shows money going out, never income. |
| `records` | array | Ids of the records filed under this group and method. |
| `url` | string | The assessment on the page. |

`basis`, `lever`, `precedent`, `indicator` and `note` are summary texts with no source or grade of their own. The record or movement behind a fact in them is most often one of `records`, or a movement that lists the assessment in its `group_methods`. It can also be a record of another assessment, so search the statements of `records` and `movements`. If none holds the fact, attribute it to the tracker (section 1).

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

`description` is a summary text with no source or grade of its own. The records behind it are most often those whose `place.id` is the place's `id`, but a fact in it can come from a record tied elsewhere or from a movement, so search the statements. If none holds the fact, attribute it to the tracker (section 1).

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

`affiliation` and `theatre` are summary texts with no source of their own (section 1).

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

`take`, `convert`, `lever` and `indicator` describe the method in general. They are summary texts with no source of their own (section 1).

**`mechanisms`**

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | `raise`, `use`, `move`, `store`, `manage`, `obscure` or `response`. |
| `name` | string | Name. |
| `definition` | string | What it means here. |

**`mechanism_source`**

| Field | Type | Meaning |
| --- | --- | --- |
| `text` | string | How the framework is used. A summary text (section 1). |
| `label` | string | The page's caption for the link to the source. It says what the source is and is not its title. |
| `url` | string | Where the source is. |

### 5.10 `movements`, `flows`, `gaps`, `limits`

**`movements`**

Movements come in the order the Signals page lists them: newest first, as the editors set it. The order is not strictly by `date`, so sort by `date` yourself when order matters, and keep a partial date as the whole month or year.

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
| `statement` | string | What moves. A summary text with no source of its own (section 1): the records behind it are most often those of its `group_method`. |

**`gaps`**

| Field | Type | Meaning |
| --- | --- | --- |
| `title` | string | The gap. |
| `detail` | string | Why it is a gap. |
| `group_methods` | array | Assessment ids it bears on. |

`title` and `detail` are summary texts. A figure in them can have no record or movement behind it: then it is the tracker's own (section 1).

**`limits`**

| Field | Type | Meaning |
| --- | --- | --- |
| `how_to_read` | array | Six reading notes, as the Limits page words them: `term` and `text`. The page shows two of them under other labels (`Weights` as "Dot size", `Evidence ink` as "Dot ink") and adds others. Summary texts (section 1). |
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

A withdrawn record keeps its id and its address. The page leaves it out, and the feed lists it here. A published id is never deleted, so a withdrawn id stays answerable.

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
| `files` | object | For each current file (`tracker.json`, the current version's file, `changes.json`, `records.csv`, `schema.json` and `guide.md`): `sha256` and `bytes`. Older version files are not listed. They never change once the feed has served them. |
| `links` | object | Full addresses of the files and the page. |

### 5.14 `changes.json`

An array, newest version first. One entry for each version. Order versions by their position in this array.

| Field | Type | Meaning |
| --- | --- | --- |
| `version` | string | The version. |
| `previous` | string or null | The version before it. |
| `date` | string | The day it was published. |
| `note` | string or null | A line from the owner, where there is one. |
| `summary` | object | One object for each kind below: `total` (its rows in this version) and the counts `added`, `changed` and `removed` (for records, `withdrawn` in place of `removed`). |
| `records` | object | `added` (ids), `changed` (each with `id`, `source` and `fields`; `source` is the record's source in this version) and `withdrawn` (each with `id` and `reason`). |
| `sources` | object | `added` (ids), `changed` (each with `id` and `fields`; a grade change comes first) and `removed` (each with `id` and `org`). |
| `group_methods` | object | `added` (ids), `changed` (each with `id` and `fields`) and `removed` (ids). |
| `places` | object | `added` (ids), `changed` (each with `id` and `fields`) and `removed` (ids). |
| `movements` | object | `added` and `removed` (whole movements, as in `tracker.json`), and `changed` (each with `key` and `fields`). |
| `gaps` | object | `added` and `removed` (whole gaps), and `changed` (each with `title` and `fields`). |
| `other` | array | The names of the other top-level sections of `tracker.json` whose content changed, in tracker order: `scales`, `groups`, `methods`, `mechanisms`, `mechanism_source`, `place_names`, `withdrawn`, `flows` or `limits`. They have no row by row list, so compare the section in the two version files. Record counts in `groups` and `methods` and the two assessment lists in `limits` follow the rows above, so they never name a section on their own. The first version names every one. |

In `fields`, each changed field is an object with `old` (the value before) and `new` (the value now). The compared fields of each kind:

- Records: `statement`, `groups`, `method`, `mechanism`, `second_mechanism`, `mechanism_for_group`, `step`, `figure`, `period`, `evidence_year`, `headline`, `caution`, `place` (its id), `named` and `source`.
- Sources: `org`, `title`, `date`, `grade` and `url`.
- Group-methods: `weight`, `weight_label`, `evidence`, `newest_evidence_year`, `reach`, `reach_label`, `reach_from`, `basis`, `lever`, `precedent`, `indicator`, `note` and `pays_out`.
- Places: `name`, `countries`, `region`, `border`, `kind`, `lat`, `lon`, `description` and `group_methods`.
- Movements: `statement`, `grade` and `group_methods`.
- Gaps: `detail` and `group_methods`.

Because `named` is compared, a change to `place_names` that changes a record's matches lists the record as changed and moves its `updated`. A record's copy of its `place` and its `grade` follow `places` and `sources`: a renamed place is listed under `places.changed` and a regraded source under `sources.changed`, and neither moves the record's `updated`. Read a record's `place` and `grade` from the version file you hold. A change in `added` or `updated` alone is never an entry. The first version lists every record as added.

What follows from other rows is not logged: the `records` counts of groups, methods, sources and places, a source's `movements` count, an assessment's `records` list and `evidence_label`, `about.counts`, and the two lists in `limits`. Read them from the version file.

A movement is matched by its `date` and `source`, and a gap by its `title`. The `key` of a changed movement is its `date` and `source` joined by a bar, as in `date|source`. So a corrected date or source shows as one movement removed and one added, and a corrected title as one gap removed and one added.

### 5.15 `records.csv`

One row for each record, in the order of `records` in `tracker.json`, with a header row. Every value is quoted, and rows are separated by CRLF. Its columns:

| Column | Holds |
| --- | --- |
| `No` | The record id. |
| `Groups` | The groups' short names, joined by `; `. |
| `Method` | The method's name, or `Scale of income` or `Spending`. |
| `Mechanism` | The mechanism's name. |
| `Step` | `Take`, `Convert` or empty. |
| `Also` | The second mechanism's name, or empty. |
| `Statement` | The statement. |
| `Figure` | `figure`, or empty. |
| `Covers` | `period`, or `evidence_year` where there is no period. |
| `Source` | The source's `org`. |
| `Title` | The source's `title`. |
| `Published` | The source's `date`, possibly partial. |
| `Grade` | `A`, `B` or `C`. |
| `URL` | The source's `url`. |
| `Flag` | `caution`, or empty. |
| `Origin` | `edition` on every row of the feed. The page's own ledger export writes `yours` for a record added in that browser. |

The CSV gives groups, methods and mechanisms by their display names, never by id; `No` holds the record id and `Flag` the caution id. It has no place, `named`, `mechanism_for_group`, `added` or `updated`. A value that would start with `=`, `+`, `-`, `@`, a tab or a carriage return starts with an apostrophe, so a spreadsheet never reads it as a formula: `'+1/3` in the CSV is `+1/3` in `tracker.json`. For ids, places, dates and citations, use `tracker.json`.

## 6. The scales

A weight is a reading of the sources. It is never a dollar amount. The five weights, in `scales.weights`, run from 0 (No income recorded) to 4 (Main source). A channel, a way of moving money, reads them by `channel_label`, from 0 (Not recorded) to 4 (Main channel), and 3 reads Main channel too. Never turn a weight into money, and never add weights across rows.

Reach says whether prevention can reach the money in the community. In `scales.reach` the four levels run from 0 to 3. Reach 0 means out of community reach (the label is "Out of community reach"). For an assessment with reach 0, `lever` holds the text the page shows under the heading Why, which says why prevention cannot reach it there and may name a response that does act, and `precedent` and `indicator` are `null`. Say so when you answer. Never suggest a lever for it.

Grades grade the source, never the claim. `A` is official (UN bodies, FATF, governments). `B` is research. `C` is press or a single account.

Evidence ink grades a whole assessment, and the page inks the assessment's dot with it. `solid` means at least one record meets all three conditions at once: it is official or research (grade `A` or `B`), it is flagged neither `single` nor `contested`, and its evidence is from 2024 or later. `screen` means the newest record is from 2024 or later but no record meets all three, so the recent evidence rests on press, a single account or a contested estimate. `ring` means nothing newer than 2023. `newest_evidence_year` is the year behind it.

Cautions flag one record: `single` (a single account), `contested` (estimates differ) or `old` (older evidence). A record holds at most one, so a contested record can be old too: check `evidence_year`, and treat evidence from 2023 or earlier as older evidence whether or not it is flagged `old`. Repeat a caution when you repeat the record.

## 7. Places

- `place` on a record is the place the tracker files it under: `id`, `name`, `countries`, `region` and `border`. It is most often where the record happened or the area the source covers, and it is not always named in the statement. A record is tied to a place by hand. Many records are tied to none. Coverage is `about.counts.tied_to_place` of `about.counts.records`.
- `named` lists `{ place, word }` for every country or region the statement names by a word in `place_names`. It is matched by rule. A match means the statement mentions the place, and `word` shows which word. It says nothing more about the place.
- The rule: the word must match as a whole word. Accents, curly apostrophes and case are folded, so `Cote d'Ivoire` and `Côte d’Ivoire` match the same entry. Each entry's `not` phrases are blanked first, so "Niger" does not match "Niger State" or "River Niger", and "Chad" does not match "Lake Chad".
- A group's name never names a place, and a currency never names its country. "Boko Haram", "al-Shabaab", "IS Mozambique" and "IS Yemen" are not places, and "Saudi riyals" does not name Saudi Arabia.
- A region never stands for its countries. A record that names the Sahel is not listed under Mali. If you need a country, ask for records whose `named` or `place` names it.
- Three places are not one country. Lake Chad Basin and Gulf of Aden are regions, tied to no country (`countries` is empty and `region` is set). Paga and Pô is tied to Ghana and Burkina Faso and has `border: true`.
- Known limit: the text "Republic of the Congo" also names DR Congo, because the bare word Congo matches DR Congo. A record that names the Republic of the Congo lists both.

## 8. How a group raises money

To answer "how does group X raise money, and how good is the evidence":

1. Take the rows of `group_methods` whose `group` is X. Each is one method, with its `weight` (a reading, never money), its `weight_label`, its evidence ink and its `records`. A method whose `kind` in `methods` is `source` brings money in. One whose `kind` is `channel` moves it. A row with `pays_out: true` is money the group pays out to other groups, never income.
2. For each row, read its `records`: the statement, the source's `cite`, the `grade`, any `caution` and the `evidence_year`. Give the weight in words and the ink with the answer.
3. Records filed under X with method `scale` or `spending` belong to no assessment. Use them as context on the group's income as a whole or on its spending, never as one more method.
4. Read each record's mechanism for X: `mechanism_for_group[X]` where that is set, and `mechanism` otherwise. `raise` is money coming in. `response` is an action taken against the group's money (a listing, a seizure, a prosecution), never income. The other mechanisms are defined in `mechanisms`.
5. Keep the rules of section 1: the filing under X is the tracker's, and when a statement names no group, say so.

## 9. Licence and citing

The data is open under CC BY 4.0 (`https://creativecommons.org/licenses/by/4.0/`). Credit PRAXIS, give the address, and say what you changed. The code is AGPL-3.0-only.

Cite three things:

- The record: its `id` and `url`, its `grade` with the grade's label from `scales.grades`, and its `caution` with the caution's label from `scales.cautions` when it has one. When the statement does not name the group, say which group the tracker files it under.
- The source: the `cite` of the source whose `id` is the record's `source`.
- The tracker: `about.cite` of the file you read the record from. It names the edition and that file's version (`about.version`). Cite the version you read, even when the manifest has moved on, so a reader can fetch `versions/<version>.json` and see what you saw.

Example, built from R001:

> More than 20 foreigners were abducted around Bamako and in southern Mali. Foreign kidnappings from May to October 2025 nearly doubled to 22 cases.
>
> Record: R001, https://www.emmanuelneneodjidja.org/praxis/financing/ledger/#record/R001. Grade A, Official source. No caution.
>
> Source: UN Monitoring Team. 37th report (S/2026/44). 4 February 2026. https://www.ecoi.net/en/file/local/2136535/n2600041.pdf
>
> Tracker: PRAXIS. Terrorism Financing Tracker, edition of 1 December 2026, version <version>. https://www.emmanuelneneodjidja.org/praxis/financing/

Replace `<version>` with `about.version` of the file you read. For a record with a caution, the record line ends with the caution and its label, for example `Caution: contested, Estimates differ.`

## 10. Search API and MCP

A search API and an MCP server are planned. Their addresses go here when the service is live (no address yet).
