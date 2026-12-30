# Architecture

This document explains how `skydive-log` is structured and why. It is the authoritative reference for design decisions; the [`adr/`](adr/) directory holds the dated decision records that feed into it.

If you only have five minutes, read sections 1 and 2.

---

## 1. Principles

The architecture serves four goals, in roughly this order of priority:

1. **Extensibility under provider churn.** Free tiers expire, student status lapses, APIs deprecate. Every external dependency is reachable behind an interface so a replacement is a one-file change, not a rewrite.
2. **Multi-user readiness from day one.** The app deploys single-user, but no code in the repository assumes a single user exists. The day the contact form gets used and a friend wants in, the only changes are a sign-up route and a feature flag.
3. **Type safety end-to-end.** TypeScript strict mode, Drizzle's inferred types from schema to query, Zod schemas at every untrusted boundary. The compiler is the first reviewer.
4. **Production-grade habits even at one user.** Structured logging, error tracking, automated tests, CI, ADRs. The point is to learn habits that scale; the cost at small scale is small.

## 2. The big picture

The codebase is organised in four concentric layers, with imports allowed only inward:

```
┌─────────────────────────────────────────────────────┐
│  app/  components/                                  │   ← Next.js routes, React UI
│      ↓ uses                                         │
│  ports/                                             │   ← Interfaces (contracts)
│      ↑ implements                                   │
│  adapters/                                          │   ← Gemini, Vercel Blob, Entra, Drizzle...
│      ↑ uses                                         │
│  domain/                                            │   ← Pure business logic
└─────────────────────────────────────────────────────┘
```

- **`domain/`** holds entities (`Jump`, `Tag`, `Equipment`, `DropZone`), value objects (`Altitude`, `FreefallDuration`), and pure functions encoding rules (currency calculation, British Skydiving progression requirements). It imports from nothing except itself and the standard library.
- **`ports/`** holds TypeScript interfaces describing what the domain and app need from the outside world: an `OcrProvider`, a `JumpRepository`, an `AuthProvider`, a `StorageProvider`, a `NotificationProvider`, and the `CatalogueRequestSink` that sends drop zone requests off to be checked.
- **`adapters/`** holds concrete implementations of those interfaces. There is typically one production adapter per port (for example `adapters/db/drizzle-jump-repository.ts`) and one in-memory adapter (`adapters/memory/jump-repository.ts`) that the tests and demo mode share.
- **`app/`** and **`components/`** are the Next.js routes and React UI. They consume `ports/` via a composition root and never import from `adapters/` directly.

Two seams in `src/lib/` keep the edges honest. `services.ts` is the composition root: `DATA_SOURCE=demo` makes it hand out the in-memory adapters seeded with a sample logbook, so the whole UI runs with no database. `current-user.ts` is the only place a page gets a `userId`, so sign-in replaces one function. Features whose ports don't exist yet (partners, weather, your own goals) read from `getPreviewOnlyData()`, which returns sample data in demo mode and empty values otherwise; each field is deleted as its port lands.

This is the ports-and-adapters (a.k.a. hexagonal) pattern. It is the single most important architectural decision in this repo. See [`adr/0001-ports-and-adapters.md`](adr/0001-ports-and-adapters.md).

## 3. Data model

The relational schema centres on `jumps`, which sits at the heart of a small star:

```
                                     users
                                       │
       ┌───────────────┬───────────────┼───────────────┬──────────────┐
       │               │               │               │              │
   equipment    qualifications       jumps         sign_offs     drop_zones
                                       │
         ┌───────────────────┬─────────┴─────────┬───────────────────┐
         │                   │                   │                   │
     jump_tags        jump_equipment       jump_partners        jump_photos
         │
       tags
```

Notable design choices:

