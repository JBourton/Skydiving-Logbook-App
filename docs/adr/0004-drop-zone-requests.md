# ADR 0004: Drop zone requests, private until verified

- **Status:** Accepted
- **Date:** 2026-12-19
- **Decider:** Project maintainer

## Context

Drop zones are a global catalogue: every jumper picks from the same list, so a jump at Skydive Langar
points at the same row whoever logged it. Until now the only way in was `pnpm db:add-drop-zone`, run by
the maintainer, so a jumper at a drop zone that isn't listed could only leave the drop zone blank.

The forces at play:

- **Nobody should be held up.** A missing drop zone shouldn't stop a jump being logged, or wait on the
  maintainer.
- **One user's typo mustn't reach everyone.** The app is single-user today but multi-user ready, and the
  catalogue is shared.
- **Someone has to check each one.** Names get misspelt, and the catalogue wants coordinates and IATA
  codes that a jumper won't know.
- **The repository is public,** so anything sent to its issues is public too.
- **External services go down.** A request has to survive GitHub being unreachable.
- **Migrations merge first and run after.** The Migrate workflow only runs from `main`, so live code
  meets an unmigrated database for a few minutes after every merge.

## Decision

A request saves an unverified drop zone straight away, which only the person who asked can see. A
GitHub issue is opened for the maintainer to check and enrich it, and labelling that issue `verified`
puts the drop zone in everyone's catalogue.

### Data

- Migration 0004 adds 2 nullable columns to `drop_zones`. `verified_at` defaults to `now()`, so every
  existing row and anything `pnpm db:add-drop-zone` inserts counts as verified, and only a request
  saves null. `request_sent_at` records when a request reached GitHub, so unsent ones can be found and
  sent again.
- The requester is the existing `created_by_user_id` (nullable, `ON DELETE SET NULL`), so there's no
  new user column.
- A drop zone is visible to a user when it's verified or they requested it.

### Ports

- `DropZoneRepository.list()` keeps its signature and returns verified drop zones only. With every
  existing row verified by the migration, that's the same rows as before.
- New methods: `listVisibleTo(userId)`, `createRequest`, `listRequestsBy` and `markRequestSent`.
  Anything a user sees reads `listVisibleTo(userId)`.
- A new port, `CatalogueRequestSink`, with one method, `send(request)`. The request holds the drop
  zone's id, name and country and has no field for who asked, so no adapter can put that in a public
  issue.

### Flow

The drop zone is saved first. Sending runs after the response, through Next's `after()`, and a failure
is logged and leaves the request unsent. Each new request also sends any older unsent ones, and
Settings lists your requests with a button to send unsent ones again. It's a small transactional
outbox: the database remembers what still has to go out.

### Sending: a GitHub App opens the issue

A GitHub App, installed on this repository only with Issues: read and write, opens the issue directly.
The adapter signs a short-lived JWT with the app's private key using `node:crypto`, swaps it for an
installation token that lasts an hour, and asks for that token to cover only this repository and
`issues: write`. It uses plain `fetch` and no SDK. Before opening an issue it looks for one that
already carries the request id, so a request sent twice can't open 2 issues.

### The public issue

The title is "Drop zone request: name, country", with the label `drop-zone-request`. The body explains
how to verify and holds the request id (the drop zone's own random id) and the details in a fenced
json block. Names and countries may only use letters, digits, spaces and the punctuation real names
use, so a request can't ping anyone or break the formatting.

### Verifying

Adding the `verified` label runs `.github/workflows/verify-drop-zone.yml`. It only acts when the
repository owner adds the label (not an app or bot) to an open issue carrying `drop-zone-request`. It
runs in the `production-database` environment, passes the issue body to `pnpm db:verify-drop-zone`
through an environment variable, validates the json block with Zod, and updates that one unverified
row. On success it comments and closes the issue; otherwise it says why, removes the label and changes
nothing. Closing an issue as not planned turns the request down, and the drop zone stays private to
whoever asked.

### Duplicates and limits

- Before saving a request, the drop zones the user can already see are checked for the same name in
  the same country, ignoring case, extra spaces and accents typed 2 ways. A match is picked instead of
  saving a new request.
- Two users asking for the same new drop zone get a private row each, for the maintainer to merge when
  verifying.
- Each user can make 10 requests in any 24 hours, counted from their own rows, so no extra service is
  needed.

### Shipping it

The feature reads the new columns on nearly every page, and Drizzle's bare `select()` names every
column in the schema. So migration 0004 ships first in its own pull request, with the drop zone query
naming its columns so it works before and after the migration, and the feature follows once the
Migrate workflow has run.

## Consequences

### Positive

- A jump at a missing drop zone can be logged straight away, and the request costs the jumper 2 fields.
- The catalogue stays clean: nothing anyone types reaches anyone else until it's been checked.
- GitHub sits behind a port, so the issue tracker can be swapped for an admin screen without touching
  the app.
- The GitHub token can only touch issues on this repository and expires after an hour, and issues are
  opened by the app's bot, so the maintainer is notified of each one.

### Negative

- The app's private key is a long-lived secret. It's stored as a Sensitive, Production-only Vercel
  variable, and can be rotated from the app's settings.
- A second workflow can read the production `DATABASE_URL`. It's limited to the owner's own labelling
  and to updating one unverified row.
- A turned-down request looks the same as a waiting one to the person who made it.
- Merging duplicate requests is manual.

### Neutral

- Two new environment variables, `GITHUB_APP_ID` and `GITHUB_APP_PRIVATE_KEY`. Without them, requests
  are still saved and simply wait, unsent.
- Two labels, `drop-zone-request` and `verified`, have to exist in the repository.

## Alternatives considered

- **`repository_dispatch` and a workflow that opens the issue,** with a fine-grained personal access
  token. The original plan. Rejected because dispatch needs Contents: write, which can also push
  branches, and every pushed branch gets a Vercel preview with a Neon copy of the production data. A
  leaked token could deploy code that reads the logbook, and a GitHub App can't avoid that while
  dispatch is used.
- **A fine-grained token opening the issue directly.** Only Issues: write, but the issue is opened as
  the maintainer, so GitHub never notifies her, and a leaked token could add the `verified` label as
  her, passing the workflow's owner check.
- **Requests visible to everyone straight away.** Simplest, but one user's typo would reach everyone's
  catalogue.
- **A separate `drop_zone_requests` table as an outbox.** It would repeat the requester, and saving a
  drop zone with its request would need a 2-table write. 2 columns on `drop_zones` do the same job.
- **Verifying by hand with SQL, or with a script run locally.** No record of who verified what, and the
  local route needs production credentials on a laptop. The script exists for emergencies, but the
  workflow is the everyday path.
- **A unique index against duplicates.** Matching that ignores case and accents reads more clearly in
  the domain, the request button is disabled while it saves, and requests are private per user, so a
  database index couldn't catch 2 users asking for the same drop zone anyway.

## Revisit when

- Someone besides the maintainer verifies requests: the owner check becomes a team or permission check.
- Requests are common enough that merging duplicates by hand is a chore.
- The catalogue gets its own admin screen, or the repository stops being public.

## References

- ADR 0001 — ports and adapters, which is why GitHub sits behind `CatalogueRequestSink`.
- `docs/ARCHITECTURE.md` §3 (data model) and §8 (deployment).
