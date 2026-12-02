# ADR 0002: Auth.js v5 with JWT sessions for Microsoft Entra ID sign-in

- **Status:** Accepted
- **Date:** 2026-12-02
- **Decider:** Project maintainer

## Context

`skydive-log` deploys single-user but is built multi-user-ready. Until now every page has got its
user id from `getCurrentUserId()`, which reads `DEV_USER_ID` in development and throws in
production. That is deliberate: it means an unauthenticated deploy cannot expose a real logbook, and
it also means the real logbook cannot go online at all until sign-in exists.

The identity provider was settled in ADR 0001: Microsoft Entra ID, chosen because OIDC against the
dominant enterprise IdP is the experience worth having. What was left open is which library drives
that flow. Two candidates:

- **Auth.js v5** (`next-auth@5.0.0-beta.x`). The incumbent, referenced throughout `README.md` and
  `docs/ARCHITECTURE.md` §5. In September 2025 the Auth.js project became part of Better Auth; v5
  has been on the beta channel since October 2023 and now receives security patches rather than
  features. The Auth.js team's own guidance points new projects at Better Auth *unless* they want
  stateless sessions with no database.
- **Better Auth** (`better-auth@1.7.x`). Actively developed, TypeScript-first, explicit Next.js 16
  support, a Drizzle adapter and a CLI that generates its schema.

The deciding constraint is the existing schema. `users` already exists with the shape this app
wants, is referenced by eight tables with `ON DELETE CASCADE`, and already carries a unique
`entra_object_id` column put there for exactly this purpose. Better Auth expects to own the user,
session, account and verification tables; pointing it at `users` means adding columns it needs
(`emailVerified`, `name`, `image`), reconciling its text ids against our `uuid` primary key, and
accepting that an upgrade to the library can move our schema. Auth.js with a database adapter has
the same problem.

Neither has that problem if the library never touches the database at all.

## Decision

Use **Auth.js v5 (`next-auth@5.0.0-beta.32`) with the JWT session strategy and no database
adapter.**

Concretely:

- The session is a signed, `httpOnly` cookie. No session, account or verification tables exist, and
  **no migration is required** for sign-in.
- A new `UserRepository` port owns the one piece of database work sign-in needs:
  `findOrCreateByExternalIdentity`. It matches on the provider's user id (Entra's `oid` claim)
  first, falls back to a case-insensitive email match so a row created before sign-in existed is
  *linked* rather than duplicated, and creates a row when neither matches.
- The `jwt` callback runs only on first sign-in (it is the only time Auth.js supplies `profile`),
  resolves the internal `users.id`, seeds the starter tag set for a brand-new user, and stores the
  id on the token. Every request after that reads the id from the cookie, so steady-state auth costs
  no database queries.
- `getCurrentUserId()` stays the single identity seam, exactly as its comment promised. It now asks
  the session first and keeps `DEV_USER_ID` as a development-only fallback.
- Route protection lives in `src/proxy.ts` (Next.js 16's rename of `middleware.ts`) via the
  split-config pattern: `auth.config.ts` holds the providers and the `authorized` callback and
  imports nothing heavy, so the proxy bundle never pulls in Drizzle.
- `AUTH_ALLOWED_USER_IDS` holds a comma-separated allowlist of Entra object ids. When it is unset,
  anyone the App Registration admits may sign in, which is the documented one-change path to
  multi-user. Because the App Registration is single-tenant and the tenant is personal, "unset"
  still means "people in my own tenant", not "the internet".

## Consequences

### Positive

- Zero schema change. `users` stays the application's table, designed by us, not by a dependency.
- Tiny blast radius: an auth config, a route handler, a proxy, one port and a rewritten
  `getCurrentUserId()`. The library is confined to the adapter edge, which is what ADR 0001 asks of
  every external dependency.
- Stateless sessions suit serverless hosting: no session read per request, nothing to clean up.
- The flow already written down in `docs/ARCHITECTURE.md` §5 is the flow that gets built, so the
  documentation does not need rewriting around a different library.

### Negative

- **It is a beta, and a slow-moving one.** `5.0.0-beta.32` shipped on 20 July 2026; the line before
  it shipped in April. Security advisories are still being issued and fixed, but new features are
  not coming. This is a dependency with a known end date.
- Stateless sessions cannot be revoked server-side. Signing out clears the cookie; it does not
  invalidate a copy of it. At one user on a single-tenant App Registration this is an acceptable
  risk, and Entra can still disable the account.
- Changing a user's details does not refresh an existing token until they sign in again.

### Neutral

- One new dependency and four new environment variables.

## Alternatives considered

- **Better Auth with a Drizzle adapter.** The better-maintained library, and the right answer for a
  project starting from an empty database. Rejected here because it wants to own tables this project
  already owns, and the reconciliation cost is paid in the one place (`users`) where a mistake
  cascades into eight other tables.
- **Hand-rolled OIDC** (authorization code with PKCE, ID token validated against the tenant JWKS
  with `jose`). Genuinely tempting: the surface is small for a single provider, it is zero
  dependencies, and it would teach the OIDC mechanics that motivated choosing Entra in the first
  place. Rejected for now because the subtle parts (state and nonce handling, token validation,
  cookie flags) are exactly the parts where a quiet mistake is a security hole, and they cannot be
  verified without a live tenant. Worth revisiting as a learning exercise once the flow works.
- **Auth.js v5 with a database adapter.** Same table-ownership objection as Better Auth, with none
  of Better Auth's maintenance advantage.

## Revisit when

Any one of these should reopen the decision:

- Database-backed sessions become necessary (revocation, "sign out everywhere", device lists).
- A second identity provider is wanted, especially for genuine multi-user sign-up.
- `next-auth@5` stops receiving security patches.

The migration target in each case is Better Auth. Because the library never touched the schema, the
move is: swap the config and route handler, keep `UserRepository`, keep `getCurrentUserId()`.

## References

- ADR 0001 — ports and adapters, which is why the library sits at the edge.
- `docs/ARCHITECTURE.md` §5 — the sign-in flow this implements.
- Auth.js upgrade guide, which documents the Next.js 16 `middleware.ts` to `proxy.ts` rename.
