import { randomUUID } from 'node:crypto'
import { runUserRepositoryContract } from '~/test-support/repository-contracts'
import { createInMemoryStore } from './store'
import { InMemoryUserRepository } from './user-repository'

runUserRepositoryContract('InMemoryUserRepository', async () => {
  const store = createInMemoryStore()

  return {
    repository: new InMemoryUserRepository(store),
    seedUser: async (email: string, displayName: string | null = null) => {
      const now = new Date()
      const id = randomUUID()
      store.users.push({ id, email, displayName, entraObjectId: null, createdAt: now, updatedAt: now })
      return id
    },
  }
})
