import { randomUUID } from 'node:crypto'
import { runEquipmentRepositoryContract } from '~/test-support/repository-contracts'
import { InMemoryEquipmentRepository } from './equipment-repository'
import { InMemoryJumpRepository } from './jump-repository'
import { createInMemoryStore } from './store'

runEquipmentRepositoryContract('InMemoryEquipmentRepository', async () => {
  const store = createInMemoryStore()
  return { equipment: new InMemoryEquipmentRepository(store), jumps: new InMemoryJumpRepository(store), createUser: async () => randomUUID() }
})