- **Every user-owned row has `user_id`.** No exceptions. Today this is enforced by convention, review and the shared repository contract tests; a lint rule is planned once Biome is set up.
- **Jumps can be archived or deleted.** Edits are allowed (handwritten logbooks have errors too), and every jump has `created_at`, `updated_at`, and an `archived_at`. Archiving hides a jump but keeps its number, and the Archived jumps screen (`/jumps/archived`) restores it as it was. Deleting is for a jump logged by mistake: it removes the row and moves every later jump down by 1, so jump numbers stay a continuous count. `jumps_user_number_unique` is deferrable (migration 0003), which lets that renumber run as a single all-or-nothing statement.
- **`tags` are user-owned.** A starter set, defined with the other tag rules (carry-over to the next jump and retirement suggestions) in `src/domain/tag-rules.ts`, is added from Settings today and will be added on first sign-in once auth exists. Users can rename, retire, delete, and add freely; a retired tag (`retired_at` set) is hidden from the jump form but stays on past jumps. Code never references tags by ID or name; always by `canonical_key` (e.g. `aff-1`, `fs`), which survives a rename.
- **Licences, grades and sign-offs are dated rows.** `qualifications` holds each licence or grade held and `sign_offs` each checklist item an instructor has signed, both with an optional `jump_id` for the jump it was signed on (`ON DELETE SET NULL`, so deleting a jump never deletes an award). Codes are text checked by the domain instead of database enums, so a new grade needs no migration, and `awarded_on` is required, borrowing the sign-off jump's date when the real one is lost. [ADR 0003](adr/0003-progression-tables.md) has the reasoning. The `ProgressionRepository` port reads and writes them, and a jump link only lands on one of the user's own active jumps, the same rule tags and gear follow.
- **A jump and its links are saved in one statement.** `JumpRepository.create` and `update` write `jump_tags` and `jump_equipment` in the same SQL statement as the jump, using data-modifying CTEs, so Postgres stores all of it or none of it. Neon's HTTP driver can't hold a transaction open, and a single statement doesn't need one. `createMany` is the same idea for a list of jumps: 1 multi-row `INSERT` saves every jump or none, for jumps without tags or gear. Nothing else writes those link tables, and the in-memory adapters share one store (`src/adapters/memory/store.ts`) for the same reason.
- **Drop zones are one shared catalogue, and a request stays private until it's verified.** A missing drop zone can be requested from the jump form. It's saved straight away with `verified_at` null and `created_by_user_id` set to the requester, so only they see it (`listVisibleTo`), and a GitHub issue asks the maintainer to check it. Adding the `verified` label to that issue puts it in everyone's catalogue. `list()` is the verified catalogue alone. [ADR 0004](adr/0004-drop-zone-requests.md) has the reasoning.
- **A scanned page keeps its photo.** `logbook_pages` records each photographed page: where its photo is stored, its size and the model that read it. `jumps.ocr_source_id` points at the page a jump was read from, `ON DELETE SET NULL`, so a jump outlives its page ([ADR 0005](adr/0005-scanning-logbook-pages.md)).
- **`jump_partners` references other users by `user_id` if they exist on the platform, otherwise stores a free-text name.** This is how the multi-user-ready model handles the "I jumped with a friend who isn't on the app" case.
- **Photos are stored in object storage, not the database.** The `jump_photos` table holds storage keys and metadata; bytes live in object storage.

The full schema is in `src/adapters/db/schema.ts` and is the source of truth — Drizzle generates types from it.

## 4. The OCR pipeline

OCR is the most novel part of the application, and [ADR 0005](adr/0005-scanning-logbook-pages.md) records how it's built. A page goes through four steps:

```
[ photo, shrunk in the browser ]        ← lib/shrink-page-photo.ts
       │  a JPEG at most 2,000 px across and under 1 MB
       ▼
[ readLogbookPageAction ]               ← lib/logbook-scans.ts
       │  OcrProvider.extractJumpsFromImage     ← adapters/gemini/
       │  keepVisibleDropZones                  ← domain/logbook-page.ts
       │  StorageProvider.put, then LogbookPageRepository.create
       ▼  JumpDraft[]
[ Review screen ]                       ← app/(app)/jumps/import
       │  the person edits, ticks and requests missing drop zones
       ▼
[ saveReviewedJumpsAction ]             ← lib/reviewed-jumps.ts
       │  the page is theirs, every jump passes the jump form's schema,
       │  every drop zone is one they can see and no number is taken,
       │  then JumpRepository.createMany
       ▼
[ Jumps saved, each linked to its page ]
```

Five constraints:

