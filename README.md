# Seinlo

Seinlo tells Dutch marketing agencies and freelancers which local companies need marketing help right now, explains why, and helps them start the conversation.

- **App:** Next.js (App Router), plain CSS with the Seinlo design system (`seinlo-design/`, `src/app/styles/`).
- **Database and login:** Supabase (EU region). Database changes live in `supabase/migrations/`.
- **Hosting:** Hostinger Web App (Node.js), deployed from this GitHub repo.

## Run it on your computer

1. Copy `.env.example` to `.env.local` and fill in the Supabase values.
2. `npm install`
3. `npm run dev` and open http://localhost:3000

## Set up Supabase (once)

1. Create a project at supabase.com. Choose region **Central EU (Frankfurt)**.
2. Open **SQL Editor**, paste the contents of every file in `supabase/migrations/` (oldest first) and click **Run**.
3. **Authentication → URL Configuration:** set *Site URL* to your live address (for example `https://seinlo.nl`) and add `http://localhost:3000/**` and `https://YOUR-DOMAIN/**` under *Redirect URLs*.
4. **Authentication → Email Templates → Confirm signup:** change the link to
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
5. **Project Settings → API:** copy the *Project URL* and the *anon public* key into `.env.local` (and into Hostinger, below).

## Deploy on Hostinger

1. hPanel → **Websites → Create site → Web App → GitHub**, pick this repository and the `main` branch.
2. Framework: **Next.js**. Build command `npm run build`, start command `npm start`, Node.js 22.
3. Add the environment variables from `.env.example` with your real values.
4. Deploy. Every push to `main` deploys again.

## Agency profile (Phase 2)

New agencies land on `/app/welkom`. Seinlo reads their homepage and up to four pages about services, approach and contact (`src/lib/web/read-site.ts`, which refuses internal addresses), and Claude proposes services, audience, positioning, tone of voice, region and an ideal customer (`src/lib/ai/analyse-agency.ts`). Every finding comes with a literal quote; the server checks each quote against the page text and marks anything it cannot find. The agency reviews and edits everything before it is saved in `agency_profiles`. Each analysis, with the pages it used, is kept in `agency_analyses` (at most 10 per agency per day).

Later phases read the profile with `profileFromRow`, `searchProvinces` and `profileForPrompt` in `src/lib/agency-profile.ts`.

Needs `ANTHROPIC_API_KEY` (server only). Without it the analysis is switched off and agencies fill in the profile themselves.

## Company data (Phase 3)

One central company database, filled by data sources that all deliver the same shape (`src/lib/data/`):

- `source.ts`: the contract a source implements (search cheaply, fetch one company, say what a fetch costs).
- `facts.ts`: the shared company facts, their validation (KVK number, postcode, SBI codes, domain) and name normalisation.
- `ingest.ts`: runs a source, skips companies fetched recently, adds the province from PDOK (free government postcode service) and stores each company through `record_company_facts`. Every run is logged in `job_runs`.
- `sources/kvk.ts`: the first source, the KVK Handelsregister.

In the database (`20261212000000_company_data.sql`): `companies` (one row per real company), `company_identifiers` (KVK number, branch number, website domain: how duplicates are recognised), `company_snapshots` (the raw record from each source, kept only when it changed), `company_field_changes` (every changed field with old and new value), `company_duplicate_candidates` (look-alikes kept for review, never merged automatically), `data_sources` and `postcode_areas`. Two different KVK numbers are never merged. A missing value never erases a known one.

**KVK** (checked 11 December 2026 on developers.kvk.nl and with live calls): Zoeken is free, Basisprofiel costs EUR 0.02 per call, the subscription EUR 6.40 per month; at most 300,000 calls per month and 100 per second. Zoeken cannot filter on registration date, so Seinlo has no "new registrations" signal (that would need the KVK Mutatieservice, EUR 1,279 per year; decided against on 11 December 2026). Without `KVK_API_KEY` Seinlo uses KVK's public test environment with fictional companies; that data is stored with `is_test`, is never shown to users and can be removed with `delete_test_company_data()`. Companies with KVK's `indNonMailing` ("no unsolicited advertising") are stored as `non_mailing`; Seinlo must never draft outreach to them.

