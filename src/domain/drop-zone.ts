// drop zones are a global catalogue that everyone picks from. A missing one can be requested: it's
// saved straight away as unverified, so nobody's held up logging a jump, & only the person who asked
// can see it until it's been checked & verified. Then it's in everyone's catalogue (ADR 0004).

export const dropZoneRequestSettings = {
  // how many drop zones 1 person can request in any 24 hours, which keeps spam off the public issue tracker
  maxRequestsPerDay: 10,
  maxNameLength: 80,
  maxCountryLength: 60,
}

/**
 * The characters a requested name or country may use: letters in any language, digits, spaces & the
 * punctuation real drop zone names have. A request ends up in a public GitHub issue, so anything that
 * could ping someone there or break its formatting, like @ or a backtick, is left out.
 */
export const dropZoneTextPattern = /^[\p{L}\p{M}\p{N} '’.,&()\/-]+$/u

export type DropZone = {
  id: string
  name: string
  country: string
  latitude: number | null
  longitude: number | null
  iataCode: string | null
  /** who requested it, or null for a drop zone added straight to the catalogue */
  createdByUserId: string | null
  createdAt: Date
  /** when it was checked & opened to everyone; null while it's still a request */
  verifiedAt: Date | null
}

/** What someone types to ask for a drop zone that isn't listed. */
export type DropZoneRequestDetails = {
  name: string
  country: string
}

/** A drop zone someone requested, with when the request was sent off to be checked, if it has been. */
export type DropZoneRequest = {
  dropZone: DropZone
  sentAt: Date | null
}

/** What the maintainer confirmed when verifying a request, which becomes the catalogue entry. */
export type VerifiedDropZoneDetails = Pick<DropZone, 'name' | 'country' | 'latitude' | 'longitude' | 'iataCode'> & {
  /** the requested drop zone's id, as it appears in its GitHub issue */
  requestId: string
}

/** Verified drop zones are everyone's, & an unverified one is only seen by the person who requested it. */
export function isVisibleTo(dropZone: Pick<DropZone, 'verifiedAt' | 'createdByUserId'>, userId: string): boolean {
  return dropZone.verifiedAt !== null || dropZone.createdByUserId === userId
}

// compared the way people read them, so case, extra spaces & an accent typed 2 ways don't make a new drop zone
function comparable(text: string): string {
  return text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-GB')
}

/** The drop zone in `dropZones` with this name in this country, if there's one already. */
export function findMatchingDropZone(dropZones: readonly DropZone[], details: DropZoneRequestDetails): DropZone | null {
  const name = comparable(details.name)
  const country = comparable(details.country)
  return dropZones.find((dropZone) => comparable(dropZone.name) === name && comparable(dropZone.country) === country) ?? null
}

/** How many more drop zones someone can request right now, judged by when they requested the ones they have. */
export function requestsLeftToday(requested: ReadonlyArray<Pick<DropZone, 'createdAt'>>, now: Date): number {
  const dayAgo = now.getTime() - 24 * 60 * 60 * 1000
  const requestedInLastDay = requested.filter((dropZone) => dropZone.createdAt.getTime() > dayAgo).length
  return Math.max(0, dropZoneRequestSettings.maxRequestsPerDay - requestedInLastDay)
}

/** Requests that haven't been sent off yet. A verified one is already done, so it never needs sending. */
export function unsentRequests(requests: readonly DropZoneRequest[]): DropZoneRequest[] {
  return requests.filter((request) => request.sentAt === null && request.dropZone.verifiedAt === null)
}
