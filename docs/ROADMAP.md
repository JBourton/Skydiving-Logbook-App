# Roadmap

This is the running list of what's left to build, gathered from the frontend review & its "noticed but not fixed" notes. The sections are in rough priority order, & finished items are deleted in tidy-ups so the list stays short enough to read. Most open items also have a [GitHub issue](https://github.com/JBourton/Skydiving-Logbook-App/issues) with more detail.

## Database & ports

- [ ] Add jump partners to the jump repository (the table already exists)
- [ ] Save reviewed scans with 1 multi-row `INSERT` (a `createMany` method), so a review saves all or nothing
- [ ] Seed the `drop_zones` catalogue with UK drop zones & their coordinates; `pnpm db:add-drop-zone` adds them 1 at a time for now
- [ ] Recreate & commit the remaining seed & smoke-test scripts; the migration, dev-user & drop-zone ones now live in `scripts/`
- [ ] Replace each `getPreviewOnlyData()` field as its port lands, then delete the function
- [ ] Merge duplicate drop zone requests when verifying, moving the 2nd request's jumps onto the 1st
- [ ] Show a turned-down drop zone request as turned down, rather than still waiting to be checked

## Scanning pages

- [ ] Scan & save the 1st page from the real logbook, then tune the prompt or model around whatever it gets wrong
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
- [ ] Add Pino behind `src/lib/log.ts` (it writes plain JSON lines for now) & Sentry
- [ ] Run actionlint on the workflows in CI, alongside Biome
- [ ] Consider pnpm's `minimumReleaseAge` setting, so new package versions have to age before they install. Until then `lucide-react` is pinned to an exact release over 2 weeks old
- [ ] Decide whether to add a service worker. The install prompt & the offline notice are in, but nothing is cached, so the app doesn't work offline yet

## Deploying

- [ ] Publish a public demo with `DATA_SOURCE=demo` for the portfolio, at its own address since production now holds the real logbook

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
