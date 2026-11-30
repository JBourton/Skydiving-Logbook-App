// the kit you own & jump with. Rented rigs aren't here: each jump records its canopy size instead.

// same order as the equipment_kind enum in schema.ts, which is also the order gear is shown in
export const equipmentKinds = ['container', 'main_canopy', 'reserve_canopy', 'aad', 'altimeter', 'helmet', 'audible', 'jumpsuit', 'goggles', 'other'] as const

export type EquipmentKind = (typeof equipmentKinds)[number]

export type EquipmentItem = {
  id: string
  userId: string
  kind: EquipmentKind
  make: string | null
  model: string | null
  serialNumber: string | null
  /** canopies only */
  sizeFt2: number | null
  /** 'YYYY-MM-DD' */
  purchasedOn: string | null
  notes: string | null
  /** set when retired (sold, worn out): hidden from the jump form, but still on every past jump */
  retiredAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export type NewEquipmentItem = {
  kind: EquipmentKind
  make?: string | null
  model?: string | null
  serialNumber?: string | null
  sizeFt2?: number | null
  purchasedOn?: string | null
  notes?: string | null
}

/** "Cookie G4", or an empty string when neither make nor model was recorded, so pages can fall back to the kind. */
export function equipmentName(item: Pick<EquipmentItem, 'make' | 'model'>): string {
  return [item.make, item.model].filter(Boolean).join(' ')
}

/** Kind order 1st, then name. */
export function compareEquipment(a: Pick<EquipmentItem, 'kind' | 'make' | 'model'>, b: Pick<EquipmentItem, 'kind' | 'make' | 'model'>): number {
  const kindOrder = equipmentKinds.indexOf(a.kind) - equipmentKinds.indexOf(b.kind)
  return kindOrder !== 0 ? kindOrder : equipmentName(a).localeCompare(equipmentName(b), 'en-GB', { numeric: true })
}

/** Gear from the previous jump that should already be ticked on the next: all of it, since you jump the same kit, except anything retired. */
export function equipmentToCarryOver<T extends Pick<EquipmentItem, 'retiredAt'>>(previousJumpEquipment: readonly T[]): T[] {
  return previousJumpEquipment.filter((item) => item.retiredAt === null)
}
