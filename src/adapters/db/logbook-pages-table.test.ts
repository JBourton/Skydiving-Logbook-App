import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { jumps, logbookPages, users } from '~/adapters/db/schema'
import { createTestDatabase } from '~/test-support/pglite'

// these check that migration 0005 builds what ADR 0005 describes, through the rules Postgres enforces by
// itself: a jump can only point at a page that exists, a photo has 1 record, & a deleted user takes
// their pages with them. The repository's own behaviour is in its contract tests.

// postgres names each broken rule with a code, so the tests check which rule refused a write
const postgresErrorCodes = {
  foreignKeyViolation: '23503',
  uniqueViolation: '23505',
}

type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>

let database: TestDatabase

beforeEach(async () => {
  database = await createTestDatabase()
})

afterEach(async () => {
  await database.client.close()
})

async function createUser(): Promise<string> {
  const [row] = await database.db.insert(users).values({ email: `${randomUUID()}@example.test` }).returning({ id: users.id })
  if (!row) throw new Error('User insert returned no row')
  return row.id
}

async function createPage(userId: string): Promise<string> {
  const id = randomUUID()
  await database.db.insert(logbookPages).values({ id, userId, storageKey: `users/${userId}/logbook-pages/${id}.jpg`, contentType: 'image/jpeg', sizeBytes: 380_000, ocrModel: 'gemini-3.8-flash' })
  return id
}

// the Postgres error code a write was refused with, or null when it was taken. Drivers wrap the
// original error, so I walk the cause chain to find it
async function refusalCodeOf(write: PromiseLike<unknown>): Promise<unknown> {
  try {
    await write
    return null
  } catch (refusedWriteError) {
    let current: unknown = refusedWriteError
    while (current !== null && typeof current === 'object') {
      if ('code' in current && typeof current.code === 'string' && /^\d{2}[0-9A-Z]{3}$/.test(current.code)) return current.code
      current = 'cause' in current ? current.cause : null
    }
    return 'no Postgres code'
  }
}

describe('logbook_pages (migration 0005)', () => {
  it("only lets a jump point at a page that's really there", async () => {
    const userId = await createUser()
    const pageId = await createPage(userId)

    expect(await refusalCodeOf(database.db.insert(jumps).values({ userId, jumpNumber: 1, date: '2026-06-01', ocrSourceId: pageId }))).toBeNull()
    expect(await refusalCodeOf(database.db.insert(jumps).values({ userId, jumpNumber: 2, date: '2026-06-01', ocrSourceId: randomUUID() }))).toBe(postgresErrorCodes.foreignKeyViolation)
  })

  it('keeps 1 record per stored photo', async () => {
    const userId = await createUser()
    const pageId = await createPage(userId)
    const [page] = await database.db.select({ storageKey: logbookPages.storageKey }).from(logbookPages).where(eq(logbookPages.id, pageId))

    const sameKeyAgain = database.db.insert(logbookPages).values({ userId, storageKey: page?.storageKey ?? '', contentType: 'image/jpeg', sizeBytes: 1, ocrModel: 'gemini-3.8-flash' })
    expect(await refusalCodeOf(sameKeyAgain)).toBe(postgresErrorCodes.uniqueViolation)
  })

  it('keeps the jumps when their page goes, & takes the pages when their user goes', async () => {
    const userId = await createUser()
    const pageId = await createPage(userId)
    const [jump] = await database.db.insert(jumps).values({ userId, jumpNumber: 7, date: '2026-06-01', ocrSourceId: pageId }).returning({ id: jumps.id })

    await database.db.delete(logbookPages).where(eq(logbookPages.id, pageId))
    expect(await database.db.select({ ocrSourceId: jumps.ocrSourceId }).from(jumps).where(eq(jumps.id, jump?.id ?? ''))).toEqual([{ ocrSourceId: null }])

    const secondPageId = await createPage(userId)
    await database.db.delete(users).where(eq(users.id, userId))
    expect(await database.db.select({ id: logbookPages.id }).from(logbookPages).where(eq(logbookPages.id, secondPageId))).toEqual([])
  })
})
