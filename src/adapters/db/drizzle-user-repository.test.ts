import { users } from '~/adapters/db/schema'
import { createTestDatabase } from '~/test-support/pglite'
import { runUserRepositoryContract } from '~/test-support/repository-contracts'
import { DrizzleUserRepository } from './drizzle-user-repository'

runUserRepositoryContract('DrizzleUserRepository (PGlite)', async () => {
  const { client, db } = await createTestDatabase()

  return {
    repository: new DrizzleUserRepository(db),
    seedUser: async (email: string, displayName: string | null = null) => {
      const [row] = await db.insert(users).values({ email, displayName }).returning({ id: users.id })
      if (!row) throw new Error('User insert returned no row')
      return row.id
    },
    dispose: async () => {
      await client.close()
    },
  }
})
