# Roadmap

This is the running list of what's left to build, gathered from the frontend review & its "noticed but not fixed" notes. The sections are in rough priority order, & finished items are deleted in tidy-ups so the list stays short enough to read.

## Database & ports

- [ ] Finish ADR 0003 (accepted, domain & migration 0002 built): a `ProgressionRepository` with both adapters & contract tests, then the Settings form for licence & grades (filling the award date from the sign-off jump when 1 is linked) & tick boxes on the Progress sign-off checklists
- [ ] Run `pnpm db:migrate` on Neon to apply migrations 0001 & 0002 before using real data. Both only add tables & columns, so existing rows are safe
- [ ] Show a prompt to record your licence on Today, so no licence on record reads as "not told us yet" instead of a red lapsed-currency warning
- [ ] Add a `logbook_pages` table for uploaded pages & make `jumps.ocr_source_id` a real foreign key
- [ ] Add jump partners to the jump repository (the table already exists)
- [ ] Save reviewed scans with 1 multi-row `INSERT` (a `createMany` method), so a review saves all or nothing
- [ ] Seed the `drop_zones` catalogue with UK drop zones & their coordinates, & add a way to add a missing one
- [ ] Recreate & commit the seed & smoke-test scripts, which never made it into the repo
- [ ] Judge deploy warnings by the licence held on each jump's date with `licenceOn()`, instead of 1 licence for the whole logbook through `licenceForRules()`
- [ ] Replace each `getPreviewOnlyData()` field as its port lands, then delete the function

## Sign-in

- [ ] Write ADR 0002 choosing between Auth.js v5 (still in beta) & Better Auth for Microsoft Entra ID
- [ ] Implement sign-in, create the `users` row & add the starter tags on 1st sign-in, then replace `getCurrentUserId()`
- [ ] Protect routes with `proxy.ts` (Next.js 16's renamed middleware) & the `AUTH_ALLOWED_USER_IDS` allowlist

## Scanning pages

- [ ] Add an `OcrProvider` port with a Gemini adapter that returns `JumpDraft`s
- [ ] Add a `StorageProvider` port with an R2 adapter that deletes the R2 object before its database row
- [ ] Compress photos in the browser with the Canvas API before uploading
- [ ] Make a half-finished review resumable from the stored page

## Rules to check

- [ ] Check `currencySettings` in `src/domain/currency.ts` against your DZ's SOPs, since UK currency is set by each DZ
- [ ] Re-read Operations Manual Sections 2 & 8 whenever amendments are published

## Tooling & quality

- [ ] Set up Biome for linting & formatting, including a rule that flags repository methods without `userId`
- [ ] Add Playwright tests for logging a jump & reviewing a scanned page
- [ ] Add a CI workflow that type-checks, tests & builds every pull request
- [ ] Add structured logging (Pino) & Sentry
- [ ] Consider pnpm's `minimumReleaseAge` setting, so new package versions have to age before they install

## Deploying

- [ ] Deploy to Vercel
- [ ] Publish a public demo with `DATA_SOURCE=demo` for the portfolio

## Docs & housekeeping

- [ ] Re-upload README, ARCHITECTURE, AGENTS, CLAUDE & this file to the Claude Project whenever they change
- [ ] Move logbook filtering into SQL if the logbook outgrows filtering in memory
- [ ] Add shadcn/ui only when a primitive needs it, such as a searchable drop-zone picker

## Later & beta

- [ ] British Skydiving format PDF export for licence applications
- [ ] iCalendar feed for currency reminders
- [ ] Weather snapshots for each jump
- [ ] Storing your own goals
- [ ] A contact form, if the app goes public

## Recently done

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
