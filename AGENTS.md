# AGENTS.md

Instructions for AI coding assistants working in this repository. This file is the canonical agent-guidance document; tool-specific files like `CLAUDE.md` extend or override what's here.

If you are a human reader: this is fine to skim, but the design rationale lives in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## 1. What this project is

`skydive-log` is a private digital skydiving logbook with OCR-based ingest of handwritten logbook pages. It is single-user in deployment but built multi-user-ready at the data layer.

The README is the human entry point; this file is yours.

**Current implementation:** domain types and rules (including BS progression, currency and logbook stats), repository ports, in-memory and Drizzle adapters, a generated migration, Vitest contract tests on PGlite, and the Next.js 16 frontend. Run it on sample data with `DATA_SOURCE=demo` in `.env.local`. Sign-in, drop zone requests and page scanning (OCR and storage, each behind its own port) are built too. Biome is not set up yet.

## 2. Hard rules

These cannot be relaxed without an explicit decision recorded as an ADR:

1. **Ports-and-adapters is non-negotiable.** Code in `src/domain/` must not import from `src/adapters/` or any framework module (`next`, `react`, Drizzle, etc.). Domain talks to the outside world only through interfaces in `src/ports/`.
2. **Every database row owned by a user has a `user_id` column.** Every repository method takes `userId` as a required parameter. Every route handler reads `userId` from the session — never from a query string, body, or header.
3. **No secret values in source.** Use environment variables, Doppler for local dev, hosting-provider env vars in production.
4. **TypeScript strict mode is on.** Do not add `// @ts-ignore`, `// @ts-expect-error`, or `any` to silence errors. If a type is genuinely unknown, model it as `unknown` and narrow.
5. **No `console.log` in committed code.** Use the structured logger in `src/lib/log.ts`.
6. **Never commit a migration without running it locally first.** Drizzle migrations are forward-only in production.

## 3. Conventions

- **Package manager:** pnpm. Do not introduce `npm` or `yarn` lockfiles.
- **Node version:** pinned via `.nvmrc` and `engines` in `package.json`. Don't change the major version without an ADR.
- **Imports:** absolute imports rooted at `~/` (aliased to `src/`). No `../../../`.
- **File naming:** `kebab-case.ts` for files, `PascalCase` for React components and their files (`JumpCard.tsx`), `camelCase` for functions and variables, `SCREAMING_SNAKE` only for env-var keys.
- **Routes:** Next.js App Router. Auth-required routes go under `src/app/(app)/`. Public routes (about, contact, login) go under `src/app/(marketing)/`.
- **Server actions** live next to the route that uses them in an `actions.ts` file. They always start with `'use server'`.
- **React components** are server components by default. Add `'use client'` only when interactivity demands it.
- **Styling:** Tailwind utilities only. No CSS modules, no styled-components. Reach for shadcn/ui primitives before hand-rolling.

## 4. Architectural constraints

### Where things go

| Concern | Location | Notes |
|---------|----------|-------|
| Business entities (Jump, Tag, Equipment) | `src/domain/` | Pure TS, no I/O |
| Validation rules, currency calculation, progression logic | `src/domain/` | Pure functions |
| Tag rules: starter set, carry-over & retirement | `src/domain/tag-rules.ts` | Edit the settings object; Settings offers anything new |
| Interface for OCR, storage, auth, DB | `src/ports/` | TS interfaces only |
| Gemini / Vercel Blob / Entra / Drizzle implementations | `src/adapters/` | One file per adapter |
| Composition root (wiring) | `src/lib/services.ts` | Reads env, picks adapters |
| React UI | `src/components/` | Server components by default |
| Routes / server actions | `src/app/` | Thin — delegate to domain |
| Shared utilities | `src/lib/` | Logger, env parser, etc. |
| Tests | colocated `*.test.ts` next to source | Vitest |

### Forbidden direction of imports

```
app/components  →  ports  →  domain
       ↓
   adapters  →  ports
```

`domain` never imports anything except other `domain`. `adapters` implement `ports`. `app` and `components` use `ports` via the composition root, never `adapters` directly.

### Multi-user-readiness

Even though only one user signs in today, write every query, route, and storage path as if there were a million users. Examples:

- DB: `SELECT * FROM jumps WHERE user_id = $1 AND id = $2` — never just `WHERE id = $2`.
- Storage: object keys are `users/{userId}/logbook-pages/{uploadId}.jpg` or `users/{userId}/jumps/{jumpId}/{photoId}.jpg` (see ARCHITECTURE §6) — never globally addressed.
- Caches: keyed by `userId` if they hold user data.

