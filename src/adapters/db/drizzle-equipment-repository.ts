import { and, eq } from 'drizzle-orm'
import { type Database, isUuid } from '~/adapters/db/postgres'
import { equipment, jumpEquipment } from '~/adapters/db/schema'
import { compareEquipment, type EquipmentItem, type NewEquipmentItem } from '~/domain/equipment'
import type { EquipmentRepository } from '~/ports/equipment-repository'

// purchase_date is a timestamp column, but it only ever means a calendar day, so I pin it to UTC
// midnight on the way in & read the date back out on the way out
function toEquipmentItem(row: typeof equipment.$inferSelect): EquipmentItem {
  return {
    id: row.id,
    userId: row.userId,
    kind: row.kind,
    make: row.make,
    model: row.model,
    serialNumber: row.serialNumber,
    sizeFt2: row.sizeFt2,
    purchasedOn: row.purchaseDate ? row.purchaseDate.toISOString().slice(0, 10) : null,
    notes: row.notes,
    retiredAt: row.retiredAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function equipmentColumns(item: NewEquipmentItem) {
  return {
    kind: item.kind,
    make: item.make ?? null,
    model: item.model ?? null,
    serialNumber: item.serialNumber ?? null,
    sizeFt2: item.sizeFt2 ?? null,
    purchaseDate: item.purchasedOn ? new Date(`${item.purchasedOn}T00:00:00Z`) : null,
    notes: item.notes ?? null,
  }
}

export class DrizzleEquipmentRepository implements EquipmentRepository {
  constructor(private readonly db: Database) {}

  async listByUser(userId: string): Promise<EquipmentItem[]> {
    const rows = await this.db.select().from(equipment).where(eq(equipment.userId, userId))
    return rows.map(toEquipmentItem).sort(compareEquipment)
  }

  async create(userId: string, newItem: NewEquipmentItem): Promise<EquipmentItem> {
    const [row] = await this.db.insert(equipment).values({ userId, ...equipmentColumns(newItem) }).returning()
    if (!row) throw new Error('Equipment insert returned no row')
    return toEquipmentItem(row)
  }

  async update(userId: string, id: string, changes: NewEquipmentItem): Promise<EquipmentItem | null> {
    if (!isUuid(id)) return null
    const [row] = await this.db
      .update(equipment)
      .set({ ...equipmentColumns(changes), updatedAt: new Date() })
      .where(and(eq(equipment.userId, userId), eq(equipment.id, id)))
      .returning()
    return row ? toEquipmentItem(row) : null
  }

  async setRetired(userId: string, id: string, retired: boolean): Promise<EquipmentItem | null> {
    if (!isUuid(id)) return null
    const [row] = await this.db
      .update(equipment)
      .set({ retiredAt: retired ? new Date() : null, updatedAt: new Date() })
      .where(and(eq(equipment.userId, userId), eq(equipment.id, id)))
      .returning()
    return row ? toEquipmentItem(row) : null
  }

  async remove(userId: string, id: string): Promise<boolean> {
    if (!isUuid(id)) return false
    // the jump_equipment rows go too, through the foreign key's ON DELETE CASCADE
    const removed = await this.db.delete(equipment).where(and(eq(equipment.userId, userId), eq(equipment.id, id))).returning({ id: equipment.id })
    return removed.length > 0
  }

  async equipmentByJump(userId: string): Promise<Map<string, EquipmentItem[]>> {
    const rows = await this.db.select().from(jumpEquipment).innerJoin(equipment, eq(jumpEquipment.equipmentId, equipment.id)).where(eq(equipment.userId, userId))

    const equipmentByJumpId = new Map<string, EquipmentItem[]>()
    for (const row of rows) {
      equipmentByJumpId.set(row.jump_equipment.jumpId, [...(equipmentByJumpId.get(row.jump_equipment.jumpId) ?? []), toEquipmentItem(row.equipment)])
    }
    for (const jumpsEquipment of equipmentByJumpId.values()) jumpsEquipment.sort(compareEquipment)
    return equipmentByJumpId
  }
}
