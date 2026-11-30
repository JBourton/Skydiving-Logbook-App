import { z } from 'zod'
import { addDays } from '~/domain/calendar-date'
import { equipmentKinds, type NewEquipmentItem } from '~/domain/equipment'
import { todayIsoDate } from '~/lib/format'

// the 1 place gear details from forms get checked, for adding & editing alike

function optionalText(maximumLength: number) {
  return z.preprocess((value) => (typeof value === 'string' ? value.trim() || null : value), z.string().max(maximumLength).nullable().default(null))
}

function blankToNull(value: unknown): unknown {
  return value === '' || value === undefined ? null : value
}

const equipmentFormSchema = z.object({
  kind: z.enum(equipmentKinds),
  make: optionalText(60),
  model: optionalText(60),
  serialNumber: optionalText(60),
  sizeFt2: z.preprocess((value) => (blankToNull(value) === null ? null : Number(value)), z.number().int().min(50).max(400).nullable()),
  // a day's grace either side of midnight, as with jump dates
  purchasedOn: z.preprocess(blankToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((date) => date <= addDays(todayIsoDate(), 1)).nullable()),
  notes: optionalText(500),
})

export function parseEquipmentForm(input: Record<string, unknown>): NewEquipmentItem | null {
  const parsed = equipmentFormSchema.safeParse(input)
  return parsed.success ? parsed.data : null
}
