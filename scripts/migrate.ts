import { config } from 'dotenv'
import { migrate } from 'drizzle-orm/neon-http/migrator'
import { createDatabaseClient } from '~/adapters/db/client'

config({ path: '.env.local' })

// drizzle-kit picks its transport from whichever driver happens to be installed & settles on a
// websocket for @neondatabase/serverless, which never connects from Windows. So I apply the same
// migration files over Neon's HTTP transport instead, which is the one the running app already uses.
// Worth knowing: that transport has no transactions, so a migration that fails part way through
// leaves the statements before it applied. Check the database before rerunning a failed one.
async function applyPendingMigrations(): Promise<void> {
  await migrate(createDatabaseClient(), { migrationsFolder: './drizzle' })
  console.log('migrations applied')
}

// console is the right output here, unlike in the app, since talking to a terminal is the whole job
applyPendingMigrations().catch((migrationError: unknown) => {
  console.error(migrationError)
  process.exit(1)
})
