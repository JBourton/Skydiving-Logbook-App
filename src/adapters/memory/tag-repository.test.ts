import { randomUUID } from 'node:crypto'
import { runTagRepositoryContract } from '~/test-support/repository-contracts'
import { InMemoryJumpRepository } from './jump-repository'
import { createInMemoryStore } from './store'
import { InMemoryTagRepository } from './tag-repository'

runTagRepositoryContract('InMemoryTagRepository', async () => {
  const store = createInMemoryStore()
  return { tags: new InMemoryTagRepository(store), jumps: new InMemoryJumpRepository(store), createUser: async () => randomUUID() }
})
