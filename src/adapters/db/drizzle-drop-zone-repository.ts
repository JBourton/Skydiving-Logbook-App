import { and, asc, eq, isNotNull, isNull, or } from 'drizzle-orm'
import { type Database, isUuid } from '~/adapters/db/postgres'
import { dropZones } from '~/adapters/db/schema'
import type { DropZone, DropZoneRequest, DropZoneRequestDetails } from '~/domain/drop-zone'
import type { DropZoneRepository } from '~/ports/drop-zone-repository'

// I name every column rather than calling a bare select(), which would ask for every column in
// schema.ts. A migration merges before the Migrate workflow runs, so for a few minutes the live code
// can know about a column the database doesn't have yet, & a bare select() would fail (ADR 0004).
const dropZoneColumns = {
  id: dropZones.id,
  name: dropZones.name,
  country: dropZones.country,
  latitude: dropZones.latitude,
  longitude: dropZones.longitude,
  iataCode: dropZones.iataCode,
  createdByUserId: dropZones.createdByUserId,
  createdAt: dropZones.createdAt,
  verifiedAt: dropZones.verifiedAt,
}

export class DrizzleDropZoneRepository implements DropZoneRepository {
  constructor(private readonly db: Database) {}

  async list(): Promise<DropZone[]> {
    return this.db.select(dropZoneColumns).from(dropZones).where(isNotNull(dropZones.verifiedAt)).orderBy(asc(dropZones.name))
  }

  async listVisibleTo(userId: string): Promise<DropZone[]> {
    const isVisible = or(isNotNull(dropZones.verifiedAt), eq(dropZones.createdByUserId, userId))
    return this.db.select(dropZoneColumns).from(dropZones).where(isVisible).orderBy(asc(dropZones.name))
  }

  async createRequest(userId: string, details: DropZoneRequestDetails): Promise<DropZone> {
    // verified_at defaults to now() for everything else, so a request has to say null out loud
    const [row] = await this.db.insert(dropZones).values({ name: details.name, country: details.country, createdByUserId: userId, verifiedAt: null }).returning(dropZoneColumns)
    if (!row) throw new Error('Drop zone request insert returned no row')
    return row
  }

  async listRequestsBy(userId: string): Promise<DropZoneRequest[]> {
    const rows = await this.db
      .select({ ...dropZoneColumns, requestSentAt: dropZones.requestSentAt })
      .from(dropZones)
      .where(eq(dropZones.createdByUserId, userId))
      .orderBy(asc(dropZones.createdAt))
    return rows.map(({ requestSentAt, ...dropZone }) => ({ dropZone, sentAt: requestSentAt }))
  }

  async markRequestSent(userId: string, dropZoneId: string, sentAt: Date): Promise<boolean> {
    if (!isUuid(dropZoneId)) return false
    const isUsersUnverifiedRequest = and(eq(dropZones.id, dropZoneId), eq(dropZones.createdByUserId, userId), isNull(dropZones.verifiedAt))
    const updated = await this.db.update(dropZones).set({ requestSentAt: sentAt }).where(isUsersUnverifiedRequest).returning({ id: dropZones.id })
    return updated.length > 0
  }
}
