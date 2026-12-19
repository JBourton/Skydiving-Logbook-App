import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DrizzleDropZoneRepository } from '~/adapters/db/drizzle-drop-zone-repository'
import { dropZones, users } from '~/adapters/db/schema'
import { createTestDatabase } from '~/test-support/pglite'
import { verifyRequestedDropZone } from './drop-zone-verification'

type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>

let database: TestDatabase
let repository: DrizzleDropZoneRepository

beforeEach(async () => {
  database = await createTestDatabase()
  repository = new DrizzleDropZoneRepository(database.db)
})

afterEach(async () => {
  await database.client.close()
})

async function createUser(): Promise<string> {
  const [row] = await database.db.insert(users).values({ email: `${randomUUID()}@example.test` }).returning({ id: users.id })
  if (!row) throw new Error('User insert returned no row')
  return row.id
}

describe('verifying a requested drop zone', () => {
  it("saves the maintainer's corrections & puts it in everyone's catalogue, keeping who asked", async () => {
    const requesterId = await createUser()
    const request = await repository.createRequest(requesterId, { name: 'Skydive Strathalan', country: 'United Kingdom' })
    const verifiedAt = new Date('2026-12-20T09:00:00Z')

    const verified = await verifyRequestedDropZone(database.db, { requestId: request.id, name: 'Skydive Strathallan', country: 'United Kingdom', latitude: 56.326, longitude: -3.749, iataCode: null }, verifiedAt)

    expect(verified).toBe(true)
    expect(await repository.list()).toEqual([{ ...request, name: 'Skydive Strathallan', latitude: 56.326, longitude: -3.749, verifiedAt }])
    expect((await repository.listVisibleTo(await createUser())).map((dropZone) => dropZone.name)).toEqual(['Skydive Strathallan'])
  })

  it('changes nothing for a drop zone that is already verified', async () => {
    const [langar] = await database.db.insert(dropZones).values({ name: 'Skydive Langar', country: 'United Kingdom' }).returning({ id: dropZones.id })

    expect(await verifyRequestedDropZone(database.db, { requestId: langar?.id ?? '', name: 'Renamed', country: 'Spain', latitude: null, longitude: null, iataCode: null })).toBe(false)
    expect((await repository.list()).map((dropZone) => [dropZone.name, dropZone.country])).toEqual([['Skydive Langar', 'United Kingdom']])
  })

  it('changes nothing for an id that is unknown or malformed', async () => {
    const details = { name: 'Skydive Strathallan', country: 'United Kingdom', latitude: null, longitude: null, iataCode: null }

    expect(await verifyRequestedDropZone(database.db, { ...details, requestId: randomUUID() })).toBe(false)
    expect(await verifyRequestedDropZone(database.db, { ...details, requestId: 'not-a-uuid' })).toBe(false)
    expect(await repository.list()).toEqual([])
  })
})
