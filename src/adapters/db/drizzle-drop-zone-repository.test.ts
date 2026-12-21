import { randomUUID } from 'node:crypto'
import { dropZones, users } from '~/adapters/db/schema'
import { runDropZoneRepositoryContract } from '~/test-support/repository-contracts'
import { createTestDatabase } from '~/test-support/pglite'
import { DrizzleDropZoneRepository } from './drizzle-drop-zone-repository'

runDropZoneRepositoryContract(
  'DrizzleDropZoneRepository (PGlite)',
  async (seed) => {
    const { client, db } = await createTestDatabase()

    // a seeded request points at its requester, so their users row has to exist 1st
    const requesterIds = [...new Set(seed.map((zone) => zone.createdByUserId).filter((userId): userId is string => userId !== null))]
    if (requesterIds.length > 0) {
      await db.insert(users).values(requesterIds.map((userId) => ({ id: userId, email: `${userId}@example.test` })))
    }

    if (seed.length > 0) {
      await db.insert(dropZones).values(
        seed.map((zone) => ({
          id: zone.id,
          name: zone.name,
          country: zone.country,
          latitude: zone.latitude,
          longitude: zone.longitude,
          iataCode: zone.iataCode,
          createdByUserId: zone.createdByUserId,
          createdAt: zone.createdAt,
          verifiedAt: zone.verifiedAt,
        })),
      )
    }

    return {
      repository: new DrizzleDropZoneRepository(db),
      createUser: async () => {
        const [row] = await db.insert(users).values({ email: `${randomUUID()}@example.test` }).returning({ id: users.id })
        if (!row) throw new Error('User insert returned no row')
        return row.id
      },
      dispose: async () => {
        await client.close()
      },
    }
  },
)
