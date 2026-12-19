import { config } from 'dotenv'
import { createDatabaseClient } from '~/adapters/db/client'
import { verifyRequestedDropZone } from '~/adapters/db/drop-zone-verification'
import { readVerifiedDropZone } from '~/adapters/github/drop-zone-request-issue'

config({ path: '.env.local' })

// verifies a requested drop zone from the json block in its GitHub issue (ADR 0004). The verify workflow
// runs this with the issue's body in ISSUE_BODY. Run by hand, it changes whichever database
// DATABASE_URL points at: save the issue's body to a file, then
//   ISSUE_BODY="$(cat issue.md)" pnpm db:verify-drop-zone
async function verifyDropZone(): Promise<void> {
  const reading = readVerifiedDropZone(process.env.ISSUE_BODY ?? '')
  if (!reading.ok) throw new Error(`couldn't read the drop zone from the issue: ${reading.problem}`)

  const verified = await verifyRequestedDropZone(createDatabaseClient(), reading.details)
  if (!verified) throw new Error(`no unverified request has the id ${reading.details.requestId}, so nothing changed`)
  console.log(`verified ${reading.details.name}, so everyone can pick it now`)
}

// console is the right output here, unlike in the app, since talking to a terminal is the whole job
verifyDropZone().catch((verifyError: unknown) => {
  console.error(verifyError instanceof Error ? verifyError.message : verifyError)
  process.exit(1)
})
