import { z } from 'zod'
import { addDays } from '~/domain/calendar-date'
import { gradeCodes, isSignOffItemKey, licenceCodes } from '~/domain/progression'
import { todayIsoDate } from '~/lib/format'

// the 1 place licence, grade & sign-off forms get checked. ADR 0003 keeps codes as plain text in the
// database, so this boundary & the domain's lists are what keep a mistyped code out of it.
// It holds Zod, so like jump-form.ts it's for server actions only, never client components.

const progressionFormSettings = {
  maxSignerLength: 80,
}

// an empty box arrives as '' or not at all, & both mean "not given"
function blankToNull(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

// a real calendar day that's already happened (give or take a time zone), so 31 Feb & next year are turned away
function isPastCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value && value <= addDays(todayIsoDate(), 1)
}

const optionalDate = z.string().optional().transform(blankToNull).refine((value) => value === null || isPastCalendarDate(value))

const optionalJumpNumber = z
  .string()
  .optional()
  .transform((value) => {
    const given = blankToNull(value)
    return given === null ? null : Number(given)
  })
  .refine((value) => value === null || (Number.isInteger(value) && value > 0))

const optionalSigner = z.string().max(progressionFormSettings.maxSignerLength).optional().transform(blankToNull)

const awardFormSchema = z.object({
  code: z.enum([...licenceCodes, ...gradeCodes]),
  awardedOn: optionalDate,
  jumpNumber: optionalJumpNumber,
  awardedBy: optionalSigner,
})

const signOffFormSchema = z
  .object({
    qualificationCode: z.enum(gradeCodes),
    itemKey: z.string(),
    signedOn: optionalDate,
    jumpNumber: optionalJumpNumber,
    signedBy: optionalSigner,
  })
  .refine((form) => isSignOffItemKey(form.qualificationCode, form.itemKey))

export type AwardForm = z.infer<typeof awardFormSchema>

export type SignOffForm = z.infer<typeof signOffFormSchema>

export function parseAwardForm(input: Record<string, unknown>): AwardForm | null {
  const parsed = awardFormSchema.safeParse(input)
  return parsed.success ? parsed.data : null
}

export function parseSignOffForm(input: Record<string, unknown>): SignOffForm | null {
  const parsed = signOffFormSchema.safeParse(input)
  return parsed.success ? parsed.data : null
}
