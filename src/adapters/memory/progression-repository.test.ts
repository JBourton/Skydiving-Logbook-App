import { randomUUID } from 'node:crypto'
import { runProgressionRepositoryContract } from '~/test-support/repository-contracts'
import { InMemoryJumpRepository } from './jump-repository'
import { InMemoryProgressionRepository } from './progression-repository'
import { createInMemoryStore } from './store'

runProgressionRepositoryContract('InMemoryProgressionRepository', async () => {
  const store = createInMemoryStore()
  return { progression: new InMemoryProgressionRepository(store), jumps: new InMemoryJumpRepository(store), createUser: async () => randomUUID() }
})
