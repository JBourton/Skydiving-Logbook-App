# ADR 0005: Scanning logbook pages

- **Status:** Accepted
- **Date:** 2026-12-21
- **Amended:** 2026-12-22, signing in to Vercel Blob with OIDC, since a store created in the project
  sets only `BLOB_STORE_ID`
- **Decider:** Project maintainer

## Context

The app exists to digitise a paper logbook, and typing hundreds of jumps in by hand is the slow way.
The human half was built early: the scan screen, the review screen and the action that saves reviewed
jumps through the same Zod schema as manual entry (`docs/ARCHITECTURE.md` §4). What was missing is
reading a photo and keeping it.

The forces at play:

- **OCR output is never the truth.** Nothing reaches the logbook until a person has checked it against
  the photo, so the review screen stays the trust boundary.
- **The model mustn't invent drop zones.** The catalogue is shared, and a request is private to whoever
  made it until it's verified (ADR 0004).
- **Providers churn.** The original plan named Gemini 2.5 Flash. Google deprecated it before this was
  built: since 1 December 2026 its requests are answered by 3.5 Flash-Lite, and new projects can't
  choose it.
- **Free tiers have terms.** Gemini's free tier may use what's sent to it to improve Google's products.
  Vercel Blob is free on Hobby within its limits (1 GB of storage a month), and going over pauses it
  for 30 days rather than charging.
- **The app runs on Neon and Vercel alone.** The original plan named Cloudflare R2 for photos, which
  would mean a new Cloudflare account with a payment method on file.
- **Phone photos are big.** They're 3 to 8 MB, and a server action accepts 1 MB by default.
- **Migrations merge before they run,** and Neon's HTTP transport has no transactions, so a migration
  that fails part way can't roll back.
- **Every user-owned row has `user_id`,** and storage keys are scoped to their owner (§6).

## Decision

### The flow

1. The browser shrinks the photo with the Canvas API: the longest edge at most 2,000 px, as a JPEG
   under 1 MB.
2. A server action checks it's a JPEG within that size, sends it to the page reader with the drop zones
   this user can see, and checks every drop zone that comes back. Then the photo goes to a private Vercel
   Blob store and a `logbook_pages` row records it.
3. The review screen shows the drafts beside the photo. The save action checks the page is this
   user's, checks the drop zones again and sets `ocr_source_id` itself.

### Ports

- `OcrProvider.extractJumpsFromImage(photo, dropZones)` returns `JumpDraft[]` and says which model it
  is, which is stored with each page. A provider that's refusing for now throws `PageReaderBusyError`,
  so the app can say "try again later" without knowing which provider it is.
- `StorageProvider` has `put` and `delete`. Deleting a key that isn't there succeeds, so a delete can
  always be tried again.
- `LogbookPageRepository` has `create`, `findById` and `delete`, each taking `userId`.
- `JumpDraft` gains `dropZoneWritten`, what the page actually says.

Each has an in-memory adapter for the tests and demo mode, and the repository has contract tests that
run against both adapters.

### The drop zone catalogue goes in the prompt

- The prompt lists `listVisibleTo(userId)`: the verified catalogue plus this user's own requests, as
  id, name and country.
- The response schema only allows one of those ids or null, so the model can't return an id that
  doesn't exist. It also returns the drop zone as written.
- `keepVisibleDropZones` in the domain still drops any id this user can't see, so no provider is ever
  trusted, and the save action checks again.

### Data

- Migration 0005 adds `logbook_pages`: `id`, `user_id` (`ON DELETE CASCADE`), `storage_key` (unique),
  `content_type`, `size_bytes`, `ocr_model` and `created_at`.
- `jumps.ocr_source_id` becomes a foreign key to it, `ON DELETE SET NULL`, so a jump outlives its page.
- Adding that key makes Postgres check the existing rows, which is the one part that isn't purely
  additive. Nothing has ever set the column, and a query checks it's empty before the Migrate
  workflow runs.
- The jump form's schema no longer accepts `ocrSourceId`. Provenance is set on the server from a page
  it has checked, never taken from a form.

### The order of the writes

- Reading comes 1st, so a page that can't be read stores nothing.
- Then the photo, then its row, so a row never points at a missing photo. If the row can't be saved,
  the photo is deleted again.
