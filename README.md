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

## Phases

| Phase | What | Status |
| --- | --- | --- |
| 1 | Foundation: website, accounts, agencies with data separation, app shell | Done |
| 2 | Onboarding: Claude reads the agency website, the agency checks and saves its profile | Done |
| 3 | Free website check (Gemini, no account) | Next |
| 4 | Signals engine: KVK, TenderNed, website health | |
| 5 | Scoring, daily shortlist, Dutch messages | |
| 6 | Lead detail, timeline, change tracking, pipeline, wins | |
| 7 | Branded audit pages with view tracking | |
| 8 | Billing with Mollie | |
| 9 | Morning email, shared insights, hiring and growth signals | |
