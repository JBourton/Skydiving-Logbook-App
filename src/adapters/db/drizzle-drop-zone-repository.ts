import { asc } from 'drizzle-orm'
import type { Database } from '~/adapters/db/postgres'
import { dropZones } from '~/adapters/db/schema'
import type { DropZone } from '~/domain/drop-zone'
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
}

export class DrizzleDropZoneRepository implements DropZoneRepository {
  constructor(private readonly db: Database) {}

  async list(): Promise<DropZone[]> {
    return this.db.select(dropZoneColumns).from(dropZones).orderBy(asc(dropZones.name))
  }
}
