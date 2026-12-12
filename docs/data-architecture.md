# Seinlo data architecture (Phase 10, December 2026)

Seinlo does not depend on the KVK API. Companies are found and described with open sources, every
fact records where it came from, and no part of the app assumes a company has a KVK number.

The legal reasoning behind the source choice is in `docs/research/data-sources-legal-assessment.md`.

## Sources

| Source | Id | What Seinlo uses it for | Licence and rules | Status |
| --- | --- | --- | --- | --- |
| OpenStreetMap (Overpass API) | `osm` | Finding businesses per municipality: name, category, location, address, website | ODbL 1.0. Credit "© OpenStreetMap-bijdragers" with a link wherever OSM facts are shown. OSM-derived data stays in its own records (snapshots with source `osm`) so it can be shared under the ODbL if anyone asks. Public Overpass server: light use, one municipality per query, backs off when busy (`OVERPASS_URL` can point to another server) | Active |
| PDOK Locatieserver | `pdok` | Postcode, point and municipality to place, municipality and province; municipality name to its official code | BAG data, public domain. Free, no key | Active |
| Company websites | `website` | Signals (speed, SEO, vacancies, growth) and facts a company states itself; for now the KVK number shown on its own site | robots.txt respected; only the company's own pages | Active |
| Seinlo | `seinlo` | Marks Seinlo sets itself, such as "wil niet benaderd worden" | Internal | Active |
| TenderNed | `tenderned` | Public tenders (optional extra source) | Open data | Planned |
| GLEIF | `gleif` | LEI numbers and legal names for larger companies (optional enrichment) | CC0 | Planned |
| KVK | `kvk` | Not used. Kept as a retired row so old history still has a name | | Retired |

Phone numbers, e-mail addresses and opening hours from OpenStreetMap are dropped on purpose: they
can point to a person and Seinlo does not need them.

## How data flows

```
discover (source)  ->  fetch one company  ->  validate (facts.ts)  ->  add place (PDOK, optional)
                                                                          |
                         record_company_facts (database, one transaction per company)
                         - recognise the company (identifiers, then name + postcode, then name within 150 m)
                         - fill or change fields, never erase a known value with an empty one
                         - keep the raw record as a snapshot (only when it changed)
                         - log every changed field with old and new value and its source
                         - remember per field which source gave it (field_sources)
```

Code:

- `src/lib/data/source.ts`: the contract every source implements (`discover`, `fetch`, cost).
- `src/lib/data/sources/osm.ts`: the OpenStreetMap source and the tag-to-facts mapping.
- `src/lib/data/sources/index.ts`: the list of sources the import job can run, with the query each accepts.
- `src/lib/data/pdok.ts`: PDOK lookups (pure code, fetch passed in).
- `src/lib/data/facts.ts`: the shared company facts and their validation.
- `src/lib/data/pipeline.ts`: the import pipeline, independent of the database (tested on its own).
- `src/lib/data/ingest.ts`: the pipeline wired to Supabase and PDOK; every run is logged in `job_runs`.
- `src/app/api/jobs/ingest/[source]/route.ts`: one import job for every source.
- `src/lib/signals/engine.ts`: after each website check, the KVK number a site shows is recorded as an identifier with source `website`.

Run an import: `POST /api/jobs/ingest/osm` with `{"gemeente": "Groningen", "sectors": ["bakkerijen"], "max": 100}`
and `Authorization: Bearer <CRON_SECRET>` (a local dev server also accepts calls from the same computer).
Leave out `sectors` to search every sector Seinlo knows.

### When a source is unavailable

- OpenStreetMap busy: Seinlo waits and asks again twice, then stops the run with a clear message. Nothing already stored changes.
- PDOK unreachable: companies are stored without a place; a later run adds it.
- One company fails to save: it is reported in the run; the others are stored.
- Companies always stay usable with what is known. Unknown sector or size count as neutral in the score.

## The company record

One row per real company in `companies`, with Seinlo's own id (a UUID). No column is tied to one source.

- Identity: `name`, `name_normalized`, and any number of identifiers in `company_identifiers`:
  `osm` (`node/123`, `way/…`, `relation/…`), `domain`, `kvk` (only as shown by the company itself),
  `lei`, `tenderned`. Each identifier records its source. Two different KVK numbers or LEIs are never merged;
  look-alikes go to `company_duplicate_candidates` for review.
- Place: `street`, `house_number`, `postcode`, `city`, `municipality`, `province`, `latitude`, `longitude`. All optional.
- Kind: `sectors` (Seinlo's own sector ids, see `src/lib/scoring/dictionaries.ts`), `sector_group` (A to X, for anonymous statistics), `category_tags` (the raw source categories, such as `osm:shop=bakery`).
- Size: `size_band` (zzp, klein, mkb, middel, groot), optional.
- Contact rule: `do_not_contact` with reason and date. Seinlo never drafts messages or website checks for these companies; the database blocks it too.
- Provenance: `sources` (every source that contributed), `field_sources` (per field: which source and when), `needs_reverification`.
- Old columns `sbi_codes`, `main_sbi`, `employees`, `registered_on` are kept but emptied of KVK data; no code reads them for scoring.

A record may be incomplete. A new company needs a name plus one way to recognise it again: an
identifier, a website, a postcode or a location. An update from a source may come without a name.

## What happened to the KVK data (migration `20261218000000_source_independent.sql`)

KVK data was used under KVK's test environment or a trial key; Seinlo no longer has a basis to keep
it for several agencies (see the legal assessment). The migration therefore:

1. Deletes all test data (fictional KVK test companies) with their snapshots, signals and scores.
2. Deletes companies that only KVK knew and that no agency uses (no lead, not tracked, no website check).
3. For companies an agency does use (as a lead, tracked or with a website check):
   - keeps the company and the agency's own work: pipeline status, notes, deal value, events, messages, website checks;
   - keeps the name, marked `needs_reverification` with source `kvk`, so the agency still recognises its lead. The next
     time OpenStreetMap or the company website gives a name, the mark is cleared and the source changes;
   - keeps the website only when Seinlo saw it working itself (a website check or a website signal);
   - removes every other KVK fact (KVK number, branch number, legal form, SBI codes, employees, registration date, address, place),
     all KVK snapshots and history, KVK identifiers, KVK signals and stored scores (they used KVK facts; scores are recalculated).
4. Turns KVK's "no unsolicited advertising" mark into Seinlo's own `do_not_contact` mark, so those companies stay protected.
5. Removes sector, size and province from earlier won/lost records of these companies (they came from KVK).
6. Drops the columns `kvk_number` and `non_mailing`, marks the KVK source as retired.

Older migration files are not edited: they are the history of the database and must stay as they ran.

## Scoring and signals without KVK

- Sector fit: the agency's typed sectors are matched to Seinlo sector ids; a company's sectors come from its sources (OpenStreetMap tags today).
- Size fit: `size_band` when known; unknown gives the neutral score.
- Growth signal: a bigger size band or a move, from any source (each change names its source), plus the website signals.
- Outreach fact sheet: name, place, kind of business, website and the open signals. No KVK facts.
- Statistics: sector group (A to X) and size band, as recorded when a lead was won or lost.

## Tests

`npm test` builds the pure code and runs every file in `tests/logic` and `tests/db`. The database
tests run all migrations on an in-memory Postgres (PGlite) and check, among other things: a company
without a KVK number, discovery through OpenStreetMap, several sources on one company, records that
stay usable when a source is down, the KVK data rule above, do-not-contact, and that each agency only
sees its own data.
