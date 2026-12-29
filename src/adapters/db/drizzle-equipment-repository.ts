import { and, eq } from 'drizzle-orm'
import { type Database, isUuid } from '~/adapters/db/postgres'
import { equipment, jumpEquipment } from '~/adapters/db/schema'
import { compareEquipment, type EquipmentItem, type NewEquipmentItem } from '~/domain/equipment'
import type { EquipmentRepository } from '~/ports/equipment-repository'

// named for the same reason as the drop zone repository's columns (ADR 0004). The purchase price is left
// out, since nothing reads it yet
const equipmentColumns = {
  id: equipment.id,
  userId: equipment.userId,
  kind: equipment.kind,
  make: equipment.make,
  model: equipment.model,
  serialNumber: equipment.serialNumber,
  sizeFt2: equipment.sizeFt2,
  purchaseDate: equipment.purchaseDate,
  retiredAt: equipment.retiredAt,
  notes: equipment.notes,
  createdAt: equipment.createdAt,
  updatedAt: equipment.updatedAt,
}

// purchase_date is a timestamp column, but it only ever means a calendar day, so I pin it to UTC
// midnight on the way in & read the date back out on the way out
function toEquipmentItem(row: Pick<typeof equipment.$inferSelect, keyof typeof equipmentColumns>): EquipmentItem {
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

function equipmentValues(item: NewEquipmentItem) {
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
    const rows = await this.db.select(equipmentColumns).from(equipment).where(eq(equipment.userId, userId))
    return rows.map(toEquipmentItem).sort(compareEquipment)
  }

  async create(userId: string, newItem: NewEquipmentItem): Promise<EquipmentItem> {
    const [row] = await this.db.insert(equipment).values({ userId, ...equipmentValues(newItem) }).returning(equipmentColumns)
    if (!row) throw new Error('Equipment insert returned no row')
    return toEquipmentItem(row)
  }

  async update(userId: string, id: string, changes: NewEquipmentItem): Promise<EquipmentItem | null> {
    if (!isUuid(id)) return null
    const [row] = await this.db
      .update(equipment)
      .set({ ...equipmentValues(changes), updatedAt: new Date() })
      .where(and(eq(equipment.userId, userId), eq(equipment.id, id)))
      .returning(equipmentColumns)
    return row ? toEquipmentItem(row) : null
  }

  async setRetired(userId: string, id: string, retired: boolean): Promise<EquipmentItem | null> {
    if (!isUuid(id)) return null
    const [row] = await this.db
      .update(equipment)
      .set({ retiredAt: retired ? new Date() : null, updatedAt: new Date() })
      .where(and(eq(equipment.userId, userId), eq(equipment.id, id)))
      .returning(equipmentColumns)
    return row ? toEquipmentItem(row) : null
  }

  async remove(userId: string, id: string): Promise<boolean> {
    if (!isUuid(id)) return false
    // the jump_equipment rows go too, through the foreign key's ON DELETE CASCADE
    const removed = await this.db.delete(equipment).where(and(eq(equipment.userId, userId), eq(equipment.id, id))).returning({ id: equipment.id })
    return removed.length > 0
  }

  async equipmentByJump(userId: string): Promise<Map<string, EquipmentItem[]>> {
    const rows = await this.db
      .select({ jumpId: jumpEquipment.jumpId, item: equipmentColumns })
      .from(jumpEquipment)
      .innerJoin(equipment, eq(jumpEquipment.equipmentId, equipment.id))
      .where(eq(equipment.userId, userId))

    const equipmentByJumpId = new Map<string, EquipmentItem[]>()
    for (const row of rows) {
      equipmentByJumpId.set(row.jumpId, [...(equipmentByJumpId.get(row.jumpId) ?? []), toEquipmentItem(row.item)])
    }
    for (const jumpsEquipment of equipmentByJumpId.values()) jumpsEquipment.sort(compareEquipment)
    return equipmentByJumpId
  }
}
