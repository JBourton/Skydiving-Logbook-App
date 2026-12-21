import { randomUUID } from 'node:crypto'
import { InMemoryJumpRepository } from '~/adapters/memory/jump-repository'
import { createInMemoryStore } from '~/adapters/memory/store'
import { runLogbookPageRepositoryContract } from '~/test-support/repository-contracts'
import { InMemoryLogbookPageRepository } from './logbook-page-repository'

runLogbookPageRepositoryContract('InMemoryLogbookPageRepository', async () => {
  // 1 store for both, like 1 database, so deleting a page can unlink the jumps read from it
  const store = createInMemoryStore()
  return { pages: new InMemoryLogbookPageRepository(store), jumps: new InMemoryJumpRepository(store), createUser: async () => randomUUID() }
})
