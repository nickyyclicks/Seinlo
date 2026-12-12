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

## Company data and the weekly search (Phase 3, rebuilt in Phase 10 and 11)

Seinlo uses neither the KVK API nor OpenStreetMap. On the Vandaag page an agency presses **Zoek nieuwe bedrijven**, once a week. Claude Haiku 5.5 searches the web for companies that fit the agency; Seinlo then reads each company's own website and keeps only companies that show a KVK number and a real Dutch address (checked at PDOK), that are not clearly a one-person business and that do not refuse sales approaches. The best ones with a current signal become leads: 10 per search for Freelancer, 15 for Bureau. Every fact records its source. Full description: [docs/data-architecture.md](docs/data-architecture.md).

- `src/lib/ai/find-companies.ts`: the web search. `src/lib/discovery/`: reading a website, the checks, the whole search and its status.
- `src/lib/data/facts.ts`: the shared company facts and their validation. `pdok.ts`: the address check.
- Company page: **Controleer website opnieuw** reads the website again (once a week per company). Nothing runs in the background.

In the database: `companies` (Seinlo's own id; sectors, size band, location, do-not-contact mark, per-field sources), `company_identifiers` (website domain, the KVK number the company shows on its own site, LEI), `company_snapshots` (raw records and the website profile, kept only when they changed), `company_field_changes`, `company_duplicate_candidates`, `data_sources`, `discovery_runs` (every search with its result), `discovery_skipped_domains` (websites that failed a check, left out for 90 days).

Needs `ANTHROPIC_API_KEY`. A search costs a few cents (one Claude Haiku conversation with at most 8 web searches).

## Signals (Phase 4)

A signal is one finding about one company, always with: the company, type, detection date, evidence (each item with a code, a label and often a link), source name and source URL, a confidence from 0 to 1, and metadata. Code in `src/lib/signals/`.

- `inspect.ts`: reads a company website politely: robots.txt first (if the site asks bots not to read it, Seinlo stops), then the homepage, the http-to-https redirect, the sitemap and the careers page. At most about 6 requests per company. Optional Google PageSpeed score with `PAGESPEED_API_KEY` (without a key Google's shared quota is usually used up).
- `detectors/`: one file per signal. Adding a signal = one new file plus one line in `registry.ts`.
  - `website-health` (badge Websiteprobleem): unreachable, broken certificate, no https, not mobile friendly, slow, very heavy page, outdated copyright year.
  - `seo-basics` (badge Vindbaarheid): hidden from Google, no title, no description, no main heading, plus minor items (sitemap, language, structured data, image descriptions).
  - `marketing-vacancy` (badge Vacature): marketing roles on the company's own careers page. Job boards have no allowed open API, so they are not used.
  - `growth` (badge Groei): a bigger size band or a move in the company history (from any source, each change names its source), a new location page on the website, growth phrases, several open jobs.
- `engine.ts`: checks the companies it is given (or those not checked in the last 7 days), keeps a website snapshot only when it changed, runs the detectors and stores results through `record_signal` / `close_signals`. The same finding seen again only refreshes `last_seen_at`; a changed finding replaces the old one, which stays as history; a problem that is gone is closed.

Run by hand: `POST /api/jobs/signals` with `{"max": 25}` and `Authorization: Bearer <CRON_SECRET>`. Normally signals are found during a search or with "Controleer website opnieuw".

## Lead scoring (Phase 5)

Every score is calculated by fixed rules, not by AI, so the same facts always give the same score and every point has a written reason (`src/lib/scoring/score.ts`, method `v1`):

| Part | Max | How |
| --- | --- | --- |
| Signals | 50 | per signal: weight of the type × fit with the agency's services × confidence × freshness (halves after 30 days for vacancies and website problems, 45 for SEO, 90 for growth); combined so extra signals add less and less |
| Fit | 30 | sector 15 (agency sectors matched to Seinlo sector ids, `dictionaries.ts`), company size 10, location 5. Unknown sector or size counts as neutral, not as a mismatch |
| Evidence | 15 | number of signal types, independent sources and evidence items |
| Feedback | -5 to +5 | the agency's thumbs up/down on earlier leads with the same signal types |

Never a lead: inactive companies, companies marked "wil niet benaderd worden", companies outside the agency's provinces, the agency itself, companies without current signals. Every score (also excluded ones) is stored in `lead_scores` with its parts and explanation. After a search the best companies (with at least one open signal) become leads, up to 10 or 15 per search. Thumbs up/down are stored in `lead_feedback` with the score they were given on.


## Leads and pipeline (Phase 6)

- **Vandaag** (`/app`): the companies from the latest weekly search and the **Zoek nieuwe bedrijven** button, each company linking to its company page.
- **Leads** (`/app/leads`): every lead the agency ever got, with search (company, place, reason; accents ignored), filters (status, signal, "Opgepakt door mij" for teams), sorting (score, newest, last updated, name) and 50 at a time. Filters live in the web address, so a filtered list can be bookmarked or shared with a colleague.
- **Company page** (`/app/leads/[id]`): why the company is interesting and how the score was built, current and earlier signals with links to every piece of evidence, the company timeline (signals found and gone, changed company facts with their source, every pipeline step and who did it), company details with the source under each fact, what the company's own website says about itself (services, social media, technologies), the **Controleer website opnieuw** button, a warning for companies that do not want to be contacted, and the pipeline card: status, who picks it up, deal value when won, notes, thumbs up/down.
- **Pijplijn** (`/app/pijplijn`): Nieuw, Benaderd, Gesprek, Gewonnen, Verloren. Each card has a menu to move it to another step (works with keyboard and touch).

Each agency only ever sees and changes its own leads; the same company can be a lead for two agencies, each with its own status. The database (`20261214000000_crm.sql`) records every status change, assignment and deal value in `lead_events` with who did it; users cannot write or edit that history. A lead can only be given to someone in the same agency. Code: `src/lib/leads.ts` (loading), `src/lib/leads-shared.ts` (filters, sorting, timeline), `src/app/app/leads/actions.ts` (saving).

## Outreach drafts (Phase 7)

On each company page, **Eerste contact** writes four things for that one lead: a short explanation of why the company is relevant now (for the user), a first message with subject line, a follow-up and a short call script. Each comes in a je version and a u version; the toggle switches instantly. Everything can be edited, saved and copied. Seinlo never sends anything and there is no bulk sending: people copy the text and send it themselves.

How it stays honest:
- Claude (`claude-opus-5-5`) only gets a numbered fact sheet built from the lead's open signals, their evidence and a few company facts: name, place, kind of business, website (`src/lib/outreach/facts.ts`), plus the sender's profile. It must cite the facts it used.
- The server checks every draft (`src/lib/outreach/check.ts`): unknown fact ids, numbers or websites not in the facts, sales clichés and promised results, exclamation marks, emoji, long dashes, placeholders like [naam], je and u mixed up, and length. If anything is flagged, Claude gets one more try with the problems listed; whatever is still flagged is shown above the draft. The facts used are listed under the draft with links.
- No drafts for companies marked "wil niet benaderd worden" (checked in the server action and again by the database), and none for leads without an open signal.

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
- Own conversion: per signal, sector group, company size, Seinlo score band and website check (made, viewed or none). Counts always show; a percentage only from 10 decided leads in a group.
- Shared insights across agencies (`market_insights()` in the database): anonymous counts only, never company names, amounts, notes or agency names. A group is only returned with at least 5 agencies and 40 decided leads (or votes); these limits are fixed inside the database. Agencies can stop counting along at **Profiel → Anonieme marktinzichten** (on by default).
- No guessing: a group is only labelled "Duidelijk vaker" or "Duidelijk minder vaak" when its 95% range (Wilson interval) lies wholly above or below the average. Until there is enough data the page says so and shows nothing.

Storage: `lead_outcomes` is written by the database whenever a lead becomes won or lost, with the characteristics the lead had at that moment (signals, sector, size, province, score band, website check, message drafted, days to decision). Moving a lead back removes it. Agencies can only read their own rows. Database: `20261217000000_win_intelligence.sql`. Code: `src/lib/insights/stats.ts`, `src/app/app/resultaten/`.

## Tests

`npm test` runs every test: the pure code (scoring, signals, sources, outreach checks, insights) and the database rules, on an in-memory copy of the database with every migration applied. `npm test <part of a file name>` runs one file. The database tests use PGlite (a test-only package).

## Phases

| Phase | What | Status |
| --- | --- | --- |
| 1 | Foundation: website, accounts, agencies with data separation, app shell | Done |
| 2 | Onboarding: Claude reads the agency website, the agency checks and saves its profile | Done |
| 3 | Company data: central company database, deduplication, history | Done (rebuilt in Phase 10) |
| 4 | Signals engine: website health, SEO, vacancies on own website, growth | Done (tested on example and live sites) |
| 5 | Lead scoring, shortlist, feedback | Done (rules tested; database jobs not yet run against Supabase) |
| 6 | Leads list with search and filters, company pages with timeline, pipeline (CRM) | Done (tested with sample data; waits for real leads) |
| 6b | Free website check (Claude, no account), TenderNed, Dutch messages | |
| 7 | Personal outreach drafts: first message, follow-up, call script, je/u, writing style, fact checks | Done (tested with sample data and the real AI) |
| 8 | Branded website checks: real Lighthouse and homepage measurements, three recommendations, public link, view tracking | Done (tested on live sites; database rules tested locally) |
| 9 | Win intelligence: won/lost with reasons, revenue, feedback reasons, own conversion, anonymous shared insights with data thresholds | Done (rules and calculations tested; insights appear once real outcomes come in) |
| 10 | No KVK dependency: PDOK places, website facts, sources per fact, KVK data removed or replaced | Done |
| 11 | Weekly live search with Claude Haiku: companies proven by their own website (KVK number, PDOK-checked address, no one-person business), "Controleer website opnieuw", OpenStreetMap removed | Done (migration still to be run in Supabase; search not yet tried with the real API) |
| later | Billing with Mollie | |
| later | Morning email, hiring and growth signals | |
