# Terrorism Financing Tracker: field guide to the data feed

This guide is for developers and for agents that read the feed. It is plain Markdown, served as it is written.

Address of the feed: `https://www.emmanuelneneodjidja.org/praxis/financing/feed/`
Address of the page: `https://www.emmanuelneneodjidja.org/praxis/financing/`

## 1. What the tracker is

The tracker shows how armed groups raise and move money, where prevention can reach it, and how good the evidence is. It covers the groups the UN Monitoring Team reports on in Africa and Asia. PRAXIS publishes it.

These rules hold for every answer you build from the feed. Keep them when you quote it.

- **One statement, one source.** Every record is one statement tied to one graded source. Never merge two records into one claim, and never attach a record to a source other than its own. A record of a court case can also name `outcome_sources`: they report what happened next in that case, and the statement says so in its own words.
- **Only records and movements are sourced facts.** A record or a movement is a fact with its own source and grade. The wallet files (section 10) are neither: a wallet's listing is OFAC's, so cite its `entry_url` and `action_url`, and a wallet figure is the tracker's own measure of public chain data. Neither has the source and grade of a record. These texts are the tracker's own summaries, with no source or grade of their own: a place `description`; a group-method `basis`, `lever`, `precedent`, `indicator` and `note`; a method's `take`, `convert`, `lever` and `indicator`; a flow `statement`; a gap `title` and `detail`; a record's `headline.label`; a group's `affiliation` and `theatre`; the texts of `limits.how_to_read`; and `mechanism_source.text`. To repeat a fact from one of them, find the record or movement that holds it and cite that record's or movement's source and grade. If no record or movement holds it, the fact is the tracker's own summary: attribute it to the tracker with `about.cite`, never to a source, and give it no grade.
- **A group filing is the tracker's.** `groups` lists the groups the tracker files a record under. Where the statement says no group is named, or the amount is not split between groups, the filing is the tracker's reading. Never state the filing as the source's claim, and when the statement names no group, say so.
- **A weight is a reading.** A weight is this edition's reading of the sources. It is never a dollar amount, and it is never a share of a total.
- **`named` is what the statement mentions; `place` is the tracker's filing.** A `named` match means the statement mentions the place by a word in `place_names`, and `word` shows which. A tied `place` is the place the tracker files the record under: most often where it happened or the area the source covers, and not always named in the statement. Never restate either as a fact about a wider area.
- **A region never stands for its countries.** A record about the Sahel is about the Sahel. Never read it as a fact about each country in it.

Group-method assessments are readings made for this edition. Where the evidence is thin, a record says so in its `caution`, and an assessment says so in its `evidence`. That field is the evidence ink: how the page inks the assessment's dot, `solid`, `screen` or `ring` (section 6).

## 2. The files and when each changes

