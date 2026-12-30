import { describe, expect, it } from 'vitest'
import { InMemoryDropZoneRepository } from '~/adapters/memory/drop-zone-repository'
import { InMemoryJumpRepository } from '~/adapters/memory/jump-repository'
import { InMemoryLogbookPageRepository } from '~/adapters/memory/logbook-page-repository'
import { createInMemoryStore } from '~/adapters/memory/store'
import type { DropZone } from '~/domain/drop-zone'
import type { Jump, NewJumpWithoutLinks } from '~/domain/jump'
import { checkReviewedJumps, saveReviewedJumps } from './reviewed-jumps'

const userId = 'user-1'
const createdAt = new Date('2026-12-01T09:00:00Z')
const dropZone = (id: string, createdByUserId: string | null, verifiedAt: Date | null): DropZone => ({ id, name: id, country: 'United Kingdom', latitude: null, longitude: null, iataCode: null, createdByUserId, createdAt, verifiedAt })

async function reviewOf(pageOwner = userId, store = createInMemoryStore()) {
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

  it('flags a number held by an archived jump, which the logbook itself no longer shows', async () => {
    const services = await reviewOf()
    const archivedJump = await services.jumpRepository.create(userId, { jumpNumber: 41, date: '2026-07-02' })
    await services.jumpRepository.archive(userId, archivedJump.id)

    const checked = await checkReviewedJumps(services, userId, 'page-1', [draft(0, { jumpNumber: '40' }), draft(1, { jumpNumber: '41' })])

    expect(checked).toMatchObject({ kind: 'refused', state: { errorsByDraft: { 1: { jumpNumber: 'One of your archived jumps is already number 41' } } } })
  })
})

// another tab logging a jump in the gap between the checks & the save, which no check beforehand can catch
class JumpRepositoryWithARival extends InMemoryJumpRepository {
  override async createMany(savingUserId: string, newJumps: readonly NewJumpWithoutLinks[]): Promise<Jump[]> {
    await this.create(savingUserId, { jumpNumber: 41, date: '2026-07-01', description: 'from another tab' })
    return super.createMany(savingUserId, newJumps)
  }
}

describe('saving a reviewed page', () => {
  it('saves every jump on it, linked to the page', async () => {
    const services = await reviewOf()
    const review = await saveReviewedJumps(services, userId, 'page-1', [draft(0, { jumpNumber: '41' }), draft(1, { jumpNumber: '40' })])

    expect(review).toEqual({ kind: 'saved', lastJumpNumber: 41 })
    expect(await services.jumpRepository.listByUser(userId)).toMatchObject([{ jumpNumber: 40, ocrSourceId: 'page-1' }, { jumpNumber: 41, ocrSourceId: 'page-1' }])
  })

  it('saves none of it when a check fails', async () => {
    const services = await reviewOf()
    const review = await saveReviewedJumps(services, userId, 'page-1', [draft(0, { jumpNumber: '40' }), draft(1, { jumpNumber: '' })])

    expect(review).toMatchObject({ kind: 'refused', state: { errorsByDraft: { 1: { jumpNumber: expect.any(String) } } } })
    expect(await services.jumpRepository.listByUser(userId)).toEqual([])
  })

  it('saves none of it when a number gets taken after the checks, & says which jump to change', async () => {
    const store = createInMemoryStore()
    const services = { ...(await reviewOf(userId, store)), jumpRepository: new JumpRepositoryWithARival(store) }
    const review = await saveReviewedJumps(services, userId, 'page-1', [draft(0, { jumpNumber: '40' }), draft(3, { jumpNumber: '41' }), draft(4, { jumpNumber: '42' })])

    expect(review).toEqual({
      kind: 'refused',
      state: { formError: expect.stringContaining('Nothing was saved, because jump 41'), errorsByDraft: { 3: { jumpNumber: 'Jump 41 is already in your logbook' } } },
    })
    expect((await services.jumpRepository.listByUser(userId)).map((jump) => jump.description)).toEqual(['from another tab'])
  })
})
