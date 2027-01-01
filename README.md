<h1 align="center">Skydiving Logbook App</h1>

<p align="center">A private digital logbook for skydivers, designed to be read on the ground in bright sun & to turn a paper logbook into something you can actually explore.</p>

<p align="center">
  <img src="docs/screenshots/phones.png" alt="Three phone screens from the app showing the Today dashboard, the form for logging a jump and the review screen for a scanned logbook page" width="100%">
</p>

<p align="center"><a href="https://github.com/JBourton/Skydiving-Logbook-App/actions/workflows/ci.yml"><img src="https://github.com/JBourton/Skydiving-Logbook-App/actions/workflows/ci.yml/badge.svg" alt="CI status"></a></p>

> **Live & still growing.** The app runs on Vercel with Microsoft sign-in, a real Neon database & page scanning switched on. The whole app also runs on sample data in demo mode. It deploys for 1 user, however the data model has been multi-user since the 1st migration.

## Why it exists

A paper logbook records every jump faithfully, however it makes simple questions surprisingly hard to answer. How current am I, how close is my next licence & how have my canopy sizes changed are all things the book holds but can't tell you. This app digitises the logbook & answers those questions automatically, whilst the paper book stays the record everything can be checked against.

It's also a portfolio project, so the authentication, architecture & tooling choices are deliberately the industry-relevant ones over the quickest to build.

## A quick tour

### Today, at a glance

<img src="docs/screenshots/today.png" alt="The Today dashboard on a laptop, with the log jump button, recent jumps drawn as altitude bars, currency and progress towards a B licence" width="100%">

The landing page leads with the next jump number & a single button to log it, since that's what matters between loads. Currency, recent jumps, the last 12 months of activity & the route to the next licence sit underneath. The bars across the top are recent jumps drawn to scale, with a solid bar for freefall from exit to deploy & a thin line for the canopy ride down.

### Logging a jump in a few taps

The form in the middle phone above carries over the drop zone, aircraft, heights & canopy from the previous jump, along with its discipline & event tags & the gear you used, so a typical entry is the jump number & a couple of taps. A drop zone that isn't listed can be requested from the form, & it's yours to log straight away while it waits to be checked. Common exit heights are a single tap, the delay can be estimated from the heights, & a warning appears straight away if the deploy height is at or below the minimum opening height for your licence.

### A logbook that reads like the paper one

<img src="docs/screenshots/logbook.png" alt="The logbook laid out in paper logbook columns with jump number, date, drop zone, aircraft, exit, deploy, delay and canopy" width="100%">

On a wide screen the logbook lines up into the same columns as a paper logbook, whilst on a phone each jump collapses into a compact row. Search & filters cover notes, drop zones, tags & dates, & incomplete entries are flagged so they're easy to finish later.

### Every jump, drawn

<img src="docs/screenshots/jump.png" alt="A single jump page with an altimeter tape showing exit, freefall and deploy heights and a red low deploy warning" width="100%">

Each jump has its own page with an altimeter-style tape showing exit, freefall & deploy heights. The red line marks the British Skydiving minimum opening height, which is 3,000 ft for B licence & below & 2,500 ft for C licence & above. Because that minimum is the height by which the canopy has to be fully open, a pull right at the minimum is flagged as well.

### Scanning a paper logbook

<img src="docs/screenshots/scan-review.png" alt="The review screen with a photographed logbook page on the left and the jumps read from it on the right, one flagged with a one tap fix" width="100%">

A photographed page is read by an AI vision model, however nothing reaches the logbook until each jump has been checked against the photo. Likely misreads come with a 1-tap fix, such as a deploy height that has lost a zero or a jump number that couldn't be read. Gemini reads the page with your own drop zones in front of it & can only pick 1 of those, & 1 the page names that isn't listed can be requested from the same screen ([ADR 0005](docs/adr/0005-scanning-logbook-pages.md)).

### The route to your next licence

<img src="docs/screenshots/progress.png" alt="Licence progression drawn as a magenta flight plan through the A, B, C and D licences, with discipline grades alongside" width="100%">

Progression is drawn as a flight plan through the A to D licences. Each requirement is checked against the logbook where it can be & marked for an instructor's sign-off where it can't, following the British Skydiving Operations Manual, so a B licence needs 50 jumps, CT1 & JM1.

### Stats, a globe & a year in review

<img src="docs/screenshots/stats.png" alt="A 12 month activity heatmap above a cumulative jumps chart marking where the logbook passed 50 jumps" width="100%">

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/globe.png" alt="A wireframe globe with drop zones pinned and sized by number of jumps"></td>
    <td width="50%"><img src="docs/screenshots/year-in-review.png" alt="The year in review page showing the year's jumps and freefall time in large type"></td>
  </tr>
</table>

