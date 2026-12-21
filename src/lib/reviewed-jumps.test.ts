import { describe, expect, it } from 'vitest'
import { InMemoryDropZoneRepository } from '~/adapters/memory/drop-zone-repository'
import { InMemoryJumpRepository } from '~/adapters/memory/jump-repository'
import { InMemoryLogbookPageRepository } from '~/adapters/memory/logbook-page-repository'
import { createInMemoryStore } from '~/adapters/memory/store'
import type { DropZone } from '~/domain/drop-zone'
import { checkReviewedJumps } from './reviewed-jumps'

const userId = 'user-1'
const createdAt = new Date('2026-12-01T09:00:00Z')
const dropZone = (id: string, createdByUserId: string | null, verifiedAt: Date | null): DropZone => ({ id, name: id, country: 'United Kingdom', latitude: null, longitude: null, iataCode: null, createdByUserId, createdAt, verifiedAt })

async function reviewOf(pageOwner = userId) {
  const store = createInMemoryStore()
  const services = {
    jumpRepository: new InMemoryJumpRepository(store),
    dropZoneRepository: new InMemoryDropZoneRepository([dropZone('dz-langar', null, createdAt), dropZone('someone-elses-request', 'user-2', null)]),
    logbookPageRepository: new InMemoryLogbookPageRepository(store),
  }
  await services.logbookPageRepository.create(pageOwner, { id: 'page-1', storageKey: `users/${pageOwner}/logbook-pages/page-1.jpg`, contentType: 'image/jpeg', sizeBytes: 1, ocrModel: 'test-reader' })
  return services
}

const draft = (position: number, values: Record<string, string>) => ({ position, values: { date: '2026-07-03', ...values } })

describe("checking a reviewed page's jumps before they're saved", () => {
  it('links every jump to the checked page, never to a page named in the form', async () => {
    const services = await reviewOf()
    const checked = await checkReviewedJumps(services, userId, 'page-1', [draft(0, { jumpNumber: '40', dropZoneId: 'dz-langar', ocrSourceId: 'a-forged-page' })])

    expect(checked).toEqual({ kind: 'ready', jumps: [expect.objectContaining({ jumpNumber: 40, dropZoneId: 'dz-langar', ocrSourceId: 'page-1' })] })
  })

  it("refuses a page that isn't yours, or no jumps at all", async () => {
    const someoneElsesPage = await reviewOf('user-2')
    expect(await checkReviewedJumps(someoneElsesPage, userId, 'page-1', [draft(0, { jumpNumber: '40' })])).toMatchObject({ kind: 'refused', state: { formError: expect.stringContaining('start again') } })

    const ownPage = await reviewOf()
    expect(await checkReviewedJumps(ownPage, userId, 'page-1', [])).toMatchObject({ kind: 'refused', state: { formError: 'Tick at least 1 jump to save.' } })
  })

  it("flags a drop zone you can't see & a number already used, & saves none of the page", async () => {
    const services = await reviewOf()
    await services.jumpRepository.create(userId, { jumpNumber: 39, date: '2026-07-02' })

    const checked = await checkReviewedJumps(services, userId, 'page-1', [draft(0, { jumpNumber: '39' }), draft(1, { jumpNumber: '40', dropZoneId: 'someone-elses-request' }), draft(2, { jumpNumber: '41' })])

    expect(checked).toEqual({
      kind: 'refused',
      state: { formError: 'Some jumps need another look before saving.', errorsByDraft: { 0: { jumpNumber: 'Jump 39 is already in your logbook' }, 1: { dropZoneId: 'Pick a drop zone from the list' } } },
    })
  })
})