**KVK terms** (Gebruiksvoorwaarden 2021 and the API agreement, read 11 December 2026). Rules the app must keep:
- Wherever KVK data is shown, show the date it was fetched and the sentence "Voor actuele informatie met juridische derdenwerking dient u altijd het Handelsregister te raadplegen."
- Never suggest Seinlo works for, with or on behalf of KVK, and never use the KVK logo.
- Never make data searchable by a person's name.
- Respect the non-mailing indicator (the agreement names post and door-to-door; Seinlo skips these companies for all outreach).
- KVK numbers and addresses of sole traders (eenmanszaken) count as personal data under the GDPR.
- Open legal question, not yet answered: the database conditions (art. 7) do not allow serving several customers from one own collection of KVK data. KVK suspended enforcing them in July 2021 pending a court case. Get legal advice before using real KVK data for multiple agencies.
- Court case status (from the owner's own research, December 2026, not checked by a lawyer): in 2021 the first court ruled KVK has no database right; in October 2024 the appeal court Arnhem-Leeuwarden reopened the question; on 20 January 2026 it referred questions to the EU Court of Justice. No answer is expected before 2027, and art. 7 stays unenforced until the final ruling. If KVK wins, Seinlo needs a separate arrangement with KVK. Every fact in Seinlo records its source, so KVK data can be replaced by other sources if needed.

Run an import: `POST /api/jobs/ingest/kvk` with `{"plaats": "Groningen", "max": 25}` and `Authorization: Bearer <CRON_SECRET>` (a local dev server also accepts calls from the same computer).

## Signals (Phase 4)

A signal is one finding about one company, always with: the company, type, detection date, evidence (each item with a code, a label and often a link), source name and source URL, a confidence from 0 to 1, and metadata. Code in `src/lib/signals/`.

- `inspect.ts`: reads a company website politely: robots.txt first (if the site asks bots not to read it, Seinlo stops), then the homepage, the http-to-https redirect, the sitemap and the careers page. At most about 6 requests per company. Optional Google PageSpeed score with `PAGESPEED_API_KEY` (without a key Google's shared quota is usually used up).
- `detectors/`: one file per signal. Adding a signal = one new file plus one line in `registry.ts`.
  - `website-health` (badge Websiteprobleem): unreachable, broken certificate, no https, not mobile friendly, slow, very heavy page, outdated copyright year.
  - `seo-basics` (badge Vindbaarheid): hidden from Google, no title, no description, no main heading, plus minor items (sitemap, language, structured data, image descriptions).
  - `marketing-vacancy` (badge Vacature): marketing roles on the company's own careers page. Job boards have no allowed open API, so they are not used.
  - `growth` (badge Groei): more employees in the KVK history (at least 2 and 20% within a year), a move, a new location page on the website, growth phrases, several open jobs.
- `engine.ts`: picks companies not checked in the last 7 days, keeps a website snapshot only when it changed, runs the detectors and stores results through `record_signal` / `close_signals`. The same finding seen again only refreshes `last_seen_at`; a changed finding replaces the old one, which stays as history; a problem that is gone is closed.

Run: `POST /api/jobs/signals` with `{"max": 25}` (same permission rules as the import).

## Lead scoring (Phase 5)

Every score is calculated by fixed rules, not by AI, so the same facts always give the same score and every point has a written reason (`src/lib/scoring/score.ts`, method `v1`):

| Part | Max | How |
| --- | --- | --- |
| Signals | 50 | per signal: weight of the type × fit with the agency's services × confidence × freshness (halves after 30 days for vacancies and website problems, 45 for SEO, 90 for growth); combined so extra signals add less and less |
| Fit | 30 | sector 15 (agency sectors matched to KVK SBI codes, `dictionaries.ts`), company size 10, location 5 |
| Evidence | 15 | number of signal types, independent sources and evidence items |
| Feedback | -5 to +5 | the agency's thumbs up/down on earlier leads with the same signal types |

Never a lead: inactive companies, companies with the KVK non-mailing mark, companies outside the agency's provinces, the agency itself, companies without current signals. Every score (also excluded ones) is stored in `lead_scores` with its parts and explanation. Companies scoring 55 or more go on today's list: at most 5 a day (freelancer and trial) or 25 (agency), within the monthly limit. Thumbs up/down are stored in `lead_feedback` with the score they were given on.

Run: `POST /api/jobs/score` (optionally `{"agencyId": "..."}`; `{"includeTest": true}` scores test companies without making leads).

## Leads and pipeline (Phase 6)

- **Vandaag** (`/app`): today's recommended leads, each linking to its company page.
- **Leads** (`/app/leads`): every lead the agency ever got, with search (company, place, reason; accents ignored), filters (status, signal, "Opgepakt door mij" for teams), sorting (score, newest, last updated, name) and 50 at a time. Filters live in the web address, so a filtered list can be bookmarked or shared with a colleague.
- **Company page** (`/app/leads/[id]`): why the company is interesting and how the score was built, current and earlier signals with links to every piece of evidence, the company timeline (signals found and gone, KVK changes, every pipeline step and who did it), company details with the KVK fetch date and mandatory sentence, a warning for the non-mailing mark, and the pipeline card: status, who picks it up, deal value when won, notes, thumbs up/down.
- **Pijplijn** (`/app/pijplijn`): Nieuw, Benaderd, Gesprek, Gewonnen, Verloren. Each card has a menu to move it to another step (works with keyboard and touch).

Each agency only ever sees and changes its own leads; the same company can be a lead for two agencies, each with its own status. The database (`20261214000000_crm.sql`) records every status change, assignment and deal value in `lead_events` with who did it; users cannot write or edit that history. A lead can only be given to someone in the same agency. Code: `src/lib/leads.ts` (loading), `src/lib/leads-shared.ts` (filters, sorting, timeline), `src/app/app/leads/actions.ts` (saving).

## Outreach drafts (Phase 7)

On each company page, **Eerste contact** writes four things for that one lead: a short explanation of why the company is relevant now (for the user), a first message with subject line, a follow-up and a short call script. Each comes in a je version and a u version; the toggle switches instantly. Everything can be edited, saved and copied. Seinlo never sends anything and there is no bulk sending: people copy the text and send it themselves.

How it stays honest:
- Claude (`claude-opus-5-5`) only gets a numbered fact sheet built from the lead's open signals, their evidence and a few KVK facts (`src/lib/outreach/facts.ts`), plus the sender's profile. It must cite the facts it used.
- The server checks every draft (`src/lib/outreach/check.ts`): unknown fact ids, numbers or websites not in the facts, sales clichés and promised results, exclamation marks, emoji, long dashes, placeholders like [naam], je and u mixed up, and length. If anything is flagged, Claude gets one more try with the problems listed; whatever is still flagged is shown above the draft. The facts used are listed under the draft with links.
- No drafts for companies with the KVK non-mailing mark (checked in the server action and again by the database), and none for leads without an open signal.

Writing style: **Profiel → Schrijfstijl** stores the default je or u, a few words about the tone, and optionally a message the user wrote themselves; Claude follows its sentence length and word choice but not its content. Limits: Freelancer and trial 50 drafts per month per agency, Bureau unlimited, and at most 25 per person per day. Database: `20261215000000_outreach.sql`. Code: `src/lib/outreach/`, `src/app/app/leads/[id]/Outreach.tsx` and `outreach-actions.ts`.

## Website checks (Phase 8)

**Checks** in the app menu (`/app/websitechecks`), or the **Websitecheck** card on a company page, runs a real check of a prospect's homepage and gives a public link to a report in the agency's own logo and colour. Seinlo sends nothing; the user shares the link themselves.

What is measured (`src/lib/audit/`), with no AI involved:
- Google Lighthouse through PageSpeed Insights, once on a simulated phone and once on a computer (`run.ts`, `lighthouse.ts`): speed scores, loading times (LCP, FCP, TBT, CLS), page weight, image savings, tap targets, text size, contrast, link text, SEO score and the two screenshots.
- Seinlo's own reading of the homepage (the Phase 4 `inspectWebsite`, so robots.txt is respected): https and redirect, title, description, h1, noindex, alt texts, language, canonical, structured data, Open Graph, sitemap and server response time.
- `build.ts` turns this into checks with a status (good, could be better, needs attention, not measured) and up to three recommendations from fixed Dutch templates that quote the measured value and the threshold. Fewer than three are shown when the site has fewer problems. What could not be measured is marked as such, never guessed.

The public page is `/check/[token]` (a 64-character random code; not indexed by search engines; no referrer passed on). Branding comes from **Profiel → Huisstijl voor websitechecks**: logo (PNG, JPG or WebP up to 300 kB), colour, website, e-mail and phone. Light colours are kept out of text automatically so the page stays readable.

View tracking: each visit by a person counts once per half hour. Link previews and bots don't count, and nor do logged-in members of the agency (they see a note instead). No IP address is stored, only a one-way code. The list shows how often and when a check was last opened.

Limits: Freelancer and trial 20 checks per month per agency, Bureau unlimited, at most 30 per person per day. A check takes about 15 to 60 seconds. `PAGESPEED_API_KEY` is needed in practice. Database: `20261216000000_audits.sql`.

## Win intelligence (Phase 9)

**Resultaten** in the app menu (`/app/resultaten`) shows what an agency won with Seinlo leads and which leads tend to turn into work.

- Won and lost: set on a lead in the pipeline card. A lost lead can get a reason (no reply, no budget, chose another agency, not now, not a fit, other). A won lead gets its deal value, as before.
- Revenue: the deal values of won Seinlo leads, in total and for this year, with the average deal and the median days to a win. Won leads without an amount are mentioned separately so the total is never inflated.
- Feedback: thumbs up or down as before; a thumbs down can now carry a reason (wrong sector, too small, too big, too far, already has an agency, signal wrong).
- Own conversion: per signal, sector (KVK section), number of employees, Seinlo score band and website check (made, viewed or none). Counts always show; a percentage only from 10 decided leads in a group.
- Shared insights across agencies (`market_insights()` in the database): anonymous counts only, never company names, amounts, notes or agency names. A group is only returned with at least 5 agencies and 40 decided leads (or votes); these limits are fixed inside the database. Agencies can stop counting along at **Profiel → Anonieme marktinzichten** (on by default).
- No guessing: a group is only labelled "Duidelijk vaker" or "Duidelijk minder vaak" when its 95% range (Wilson interval) lies wholly above or below the average. Until there is enough data the page says so and shows nothing.

Storage: `lead_outcomes` is written by the database whenever a lead becomes won or lost, with the characteristics the lead had at that moment (signals, sector, size, province, score band, website check, message drafted, days to decision). Moving a lead back removes it. Agencies can only read their own rows. Database: `20261217000000_win_intelligence.sql`. Code: `src/lib/insights/stats.ts`, `src/app/app/resultaten/`.

## Phases

| Phase | What | Status |
| --- | --- | --- |
| 1 | Foundation: website, accounts, agencies with data separation, app shell | Done |
| 2 | Onboarding: Claude reads the agency website, the agency checks and saves its profile | Done |
| 3 | Company data: central company database, KVK source, deduplication, history | Done (KVK test environment) |
| 4 | Signals engine: website health, SEO, vacancies on own website, growth | Done (tested on example and live sites, not yet on real KVK companies) |
| 5 | Lead scoring, daily shortlist, feedback | Done (rules tested; database jobs not yet run against Supabase) |
| 6 | Leads list with search and filters, company pages with timeline, pipeline (CRM) | Done (tested with sample data; waits for real leads) |
| 6b | Free website check (Gemini, no account), TenderNed, Dutch messages | |
| 7 | Personal outreach drafts: first message, follow-up, call script, je/u, writing style, fact checks | Done (tested with sample data and the real AI) |
| 8 | Branded website checks: real Lighthouse and homepage measurements, three recommendations, public link, view tracking | Done (tested on live sites; database rules tested locally) |
| 9 | Win intelligence: won/lost with reasons, revenue, feedback reasons, own conversion, anonymous shared insights with data thresholds | Done (rules and calculations tested; insights appear once real outcomes come in) |
| later | Billing with Mollie | |
| later | Morning email, hiring and growth signals | |
