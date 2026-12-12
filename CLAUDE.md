# Seinlo

Seinlo is an AI tool for Dutch marketing agencies and freelancers. Once a week, at the press of a button, it finds local companies that need marketing help right now (marketing vacancies, slow websites, growth, tenders), explains why, and drafts a personal Dutch first message and a branded website check.

## Stack

Next.js (App Router), plain CSS with the Seinlo design tokens, `lucide-react` icons. Fonts bundled in `src/app/fonts` via `next/font/local`.

## Before building any UI

1. Read `seinlo-design/DESIGN.md`.
2. The images in `seinlo-design/screens/` are examples for inspiration only. Never copy them: design every page, the dashboard included, yourself with the rules below.
3. Build only with the tokens and `sn-` classes from the design system. Don't invent colours, fonts or styles.
4. The app and website are light mode only. Never add a dark mode or a theme switch, even if a library or template offers one.

## Working with the owner

The owner has no coding experience. Explain every step in plain language, without jargon. Ask before installing anything, and say what it is for. After a change, say what she will see and where.