- Discarding a page deletes the photo 1st, then the row. A row whose photo is gone can be deleted
  again, whereas a photo whose row went 1st could never be found.

### Providers

- **Gemini 3.8 Flash** on the free tier, through plain `fetch` to `generateContent`, with every reply
  checked by Zod and a 60 s timeout. The thinking level is low, since reading handwriting is careful
  copying rather than reasoning, and the photo is sent at high media resolution. The model id is a
  setting in `src/lib/services.ts`.
- **Vercel Blob**, in a private store, through Vercel's `@vercel/blob` SDK. On Vercel it signs in with
  `BLOB_STORE_ID` and the short-lived OIDC token Vercel gives each function, so there's no long-lived
  secret, and a read-write token works instead outside Vercel. Private means every read needs those
  credentials, so a photo only ever reaches a browser through the app. The SDK makes its own HTTP calls, so the adapter takes its `put` and `del`
  as replaceable functions for the tests.
- Without `GEMINI_API_KEY` and `BLOB_STORE_ID`, reading pages stays switched off. Demo mode uses
  the in-memory reader, which reads any photo as the sample page.

## Consequences

### Positive

- A page of jumps goes from photo to drafts in one step, and the person still checks every one.
- Every drop zone on a saved jump is one its owner can see, checked by the schema, the domain and the
  save action.
- The original photo is kept, along with which model read it, so pages can be read again by a better
  model later.
- Either provider can be swapped by writing one adapter.

### Negative

- On the free tier, Google may use the pages it reads to improve its products. That's acceptable for
  the maintainer's own logbook, but not for anyone else's.
- A page whose review is abandoned keeps its photo and row until resumable reviews or a clean-up exist.
- Deleting a user deletes their pages' rows but not their photos in storage. There's no account
  deletion yet.
- Vercel Blob's Hobby allowance is 1 GB, a few thousand shrunk pages. Past it, Blob pauses for 30 days.
- One page is read at a time.
- One more dependency.

### Neutral

- Two new environment variables: `GEMINI_API_KEY`, and `BLOB_STORE_ID`, which Vercel adds when the
  Blob store is created in the project.

## Alternatives considered

- **Uploading straight from the browser with a signed URL.** The standard pattern for large files,
  and it keeps them off the server. Rejected for now because it needs 2 more round trips, for a photo
  that's under 1 MB once shrunk.
- **Storing the photo before reading it.** Every failed read would leave a photo behind to clean up.
- **The model returning only the written name, matched to the catalogue in the domain.** Handwritten
  names are abbreviated ("Hib", "Langar"), so an exact match would rarely find one. The model matches
  far better, as long as the schema and the domain check what it picks.
- **Cloudflare R2.** S3-compatible with 10 GB free, and an adapter for it was written first, signed
  with `aws4fetch`. It was dropped before merging because it needs a new Cloudflare account with a
  payment method, whereas Vercel Blob comes with the Vercel project the app already runs on.
- **Google's SDK for Gemini.** The app makes 1 kind of call to Gemini, so the SDK would be a large
  dependency for very little.
- **Azure Document Intelligence.** Strong at forms, but the Azure subscription is meant to hold no
  resources at all.
- **Photos in Postgres.** Neon's free plan has little room, and photos would crowd out the data that
  matters.
- **Gemini 3.5 Flash-Lite.** Lighter, but on the free tier both cost nothing, so the stronger reader
  wins. Trying it is a one-line change.

## Revisit when

- Anyone besides the maintainer scans pages: move to Gemini's paid tier, where requests aren't used to
  improve Google's products, and add a daily limit on pages per user.
- The catalogue grows to hundreds of drop zones: send only the ones near the user, or their country's.
- Resumable reviews arrive: `StorageProvider` gains `get` and short-lived signed URLs.
- Photos need to be bigger than 1 MB, or there are many users: upload straight to storage with signed
  URLs, which Vercel Blob can issue.
- Photos outgrow Vercel Blob's free 1 GB: move to an S3-compatible store such as R2, which is one
  adapter.

## References

- ADR 0001 — ports and adapters, which is why both providers sit behind ports.
- ADR 0004 — drop zone requests, which is why the prompt uses `listVisibleTo`.
- `docs/ARCHITECTURE.md` §4 (the OCR pipeline) and §6 (storage layout).
