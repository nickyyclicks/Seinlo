# Seinlo data architecture (Phase 11, December 2026)

Seinlo does not depend on the KVK API or on OpenStreetMap. An agency presses **Zoek nieuwe bedrijven**
(once a week); Seinlo then searches the web for companies that fit the agency, reads each company's own
website and only keeps companies that prove on that website that they are a real company. Every fact
records where it came from.

The legal reasoning behind the source choice is in `docs/research/data-sources-legal-assessment.md`.

## Sources

| Source | Id | What Seinlo uses it for | Licence and rules | Status |
| --- | --- | --- | --- | --- |
| Web search (Claude Haiku 5.5 with Anthropic's web search tool) | `websearch` | Finding candidate companies (name and website) that fit the agency's profile and area. Nothing a search result says is stored as a fact | Paid API under Anthropic's commercial terms; data is not used for training. Directory and review sites are blocked, search results are treated as data, not instructions | Active |
| Company websites | `website` | Everything Seinlo knows about a company: KVK number, address, company form, sectors, services, social media, technologies, contact routes (present or not, never the numbers), signals | Up to 10 pages per company, only its own site; robots.txt respected (user agent SeinloBot); a site that says it does not want sales approaches is skipped | Active |
| PDOK Locatieserver | `pdok` | Checking that the postcode + house number on the website is a real Dutch address, and adding street, place, municipality, province and coordinates | BAG data, public domain. Free, no key | Active |
| Seinlo | `seinlo` | Marks Seinlo sets itself, such as "wil niet benaderd worden" | Internal | Active |
| TenderNed | `tenderned` | Public tenders (optional extra source) | Open data | Planned |
| GLEIF | `gleif` | LEI numbers and legal names for larger companies (optional enrichment) | CC0 | Planned |
| OpenStreetMap | `osm` | Not used any more (Phase 11). Retired row so old history still has a name | | Retired |
| KVK | `kvk` | Not used (Phase 10). Retired row so old history still has a name | | Retired |

## How a search works

```
"Zoek nieuwe bedrijven"  ->  claim_discovery_run (database: once a week, one at a time, max 3 tries)
   -> Claude Haiku searches the web: about 40 candidates (name + website) in the agency's sectors and provinces,
      leaving out websites the agency already has, do-not-contact companies and sites skipped in the last 90 days
   -> for each candidate (3 at a time), read up to 10 pages of its own website and check, in this order:
        1. does not refuse sales approaches ("acquisitie niet op prijs gesteld")
        2. shows a KVK number (8 digits)
        3. shows a Dutch address (street, house number, postcode, place)
        4. is not clearly a one-person business (lenient: says "eenmanszaak", or writes only as "ik" with no team and no B.V./V.O.F.)
        5. the address exists at PDOK and lies in the agency's provinces
      a candidate that fails is remembered in discovery_skipped_domains with the reason
   -> record_company_facts (source website) + a "profile" snapshot (services, socials, technologies, contact routes)
   -> signal detection on the new companies, scoring, and the best ones with at least one open signal become leads
      (10 for Freelancer, 15 for Bureau), linked to the search through leads.discovery_run_id
```

The search runs on the server after the button responds (Next.js `after()`); the page asks for news every few seconds.
A search that finds nothing (status `empty`) or fails does not use up the week; a search running longer than 15 minutes
counts as failed. Costs: one Claude Haiku conversation with at most 8 web searches per click (a few cents).

Old leads are not checked in the background. The company page has **Controleer website opnieuw** (once a week per
company): it reads the website again, updates the signals and the score.

Code:

- `src/lib/ai/find-companies.ts`: the Claude Haiku search (web search tool, blocked directories, JSON answer).
- `src/lib/discovery/site.ts`: reads a company website (robots.txt, up to 10 pages).
- `src/lib/discovery/read-company.ts`: finds KVK number, addresses, company form, one-person signs and the profile in those pages (pure code).
- `src/lib/discovery/check.ts`: the five checks above and the facts to store (pure code).
- `src/lib/discovery/run.ts`: the whole search; `status.ts`: what the Vandaag page shows.
- `src/lib/data/pdok.ts`: PDOK address lookup (pure code, fetch passed in).
- `src/lib/data/facts.ts`: the shared company facts and their validation.
- `src/lib/scoring/engine.ts`: scores the companies of a search and adds the leads.
- `src/app/app/search-actions.ts`, `SearchControl.tsx`: the button. `src/app/app/leads/[id]/refresh-actions.ts`, `RefreshButton.tsx`: checking one company again.
- Database: `supabase/migrations/20261219000000_live_discovery.sql`.

### When something is unavailable

- Claude or web search unavailable: the search is marked failed with a Dutch message and does not count for the week.
- A website does not answer: that candidate is skipped this time and may come back in a later search. A website that asks bots not to read it (robots.txt) is remembered and left out for 90 days.
- PDOK unreachable: the address cannot be checked, so the candidate is skipped this time (not remembered as skipped).
- Companies already stored stay usable with what is known. Unknown sector or size count as neutral in the score.

## The company record

One row per real company in `companies`, with Seinlo's own id (a UUID). No column is tied to one source.

- Identity: `name`, `name_normalized`, and identifiers in `company_identifiers`: `domain`, `kvk` (as shown by the company itself),
  `lei`, `tenderned`. Each identifier records its source. Two different KVK numbers or LEIs are never merged;
  look-alikes go to `company_duplicate_candidates` for review.
- Place: `street`, `house_number`, `postcode`, `city`, `municipality`, `province`, `latitude`, `longitude`, from the website and checked at PDOK.
- Kind: `sectors` (Seinlo's own sector ids from the words on the website, see `src/lib/scoring/dictionaries.ts`), `sector_group` (A to X, for anonymous statistics), `legal_form`.
- Size: `size_band` (zzp, klein, mkb, middel, groot), optional.
- Contact rule: `do_not_contact` with reason and date. Seinlo never drafts messages or website checks for these companies; the database blocks it too, and searches leave them out.
- Provenance: `sources`, `field_sources` (per field: which source and when), `needs_reverification`.
- The website profile (services, social media pages, technologies, which contact routes exist) is kept as a snapshot of kind `profile`, so it has its own history and is never mixed with facts.

A record may be incomplete. A new company needs a name plus one way to recognise it again.

## What happened to the OpenStreetMap data (migration `20261219000000_live_discovery.sql`)

1. Companies that only OpenStreetMap knew and that no agency uses are deleted.
2. For companies an agency does use: the company, its name and the agency's own work stay; every field that came from
   OpenStreetMap is emptied, OpenStreetMap snapshots, history and ids are removed, and the company is marked
   `needs_reverification`. "Controleer website opnieuw" fills it in again from the company's own website.
3. The OpenStreetMap source is retired; `osm` is no longer an allowed identifier or snapshot kind.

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

## Scoring and signals

- Sector fit: the agency's typed sectors are matched to Seinlo sector ids; a company's sectors come from the words on its own website.
- Size fit: `size_band` when known; unknown gives the neutral score.
- Growth signal: a bigger size band or a move, from any source (each change names its source), plus the website signals.
- Outreach fact sheet: name, place, kind of business, website and the open signals.
- Statistics: sector group (A to X) and size band, as recorded when a lead was won or lost.

## Tests

`npm test` builds the pure code and runs every file in `tests/logic` and `tests/db`. Among other things they check: reading
KVK numbers and addresses from websites, the one-person rule and the "no sales approaches" opt-out, the PDOK check, the
once-a-week search rule, the removal of OpenStreetMap data, the KVK data rule, do-not-contact, and that each agency only
sees its own data. The web search itself is not part of the tests (it costs money and the answers change).
