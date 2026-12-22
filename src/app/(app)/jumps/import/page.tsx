import type { Metadata } from 'next'
import { discardLogbookPageAction, readLogbookPageAction, requestDropZoneAction, saveReviewedJumpsAction } from '~/app/(app)/jumps/actions'
import { ImportFlow } from '~/components/ImportFlow'
import { PageHeader } from '~/components/Primitives'
import { pageScanningServices } from '~/lib/logbook-scans'
import { dropZoneOption, licenceHistoryFor, loadLogbook } from '~/lib/logbook-view'
import { getServices } from '~/lib/services'

export const metadata: Metadata = { title: 'Scan logbook pages' }

export default async function ImportPage() {
  const view = await loadLogbook()

  return (
    <>
      <PageHeader
        title="Scan logbook pages"
        lede="Photograph a page, check what was read against the photo, then save. Nothing reaches your logbook until you've looked at it."
      />
      <ImportFlow
        // reading pages needs both a reader & somewhere to keep the photo, which come with their settings (ADR 0005)
        canReadPages={pageScanningServices(getServices()) !== null}
        isDemo={view.isDemo}
        dropZones={view.dropZones.map(dropZoneOption)}
        readPage={readLogbookPageAction}
        discardPage={discardLogbookPageAction}
        requestDropZone={requestDropZoneAction}
        action={saveReviewedJumpsAction}
        licenceHistory={licenceHistoryFor(view)}
      />
    </>
  )
}