1. The `OcrProvider` interface returns `JumpDraft[]`. Drafts are partial and possibly invalid: their fields are nullable, and `dropZoneWritten` keeps what the page says for the drop zone.
2. The review screen is the trust boundary. No code path commits a `Jump` without it (or an explicit manual-entry server action). This is enforced by type discipline: the repository accepts `NewJump`, never `JumpDraft`, and both manual entry and the review screen go through the same Zod schema in `src/lib/jump-form.ts`. That schema has no `ocrSourceId`: the save sets it from a page it has checked belongs to the user.
3. The drop zone catalogue goes in the prompt. The reader gets the drop zones the user can see (`listVisibleTo`), the response schema only lets it answer with one of their ids or null, the domain drops any other id, and the save checks again.
4. The original photo is always retained, in object storage under the user's own prefix and with the model that read it, so a page can be read again by a better model later.
5. A page saves all or nothing. The checks run before anything is written, archived jumps' numbers included, and `createMany` then saves every ticked jump in one statement. A number taken in between comes back to the review screen as a message, with nothing saved and the review still there to correct.

Swap path: an adapter implementing `OcrProvider`, plus the line in `src/lib/services.ts` that hands it out. Reading pages switches on when `GEMINI_API_KEY` and `BLOB_STORE_ID` are set, and an `OCR_PROVIDER` setting to choose between readers waits for a second one.

## 5. Authentication

