# Seinlo design system: rules for building the site and app

Read this file and look at every image in `screens/` before building or changing any UI. Use only what is defined here. Never invent new colours, fonts, radii or one-off styles. If a page needs a piece that doesn't exist, add it to `components.css` using tokens, then use it.

## The look in one line

Light, bright and friendly: white and near-white grounds, dark ink text, pastel shapes and buttons, two typefaces, rounded everything.

## Light mode only

The website and the app are **light mode only**. Do not build a dark mode, a theme switch or a `prefers-color-scheme: dark` style, and do not use `dark:` classes. `tokens.css` sets `color-scheme: light` so the browser also keeps form fields, scrollbars and buttons light, even when the user's phone or computer is set to dark mode. Add `<meta name="color-scheme" content="light">` to the root layout's head.

## Setup (Next.js App Router)

1. Fonts are bundled in `src/app/fonts` and loaded with `next/font/local` (Google Fonts at build time failed on Hostinger), exposed as CSS variables:
   ```ts
   import localFont from "next/font/local";
   const display = localFont({ src: "./fonts/BricolageGrotesque-latin.woff2", weight: "400 600", variable: "--font-display" });
   const sans = localFont({ src: "./fonts/InstrumentSans-latin.woff2", weight: "400 600", variable: "--font-sans" });
   // <html lang="nl" className={`${display.variable} ${sans.variable}`}>
   ```
   Then remove the two `--font-*` lines from `tokens.css` (next/font sets them).
2. Copy `tokens.css` and `components.css` into `app/styles/` and import them at the top of `globals.css`, tokens first:
   ```css
   @import "./styles/tokens.css";
   @import "./styles/components.css";
   ```
3. Put `<body className="sn-root">` so every page gets the base font, colours and focus rings.
4. Icons: `lucide-react`, 2px stroke, 18–22px.
5. Copy `assets/logos/*.svg` and `assets/patterns/*.svg` to `public/brand/`.

## Colour rules

- Primary colours: `--signal` (pastel blue) and `--beacon` (pastel peach). Supporting: `--mint`, `--sun`, `--rose`, `--sky`.
- Text on any pastel is always `--ink`. Never white text on pastels.
- For coloured text use the `-ink` tokens (`--signal-ink`, `--beacon-ink`, `--mint-ink`, …). Never use a pastel itself as text.
- Grounds: `--paper` behind, `--surface` for cards, `--surface-raised` for floating things.
- Gradients only for the pulse header, the win counter and big brand moments. No purple anywhere.
- There is no dark mode. Every page uses the light colours, whatever the device setting.

## Type

- `--font-display` (Bricolage Grotesque) for headings, company names and big numbers. Headings are regular weight (500), never bold. Big numbers use 600.
- `--font-sans` (Instrument Sans) for everything else.
- Sentence case. No all-caps labels. No exclamation marks or emoji in the interface.

## Shape and space

- Radius: `--radius-s` inputs, `--radius-m` rows, `--radius-l` cards, `--radius-xl` sheets, `--radius-pill` buttons, chips, badges, avatars.
- Spacing only from `--space-1` (4px) to `--space-8` (96px).
- Cards lie flat. `--shadow-float` only on things that float (bottom bar, sheets, menus).
- Touch targets at least 44px.

## Signals have shapes

Every signal type has its own shape and pastel, always shown with a word:

| Signal | Badge class | Shape and colour |
| --- | --- | --- |
| Vacature | `sn-badge--job` | mint rounded square |
| Websiteprobleem | `sn-badge--speed` | sun quarter |
| Vindbaarheid | `sn-badge--seo` | peach circle |
| Groei | `sn-badge--grow` | rose half-disc |
| Aanbesteding | `sn-badge--tender` | aqua half-disc |

## Components (`components.css`)

