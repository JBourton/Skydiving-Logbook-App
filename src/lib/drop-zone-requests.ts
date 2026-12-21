import { type DropZone, type DropZoneRequestDetails, findMatchingDropZone, requestsLeftToday, unsentRequests } from '~/domain/drop-zone'
import { log } from '~/lib/log'
import type { CatalogueRequestSink } from '~/ports/catalogue-request-sink'
import type { DropZoneRepository } from '~/ports/drop-zone-repository'

// requesting a missing drop zone in the order ADR 0004 needs: the drop zone is saved 1st, so nobody's
// held up, & sending it off to be checked comes after & is allowed to fail. The database remembers
// what's still unsent, so a failed send just gets tried again later.

export type DropZoneRequestServices = {
  dropZoneRepository: DropZoneRepository
  catalogueRequestSink: CatalogueRequestSink
}

export type DropZoneRequestOutcome =
  | { kind: 'requested'; dropZone: DropZone }
  | { kind: 'already-listed'; dropZone: DropZone }
  | { kind: 'limit-reached' }

export async function requestDropZone(services: Pick<DropZoneRequestServices, 'dropZoneRepository'>, userId: string, details: DropZoneRequestDetails, now = new Date()): Promise<DropZoneRequestOutcome> {
  // a drop zone they can already pick gets picked for them, rather than asked for a 2nd time
  const alreadyListed = findMatchingDropZone(await services.dropZoneRepository.listVisibleTo(userId), details)
  if (alreadyListed) return { kind: 'already-listed', dropZone: alreadyListed }

  const earlierRequests = await services.dropZoneRepository.listRequestsBy(userId)
  if (requestsLeftToday(earlierRequests.map((request) => request.dropZone), now) === 0) return { kind: 'limit-reached' }

  return { kind: 'requested', dropZone: await services.dropZoneRepository.createRequest(userId, details) }
}

/** Sends this user's unsent requests, oldest 1st, & stops at the 1st that can't go. A failed send is logged, never thrown. */
export async function sendUnsentDropZoneRequests(services: DropZoneRequestServices, userId: string, now: () => Date = () => new Date()): Promise<{ sentCount: number; unsentCount: number }> {
  const waiting = unsentRequests(await services.dropZoneRepository.listRequestsBy(userId))
  let sentCount = 0
  for (const { dropZone } of waiting) {
    try {
      await services.catalogueRequestSink.send({ requestId: dropZone.id, name: dropZone.name, country: dropZone.country })
      await services.dropZoneRepository.markRequestSent(userId, dropZone.id, now())
    } catch (sendRequestError) {
      // if 1 can't get through the rest most likely can't either, so they all wait for the next try
      log.warn('drop zone request still unsent', { requestId: dropZone.id, error: sendRequestError })
      break
    }
    sentCount += 1
  }
  return { sentCount, unsentCount: waiting.length - sentCount }
}