## 5. Commands you should run

Before claiming a task is done, run these and ensure they all pass:

```bash
pnpm typecheck   # TS errors
pnpm lint        # Biome
pnpm test        # Unit tests
```

For database schema changes:

```bash
pnpm db:generate
pnpm db:migrate
```

A new column goes out in 2 pull requests, since Drizzle's inserts name every column in `schema.ts`, including ones the database doesn't have yet.

1. Edit `schema.ts`, run both commands above, then commit `drizzle/` without the `schema.ts` edit. Merge it & run the Migrate workflow.
2. Add the column to `schema.ts` along with the code that uses it. `pnpm db:generate` should now write nothing.

The column has to be nullable or have a default, since the app carries on inserting rows without it. Until the 2nd pull request merges, don't run `pnpm db:generate` for anything else, as it would write a `DROP COLUMN`.

For e2e changes:

```bash
pnpm test:e2e
```

Never commit if `pnpm typecheck` fails.

`pnpm lint` and `pnpm test:e2e` are not wired up yet; use `pnpm typecheck` and `pnpm test` today.

## 6. Things agents commonly get wrong here

- **Bypassing the ports layer.** Tempting to `import { db } from '~/adapters/db/drizzle'` directly in a route. Don't. Go through the repository interface in `src/ports/`.
- **Calling a bare `select()` or `returning()` in a Drizzle repository.** Either asks for every column in `schema.ts`, even one the database doesn't have until the Migrate workflow runs, so name the columns in a map, & add a new one only once it's migrated. Inserts list every column regardless, which is why a new column ships in 2 pull requests (section 5).
- **Forgetting `userId` on a new query.** Every new query method needs it. A Biome rule to flag missing `userId` is planned; until it exists, check this in review.
- **Adding a `console.log` "just for now".** Use the logger.
- **Treating OCR output as truth.** Extracted jumps are always `JumpDraft`, never `Jump`. They become `Jump` only after the human review screen commits them.
- **Hard-coding tag IDs or names.** Tags are user-editable and can be renamed. Read them by canonical key, never by ID or name. Every tag rule (starter set, carry-over, retirement suggestions) lives in `src/domain/tag-rules.ts`.
- **Reading unbuilt features from anywhere but `getPreviewOnlyData()`.** Partners, weather and your own goals have no ports yet. Their sample data comes through that one function so it can be deleted field by field as each port lands.
- **Using viewport breakpoints for components that live in columns.** Components like `JumpList` respond to their container (`@container` with `@4xl:` variants) so they work in a sidebar and full width alike.
- **Writing to `jump_tags` or `jump_equipment` outside `JumpRepository`.** A jump's tags and gear are saved with the jump in one statement, by passing `tagIds` and `equipmentIds` to `create` or `update`. Writing the links separately brings back the half-saved jump this design removed.
- **Importing `src/lib/jump-form.ts` into a client component.** It holds the Zod schema, so the browser would download Zod. Client components take form types and empty states from `src/lib/form-state.ts` instead.
- **Listing drop zones for a user with `list()`.** `list()` is the verified catalogue alone. Anything a user sees reads `listVisibleTo(userId)`, which adds their own requests and nobody else's ([ADR 0004](docs/adr/0004-drop-zone-requests.md)).
- **Setting `ocrSourceId` from form input.** Which page a jump was read from is set by the server, from a page `checkReviewedJumps` has confirmed is the user's, never parsed from a form ([ADR 0005](docs/adr/0005-scanning-logbook-pages.md)).
- **Deleting a stored photo's row first.** Delete the object from storage, then its row, so a failure leaves a row that can be deleted again rather than a photo nothing points at.
- **Writing tests that hit the network.** Use the in-memory adapters in `src/adapters/memory/`, or PGlite for the Drizzle contract tests. Never connect to Neon.

## 7. When to ask, when to act

**Act without asking** for:
- Adding a new test
- Fixing a typecheck or lint error
- Following an existing pattern to add a new field or route
- Writing or improving documentation

**Ask first** for:
- Anything that touches `src/ports/` (changes the contract)
- Schema changes (DB migrations)
- New external dependencies
- New environment variables
- Anything that bypasses the architectural rules in section 2

## 8. References

- [`README.md`](README.md) — project overview
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — architectural rationale
- [`docs/adr/`](docs/adr/) — recorded decisions
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — human contribution workflow
