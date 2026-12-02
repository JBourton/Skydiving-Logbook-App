import { config } from 'dotenv'
import { eq } from 'drizzle-orm'
import { createDatabaseClient } from '~/adapters/db/client'
import { users } from '~/adapters/db/schema'

config({ path: '.env.local' })

// there's no users repository & won't be until sign-in lands, so this reaches for the database
// client directly. Scripts are maintenance tools rather than app code, which is why they sit
// outside the ports rule that governs everything under src/.
// Running it twice is harmless: I look the email up 1st & hand back the existing id.
async function createDevUser(): Promise<void> {
  const [email, displayName] = process.argv.slice(2)
  if (!email) throw new Error('I need an email: pnpm db:create-dev-user <email> [display name]')

  const database = createDatabaseClient()
  const alreadyThere = await database.select({ id: users.id }).from(users).where(eq(users.email, email))
  if (alreadyThere[0]) {
    console.log(`${email} already has a row, so put this in DEV_USER_ID: ${alreadyThere[0].id}`)
    return
  }

  const created = await database.insert(users).values({ email, displayName: displayName ?? null }).returning({ id: users.id })
  console.log(`created ${email}, so put this in DEV_USER_ID: ${created[0].id}`)
}

createDevUser().catch((userError: unknown) => {
  console.error(userError)
  process.exit(1)
})
