import type { EquipmentItem, NewEquipmentItem } from '~/domain/equipment'

export interface EquipmentRepository {
  /** The user's gear, retired items included, in kind order then by name (see compareEquipment). */
  listByUser(userId: string): Promise<EquipmentItem[]>

  create(userId: string, newItem: NewEquipmentItem): Promise<EquipmentItem>

  /** Replaces an item's details. Returns null when the item isn't the user's. */
  update(userId: string, id: string, changes: NewEquipmentItem): Promise<EquipmentItem | null>

  /** Retires an item or brings it back. Returns null when the item isn't the user's. */
  setRetired(userId: string, id: string, retired: boolean): Promise<EquipmentItem | null>

  /** Deletes an item & takes it off every jump. Returns false when the item isn't the user's. */
  remove(userId: string, id: string): Promise<boolean>

  /**
   * The gear on each of the user's jumps (put there by JumpRepository, together with the jump),
   * keyed by jump id, each list in listByUser order. Jumps with no gear are left out.
   */
  equipmentByJump(userId: string): Promise<Map<string, EquipmentItem[]>>
}
