import { randomUUID } from 'node:crypto'
import { createInMemoryStore, type InMemoryStore } from '~/adapters/memory/store'
import { compareEquipment, type EquipmentItem, type NewEquipmentItem } from '~/domain/equipment'
import type { EquipmentRepository } from '~/ports/equipment-repository'

function equipmentFields(item: NewEquipmentItem) {
  return {
    kind: item.kind,
    make: item.make ?? null,
    model: item.model ?? null,
    serialNumber: item.serialNumber ?? null,
    sizeFt2: item.sizeFt2 ?? null,
    purchasedOn: item.purchasedOn ?? null,
    notes: item.notes ?? null,
  }
}

export class InMemoryEquipmentRepository implements EquipmentRepository {
  constructor(private readonly store: InMemoryStore = createInMemoryStore()) {}

  async listByUser(userId: string): Promise<EquipmentItem[]> {
    return this.store.equipment.filter((item) => item.userId === userId).sort(compareEquipment).map((item) => ({ ...item }))
  }

  async create(userId: string, newItem: NewEquipmentItem): Promise<EquipmentItem> {
    const now = new Date()
    const item: EquipmentItem = { id: randomUUID(), userId, ...equipmentFields(newItem), retiredAt: null, createdAt: now, updatedAt: now }
    this.store.equipment.push(item)
    return { ...item }
  }

  async update(userId: string, id: string, changes: NewEquipmentItem): Promise<EquipmentItem | null> {
    const item = this.store.equipment.find((candidate) => candidate.userId === userId && candidate.id === id)
    if (!item) return null

    Object.assign(item, equipmentFields(changes), { updatedAt: new Date() })
    return { ...item }
  }

  async setRetired(userId: string, id: string, retired: boolean): Promise<EquipmentItem | null> {
    const item = this.store.equipment.find((candidate) => candidate.userId === userId && candidate.id === id)
    if (!item) return null

    item.retiredAt = retired ? new Date() : null
    item.updatedAt = new Date()
    return { ...item }
  }

  async remove(userId: string, id: string): Promise<boolean> {
    const index = this.store.equipment.findIndex((item) => item.userId === userId && item.id === id)
    if (index === -1) return false

    this.store.equipment.splice(index, 1)
    // the same tidy-up Postgres does through the foreign key's ON DELETE CASCADE
    this.store.jumpEquipment.splice(0, this.store.jumpEquipment.length, ...this.store.jumpEquipment.filter((link) => link.equipmentId !== id))
    return true
  }

  async equipmentByJump(userId: string): Promise<Map<string, EquipmentItem[]>> {
    const usersEquipment = new Map(this.store.equipment.filter((item) => item.userId === userId).map((item) => [item.id, item]))
    const equipmentByJumpId = new Map<string, EquipmentItem[]>()
    for (const link of this.store.jumpEquipment) {
      const item = usersEquipment.get(link.equipmentId)
      if (item) equipmentByJumpId.set(link.jumpId, [...(equipmentByJumpId.get(link.jumpId) ?? []), { ...item }])
    }
    for (const jumpsEquipment of equipmentByJumpId.values()) jumpsEquipment.sort(compareEquipment)
    return equipmentByJumpId
  }
}