| Class | Use |
| --- | --- |
| `sn-btn` + `--primary` / `--beacon` / `--secondary` / `--ghost`, `--small`, `--block` | Buttons. One primary per screen. Beacon only for "send to prospect". |
| `sn-chips`, `sn-chip[aria-pressed]` | Filter chips |
| `sn-iconbtn[aria-pressed]` | Round icon button, 44px (thumbs up/down on a lead). Always with an `aria-label` |
| `sn-badge sn-badge--{type}` with `<span class="sn-badge__shape">` | Signal badges, at most two per lead |
| `sn-strength[data-level=1-3]` (+ `--hot`) with `sn-strength__dots` (3 × `<i>`) and `sn-strength__score` | Lead score: 80+ = 3, 65–79 = 2, below = 1. `--hot` only for the day's top lead |
| `sn-lead` (`__top`, `__name`, `__place`, `__why`, `__foot`) | The main lead card |
| `sn-list` > `sn-row` (`__main`, `__title`, `__sub`, `__chev`) | Lead lists and option lists |
| `sn-timeline` > `sn-timeline__item` (`--change`, `--now`) | A company's history |
| `sn-field`, `sn-field__label`, `sn-input`, `sn-field__hint`, `sn-field--error` | Form fields |
| `sn-seg` with `button[aria-pressed]` | Two or three way toggle (je/u, per maand/per jaar) |
| `sn-message` | A drafted message |
| `sn-avatar` (`--l`, `--brand`) | Initials |
| `sn-tabbar` > `sn-tab[aria-current]` | Phone bottom navigation |
| `sn-pulse` (`__shapes`, `__kicker`, `__big`, `__text`) | The top of the Vandaag screen, once per app |
| `sn-win` (`__amount`) | Win counter |
| `sn-empty` (`__art`, `__title`, `__text`) | Empty states: say what will happen and when, plus one action |
| `sn-section`, `sn-section__title` | Section heading row |
| `sn-sidenav` (`__logo`, `__item[aria-current]`, `__count`, `__foot`, `__agency`) | Desktop app navigation, with the agency and its plan at the bottom |
| `sn-topbar` (`__logo`, `__links`, `__actions`) | Website header |
| `sn-stats` > `sn-stat` (`__label`, `__value`, `__delta`) | Number tiles on the dashboard |
| `sn-board` > `sn-board__col` (`__head`, `__card`, `__name`, `__meta`), `sn-board--5` | Pipeline: Nieuw, Benaderd, Gesprek, Gewonnen, Verloren (`--5` scrolls sideways on small screens) |
| `sn-status` with an `sn-dot` | Pipeline step as dot plus word. Dots: Nieuw signal, Benaderd sun, Gesprek rose, Gewonnen mint, Verloren `sn-dot--muted` |
| `sn-toolbar` (`__search`, `__select`) | Search box plus selects above a list |
| `sn-link` | Text link in running text (signal ink, underlined) |
| `sn-visually-hidden` | Text only for screen readers |
| `sn-bars` (`__bar`, `__bar--now`, `__fill`, `__val`), `sn-bars__labels` | Simple bar chart from real data |
| `sn-dot` (`--beacon`, `--mint`, `--sun`, `--rose`, `--sky`) | Shape dot for legends and column heads |
| Type: `sn-display-xl`, `sn-display-l`, `sn-heading`, `sn-title`, `sn-body`, `sn-body-s`, `sn-muted`, `sn-label` | Text styles |

## Logo

`assets/logos/` holds three directions (a = the S, b = four signals, c = seinlamp). Use the one the owner picks; until then use **a**. Use `*-lockup.svg` on light grounds, `*-lockup-dark.svg` only on a dark banner or photo, `*-mark-ink.svg` for one-colour use, `*-app-icon.svg` for the favicon and app icon.

## Patterns

`assets/patterns/`: one pattern per screen at most, never behind running text. `hero-s` for the website hero, `onboarding` for the phone onboarding, `grid-paper` and `grid-blue` for banners and socials, `crowd` to explain how Seinlo works, `strip` as a border, `empty-waiting` for empty states.

## Reference screens (`screens/`)

Phone: welkom (onboarding), vandaag (home), lead (detail with timeline and Dutch message), abonnement (plans and iDEAL), leeg (empty state).
Computer: website (homepage), vandaag (app with side navigation and lead panel), overzicht (dashboard with numbers, pipeline and wins). New pages should look like they belong next to these.

## Copy

The product speaks Dutch with informal *je* to the user. Short sentences, real numbers, buttons that say what happens ("Stuur de check", not "Verzenden").
