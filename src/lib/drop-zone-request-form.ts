import { z } from 'zod'
import { type DropZoneRequestDetails, dropZoneRequestSettings, dropZoneTextPattern } from '~/domain/drop-zone'

// the 1 place a typed drop zone request gets checked. Whatever passes ends up in a public GitHub
// issue, so it's held to dropZoneTextPattern: the characters real names use, & nothing that could ping
// someone or break the formatting there (ADR 0004)

export type DropZoneRequestField = 'name' | 'country'

export type DropZoneRequestParse = { ok: true; details: DropZoneRequestDetails } | { ok: false; fieldErrors: Partial<Record<DropZoneRequestField, string>> }

function textShape(maxLength: number, problem: string) {
  return z
    .string({ error: problem })
    .transform((text) => text.normalize('NFC').trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(2, problem).max(maxLength, problem).regex(dropZoneTextPattern, problem))
}

const requestShape = z.object({
  name: textShape(dropZoneRequestSettings.maxNameLength, `Give the name in 2 to ${dropZoneRequestSettings.maxNameLength} letters, numbers, spaces and simple punctuation.`),
  country: textShape(dropZoneRequestSettings.maxCountryLength, `Give the country in 2 to ${dropZoneRequestSettings.maxCountryLength} letters, spaces and simple punctuation.`),
})

export function parseDropZoneRequest(input: unknown): DropZoneRequestParse {
  const parsed = requestShape.safeParse(input)
  if (parsed.success) return { ok: true, details: parsed.data }

  const fieldErrors: Partial<Record<DropZoneRequestField, string>> = {}
  for (const issue of parsed.error.issues) {
    const field = issue.path[0]
    if ((field === 'name' || field === 'country') && !fieldErrors[field]) fieldErrors[field] = issue.message
  }
  return { ok: false, fieldErrors }
}
