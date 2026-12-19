import { randomUUID } from 'node:crypto'
import { type DropZone, type DropZoneRequest, type DropZoneRequestDetails, isVisibleTo } from '~/domain/drop-zone'
import type { DropZoneRepository } from '~/ports/drop-zone-repository'

function byName(a: DropZone, b: DropZone): number {
  return a.name.localeCompare(b.name)
}

export class InMemoryDropZoneRepository implements DropZoneRepository {
  private readonly dropZones: DropZone[]
  // when each request was sent, keyed by drop zone id, standing in for the request_sent_at column
  private readonly requestSentAt = new Map<string, Date>()

  constructor(initialDropZones: readonly DropZone[] = []) {
    this.dropZones = initialDropZones.map((dropZone) => ({ ...dropZone }))
  }

  async list(): Promise<DropZone[]> {
    return this.dropZones.filter((dropZone) => dropZone.verifiedAt !== null).sort(byName).map((dropZone) => ({ ...dropZone }))
  }

  async listVisibleTo(userId: string): Promise<DropZone[]> {
    return this.dropZones.filter((dropZone) => isVisibleTo(dropZone, userId)).sort(byName).map((dropZone) => ({ ...dropZone }))
  }

  async createRequest(userId: string, details: DropZoneRequestDetails): Promise<DropZone> {
    const dropZone: DropZone = { id: randomUUID(), name: details.name, country: details.country, latitude: null, longitude: null, iataCode: null, createdByUserId: userId, createdAt: new Date(), verifiedAt: null }
    this.dropZones.push(dropZone)
    return { ...dropZone }
  }

  async listRequestsBy(userId: string): Promise<DropZoneRequest[]> {
    // the array is in the order they were added, which is oldest 1st
    return this.dropZones
      .filter((dropZone) => dropZone.createdByUserId === userId)
      .map((dropZone) => ({ dropZone: { ...dropZone }, sentAt: this.requestSentAt.get(dropZone.id) ?? null }))
  }

  async markRequestSent(userId: string, dropZoneId: string, sentAt: Date): Promise<boolean> {
    const request = this.dropZones.find((dropZone) => dropZone.id === dropZoneId && dropZone.createdByUserId === userId && dropZone.verifiedAt === null)
    if (!request) return false
    this.requestSentAt.set(dropZoneId, sentAt)
    return true
  }
}
