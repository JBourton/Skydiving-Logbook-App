import { readdir, readFile } from 'node:fs/promises'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dropZones } from '~/adapters/db/schema'
import { createTestDatabase } from '~/test-support/pglite'

// these check what migration 0004 does to drop_zones by itself (ADR 0004). The repository that reads
// & writes requests has its own contract tests, so here it's only the columns & their defaults.

const migrationsFolder = new URL('../../../drizzle/', import.meta.url)

type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>

let database: TestDatabase

beforeEach(async () => {
  database = await createTestDatabase()
})

afterEach(async () => {
  await database.client.close()
})

// the statement from the real migration file that adds verified_at, found by what it does rather than by
// its file name, so this still works if the migration has to be regenerated under a new number
async function addVerifiedAtStatement(): Promise<string> {
  for (const fileName of (await readdir(migrationsFolder)).filter((name) => name.endsWith('.sql'))) {
    const statements = (await readFile(new URL(fileName, migrationsFolder), 'utf8')).split('--> statement-breakpoint')
    const statement = statements.find((candidate) => candidate.includes('ADD COLUMN "verified_at"'))
    if (statement) return statement
  }
  throw new Error('no migration adds drop_zones.verified_at')
}

describe('drop zone request columns (migration 0004)', () => {
  it('counts every drop zone that was there before the migration as verified', async () => {
    // I wind drop_zones back to how it was before 0004, add a row the old way, then run 0004's statement
    await database.client.exec('ALTER TABLE drop_zones DROP COLUMN verified_at')
    await database.client.exec("INSERT INTO drop_zones (name, country) VALUES ('Skydive Langar', 'United Kingdom')")
    await database.client.exec(await addVerifiedAtStatement())

    const [row] = await database.db.select({ verifiedAt: dropZones.verifiedAt }).from(dropZones).where(eq(dropZones.name, 'Skydive Langar'))
    expect(row?.verifiedAt).toBeInstanceOf(Date)
  })

  it('counts a drop zone added without saying, as the add-drop-zone script does, as verified', async () => {
    await database.db.insert(dropZones).values({ name: 'Skydive Hibaldstow', country: 'United Kingdom' })

    const [row] = await database.db.select({ verifiedAt: dropZones.verifiedAt, requestSentAt: dropZones.requestSentAt }).from(dropZones)
    expect(row?.verifiedAt).toBeInstanceOf(Date)
    expect(row?.requestSentAt).toBeNull()
  })

  it('keeps a request unverified & unsent until it says otherwise', async () => {
    await database.db.insert(dropZones).values({ name: 'Skydive Strathallan', country: 'United Kingdom', verifiedAt: null })

    const [row] = await database.db.select({ verifiedAt: dropZones.verifiedAt, requestSentAt: dropZones.requestSentAt }).from(dropZones)
    expect(row).toEqual({ verifiedAt: null, requestSentAt: null })
  })

  it('records when a request was sent', async () => {
    const sentAt = new Date('2026-12-19T10:00:00Z')
    await database.db.insert(dropZones).values({ name: 'Skydive Strathallan', country: 'United Kingdom', verifiedAt: null })
    await database.db.update(dropZones).set({ requestSentAt: sentAt }).where(eq(dropZones.name, 'Skydive Strathallan'))

    const [row] = await database.db.select({ requestSentAt: dropZones.requestSentAt }).from(dropZones)
    expect(row?.requestSentAt).toEqual(sentAt)
  })
})
