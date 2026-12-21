import { and, eq, isNull } from 'drizzle-orm'
import { type Database, isUuid } from '~/adapters/db/postgres'
import { dropZones } from '~/adapters/db/schema'
import type { VerifiedDropZoneDetails } from '~/domain/drop-zone'

// verifying a request is the maintainer's job, done by the verify workflow through
// scripts/verify-drop-zone.ts (ADR 0004). DropZoneRepository only ever acts for a signed-in user, so
// this lives here instead, & it only ever touches the 1 unverified request it's pointed at.
export async function verifyRequestedDropZone(db: Database, verified: VerifiedDropZoneDetails, now: Date = new Date()): Promise<boolean> {
  if (!isUuid(verified.requestId)) return false
  const updated = await db
    .update(dropZones)
    .set({ name: verified.name, country: verified.country, latitude: verified.latitude, longitude: verified.longitude, iataCode: verified.iataCode, verifiedAt: now })
    .where(and(eq(dropZones.id, verified.requestId), isNull(dropZones.verifiedAt)))
    .returning({ id: dropZones.id })
  return updated.length > 0
}
