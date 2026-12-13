import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import { deleteJumpFromLogbookAction, restoreJumpAction } from '~/app/(app)/jumps/actions'
import { ArchivedJumpList } from '~/components/ArchivedJumpList'
import { EmptyState, PageHeader, TextLink } from '~/components/Primitives'
import { loadArchivedJumps } from '~/lib/logbook-view'

export const metadata: Metadata = { title: 'Archived jumps' }

export default async function ArchivedJumpsPage() {
  const rows = await loadArchivedJumps()

  return (
    <>
      <div className="pt-8 md:pt-10">
        <TextLink href="/jumps" className="inline-flex items-center gap-1.5 text-meta">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Logbook
        </TextLink>
      </div>
      <PageHeader
        title="Archived jumps"
        lede="Hidden from your logbook and stats, but each keeps its number. Restore one to put it back exactly as it was, tags and gear included."
      />
      <div className="mt-8">
        {rows.length === 0 ? (
          <EmptyState title="Nothing archived" action={<TextLink href="/jumps">Back to the logbook</TextLink>}>
            Archive a jump from its row in the logbook and it waits here until you restore it or delete it for good.
          </EmptyState>
        ) : (
          <ArchivedJumpList rows={rows} restoreJumpAction={restoreJumpAction} deleteJumpAction={deleteJumpFromLogbookAction} />
        )}
      </div>
    </>
  )
}
