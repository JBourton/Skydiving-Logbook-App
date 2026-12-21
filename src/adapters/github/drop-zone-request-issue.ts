import { z } from 'zod'
import { dropZoneRequestSettings, dropZoneTextPattern, type VerifiedDropZoneDetails } from '~/domain/drop-zone'
import type { CatalogueRequest } from '~/ports/catalogue-request-sink'

// what a drop zone request looks like as a GitHub issue, & how the verify step reads it back. The
// repository's public, so an issue holds the drop zone's details & id & never who asked (ADR 0004).

export const dropZoneIssueLabels = {
  // on every request issue, & what the verify workflow looks for
  request: 'drop-zone-request',
  // adding this is how the maintainer says a request is right
  verified: 'verified',
}

export type IssueToOpen = { title: string; body: string; labels: string[] }

export type VerifiedDropZoneReading = { ok: true; details: VerifiedDropZoneDetails } | { ok: false; problem: string }

function textShape(maxLength: number) {
  return z.string().trim().min(2).max(maxLength).regex(dropZoneTextPattern, 'use letters, numbers, spaces & simple punctuation only')
}

const verifiedDetailsShape = z.object({
  requestId: z.uuid(),
  name: textShape(dropZoneRequestSettings.maxNameLength),
  country: textShape(dropZoneRequestSettings.maxCountryLength),
  latitude: z.number().min(-90).max(90).nullable().default(null),
  longitude: z.number().min(-180).max(180).nullable().default(null),
  // the 3-letter code some drop zones have as an airfield, like ZQZ
  iataCode: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'use 3 letters or null').nullable().default(null),
})

export function dropZoneRequestIssue(request: CatalogueRequest): IssueToOpen {
  const details: VerifiedDropZoneDetails = { requestId: request.requestId, name: request.name, country: request.country, latitude: null, longitude: null, iataCode: null }
  return {
    title: `Drop zone request: ${request.name}, ${request.country}`,
    labels: [dropZoneIssueLabels.request],
    body: [
      "Someone asked for this drop zone to be added to the catalogue. Until it's verified, only they can see it.",
      '',
      'To verify it:',
      '',
      "1. Check it's a real drop zone, then correct the details below and add its coordinates and IATA code if you know them.",
      `2. Add the \`${dropZoneIssueLabels.verified}\` label. A workflow saves it to the catalogue and closes this issue.`,
      '',
      'To turn it down, close this issue as not planned. It stays private to whoever asked.',
      '',
      '```json',
      JSON.stringify(details, null, 2),
      '```',
    ].join('\n'),
  }
}

/** Reads the json block back out of a request issue, as the maintainer left it, & checks every field. */
export function readVerifiedDropZone(issueBody: string): VerifiedDropZoneReading {
  // a body edited in the browser can come back with Windows line endings
  const jsonBlock = /```json[^\S\n]*\n([\s\S]*?)\n```/.exec(issueBody.replace(/\r\n/g, '\n'))?.[1]
  if (jsonBlock === undefined) return { ok: false, problem: 'the issue has no json block to read the drop zone from' }

  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(jsonBlock)
  } catch (jsonBlockError) {
    return { ok: false, problem: `the json block isn't valid JSON (${jsonBlockError instanceof Error ? jsonBlockError.message : String(jsonBlockError)})` }
  }

  const checked = verifiedDetailsShape.safeParse(parsedJson)
  return checked.success ? { ok: true, details: checked.data } : { ok: false, problem: z.prettifyError(checked.error) }
}