Stats cover totals, freefall time & distance, rolling 30, 90 & 365-day windows, personal bests & breakdowns by drop zone, aircraft & canopy size. The beta zone adds a globe of drop zones & a jump-partner graph, & the year in review turns each year into a handful of big numbers.

### Light first, dark when you want it

<img src="docs/screenshots/light-and-dark.png" alt="The same jump page on two phones, one in light mode and one in dark mode" width="100%">

The interface is tuned for glare & laid out like a ruled paper logbook. Every piece of text that matters clears a 7:1 contrast ratio, with Fraunces for headings, Plus Jakarta Sans for reading & IBM Plex Mono for the figures, so the ledger columns line up the way they do on paper. Navigation still uses words, & Lucide supplies the few icons. Magenta, the colour avionics use for the route being flown, is kept for progress towards the next licence, & crimson, the ledger's margin rule, for safety warnings, so each colour always means the same thing. Dark mode is a toggle for the drive home, & the app can be installed to a phone's home screen.

## Try it in 2 minutes

You'll need Node.js 24 & pnpm 12, & nothing else for demo mode.

```bash
git clone https://github.com/JBourton/Skydiving-Logbook-App.git
cd Skydiving-Logbook-App
pnpm install
cp .env.example .env.local   # demo mode is switched on in the template
pnpm dev
```

Then open <http://localhost:3000>. Demo mode runs the whole app on an in-memory sample logbook, so it needs no database & anything you log disappears when the server restarts.

To use a real database, remove `DATA_SOURCE` from `.env.local`, add `DATABASE_URL` & run `pnpm db:migrate`. Then run `pnpm db:create-dev-user <email>`, put the id it prints in `DEV_USER_ID` & start `pnpm dev`. `DEV_USER_ID` only works in development, so a deploy without sign-in can't expose a real logbook. To sign in with Microsoft instead, set the Entra values & `AUTH_SECRET` described in [.env.example](.env.example).

## What's built & what's next

| Area | Status | Notes |
| --- | --- | --- |
| Logging, editing, archiving & deleting jumps | Built | Sticky defaults, 1-tap heights, live safety warnings, edit, archive or delete from the logbook, restore from Archived jumps; deleting renumbers the jumps after it |
| Logbook, search & filters | Built | Paper-logbook columns on wide screens |
| Drop zone requests | Built | Request a missing drop zone as you log. It's yours straight away & everyone's once verified from its GitHub issue (ADR 0004) |
| Today, stats & year in review | Built | Currency, rolling totals, heatmap & personal bests |
| Licence progression & currency | Built | Licences, grades & sign-offs are recorded in Settings & on Progress |
| JSON backup | Built | `/api/export` |
| Sign-in with Microsoft Entra ID | Built | Auth.js v5 with an allowlist & protected routes (ADR 0002) |
| Tags & per-discipline currency | Built | Tick tags as you log, start from a starter set, retire old ones & manage them in Settings |
| Gear & per-item history | Built | Track what you own, tick it as you log & see every jump each piece has been on |
| Scanning logbook pages | Built | Gemini reads the photo & a private Vercel Blob store keeps it, once both are set up (ADR 0005) |
| Jump partners & weather (beta) | Designed | Each needs its own port |
| PDF export & currency calendar (beta) | Planned | |

*Designed* means the screen is built & shows sample data in demo mode, whilst with real data it shows an empty state until its store exists. The full running list lives in [docs/ROADMAP.md](docs/ROADMAP.md).

## How it's built

The app follows a ports-and-adapters architecture, so the database, page reader, photo store & issue tracker each sit behind an interface & can be replaced by writing a new adapter. Free tiers & student credits expire, & consequently no provider is allowed to leak past its adapter into the rest of the code. Sign-in & analytics are the exceptions, since Auth.js & Vercel's analytics are wired in directly, however each is kept to a few files. A jump, its tags & its gear are saved in a single SQL statement, so they're stored together or not at all without needing a transaction. [ADR 0001](docs/adr/0001-ports-and-adapters.md) records the reasoning & [ARCHITECTURE.md](docs/ARCHITECTURE.md) covers the detail.

### System architecture

<p align="center"><img src="docs/architecture_diagrams/skydive_log_system_architecture.svg" alt="System architecture diagram" width="85%"></p>

The diagram follows a request from the browser to the data. The Next.js 16 app on Vercel reaches its data & outside services through ports, which `lib/services.ts` wires to adapters. Neon Postgres holds the data, with 10 of its 12 tables in use (`jump_partners` & `jump_photos` are still waiting), Gemini reads logbook pages, a private Vercel Blob store keeps their photos & drop zone requests become GitHub issues. Sign-in runs on Auth.js with Microsoft Entra ID (ADR 0002). The diagram was drawn before most of this existed, so its dashed grey planned boxes are now built, with Vercel Blob in place of Cloudflare R2. Redrawing it is on the roadmap.

### Ports & adapters

