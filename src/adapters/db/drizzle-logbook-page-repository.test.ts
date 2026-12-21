import { randomUUID } from 'node:crypto'
import { DrizzleJumpRepository } from '~/adapters/db/drizzle-jump-repository'
import { users } from '~/adapters/db/schema'
import { createTestDatabase } from '~/test-support/pglite'
import { runLogbookPageRepositoryContract } from '~/test-support/repository-contracts'
import { DrizzleLogbookPageRepository } from './drizzle-logbook-page-repository'

runLogbookPageRepositoryContract('DrizzleLogbookPageRepository (PGlite)', async () => {
  const { client, db } = await createTestDatabase()
  return {
    pages: new DrizzleLogbookPageRepository(db),
    jumps: new DrizzleJumpRepository(db),
    createUser: async () => {
      const [row] = await db.insert(users).values({ email: `${randomUUID()}@example.test` }).returning({ id: users.id })
      if (!row) throw new Error('User insert returned no row')
      return row.id
    },
    dispose: () => client.close(),
  }
})
