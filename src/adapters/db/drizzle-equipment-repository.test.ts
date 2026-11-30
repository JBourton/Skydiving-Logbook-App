import { randomUUID } from 'node:crypto'
import { users } from '~/adapters/db/schema'
import { runEquipmentRepositoryContract } from '~/test-support/repository-contracts'
import { createTestDatabase } from '~/test-support/pglite'
import { DrizzleEquipmentRepository } from './drizzle-equipment-repository'
import { DrizzleJumpRepository } from './drizzle-jump-repository'

runEquipmentRepositoryContract('DrizzleEquipmentRepository (PGlite)', async () => {
  const { client, db } = await createTestDatabase()

  return {
    equipment: new DrizzleEquipmentRepository(db),
    jumps: new DrizzleJumpRepository(db),
    createUser: async () => {
      const [row] = await db.insert(users).values({ email: `${randomUUID()}@example.test` }).returning({ id: users.id })
      if (!row) throw new Error('User insert returned no row')
      return row.id
    },
    dispose: async () => {
      await client.close()
    },
  }
})
