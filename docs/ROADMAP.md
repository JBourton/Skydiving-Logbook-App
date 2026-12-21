# Roadmap

This is the running list of what's left to build, gathered from the frontend review & its "noticed but not fixed" notes. The sections are in rough priority order, & finished items are deleted in tidy-ups so the list stays short enough to read.

## Database & ports

- [ ] Connect Neon: run `pnpm db:migrate` to apply migrations 0001 & 0002 (both only add, so existing rows are safe), then create your `users` row & set `DEV_USER_ID` until sign-in creates it
- [ ] Add jump partners to the jump repository (the table already exists)
- [ ] Save reviewed scans with 1 multi-row `INSERT` (a `createMany` method), so a review saves all or nothing
- [ ] Seed the `drop_zones` catalogue with UK drop zones & their coordinates; `pnpm db:add-drop-zone` adds them 1 at a time for now
- [ ] Recreate & commit the remaining seed & smoke-test scripts; the migration, dev-user & drop-zone ones now live in `scripts/`
- [ ] Replace each `getPreviewOnlyData()` field as its port lands, then delete the function
- [ ] Switch drop zone requests on: create the GitHub App (Issues: read & write, this repository only), add the `drop-zone-request` & `verified` labels, & set `GITHUB_APP_ID` & `GITHUB_APP_PRIVATE_KEY` in Vercel as Production only & Sensitive (ADR 0004)
- [ ] Merge duplicate drop zone requests when verifying, moving the 2nd request's jumps onto the 1st
- [ ] Show a turned-down drop zone request as turned down, rather than still waiting to be checked
- [ ] Name the columns in every repository's selects, as the drop zone one does, so a migration adding a column can't break live queries before the Migrate workflow runs
- [x] Show archived jumps somewhere, with a way to bring them back

## Sign-in

