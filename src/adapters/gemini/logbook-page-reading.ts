import { z } from 'zod'
import type { JumpDraft } from '~/domain/jump'
import type { DropZoneChoice } from '~/ports/ocr-provider'

// what Gemini is told & what it's allowed to answer when it reads a logbook page (ADR 0005). It's kept
// apart from the HTTP call, so the instructions are easy to read & tune on their own

export const pageReadingInstructions = [
  'You read photos of handwritten British skydiving logbook pages. Each row on a page is one jump.',
  "Return every jump row you can see, in the order they're written. Skip column headings, totals carried forward and anything else that isn't a jump.",
  'Copy only what is written. Use null for anything blank, crossed out or unreadable, and never guess a value or copy it from another row.',
  'Dates are written day first, so 03/07/26 is 3 July 2026. Return them as YYYY-MM-DD, or null if any part is unclear.',
  'Altitudes are in feet and often shortened, so an exit written as 13 or 13k means 13000, and a deployment written as 3.5 or 3.5k means 3500.',
  'Delay is the freefall time in seconds. Canopy size is in square feet.',
  "For the drop zone, put the text exactly as it's written in dropZoneWritten. Then put the id of the drop zone it means from the list you're given in dropZoneId, or null if none of them matches.",
  "Description is the notes about the jump. Authoriser is the name of whoever signed the jump off, if it's legible.",
].join('\n')

/** The drop zones this user can see, given to the model as 1 JSON object a line. */
export function dropZoneListText(dropZones: readonly DropZoneChoice[]): string {
  if (dropZones.length === 0) return 'There are no drop zones to pick from, so dropZoneId is always null.'
  return ['The drop zones to pick from:', ...dropZones.map(({ id, name, country }) => JSON.stringify({ id, name, country }))].join('\n')
}

// gemini's response schema is a subset of OpenAPI's, so these are its type names rather than JSON Schema's
function nullableField(type: 'STRING' | 'INTEGER', description: string) {
  return { type, nullable: true, description }
}

/**
 * The shape Gemini's reply has to take. The drop zone can only be 1 of the ids it was given, or null, so
 * the model has no way to make 1 up, & dropZoneWritten comes 1st so it reads the page before it picks.
 */
export function pageReadingSchema(dropZones: readonly DropZoneChoice[]) {
  const dropZoneIdDescription = 'the id of the listed drop zone the written one means, or null'
  // an enum can't be empty, so with nothing to pick from the id is left open & the domain drops whatever comes back
  const dropZoneId = dropZones.length > 0 ? { ...nullableField('STRING', dropZoneIdDescription), enum: dropZones.map((dropZone) => dropZone.id) } : nullableField('STRING', dropZoneIdDescription)
  const jumpProperties = {
    jumpNumber: nullableField('INTEGER', 'the jump number'),
    date: nullableField('STRING', 'the date as YYYY-MM-DD'),
    dropZoneWritten: nullableField('STRING', 'the drop zone exactly as written'),
    dropZoneId,
    aircraft: nullableField('STRING', 'the aircraft'),
    exitAltitudeFt: nullableField('INTEGER', 'the exit altitude in feet'),
    deployAltitudeFt: nullableField('INTEGER', 'the deployment altitude in feet'),
    delaySeconds: nullableField('INTEGER', 'the freefall delay in seconds'),
    canopySizeFt2: nullableField('INTEGER', 'the canopy size in square feet'),
    description: nullableField('STRING', 'the notes about the jump'),
    authoriser: nullableField('STRING', 'who signed the jump off'),
  }
  const fieldOrder = Object.keys(jumpProperties)
  return {
    type: 'OBJECT',
    properties: { jumps: { type: 'ARRAY', items: { type: 'OBJECT', properties: jumpProperties, required: fieldOrder, propertyOrdering: fieldOrder } } },
    required: ['jumps'],
  }
}

// what the reply is checked against before anything trusts it. Nullish rather than nullable, so a
// field the model left out counts as blank instead of failing the whole page
const readJumpShape = z.object({
  jumpNumber: z.number().nullish(),
  date: z.string().nullish(),
  dropZoneWritten: z.string().nullish(),
  dropZoneId: z.string().nullish(),
  aircraft: z.string().nullish(),
  exitAltitudeFt: z.number().nullish(),
  deployAltitudeFt: z.number().nullish(),
  delaySeconds: z.number().nullish(),
  canopySizeFt2: z.number().nullish(),
  description: z.string().nullish(),
  authoriser: z.string().nullish(),
})

export const pageReadingShape = z.object({ jumps: z.array(readJumpShape) })

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/

function textOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

function wholeNumberOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null
}

/** Turns a checked reply into drafts. Anything that isn't the right kind of value is left blank for the review. */
export function draftsFromReading(reading: z.output<typeof pageReadingShape>): JumpDraft[] {
  return reading.jumps.map((row) => {
    const draft: JumpDraft = {
      dropZoneId: textOrNull(row.dropZoneId),
      dropZoneWritten: textOrNull(row.dropZoneWritten),
      aircraft: textOrNull(row.aircraft),
      exitAltitudeFt: wholeNumberOrNull(row.exitAltitudeFt),
      deployAltitudeFt: wholeNumberOrNull(row.deployAltitudeFt),
      delaySeconds: wholeNumberOrNull(row.delaySeconds),
      canopySizeFt2: wholeNumberOrNull(row.canopySizeFt2),
      description: textOrNull(row.description),
      authoriser: textOrNull(row.authoriser),
    }
    // a draft leaves out the number & date it couldn't read, rather than holding null for them
    const jumpNumber = wholeNumberOrNull(row.jumpNumber)
    if (jumpNumber !== null && jumpNumber > 0) draft.jumpNumber = jumpNumber
    const date = textOrNull(row.date)
    if (date !== null && isoDatePattern.test(date)) draft.date = date
    return draft
  })
}
