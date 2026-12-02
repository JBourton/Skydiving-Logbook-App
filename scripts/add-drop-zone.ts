import { config } from 'dotenv'
import { and, eq } from 'drizzle-orm'
import { createDatabaseClient } from '~/adapters/db/client'
import { dropZones } from '~/adapters/db/schema'

config({ path: '.env.local' })

// the catalogue is global & DropZoneRepository only lists it, so there's no way to add one from
// inside the app. Until the roadmap's UK seed data lands, this is how a drop zone gets in.
// Coordinates are optional because the map is a later feature & a jump only needs the name today.
async function addDropZone(): Promise<void> {
  const [name, country, latitude, longitude] = process.argv.slice(2)
  if (!name || !country) throw new Error('usage: pnpm db:add-drop-zone "<name>" <country> [latitude] [longitude]')

  const parsedLatitude = latitude === undefined ? null : Number(latitude)
  const parsedLongitude = longitude === undefined ? null : Number(longitude)
  if (parsedLatitude !== null && Number.isNaN(parsedLatitude)) throw new Error(`that latitude isn't a number: ${latitude}`)
  if (parsedLongitude !== null && Number.isNaN(parsedLongitude)) throw new Error(`that longitude isn't a number: ${longitude}`)

  const database = createDatabaseClient()
  const alreadyThere = await database.select({ id: dropZones.id }).from(dropZones).where(and(eq(dropZones.name, name), eq(dropZones.country, country)))
  if (alreadyThere[0]) {
    console.log(`${name} is already in the catalogue`)
    return
  }

  await database.insert(dropZones).values({ name, country, latitude: parsedLatitude, longitude: parsedLongitude })
  console.log(`added ${name}`)
}

addDropZone().catch((dropZoneError: unknown) => {
  console.error(dropZoneError)
  process.exit(1)
})
