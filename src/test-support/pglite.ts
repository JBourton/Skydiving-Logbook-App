import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { fileURLToPath } from 'node:url'
import * as schema from '~/adapters/db/schema'

const migrationsFolder = fileURLToPath(
  new URL('../../drizzle', import.meta.url),
)

// Building a Postgres & replaying every migration takes seconds, & every test used to do it. Now each
// test file builds & migrates 1 database, saves a snapshot of it, & each test starts from a copy of
// that snapshot. Copies are fully separate, so no test can see another's data.
let migratedSnapshot: Promise<Blob> | undefined

function buildMigratedSnapshot(): Promise<Blob> {
  migratedSnapshot ??= (async () => {
    const client = new PGlite()
    await migrate(drizzle(client, { schema }), { migrationsFolder })
    const snapshot = await client.dumpDataDir('none')
    await client.close()
    return snapshot
  })()
  return migratedSnapshot
}

export async function createTestDatabase() {
  const client = new PGlite({ loadDataDir: await buildMigratedSnapshot() })
  await client.waitReady
  const db = drizzle(client, { schema })
  return { client, db }
}