<p align="center"><img src="docs/architecture_diagrams/skydive_log_ports_and_adapters.svg" alt="Ports and adapters diagram" width="85%"></p>

This diagram zooms in on the code itself. On the left, imports only ever point downwards, so the pure domain rules at the bottom never depend on Next.js, the database or a provider. On the right, the adapters implement the port interfaces & the same contract tests run against both, with the Drizzle adapter tested on PGlite (Postgres compiled to run in-process) & the in-memory adapter doubling as the engine behind demo mode. The grey box, the ports for OCR & storage, has since been built (ADR 0005), alongside Gemini, Vercel Blob & GitHub adapters that the diagram doesn't show yet.

### Stack

| Layer | Choice | Could be swapped for |
| --- | --- | --- |
| Framework | Next.js 16 (App Router) & TypeScript | |
| Styling | Tailwind CSS v4 with design tokens | |
| Database | PostgreSQL on Neon, via Drizzle ORM | Supabase, Azure PG, self-hosted |
| Object storage | Vercel Blob, in a private store | Cloudflare R2, Backblaze B2, Azure Blob |
| OCR | Google Gemini 3.8 Flash | Claude Sonnet vision, Azure Document Intelligence |
| Sign-in | Microsoft Entra ID, through Auth.js v5 | Auth0, Clerk, Google OIDC |
| Drop zone requests | GitHub issues, opened by a GitHub App | An admin screen |
| Validation | Zod, at the app boundary | |
| Tests | Vitest, with Playwright planned | |
| Hosting | Vercel Hobby | Cloudflare Pages, Azure Static Web Apps |
| Analytics | Vercel Web Analytics & Speed Insights | Cloudflare Web Analytics, Plausible |

### Project structure

```
src/
  app/
    (app)/          # signed-in routes: Today, logbook, progress, stats, gear, settings, beta, year in review
    (marketing)/    # public routes: sign in, about, contact
    api/auth/       # Auth.js sign-in routes
    api/export/     # JSON backup
  components/       # React components, server components by default
  domain/           # pure rules with no I/O: BS progression, currency, opening heights, stats
  ports/            # interfaces describing what the app needs from outside
  adapters/
    db/             # Drizzle schema & Neon-backed repositories
    memory/         # in-memory stand-ins for tests & demo mode
    gemini/         # reads logbook pages
    vercel-blob/    # keeps page photos
    github/         # opens drop zone request issues
  lib/              # composition root, sign-in, form schemas, formatting, demo data
  test-support/     # PGlite harness & the shared repository contracts
  proxy.ts          # 1st check on private routes
drizzle/            # generated SQL migrations
scripts/            # migrations & drop zone catalogue tools
docs/               # architecture, ADRs, diagrams, roadmap & screenshots
```

## Development

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server with hot reload |
| `pnpm build` | Production build |
| `pnpm start` | Runs the production build |
| `pnpm typecheck` | Generates Next's route types, then type-checks the repo |
| `pnpm test` | Unit & contract tests |
| `pnpm test:watch` | Tests in watch mode |
| `pnpm db:generate` | Generates a migration from schema changes |
| `pnpm db:migrate` | Applies pending migrations over Neon's HTTP transport |
| `pnpm db:create-dev-user` | Creates a `users` row & prints its id for `DEV_USER_ID` |
| `pnpm db:add-drop-zone` | Adds 1 drop zone to the global catalogue |
| `pnpm db:verify-drop-zone` | Verifies a requested drop zone from its GitHub issue (the verify workflow runs it) |

`pnpm test` covers the British Skydiving rules, the logbook statistics & the repository contracts, which run against both adapters. Every tag rule, from the starter set to which tags carry over to the next jump & which old ones to suggest retiring, lives in `src/domain/tag-rules.ts`. Design tokens live in `src/app/globals.css`, & Tailwind's default palette & type scale are cleared so only the tokens can be used. If you're an AI coding assistant, read [AGENTS.md](AGENTS.md) 1st.

Every pull request & every push to `main` runs [CI](.github/workflows/ci.yml): typecheck, test & build. Vercel deploys a preview for every branch & production when `main` changes. Production migrations never run on a deploy: start the [Migrate production database](.github/workflows/migrate.yml) workflow by hand from the Actions tab, typing `production` to confirm. Adding the `verified` label to a drop zone request issue runs [Verify a requested drop zone](.github/workflows/verify-drop-zone.yml), which adds it to the catalogue.

## Licence

Released under the [MIT Licence](LICENSE), so the code can be used, modified & shared freely provided the copyright notice is kept. To report a vulnerability, please open a private security advisory on this repository.

## Acknowledgements

- British Skydiving for the progression frameworks the app encodes
- The designers of Fraunces, Plus Jakarta Sans & IBM Plex Mono, released under the SIL Open Font License, & the Lucide icons, released under the ISC licence
- The open-source community behind every package in `package.json`
