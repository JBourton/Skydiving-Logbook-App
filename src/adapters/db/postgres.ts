import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import type * as schema from '~/adapters/db/schema'

// the bits every Drizzle adapter shares. `Database` accepts any Postgres driver Drizzle supports,
// which is how the same adapter runs on Neon in production & on PGlite in the tests.
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>

const UNIQUE_VIOLATION = '23505'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type PostgresErrorLike = { code?: unknown; constraint?: unknown; cause?: unknown }

/**
 * True when `error` is a unique violation on the named constraint. Drivers wrap Postgres's own
 * error, so I walk the cause chain until I find it (or run out).
 */
export function isUniqueViolation(error: unknown, constraintName: string): boolean {
  const seen = new Set<unknown>()
  let current: unknown = error

  while (current !== null && typeof current === 'object' && !seen.has(current)) {
    seen.add(current)
    const candidate = current as PostgresErrorLike
    if (candidate.code === UNIQUE_VIOLATION && candidate.constraint === constraintName) return true
    current = candidate.cause
  }
  return false
}

/** Postgres throws on a malformed uuid instead of just finding nothing, so ids from forms get checked 1st. */
export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value)
}