| File | What it holds | Changes |
| --- | --- | --- |
| `manifest.json` | The current version, the previous version, counts, the sha256 and size of the current files (`tracker.json`, the current version's file under `versions/`, `changes.json`, `records.csv`, `schema.json` and `guide.md`, and the wallet files of section 10 when the feed holds them), the licence, the citation line, and links to all of them and to `llms.txt`. It is small. This is the one file to poll. | Every version |
| `tracker.json` | The whole current dataset, in readable field names. | Every version |
| `versions/<version>.json` | A copy of `tracker.json` as it was at that version. It never changes once the feed has served it. The manifest hashes only the current one, so keep the hash of an older one from when you first fetched it. | Added once per version |
| `changes.json` | The change log, newest version first. | Every version |
| `records.csv` | One row per record with its source on the same row, for spreadsheets and notebooks. Its columns are in section 5.15. | Every version |
| `schema.json` | A JSON Schema (draft 2020-12) for `tracker.json`. | When the format changes |
| `guide.md` | This guide. | When the format changes |
| `wallets.json`, `wallet_metrics.json`, `wallet_changes.json` | The listed wallets: the register of addresses, their measures and their change log, each with a JSON Schema, and copies of the first two under `versions/` for each version. See section 10. | When one of them changes, which makes a new version |
| `llms.txt` | A short index for language models, at `https://www.emmanuelneneodjidja.org/praxis/financing/llms.txt`. | When the format changes |

All addresses are under the feed address above, except `llms.txt`.

## 3. Staying current

1. Poll `manifest.json` at most once every ten minutes. Send `If-None-Match` with the last ETag you saw. A `304` answer means nothing changed.
2. The site caches every file for up to ten minutes and ignores the query string, so adding `?x=1` to an address does nothing. A new version reaches the manifest within about ten minutes of a push. Each file is cached on its own, so just after a push the manifest can be new while `tracker.json` and `changes.json` are still old.
3. When `version` in the manifest differs from the one you hold, fetch `versions/<version>.json` with that version. It is a new address, so no old copy of it is cached. Fetch `changes.json` to see what moved. When the manifest lists the wallet files of section 10, fetch `versions/<version>.wallets.json`, `versions/<version>.wallet_metrics.json` and `wallet_changes.json` too.
4. Check them before you use them. The sha256 of the version file must equal its entry in the manifest's `files`, its `about.version` must equal the manifest's `version`, and so must the `version` of the first entry in `changes.json`. Each wallet file must match its entry in `files` as well. On any mismatch keep the data you hold and try again after ten minutes.

The version an agent last saw is the exact way to ask what changed. Find that version in `changes.json` and read every entry above it. To ask what changed since a date, read every entry whose `date` is on or after that date. The last entry is the first version and lists every record as added, so a date on or before its `date` covers the whole history. Keep the version with every answer you give, so the next question can start from it.

## 4. Versions and dates

- A version is named by the day it was published: `YYYY-MM-DD`. A second version on the same day is `YYYY-MM-DD.2`, a third is `YYYY-MM-DD.3`. The history starts at version `2026-12-03`, the first publication.
- Order versions by their position in `changes.json`. Never sort the ids as strings: `.10` would sort before `.2`.
- Every change to the published content makes a new version. A rebuild with no change makes none. The wallet files of section 10 are published content too: a change to one of them makes a new version even when the evidence is the same.
- Content in a version file never changes once the feed has served it. The one exception so far is in the wallet files (section 10.5).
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
| `case` | boolean | True where the statement is about one case or incident: one prosecution, ransom, seizure, robbery, transfer or listing. False for a pattern, a rate, an estimate, a total or a count of several cases. The mark is the tracker's reading. A version published before the field existed has no `case`: read that as not marked. Never count the true ones as the number of cases that happened: the tracker holds only the ones its sources report. |
| `place` | object or null | The place the tracker files the record under: `id`, `name`, `countries` (array), `region` (string or null) and `border` (boolean). Most often where it happened or the area the source covers, and not always named in the statement. |
| `named` | array | Every country or region the statement names by a word in `place_names`, as `{ place, word }`: the entry in `place_names` and the word that matched. |
| `source` | string | The id of the one source. |
| `outcome_sources` | array | The ids of the sources that report what happened next in the case: a verdict, an appeal, an acquittal. Empty for most records. `grade` stays the grade of `source`. A version published before the field existed has none: read that as empty. |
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
| `records` | number | Records that cite it, as their source or as an outcome source. |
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
| `outcome_sources` | array | The ids of the sources for the reason, where it rests on a later ruling or report. |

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
| `wallets` | object | Only when the feed holds the wallet files of section 10: their `as_of`, `method_version` and `counts`, as the wallet files give them. |
| `files` | object | For each current file (`tracker.json`, the current version's file, `changes.json`, `records.csv`, `schema.json` and `guide.md`, and when the feed holds them the wallet files of section 10 with the current version's copies of two of them): `sha256` and `bytes`. Older version files are not listed. They never change once the feed has served them. |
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
| `wallets` | object | Only in a version whose wallet files differ from the version before it: `added` (ids of wallets new in `wallets.json`), `changed` (ids of wallets that changed) and `events` (ids of events new in `wallet_changes.json`), each in file order. See section 10.5. A version that changed no wallet file has no `wallets` field. |

In `fields`, each changed field is an object with `old` (the value before) and `new` (the value now). The compared fields of each kind:

- Records: `statement`, `groups`, `method`, `mechanism`, `second_mechanism`, `mechanism_for_group`, `step`, `figure`, `period`, `evidence_year`, `headline`, `caution`, `case`, `place` (its id), `named`, `source` and `outcome_sources`.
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
| `Case` | `yes` where `case` is true, or empty. |
| `Outcome sources` | The publisher, date and address of each source in `outcome_sources`, joined by `; `, or empty. |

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
> Tracker: PRAXIS. Terrorism Financing Tracker, edition of 25 December 2026, version <version>. https://www.emmanuelneneodjidja.org/praxis/financing/

Replace `<version>` with `about.version` of the file you read. For a record with a caution, the record line ends with the caution and its label, for example `Caution: contested, Estimates differ.`

## 10. Listed wallets

The feed also publishes the crypto addresses that an authority has listed for the groups the tracker covers, and what public chain data shows of each one. The tracker publishes only addresses an authority has listed, never addresses it infers. In this phase the authority is OFAC, the Office of Foreign Assets Control of the US Treasury, with its list of Specially Designated Nationals (SDN). No counterparty of a listed address, and no address found by tracing, reaches the feed.

| File | What it holds | Changes |
| --- | --- | --- |
| `wallets.json` | The register: one entry for each listed address, with its listing, its group and its freezes (section 10.2). | When a listing, a freeze or a check changes |
| `wallet_metrics.json` | The measures: what moved in and out of each traceable address, and totals for each OFAC entry (section 10.3). | When the chain data or the method changes |
| `wallet_changes.json` | The change log of the wallets: one event for each listing, correction, freeze and large movement, newest first (section 10.4). | When an event is found |
| `wallets.schema.json`, `wallet_metrics.schema.json`, `wallet_changes.schema.json` | A JSON Schema (draft 2020-12) for each of the three. | When the format changes |
| `versions/<version>.wallets.json`, `versions/<version>.wallet_metrics.json` | `wallets.json` and `wallet_metrics.json` as each version published them. They never change once the feed has served them, with one exception, on 26 December 2026 (section 10.5). `wallet_changes.json` keeps every event, so it has no copy. | Added once per version |

A manifest with no `wallets` field means the feed holds no wallet files yet.

Keep these rules in every answer you build from the wallet files.

- **Listed addresses only.** An address is in `wallets.json` because an authority listed it. Never present a wallet as the tracker's finding, and never add an address the files do not hold.
- **Every count and total is a floor.** OFAC says its digital currency address listings are not likely to be exhaustive (FAQ 562, https://ofac.treasury.gov/faqs/562). A group can use addresses no list names. Read every count and every total as at least that much, and never as the whole of a group's money.
- **Amounts are strings of digits in base units.** An amount is never a JSON number, because the largest totals pass what a JSON number holds exactly. Divide by ten to the power of the asset's `decimals` in `about.assets` of `wallet_metrics.json` for whole units. USDT has 6 decimals and TRX has 6, so `"2000000000"` in USDT is 2,000 USDT.
- **Dollars rest on one assumption.** A figure in US dollars assumes one USDT is one US dollar. Say so beside the figure. No other asset is given in dollars.
- **A figure is the tracker's measure.** OFAC lists an address. Every figure in `wallet_metrics.json` is the tracker's own measure of public chain data, made under the method in `method_version`. Cite it with the wallet's `id` or the entry's `entry_ref`, the file's `as_of` and `method_version`, and `about.cite` of the version you read it in (section 9). Never attribute a figure to OFAC.
- **A withheld figure is missing on purpose.** When `withheld` lists an asset for a wallet or an entry, the tracker publishes no figure for it, and `flows` holds no item for that asset. Never read the missing item as zero (section 10.3).

### 10.1 Times, rules and the method

- **L, the listing time,** is the start of the listing day in UTC: `listing.listed_on` at `00:00:00Z`. A transfer at L or later counts after L. OFAC publishes during the US working day, so a transfer made earlier on the listing day counts after L too.
- **F, the freeze time,** is the time of the first Tether `AddedBlackList` event for the address, in the USDT contract on Tron.
- **Days from L to F** are whole days, negative when Tether froze the address before the listing day (L), and `null` when Tether never froze it. Day 0 can fall hours before OFAC published, since L is the start of the day.
- **Counted assets.** On Tron the tracker counts USDT, known by its contract address alone, and TRX. A token from any other contract is spam, whatever its name.
- **Excluded transfers.** Zero-value transfers, transfers from lookalike addresses (an address made to look like one the wallet paid before, so that a later payment goes astray) and spam tokens are left out of the totals, the listing and freeze splits, the intra-cluster flows and the transfer counts, and are counted in `excluded`. Balances and the share denominator include the zero-value and lookalike transfers, and never spam.
- **Balances** count every transfer of the asset, zero-value and lookalike transfers included, and never spam. A TRX balance includes staked TRX. TRX voting rewards add to the balance and are left out of `total_in`, since no one sent them. Fees paid in TRX lower the balance and are left out of `total_out`.
- **Shares.** `share_out_before_listing` is the counted outflow before L over all the value of that asset that entered the wallet, zero-value and lookalike transfers and voting rewards included (never spam), so it never exceeds 1. `share_out_before_freeze` is the same before F, and `null` when Tether never froze the address. Both are rounded to four decimal places, and are `null` when nothing entered.
- **Transfers within one entry.** A transfer between two wallets of the same OFAC entry counts in each wallet's own totals, and in its `intra_cluster_in` or `intra_cluster_out`. The entry's totals in `entries` leave such transfers out, so nothing is counted twice. On an entry, `intra_cluster_in` and `intra_cluster_out` hold those transfers themselves, beside totals that already leave them out: never subtract them from an entry's totals.
- **The method version.** `method_version` names the method that made the figures, as three numbers such as `1.0.0`. Any change to a definition in this section gives a new method version, and every figure is computed again under it, history included. Compare figures only within one method version.

### 10.2 `wallets.json`

An object with `about` and `wallets`, the register in id order.

**`about`**

| Field | Type | Meaning |
| --- | --- | --- |
| `title` | string | The name of the file. |
| `publisher` | string | PRAXIS. |
| `format` | number | The format number of this file: 1. `wallet_metrics.json` has its own (2), and `wallet_changes.json` is an array with no `about`. |
| `as_of` | string | The time the data runs to, `YYYY-MM-DDTHH:MM:SSZ`. It is read from the data (the last block counted), so the same data always gives the same time. |
| `method_version` | string | The method of the figures (section 10.1). |
| `licence` | string | CC BY 4.0. |
| `licence_url` | string | Address of the licence. |
| `floor` | string | OFAC's warning that its listings are not likely to be exhaustive, in words. |
| `floor_url` | string | Address of OFAC FAQ 562. |
| `ofac_snapshot` | object | The SDN file the register was read from: `date_of_issue` (OFAC's date for the file), `sha256` (the hash of the file as downloaded) and `retrieved` (when it was downloaded). The tracker keeps its hash and date, never the file. |
| `counts` | object | `wallets` (every entry of the register), `listed`, `delisted` and `corrected` (by status), `traceable` (the addresses whose chain the tracker reads), `entries` (OFAC entries) and `groups` (tracker groups). Each is a floor. |

**Each item of `wallets`**

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | `W` and three or more digits. An id always names the same address and is never given to another. |
| `address` | string | The address for display: with its checksum capitals on an EVM chain, and as listed on every other chain. |
| `listed_as` | string | The address exactly as OFAC's file writes it. |
| `chain` | string | The chain the address belongs to, such as `tron`, `evm`, `bitcoin` or `monero`, or `unknown` when no chain fits. |
| `asset_codes` | array | The asset codes OFAC lists the address under, such as `TRX`, `USDT` or `XMR`. |
| `explorer_url` | string or null | The address in a public block explorer, where one is set for the chain. |
| `status` | string | `listed`, `delisted` or `corrected` (below). |
| `status_since` | string | The day the status began, `YYYY-MM-DD`. |
| `replaces` | string or null | For a wallet that corrects an earlier one, the id it replaces. |
| `replaced_by` | string or null | For a `corrected` wallet, the id of the wallet that replaces it. `null` for every other status. |
| `listing` | object | The listing (below). |
| `group` | string | The id of the tracker group the entry is filed under, as in `groups` of `tracker.json`. |
| `group_link` | object | How the entry leads to the group (below). |
| `traceable` | boolean | True when the tracker reads the address's chain and the address fits that chain's format. Only a traceable wallet has measures. |
| `untraceable_reason` | string or null | `privacy_coin` (a Monero address, whose transfers are hidden), `format_mismatch` (the address does not fit the chain of the code OFAC lists it under) or `not_covered_yet` (a chain the tracker does not read yet). `null` when `traceable` is true. |
| `freezes` | array | One object for each stablecoin issuer whose freezes the tracker reads for the address (below). Empty on chains other than Tron. |
| `last_checked` | string or null | When the tracker last read the address's chain data. `null` for a wallet that is not traceable. |

The statuses:

- `listed`: the address is on OFAC's list as published.
- `delisted`: OFAC took the address off its list on `status_since`. The wallet keeps its id and its history.
- `corrected`: OFAC rewrote the address, for example to fix a typing error. The old wallet is `corrected` and names the new one in `replaced_by`. The new wallet is `listed` and names the old one in `replaces`. Read the pair as one listing, and use the new address.

**`listing`**

| Field | Type | Meaning |
| --- | --- | --- |
| `authority` | string | `OFAC`. |
| `list` | string | `SDN`. |
| `entry_ref` | string | OFAC's reference of the entry that lists the address. |
| `entry_name` | string | The entry's name as OFAC writes it. For a person, the name and the reference are the only personal details the files hold. |
| `entry_type` | string | `entity`, `individual`, `vessel` or `aircraft`. |
| `programmes` | array | OFAC's sanctions programmes for the entry, such as `SDGT` and `FTO`. |
| `entry_url` | string | The entry on OFAC's sanctions search. |
| `listed_on` | string | The day OFAC listed the address, `YYYY-MM-DD`. |
| `listed_on_basis` | string | Where the day comes from: `ofac_action` (OFAC's Recent Actions page of that day names the address), `lists_history` (the first day a public daily extract of OFAC's address lists holds it) or `snapshot` (the first SDN file the tracker read that holds it). |
| `listed_on_exact` | boolean | True for `ofac_action`. Otherwise false, and the address was listed on that day or earlier. |
| `action_url` | string or null | OFAC's Recent Actions page of that day, for `ofac_action`. |

**`group_link`**

| Field | Type | Meaning |
| --- | --- | --- |
| `kind` | string | `entry` when the OFAC entry is the group itself, `linked` when OFAC links the entry to the group. |
| `relation` | string or null | For `linked`, OFAC's words for the link, such as "Providing support to". |
| `target_ref` | string or null | For `linked`, OFAC's reference of the entry it links to. |
| `target_name` | string or null | For `linked`, that entry's name. |

`group` is the tracker's filing of the entry, as a record's `groups` are (section 1). For a `linked` entry the filing rests on OFAC's link: quote `relation` and `target_name` when you repeat it.

**Each item of `freezes`**

| Field | Type | Meaning |
| --- | --- | --- |
| `token` | string | `USDT` or `USDC`. Only USDT is read in this phase. |
| `issuer` | string | `Tether` or `Circle`. |
| `state` | string | `frozen`, `released` or `none` (never frozen). |
| `since` | string or null | When the issuer set the state, `YYYY-MM-DDTHH:MM:SSZ`. `null` for `none`. |
| `tx` | string or null | The hash of the issuer's own transaction that set the state. It is never a transaction of the wallet. |
| `block` | number or null | Its block. |

### 10.3 `wallet_metrics.json`

An object with `about`, `wallets` (one item for each traceable wallet, in id order) and `entries` (one item for each OFAC entry with a traceable wallet).

**`about`**

| Field | Type | Meaning |
| --- | --- | --- |
| `format` | number | The format number of this file: 2, the format that has `withheld`. `wallets.json` is format 1. |
| `as_of` | string | The time the data runs to, as in `wallets.json`. |
| `method_version` | string | The method of every figure in the file. |
| `units` | string | How amounts are written, in words. |
| `usdt_dollars` | string | The assumption under a USDT figure shown in dollars, in words. |
| `floor` | string | OFAC's warning, in words. |
| `listing_time_rule` | string | The rule for L, in words. |
| `assets` | array | The counted assets, each with `asset`, `chain`, `contract` (the token's contract address, `null` for the chain's own coin), `decimals` and `confirmations` (how many blocks must follow a transfer before it counts). |

**Each item of `wallets`**

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | The wallet's `id` in `wallets.json`. |
| `method_version` | string | The method of its figures. |
| `window` | object | The span measured: `from` (the time of the first counted transfer, `null` when there is none), `to` (the end, the time of `as_of`), `from_block` and `to_block`. `from_block` is `null` when the first counted transfer is an incoming USDT transfer, whose source row gives no block (this holds for most wallets today); `from` always holds the time. |
| `listing_time` | string | L (section 10.1). |
| `listing_basis` | string | Where L comes from, as `listed_on_basis` in `wallets.json`. |
| `freeze_time` | string or null | F, or `null` when Tether never froze the address. |
| `days_listing_to_freeze` | number or null | Whole days from L to F, negative when Tether froze first. |
| `flows` | array | One object for each counted asset the wallet has moved, USDT first (below). An asset the wallet withholds has no item. |
| `withheld` | array | The assets whose figures the tracker withholds for this wallet, each an object with `asset` and `reason` (below). Empty when nothing is withheld. |
| `excluded` | object | The transfers left out (section 10.1), each a count: `spam_transfers`, `zero_value_transfers` and `lookalike_transfers`. |
| `cash_out` | array | The services where money left the chain, from a labelled list. Each item names the `service`, the `label_source`, when the label was read (`label_retrieved`), the `asset`, the `amount` and its `share`. Empty until service labels are added. |
| `provenance` | object | Where the figures come from: `source` (the chain data service), `retrieved` (when it was read) and `inputs_sha256` (a hash of the raw inputs, so a rerun can be checked). |

**Each item of `flows`**

| Field | Type | Meaning |
| --- | --- | --- |
| `asset` | string | The counted asset, such as `USDT` or `TRX`. |
| `total_in` | string | The sum of counted transfers in. Voting rewards are left out. |
| `total_out` | string | The sum of counted transfers out. Fees are left out. |
| `balance_now` | string | The balance at the end of `window`. A TRX balance includes staked TRX. |
| `balance_at_listing` | string or null | The balance just before L. |
| `out_before_listing` | string or null | Counted transfers out before L. |
| `out_after_listing` | string or null | Counted transfers out at L or after. |
| `in_after_listing` | string or null | Counted transfers in at L or after. |
| `balance_at_freeze` | string or null | The USDT balance just before F: the amount Tether froze. `null` for TRX and for a wallet Tether never froze. |
| `destroyed` | string or null | USDT that Tether destroyed at the address. `null` for TRX. |
| `share_out_before_listing` | number or null | The share that left before L (section 10.1). |
| `share_out_before_freeze` | number or null | The share that left before F (section 10.1). |
| `intra_cluster_in` | string | On a wallet, the part of `total_in` that came from another wallet of the same OFAC entry. On an entry, the transfers between the entry's own wallets, which its `total_in`, `total_out`, splits, `transfers_in` and `transfers_out` already leave out: do not subtract it from the entry's `total_in`. |
| `intra_cluster_out` | string | On a wallet, the part of `total_out` that went to another wallet of the same entry. On an entry, the same transfers as `intra_cluster_in`, which the entry's other totals already leave out: do not subtract it from the entry's `total_out`. |
| `transfers_in` | number | How many counted transfers came in. |
| `transfers_out` | number | How many counted transfers went out. |

**Each item of `entries`**

| Field | Type | Meaning |
| --- | --- | --- |
| `entry_ref` | string | OFAC's reference of the entry. |
| `entry_name` | string | Its name as OFAC writes it. |
| `group` | string | The tracker group it is filed under. |
| `wallets` | array | The ids of its traceable wallets. |
| `traceable_wallets` | number | How many traceable wallets it has. |
| `frozen_wallets` | number | How many of them Tether froze. |
| `median_days_listing_to_freeze` | number or null | The median of `days_listing_to_freeze` over its frozen wallets. `null` when none was frozen. |
| `flows` | array | Totals for each asset, in the form of a wallet's `flows`, with transfers between the entry's own wallets left out. An asset the entry withholds has no item. |
| `withheld` | array | The assets whose figures the tracker withholds for this entry, in the form of a wallet's `withheld`. An entry withholds an asset when any of its wallets does. |

**Each item of `withheld`**

| Field | Type | Meaning |
| --- | --- | --- |
| `asset` | string | The asset whose figures are withheld, at most once in an array. Any counted asset can be named; every version withholds `TRX`. |
| `reason` | string | Why. `not_published`: the tracker publishes no figure for the asset. `inflow_not_listed`: the data source does not list some transfers into the address, such as TRX sent to the address inside other parties' contract calls, so the TRX history does not reconcile with the chain and the tracker withholds the TRX figures. USDT is listed in full and stays published. |

A withheld asset has no item in `flows` for that wallet or its entry. Read the absence as "withheld", never as zero.

### 10.4 `wallet_changes.json`

An array of events, newest first, as `changes.json` is ordered. It has no `about`, so it holds no format number. An event id names the same event for good.

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | `E` and three or more digits. |
| `type` | string | What happened (below). |
| `time` | string | When: a day, `YYYY-MM-DD`, or a time, `YYYY-MM-DDTHH:MM:SSZ`. |
| `time_precision` | string | `day` or `second`. A day is the whole day: never read it as its first second. |
| `wallet` | string or null | The wallet's id. `null` for `amended`, which concerns the whole entry. |
| `related_wallet` | string or null | For `corrected`, the id of the wallet it replaces. |
| `entry_ref` | string | OFAC's reference of the entry. |
| `group` | string | The tracker group. |
| `asset` | string or null | The asset the event concerns, `null` when it concerns none. A `frozen` event gives `USDT` and a `null` `amount`. |
| `amount` | string or null | An amount in base units. Given for `outflow` events and `null` for the others. |
| `dormant_days` | number or null | For `reactivated`, the gap in whole days between the transfer out and the transfer out before it, or the first counted transfer if the wallet had never sent. |
| `tx` | string or null | For `frozen`, `released` and `destroyed`, the hash of Tether's own transaction. |
| `block` | number or null | Its block. |
| `source` | string | Where the event comes from: `ofac_action`, `lists_history` or `snapshot` (as in `listed_on_basis`), `usdt_contract` (Tether's events on the USDT contract) or `chain` (the wallet's own transfers). |
| `source_url` | string or null | The page behind the event, such as OFAC's Recent Actions page. |
| `detected` | string | The day the tracker found the event. It can be later than `time`. |

The types:

- `listed`: OFAC listed the address.
- `amended`: OFAC changed the entry: its name, programmes, links or addresses.
- `corrected`: OFAC rewrote an address. `wallet` is the new wallet and `related_wallet` the old one.
- `delisted`: OFAC took the address off its list.
- `frozen`, `released` and `destroyed`: Tether froze the address, released it, or destroyed the USDT it held.
- `outflow`: a counted transfer out at or above a set size, with its `asset` and `amount`.
- `reactivated`: a counted transfer out of the wallet itself, made at least 90 days after its previous counted transfer out (or after its first counted transfer, if it had never sent). Transfers in never make one and never reset the count. `dormant_days` is that gap in whole days. The tracker publishes no `reactivated` events.

`outflow` and `reactivated` events hold no transaction hash, so they lead no reader to a counterparty.

### 10.5 The wallet files and versions

- The wallet files share the tracker's version line. A change to one of the three data files makes a new version, even when the evidence is the same. A run that moves only `as_of` and the check times makes a new version too.
- The three schemas change with the format, as `schema.json` does, and make no version on their own.
- The change entry of a version whose wallet files differ from the version before has a `wallets` field (section 5.14). `added` lists the wallets new in `wallets.json`, `changed` the wallets that changed, and `events` the events new in `wallet_changes.json`, each in file order. A wallet has changed when a field of its entry in `wallets.json` other than `last_checked` changed, or a field of its entry in `wallet_metrics.json` other than `window.to`, `window.to_block` and `provenance`. What follows from the wallets, `about` and `entries`, is not listed: compare the version copies.
- A wallet id and an event id, once published, stay in every later version. The exception is the two `reactivated` events taken out on 26 December 2026.
- **The exception of 26 December 2026.** From feed version 2026-12-26 the tracker publishes no TRX figures and no `reactivated` events. Both were taken out of the copies of every earlier version as well, and the two events out of `changes.json`, so a `versions/<version>.wallet_metrics.json` you saved before that day differs from the one served now. No USDT figure changed.
- To check a wallet file, compare its sha256 with its entry in the manifest's `files`. The manifest also gives the wallet files' `as_of`, `method_version` and `counts` under `wallets`.

### 10.6 The ISIL-K figures checked against Chainalysis

When OFAC listed the ISIL-K addresses on 1 July 2026, Chainalysis published totals for them (https://www.chainalysis.com/blog/isis-designation-crypto-addresses-july-2026/). The tracker rebuilt its own totals from public chain data under method 1.0.0, with chain data read to 11 December 2026 (feed version 2026-12-12). Chainalysis states no method, no end date, and no rule for transfers between the listed addresses, so the table compares what both state. The tracker's column is in USDT; read it in dollars only by taking one USDT as one dollar.

| Measure | Chainalysis | The tracker | Gap |
| --- | --- | --- | --- |
| Addresses | 134: 131 on Tron, 3 on Monero | 131 on Tron and 3 on Monero, all listed. One Monero address OFAC wrote wrongly in July and corrected on 9 September 2026 stays in the register as corrected. | None. |
| Received | Over $1.4 million since 2023 | 1,402,013.83 USDT from addresses outside the 131, the first on 11 May 2023 | None. |
| Sent | Over $880,000 | 863,743.61 USDT to addresses outside the 131 | About 16,300 USDT less. The addresses also sent TRX, which the tracker gives in no dollar figure, and the TRX figures of this entry are withheld (section 10.3). Chainalysis may count TRX in dollars. The tracker cannot check it. |
| Transfers between the 131 | Not stated | 1,122,617.84 USDT, left out of both totals above | Counted in, received would be 2,524,631.68 USDT. Only the total without them fits the 1.4 million figure. |
| Tether freezes | All 131 Tron addresses frozen | 131 of 131 frozen on 1 July 2026, between 08:00:42 and 08:58:18 UTC, the listing day | None. |
| Amount frozen | Not stated | 536,905.22 USDT at the freezes; 538,270.22 USDT held on 11 December 2026, since a frozen address can still receive; none destroyed | No figure to compare. |
| Left out | Not stated | 1,328 spam token transfers and 9 zero-value transfers | No figure to compare. |

## 11. Search API and MCP

A search API and an MCP server are planned. Their addresses go here when the service is live (no address yet).