- [x] Write ADR 0002 choosing between Auth.js v5 (still in beta) & Better Auth for Microsoft Entra ID
- [x] Implement sign-in, create the `users` row & add the starter tags on 1st sign-in, then replace `getCurrentUserId()`
- [x] Protect routes with `proxy.ts` (Next.js 16's renamed middleware) & the `AUTH_ALLOWED_USER_IDS` allowlist
- [ ] Register the app in Entra ID & set the 5 auth variables, then sign in for real — the flow above is built but has never run against a live tenant
- [ ] Take `DATA_SOURCE=demo` off the Vercel deploy once sign-in works, so the real logbook can go online

## Scanning pages

- [ ] Switch scanning on: `GEMINI_API_KEY` in Vercel (Production only, Sensitive), & a private Vercel Blob store connected to the project, which adds `BLOB_READ_WRITE_TOKEN` (ADR 0005)
- [ ] Make a half-finished review resumable from the stored page, which brings `StorageProvider.get` & signed URLs
- [ ] Read several pages in 1 go
- [ ] Move the photos to an S3-compatible store such as R2 if they outgrow Vercel Blob's free 1 GB, which is 1 adapter
- [ ] Show the scanned page on each jump read from it
- [ ] Before anyone else scans pages, move to Gemini's paid tier, where requests aren't used to improve Google's products, & add a daily page limit per user
- [ ] Delete a user's page photos from storage along with their account, once accounts can be deleted

## Rules to check

- [ ] Check `currencySettings` in `src/domain/currency.ts` against your DZ's SOPs, since UK currency is set by each DZ
- [ ] Re-read Operations Manual Sections 2 & 8 whenever amendments are published

## Tooling & quality

- [ ] Set up Biome for linting & formatting, including a rule that flags repository methods without `userId`
- [ ] Add Playwright tests for logging a jump & reviewing a scanned page
- [x] Add a CI workflow that type-checks, tests & builds every pull request, plus a manual workflow for production migrations
- [ ] Add Pino behind `src/lib/log.ts` (it writes plain JSON lines for now) & Sentry
- [ ] Run actionlint on the workflows in CI, alongside Biome
- [ ] Consider pnpm's `minimumReleaseAge` setting, so new package versions have to age before they install. Until then `lucide-react` is pinned to an exact release over 2 weeks old
- [ ] Decide whether to add a service worker. The install prompt & the offline notice are in, but nothing is cached, so the app doesn't work offline yet

## Deploying

- [ ] Deploy to Vercel
- [ ] Publish a public demo with `DATA_SOURCE=demo` for the portfolio

## Docs & housekeeping

- [ ] Re-upload README, ARCHITECTURE, AGENTS, CLAUDE & this file to the Claude Project whenever they change
- [ ] Retake the README screenshots, which still show the design from before the paper-ledger redesign
- [ ] Redraw the 2 architecture diagrams, which still show hosting, sign-in, OCR & storage as planned
- [ ] Move logbook filtering into SQL if the logbook outgrows filtering in memory
- [ ] Add shadcn/ui only when a primitive needs it, such as a searchable drop-zone picker

## Later & beta

- [ ] British Skydiving format PDF export for licence applications
- [ ] iCalendar feed for currency reminders
- [ ] Weather snapshots for each jump
- [ ] Storing your own goals
- [ ] A contact form, if the app goes public
- [ ] When a drop zone request's issue opens, a workflow looks the name up in OpenStreetMap's Nominatim & comments suggested coordinates. It only suggests, & the `verified` label stays a manual check

## Recently done

- [x] Scanning logbook pages (ADR 0005): Gemini 3.8 Flash reads a photographed page with your drop zones in the prompt & can only pick from them, a private Vercel Blob store keeps the photo, & the review screen checks every jump against it, with "Not listed? Request it" there too. Migration 0005 adds `logbook_pages` & makes `jumps.ocr_source_id` a real foreign key
- [x] Drop zone requests (ADR 0004): request a missing drop zone from the jump form, private to you until it's verified from its GitHub issue. Migration 0004, a `CatalogueRequestSink` port with GitHub App & in-memory adapters, a Drop zone requests section in Settings & a verify workflow
- [x] The paper-ledger redesign: Fraunces, Plus Jakarta Sans & IBM Plex Mono, Lucide icons & an installable app manifest, with the progression screens restyled to match
- [x] Opening heights judged jump by jump, by the licence held on each jump's date, in the logbook, on each jump's page, in the jump form & on the scan review
- [x] Sign-offs take their jump's date straight away, with no default date to clear 1st
- [x] Licences, grades & sign-offs work end to end (ADR 0003 built): a `ProgressionRepository` with both adapters & shared contract tests, a record & remove form in Settings that borrows the jump's date when the real one is lost, tick boxes on the Progress sign-off checklists, & a gentle prompt on Today when no licence is recorded
- [x] Migration 0002 adds `qualifications` & `sign_offs`, with PGlite tests checking what Postgres enforces by itself: a date on every award, 1 row per award & per sign-off item, & what happens when a user or jump is deleted
- [x] ADR 0003's last open question settled: an award whose date is lost borrows the date of the jump it was signed on
- [x] ADR 0003 accepted: licences, grades & sign-offs stored as dated rows in 2 new tables, with no `student` row, prerequisites that warn instead of blocking & sign-offs stored under stable keys
- [x] The progression domain: `Qualification` & `SignOff` types, `recordedLicence()`, `currentLicence()` & `licenceOn(date)`, keyed sign-off checklists & prerequisite warnings
- [x] Gear: an `EquipmentRepository` with both adapters, the Gear pages on real data & a gear picker in the jump form, where your last jump's kit carries over
- [x] A jump & its tags are saved in 1 SQL statement, so they're stored together or not at all
- [x] Retiring tags, with a one-tap tidy-up for old progression tags (migration 0001 adds `tags.retired_at`)
- [x] Zod kept out of the browser bundle
- [x] Tags you can use: a picker in the jump form (discipline & event tags carry over), a starter set & tag management in Settings
- [x] `TagRepository` port with in-memory & Drizzle adapters, checked by shared contract tests
- [x] Minimum opening heights confirmed against Operations Manual Section 8, so 3,000 ft for B licence & below & 2,500 ft for C licence & above
- [x] Architecture diagrams updated for Next.js 16 & the built frontend
