import { randomUUID } from 'node:crypto'
import { runTagRepositoryContract } from '~/test-support/repository-contracts'
import { InMemoryJumpRepository } from './jump-repository'
import { InMemoryTagRepository } from './tag-repository'

runTagRepositoryContract('InMemoryTagRepository', async () => {
  const jumps = new InMemoryJumpRepository()
  return { tags: new InMemoryTagRepository(jumps), jumps, createUser: async () => randomUUID() }
})
