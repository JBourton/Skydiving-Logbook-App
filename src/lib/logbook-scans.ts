import { randomUUID } from 'node:crypto'
import type { JumpDraft } from '~/domain/jump'
import { isReadablePagePhoto, keepVisibleDropZones, type LogbookPage, logbookPageStorageKey, type PagePhoto } from '~/domain/logbook-page'
import { log } from '~/lib/log'
import type { DropZoneRepository } from '~/ports/drop-zone-repository'
import type { LogbookPageRepository } from '~/ports/logbook-page-repository'
import type { OcrProvider } from '~/ports/ocr-provider'
import type { StorageProvider } from '~/ports/storage-provider'

// reading a photographed page in the order ADR 0005 needs: read 1st, so a page that can't be read
// stores nothing, then the photo, then its record, so a record never points at a photo that isn't there

export type PageScanningServices = {
  ocrProvider: OcrProvider
  storageProvider: StorageProvider
  logbookPageRepository: LogbookPageRepository
  dropZoneRepository: DropZoneRepository
}

type ServicesThatMayScan = Omit<PageScanningServices, 'ocrProvider' | 'storageProvider'> & { ocrProvider: OcrProvider | null; storageProvider: StorageProvider | null }

/** The services reading pages needs, or null while a reader or somewhere to keep photos isn't set up. */
export function pageScanningServices(services: ServicesThatMayScan): PageScanningServices | null {
  const { ocrProvider, storageProvider, logbookPageRepository, dropZoneRepository } = services
  return ocrProvider && storageProvider ? { ocrProvider, storageProvider, logbookPageRepository, dropZoneRepository } : null
}

export type PageReadOutcome = { kind: 'read'; page: LogbookPage; drafts: JumpDraft[] } | { kind: 'nothing-read' } | { kind: 'not-a-photo' }

/** Reads a page & keeps its photo. The reader failing, or storage, rejects, & nothing is left behind. */
export async function readLogbookPage(services: PageScanningServices, userId: string, photo: PagePhoto, newPageId: () => string = randomUUID): Promise<PageReadOutcome> {
  if (!isReadablePagePhoto(photo)) return { kind: 'not-a-photo' }

  // the reader picks from the drop zones this user can see, & the domain checks whatever it picked
  const dropZones = await services.dropZoneRepository.listVisibleTo(userId)
  const read = await services.ocrProvider.extractJumpsFromImage(photo, dropZones.map(({ id, name, country }) => ({ id, name, country })))
  const drafts = keepVisibleDropZones(read, dropZones)
  if (drafts.length === 0) return { kind: 'nothing-read' }

  const pageId = newPageId()
  const storageKey = logbookPageStorageKey(userId, pageId)
  await services.storageProvider.put(storageKey, photo)
  try {
    const page = await services.logbookPageRepository.create(userId, { id: pageId, storageKey, contentType: photo.contentType, sizeBytes: photo.bytes.byteLength, ocrModel: services.ocrProvider.modelName })
    return { kind: 'read', page, drafts: drafts.map((draft) => ({ ...draft, ocrSourceId: page.id })) }
  } catch (savePageError) {
    // the photo went in but its record didn't, so I take the photo back out rather than leave it where nothing points
    await services.storageProvider.delete(storageKey).catch((deletePhotoError: unknown) => log.error('a page photo was stored without a record & could not be deleted', { storageKey, error: deletePhotoError }))
    throw savePageError
  }
}

/**
 * Throws a page away, photo 1st & record 2nd. If deleting the record then fails, the page can still be
 * found & thrown away again, whereas a record deleted 1st could leave a photo nothing points at.
 * False when there's no such page of this user's.
 */
export async function discardLogbookPage(services: Pick<PageScanningServices, 'storageProvider' | 'logbookPageRepository'>, userId: string, pageId: string): Promise<boolean> {
  const page = await services.logbookPageRepository.findById(userId, pageId)
  if (!page) return false
  await services.storageProvider.delete(page.storageKey)
  return (await services.logbookPageRepository.delete(userId, page.id)) !== null
}