Auth uses [Auth.js](https://authjs.dev) v5 with the Microsoft Entra ID provider, against an App Registration in the maintainer's personal Azure tenant. [`adr/0002-auth-library.md`](adr/0002-auth-library.md) records why Auth.js rather than Better Auth, and why with **JWT sessions and no database adapter**: the session is a signed `httpOnly` cookie, so sign-in needed no migration and the library never touches the schema.

Until the Entra values are in the environment, sign-in stays switched off: the provider list is empty, the sign-in button is disabled, and `src/lib/current-user.ts` falls back to `DEV_USER_ID` in development only. That is what lets a `DATA_SOURCE=demo` deploy run with no Entra tenant at all.

Flow:

1. User visits a private route. `src/proxy.ts` (Next.js 16's rename of `middleware.ts`) checks a session cookie is present.
2. If absent, redirect to `/login`. The sign-in button kicks off the OIDC authorization-code-with-PKCE flow.
3. Entra authenticates the user and redirects back to `/api/auth/callback/microsoft-entra-id` with an authorization code.
4. Auth.js exchanges the code for tokens. The `signIn` callback applies the allowlist; the `jwt` callback resolves the Entra `oid` claim into a `users` row through `UserRepository` and puts that id on the token.
5. For a brand-new user, the starter tag set is seeded at that point, by the same `addMissingStarterTags` the Settings button uses.
6. Every request afterwards reads the id straight off the cookie, so steady-state auth costs no database queries at all.

Two layers guard a private route, and only one of them is real. The proxy checks that a session cookie *exists*, which is cheap enough to run on every request and needs neither Auth.js nor `AUTH_SECRET`, so it cannot fail open on a configuration problem. `getCurrentUserId()` is the guard that counts: it has Auth.js verify the cookie, and redirects to `/login` when there is no valid session. A missing, expired or forged cookie therefore ends at the sign-in page, never at someone else's logbook.

While the app is single-user, the Entra App Registration is restricted to one tenant and one user object ID via a server-side allowlist (`AUTH_ALLOWED_USER_IDS`, a comma-separated list of Entra object ids). Leaving it unset is the one change required to open the app to multi-user, and even then the App Registration is single-tenant, so "unset" means the maintainer's own tenant rather than the internet.

Entra only accepts callbacks on registered redirect URIs, and only the production domain is registered. Vercel also serves every production deployment on a URL of its own, so the proxy sends any production visit on another host to the production domain (`src/lib/canonical-host.ts`) before sign-in can start there. Previews keep their own URLs, since they run on sample data with no sign-in.

Why Entra: it's the dominant enterprise identity provider, the OIDC implementation is standard, and the credentials transfer cleanly to any future job in a Microsoft-shop environment.

## 6. Storage layout

Object storage, today a private Vercel Blob store, holds two kinds of objects:

```
users/{userId}/logbook-pages/{uploadId}.jpg       ← raw scanned pages
users/{userId}/jumps/{jumpId}/{photoId}.jpg       ← per-jump cropped photos & gear pics
```

All paths are user-scoped. Photos reach the server through a server action once the browser has shrunk them, and the server puts and deletes objects itself, signing in with the short-lived OIDC token Vercel gives each function, so there's no long-lived storage secret at all. The store is private, so reading a photo needs those credentials too. A page's photo is deleted before its row, so a failure leaves a row that can be deleted again rather than a photo nothing points at. Signed URLs, for uploading straight to the bucket and for viewing a stored page, come with resumable reviews ([ADR 0005](adr/0005-scanning-logbook-pages.md)). Moving to an S3-compatible store such as Cloudflare R2, or to Azure Blob, is one more adapter.

## 7. Observability

- **Logging.** All server-side logging goes through `src/lib/log.ts`, which writes one JSON object per line today and will wrap Pino later without its callers changing. Logs are JSON-structured with request ID, user ID (when available), and a level. `console.log` is banned by convention (see `AGENTS.md`); a lint rule arrives with Biome.
- **Error tracking.** Sentry captures unhandled errors on both server and client. Source maps are uploaded on each deploy.
- **Visits & page speed.** Vercel Web Analytics & Speed Insights, rendered in the root layout only when `VERCEL` is set, so local dev & any other host get neither. They're host features rather than something the domain needs, so they sit in the UI shell instead of behind a port. The proxy skips their `/_vercel/` routes.
- **Metrics.** Postponed to v2. The free tier of Better Stack or Axiom will be the target.

## 8. Deployment

The default path is Vercel, which deploys by itself: a preview for every branch, and production whenever `main` changes. The CI workflow (`.github/workflows/ci.yml`) typechecks, tests and builds every pull request and every push to `main`, and `main` requires it to pass before a pull request can merge, so production only ever gets code that passed. Linting joins it once Biome is set up. Database migrations run as a separate, manually triggered workflow (`.github/workflows/migrate.yml`) against the production DB — never automatically on deploy. Its `DATABASE_URL` secret lives in a `production-database` environment, which only one other workflow uses: `.github/workflows/verify-drop-zone.yml` saves a requested drop zone when the maintainer adds the `verified` label to its issue ([ADR 0004](adr/0004-drop-zone-requests.md)).

Since a merge deploys before its migration runs, a new column ships in 2 pull requests, the 1st holding only the files in `drizzle/` & the 2nd adding it to `schema.ts` with the code that uses it. Named column maps already protect reads & updates, however Drizzle's inserts list every column in `schema.ts`, so it's this ordering that protects them.

Two alternative deployments are kept current in case the primary host needs to change:

- **Cloudflare Pages** via the `wrangler` adapter. No credit-card-required free tier.
- **Azure Static Web Apps** via the official GitHub Action. Pairs naturally with Entra ID and uses available Azure credits.

Switching hosts requires: updating env vars in the new provider, pointing DNS at the new endpoint, and disabling the old workflow. No code changes.

## 9. What's deliberately not here

A few decisions worth recording as _not yet_:

- **No microservices.** A monolith is correct at this size. Splitting it would be premature.
- **No GraphQL.** Server Actions and a small REST surface cover the access patterns.
- **No mobile app.** The web app is responsive; a wrapper is v3+ work.
- **No real-time features.** No WebSockets, no SSE. There's no collaborative editing model that requires them.
- **No payments.** This is a personal app. If multi-user ever ships, billing is a separate ADR.

## 10. Decision records

The `adr/` directory holds Architecture Decision Records — short markdown files capturing significant decisions, their context, and their consequences. The format is loosely based on Michael Nygard's template.

Current ADRs:

- [0001 — Ports and adapters architecture](adr/0001-ports-and-adapters.md)
- [0002 — Auth.js v5 with JWT sessions for Microsoft Entra ID sign-in](adr/0002-auth-library.md)
- [0003 — Progression tables](adr/0003-progression-tables.md)
- [0004 — Drop zone requests, private until verified](adr/0004-drop-zone-requests.md)
- [0005 — Scanning logbook pages](adr/0005-scanning-logbook-pages.md)

Add a new ADR whenever a decision is non-obvious, expensive to reverse or one a future maintainer (or a future you) might second-guess.
