import type { DropZone, DropZoneRequest, DropZoneRequestDetails } from '~/domain/drop-zone'

// the drop zone catalogue is shared, but a request is private to whoever made it until it's verified
// (ADR 0004). So anything a user sees reads listVisibleTo, & list() is the verified catalogue alone.
export interface DropZoneRepository {
  /** The verified catalogue, sorted by name. Requests still waiting to be checked are left out. */
  list(): Promise<DropZone[]>

  /** What this user can pick from, sorted by name: the verified catalogue plus their own requests. */
  listVisibleTo(userId: string): Promise<DropZone[]>

  /** Saves an unverified drop zone that only this user can see until it's verified. */
  createRequest(userId: string, details: DropZoneRequestDetails): Promise<DropZone>

  /** Every drop zone this user has requested, verified or not, oldest 1st. */
  listRequestsBy(userId: string): Promise<DropZoneRequest[]>

  /** Notes that 1 of this user's unverified requests has been sent off. False when there's no such request. */
  markRequestSent(userId: string, dropZoneId: string, sentAt: Date): Promise<boolean>
}
