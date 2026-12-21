import { describe, expect, it } from 'vitest'
import { InMemoryDropZoneRepository } from '~/adapters/memory/drop-zone-repository'
import { InMemoryLogbookPageRepository } from '~/adapters/memory/logbook-page-repository'
import { InMemoryOcrProvider } from '~/adapters/memory/ocr-provider'
import { InMemoryStorageProvider } from '~/adapters/memory/storage-provider'
import { createInMemoryStore } from '~/adapters/memory/store'
import type { DropZone } from '~/domain/drop-zone'
import type { JumpDraft } from '~/domain/jump'
import type { LogbookPageRepository } from '~/ports/logbook-page-repository'
import { discardLogbookPage, pageScanningServices, readLogbookPage } from './logbook-scans'

const userId = 'user-1'
const photo = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6]), contentType: 'image/jpeg' }
const createdAt = new Date('2026-12-01T09:00:00Z')

const dropZone = (id: string, createdByUserId: string | null, verifiedAt: Date | null): DropZone => ({ id, name: id, country: 'United Kingdom', latitude: null, longitude: null, iataCode: null, createdByUserId, createdAt, verifiedAt })
const catalogue = [dropZone('dz-langar', null, createdAt), dropZone('my-request', userId, null), dropZone('someone-elses-request', 'user-2', null)]

function scanningWith(drafts: readonly JumpDraft[]) {
  const store = createInMemoryStore()
  const ocrProvider = new InMemoryOcrProvider({ drafts, modelName: 'test-reader' })
  const storageProvider = new InMemoryStorageProvider()
  const logbookPageRepository = new InMemoryLogbookPageRepository(store)
  return { ocrProvider, storageProvider, logbookPageRepository, dropZoneRepository: new InMemoryDropZoneRepository(catalogue), store }
}

describe('reading a logbook page', () => {
  it("reads it, keeps the photo under its owner's own key & records which model read it", async () => {
    const services = scanningWith([{ jumpNumber: 40, date: '2026-07-03' }])
    const outcome = await readLogbookPage(services, userId, photo, () => 'page-1')

    expect(outcome).toMatchObject({ kind: 'read', page: { id: 'page-1', userId, storageKey: 'users/user-1/logbook-pages/page-1.jpg', contentType: 'image/jpeg', sizeBytes: 7, ocrModel: 'test-reader' } })
    expect(outcome.kind === 'read' && outcome.drafts).toEqual([{ jumpNumber: 40, date: '2026-07-03', ocrSourceId: 'page-1' }])
    expect(services.storageProvider.stored('users/user-1/logbook-pages/page-1.jpg')?.bytes).toEqual(photo.bytes)
  })

  it('offers the reader only the drop zones you can see, & drops any other it picks', async () => {
    const services = scanningWith([
      { jumpNumber: 40, dropZoneId: 'dz-langar' },
      { jumpNumber: 41, dropZoneId: 'my-request' },
      { jumpNumber: 42, dropZoneId: 'someone-elses-request', dropZoneWritten: 'Strathallan' },
    ])
    const outcome = await readLogbookPage(services, userId, photo, () => 'page-1')

    expect(services.ocrProvider.pagesRead[0]?.dropZones.map((offered) => offered.id)).toEqual(['dz-langar', 'my-request'])
    expect(outcome.kind === 'read' && outcome.drafts.map((draft) => draft.dropZoneId)).toEqual(['dz-langar', 'my-request', null])
    expect(outcome.kind === 'read' && outcome.drafts[2]?.dropZoneWritten).toBe('Strathallan')
  })

  it("stores nothing for a page with no jumps on it, or a photo that isn't a shrunk JPEG", async () => {
    const blankPage = scanningWith([])
    expect(await readLogbookPage(blankPage, userId, photo)).toEqual({ kind: 'nothing-read' })
    expect(blankPage.storageProvider.keys).toEqual([])

    const notAPhoto = scanningWith([{ jumpNumber: 40 }])
    expect(await readLogbookPage(notAPhoto, userId, { bytes: new Uint8Array([1, 2, 3, 4]), contentType: 'image/jpeg' })).toEqual({ kind: 'not-a-photo' })
    expect(notAPhoto.ocrProvider.pagesRead).toEqual([])
  })

  it('stores nothing when the reader fails', async () => {
    const services = scanningWith([{ jumpNumber: 40 }])
    services.ocrProvider.isDown = true

    await expect(readLogbookPage(services, userId, photo)).rejects.toThrow('down')
    expect(services.storageProvider.keys).toEqual([])
    expect(services.store.logbookPages).toEqual([])
  })

  it("takes the photo back out when its record can't be saved", async () => {
    const services = scanningWith([{ jumpNumber: 40 }])
    const failingPages: LogbookPageRepository = { ...services.logbookPageRepository, create: async () => Promise.reject(new Error('the database is down')), findById: async () => null, delete: async () => null }

    await expect(readLogbookPage({ ...services, logbookPageRepository: failingPages }, userId, photo)).rejects.toThrow('the database is down')
    expect(services.storageProvider.keys).toEqual([])
  })
})

describe('throwing a page away', () => {
  it('deletes the photo 1st, then the record, & only ever your own', async () => {
    const services = scanningWith([{ jumpNumber: 40 }])
    await readLogbookPage(services, userId, photo, () => 'page-1')

    expect(await discardLogbookPage(services, 'user-2', 'page-1')).toBe(false)
    expect(services.storageProvider.keys).toHaveLength(1)

    expect(await discardLogbookPage(services, userId, 'page-1')).toBe(true)
    expect(services.storageProvider.keys).toEqual([])
    expect(await services.logbookPageRepository.findById(userId, 'page-1')).toBeNull()
  })

  it("keeps the record when the photo couldn't be deleted, so the page can be thrown away again", async () => {
    const services = scanningWith([{ jumpNumber: 40 }])
    await readLogbookPage(services, userId, photo, () => 'page-1')
    services.storageProvider.isDown = true

    await expect(discardLogbookPage(services, userId, 'page-1')).rejects.toThrow('down')
    expect(await services.logbookPageRepository.findById(userId, 'page-1')).not.toBeNull()
  })
})

describe('whether pages can be read at all', () => {
  it('needs both a reader & somewhere to keep the photos', () => {
    const services = scanningWith([])
    expect(pageScanningServices(services)).not.toBeNull()
    expect(pageScanningServices({ ...services, ocrProvider: null })).toBeNull()
    expect(pageScanningServices({ ...services, storageProvider: null })).toBeNull()
  })
})
