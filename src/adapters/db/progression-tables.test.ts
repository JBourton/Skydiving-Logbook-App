import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isUniqueViolation } from '~/adapters/db/postgres'
import { jumps, qualifications, signOffs, users } from '~/adapters/db/schema'
import { createTestDatabase } from '~/test-support/pglite'

// these check that migration 0002 builds the tables ADR 0003 describes. The repository that reads &
// writes them comes next, & its contract tests will cover how the app behaves, so here it's only the
// rules Postgres enforces by itself: what's required, what's unique, & what happens when a user or jump goes.

// postgres names each broken rule with a code, so the tests check which rule refused a write
// instead of just that something went wrong
const postgresErrorCodes = {
  notNullViolation: '23502',
  invalidEnumValue: '22P02',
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

async function createJump(userId: string, jumpNumber: number, date: string): Promise<string> {
  const [row] = await database.db.insert(jumps).values({ userId, jumpNumber, date }).returning({ id: jumps.id })
  if (!row) throw new Error('Jump insert returned no row')
  return row.id
}

// the error Postgres refused a write with, or null when it took it
async function refusalOf(write: PromiseLike<unknown>): Promise<unknown> {
  try {
    await write
    return null
  } catch (refusedWriteError) {
    return refusedWriteError
  }
}

describe('qualifications (migration 0002)', () => {
  it('stores a licence & a grade for a jumper, each with the day it was awarded', async () => {
    const userId = await createUser()
    await database.db.insert(qualifications).values([
      { userId, kind: 'licence', code: 'A', awardedOn: '2025-06-14', awardedBy: 'Chief instructor' },
      { userId, kind: 'grade', code: 'FS1', awardedOn: '2025-09-20' },
    ])

    const rows = await database.db.select().from(qualifications).where(eq(qualifications.userId, userId))
    const stored = rows.map((row) => `${row.kind} ${row.code} ${row.awardedOn}`).sort()
    expect(stored).toEqual(['grade FS1 2025-09-20', 'licence A 2025-06-14'])
  })

  it('refuses a 2nd row for a licence already held, but lets another jumper hold the same one', async () => {
    const userId = await createUser()
    const otherUserId = await createUser()
    await database.db.insert(qualifications).values({ userId, kind: 'licence', code: 'A', awardedOn: '2025-06-14' })

    const duplicate = await refusalOf(database.db.insert(qualifications).values({ userId, kind: 'licence', code: 'A', awardedOn: '2025-07-01' }))
    expect(isUniqueViolation(duplicate, 'qualifications_user_kind_code_unique')).toBe(true)

    const otherJumpersLicence = await refusalOf(database.db.insert(qualifications).values({ userId: otherUserId, kind: 'licence', code: 'A', awardedOn: '2025-07-01' }))
    expect(otherJumpersLicence).toBeNull()
  })

  it('refuses an award without a date, since an undated licence could never judge an old jump', async () => {
    const userId = await createUser()
    const undated = await refusalOf(database.client.query(`insert into qualifications (user_id, kind, code) values ($1, 'licence', 'A')`, [userId]))
    expect(undated).toMatchObject({ code: postgresErrorCodes.notNullViolation, column: 'awarded_on' })
  })

  it("refuses a kind that isn't licence or grade", async () => {
    const userId = await createUser()
    const wrongKind = await refusalOf(database.client.query(`insert into qualifications (user_id, kind, code, awarded_on) values ($1, 'certificate', 'A', '2025-06-14')`, [userId]))
    expect(wrongKind).toMatchObject({ code: postgresErrorCodes.invalidEnumValue })
  })
})

describe('sign_offs (migration 0002)', () => {
  it("records an item towards a grade that isn't held yet, which is when items get signed", async () => {
    const userId = await createUser()
    await database.db.insert(signOffs).values({ userId, qualificationCode: 'JM1', itemKey: 'jm1-flight-line-checks', signedOn: '2026-08-15', signedBy: 'Instructor' })

    const heldGrades = await database.db.select().from(qualifications).where(eq(qualifications.userId, userId))
    const signed = await database.db.select().from(signOffs).where(eq(signOffs.userId, userId))
    expect(heldGrades).toHaveLength(0)
    expect(signed.map((row) => row.itemKey)).toEqual(['jm1-flight-line-checks'])
  })

  it('refuses the same item signed twice', async () => {
    const userId = await createUser()
    const flightLineChecks = { userId, qualificationCode: 'JM1', itemKey: 'jm1-flight-line-checks' }
    await database.db.insert(signOffs).values({ ...flightLineChecks, signedOn: '2026-08-15' })

    const signedAgain = await refusalOf(database.db.insert(signOffs).values({ ...flightLineChecks, signedOn: '2026-08-16' }))
    expect(isUniqueViolation(signedAgain, 'sign_offs_user_item_unique')).toBe(true)
  })
})

describe('deleting the rows these point at', () => {
  it('keeps awards & sign-offs when the jump they were signed on goes, losing only the link', async () => {
    const userId = await createUser()
    const jumpId = await createJump(userId, 52, '2026-07-04')
    await database.db.insert(qualifications).values({ userId, kind: 'grade', code: 'CT1', awardedOn: '2026-07-04', jumpId })
    await database.db.insert(signOffs).values({ userId, qualificationCode: 'JM1', itemKey: 'jm1-spotting', signedOn: '2026-07-04', jumpId })

    await database.db.delete(jumps).where(eq(jumps.id, jumpId))

    const [award] = await database.db.select().from(qualifications).where(eq(qualifications.userId, userId))
    const [signOff] = await database.db.select().from(signOffs).where(eq(signOffs.userId, userId))
    expect(award).toMatchObject({ code: 'CT1', awardedOn: '2026-07-04', jumpId: null })
    expect(signOff).toMatchObject({ itemKey: 'jm1-spotting', jumpId: null })
  })

  it("takes a user's awards & sign-offs with them, & leaves everyone else's alone", async () => {
    const leavingUserId = await createUser()
    const stayingUserId = await createUser()
    for (const userId of [leavingUserId, stayingUserId]) {
      await database.db.insert(qualifications).values({ userId, kind: 'licence', code: 'A', awardedOn: '2025-06-14' })
      await database.db.insert(signOffs).values({ userId, qualificationCode: 'JM1', itemKey: 'jm1-spotting', signedOn: '2026-07-04' })
    }

    await database.db.delete(users).where(eq(users.id, leavingUserId))

    const awardsLeft = await database.db.select().from(qualifications)
    const signOffsLeft = await database.db.select().from(signOffs)
    expect(awardsLeft.map((row) => row.userId)).toEqual([stayingUserId])
    expect(signOffsLeft.map((row) => row.userId)).toEqual([stayingUserId])
  })
})
