import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DropZone } from '~/domain/drop-zone'
import { DuplicateJumpNumberError } from '~/domain/jump'
import { DuplicateQualificationError, DuplicateSignOffError } from '~/domain/qualification'
import { DuplicateTagNameError } from '~/domain/tag'
import type { ExternalIdentity } from '~/domain/user'
import type { DropZoneRepository } from '~/ports/drop-zone-repository'
import type { EquipmentRepository } from '~/ports/equipment-repository'
import type { JumpRepository } from '~/ports/jump-repository'
import type { LogbookPageRepository } from '~/ports/logbook-page-repository'
import type { ProgressionRepository } from '~/ports/progression-repository'
import type { TagRepository } from '~/ports/tag-repository'
import type { UserRepository } from '~/ports/user-repository'

export type JumpRepositoryHarness = {
  repository: JumpRepository
  createUser: () => Promise<string>
  dispose?: () => Promise<void>
}

export function runJumpRepositoryContract(
  name: string,
  createHarness: () => Promise<JumpRepositoryHarness>,
): void {
  describe(name, () => {
    let harness: JumpRepositoryHarness

    beforeEach(async () => {
      harness = await createHarness()
    })

    afterEach(async () => {
      await harness?.dispose?.()
    })

    it('creates a jump and reads it back', async () => {
      const userId = await harness.createUser()

      const created = await harness.repository.create(userId, {
        jumpNumber: 1,
        date: '2026-05-01',
        exitAltitudeFt: 13000,
        deployAltitudeFt: 3500,
        delaySeconds: 45,
        description: 'First jump',
      })

      expect(created.id).toBeTruthy()
      expect(created).toMatchObject({
        userId,
        jumpNumber: 1,
        date: '2026-05-01',
        exitAltitudeFt: 13000,
        deployAltitudeFt: 3500,
        delaySeconds: 45,
        description: 'First jump',
        archivedAt: null,
      })

      const found = await harness.repository.findById(userId, created.id)
      expect(found).not.toBeNull()
      expect(found?.id).toBe(created.id)
      expect(found?.jumpNumber).toBe(1)
      expect(found?.date).toBe('2026-05-01')
      expect(found?.createdAt).toEqual(created.createdAt)
    })

    it("does not expose one user's jumps to another user", async () => {
      const userA = await harness.createUser()
      const userB = await harness.createUser()
      expect(userA).not.toBe(userB)

      const jumpA = await harness.repository.create(userA, {
        jumpNumber: 1,
        date: '2026-01-01',
      })

      expect(await harness.repository.findById(userB, jumpA.id)).toBeNull()
      expect(await harness.repository.listByUser(userB)).toEqual([])
      expect(await harness.repository.archive(userB, jumpA.id)).toBeNull()
      expect(await harness.repository.findById(userA, jumpA.id)).not.toBeNull()

      const jumpB = await harness.repository.create(userB, {
        jumpNumber: 1,
        date: '2026-01-02',
      })
      expect(jumpB.userId).toBe(userB)

      expect((await harness.repository.listByUser(userA)).map((j) => j.id)).toEqual([
        jumpA.id,
      ])
      expect((await harness.repository.listByUser(userB)).map((j) => j.id)).toEqual([
        jumpB.id,
      ])
    })

    it('starts nextJumpNumber at 1 and counts archived jumps', async () => {
      const userId = await harness.createUser()

      expect(await harness.repository.nextJumpNumber(userId)).toBe(1)

      await harness.repository.create(userId, {
        jumpNumber: 1,
        date: '2026-02-01',
      })
      await harness.repository.create(userId, {
        jumpNumber: 2,
        date: '2026-02-02',
      })
      expect(await harness.repository.nextJumpNumber(userId)).toBe(3)

      const tenth = await harness.repository.create(userId, {
        jumpNumber: 10,
        date: '2026-02-03',
      })
      expect(await harness.repository.nextJumpNumber(userId)).toBe(11)

      await harness.repository.archive(userId, tenth.id)
      expect(await harness.repository.nextJumpNumber(userId)).toBe(11)
    })

    it('rejects a duplicate jumpNumber, including an archived one', async () => {
      const userId = await harness.createUser()
      const first = await harness.repository.create(userId, {
        jumpNumber: 7,
        date: '2026-03-01',
      })

      await expect(
        harness.repository.create(userId, {
          jumpNumber: 7,
          date: '2026-03-02',
        }),
      ).rejects.toBeInstanceOf(DuplicateJumpNumberError)

      await harness.repository.archive(userId, first.id)

      await expect(
        harness.repository.create(userId, {
          jumpNumber: 7,
          date: '2026-03-03',
        }),
      ).rejects.toBeInstanceOf(DuplicateJumpNumberError)
    })

    it('creates a list of jumps together, details & all', async () => {
      const userId = await harness.createUser()
      const created = await harness.repository.createMany(userId, [
        { jumpNumber: 12, date: '2026-06-02', description: 'Solo' },
        { jumpNumber: 11, date: '2026-06-01', exitAltitudeFt: 13000, deployAltitudeFt: 3500, delaySeconds: 57 },
      ])

      expect(created).toMatchObject([
        { userId, jumpNumber: 11, date: '2026-06-01', exitAltitudeFt: 13000, deployAltitudeFt: 3500, delaySeconds: 57, description: null, archivedAt: null },
        { userId, jumpNumber: 12, date: '2026-06-02', exitAltitudeFt: null, description: 'Solo', archivedAt: null },
      ])
      expect(await harness.repository.listByUser(userId)).toEqual(created)
    })

    it('saves none of the list when a jump part way through takes a number already used', async () => {
      const userId = await harness.createUser()
      const existing = await harness.repository.create(userId, { jumpNumber: 22, date: '2026-06-01' })
      const page = [20, 21, 22, 23].map((jumpNumber) => ({ jumpNumber, date: '2026-06-02' }))

      await expect(harness.repository.createMany(userId, page)).rejects.toMatchObject({ name: 'DuplicateJumpNumberError', userId, jumpNumber: 22 })
      expect(await harness.repository.listByUser(userId)).toEqual([existing])

      // archiving hides the jump but it keeps its number, so the page still can't have it
      await harness.repository.archive(userId, existing.id)
      await expect(harness.repository.createMany(userId, page)).rejects.toMatchObject({ name: 'DuplicateJumpNumberError', jumpNumber: 22 })
      expect(await harness.repository.listByUser(userId)).toEqual([])
      expect((await harness.repository.listArchivedByUser(userId)).map((jump) => jump.id)).toEqual([existing.id])
    })

    it('saves none of the list when 2 of its jumps share a number', async () => {
      const userId = await harness.createUser()
      const page = [30, 31, 30].map((jumpNumber) => ({ jumpNumber, date: '2026-06-02' }))

      await expect(harness.repository.createMany(userId, page)).rejects.toMatchObject({ name: 'DuplicateJumpNumberError', jumpNumber: 30 })
      expect(await harness.repository.listByUser(userId)).toEqual([])
    })

    it("names the 1st clash in the list's own order when there are several", async () => {
      const userId = await harness.createUser()
      await harness.repository.createMany(userId, [40, 41].map((jumpNumber) => ({ jumpNumber, date: '2026-06-01' })))
      const page = [42, 41, 40].map((jumpNumber) => ({ jumpNumber, date: '2026-06-02' }))

      await expect(harness.repository.createMany(userId, page)).rejects.toMatchObject({ jumpNumber: 41 })
    })

    it("isn't bothered by someone else's jumps having the same numbers", async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const page = [50, 51].map((jumpNumber) => ({ jumpNumber, date: '2026-06-02' }))
      await harness.repository.createMany(otherUserId, page)

      expect((await harness.repository.createMany(userId, page)).map((jump) => jump.userId)).toEqual([userId, userId])
      expect(await harness.repository.listByUser(otherUserId)).toHaveLength(2)
    })

    it('saves nothing for an empty list', async () => {
      const userId = await harness.createUser()

      expect(await harness.repository.createMany(userId, [])).toEqual([])
      expect(await harness.repository.listByUser(userId)).toEqual([])
    })

    it('excludes archived jumps from reads', async () => {
      const userId = await harness.createUser()
      const keep = await harness.repository.create(userId, {
        jumpNumber: 1,
        date: '2026-04-01',
      })
      const remove = await harness.repository.create(userId, {
        jumpNumber: 2,
        date: '2026-04-02',
      })

      const archived = await harness.repository.archive(userId, remove.id)
      expect(archived?.id).toBe(remove.id)
      expect(archived?.archivedAt).not.toBeNull()

      const archivedAgain = await harness.repository.archive(userId, remove.id)
      expect(archivedAgain?.archivedAt).toEqual(archived?.archivedAt)

      expect(await harness.repository.findById(userId, remove.id)).toBeNull()
      expect((await harness.repository.listByUser(userId)).map((j) => j.id)).toEqual([
        keep.id,
      ])
      expect(
        await harness.repository.archive(
          userId,
          '00000000-0000-4000-8000-000000000000',
        ),
      ).toBeNull()
    })

    it('updates a jump in place, keeping its id', async () => {
      const userId = await harness.createUser()
      const created = await harness.repository.create(userId, { jumpNumber: 7, date: '2026-05-02', exitAltitudeFt: 13000 })

      const updated = await harness.repository.update(userId, created.id, { jumpNumber: 7, date: '2026-05-03', exitAltitudeFt: 15000, deployAltitudeFt: 3500 })

      expect(updated).toMatchObject({ id: created.id, date: '2026-05-03', exitAltitudeFt: 15000, deployAltitudeFt: 3500 })
      expect((await harness.repository.findById(userId, created.id))?.exitAltitudeFt).toBe(15000)
    })

    it("returns null when updating someone else's jump", async () => {
      const ownerId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const created = await harness.repository.create(ownerId, { jumpNumber: 1, date: '2026-05-01' })

      expect(await harness.repository.update(otherUserId, created.id, { jumpNumber: 1, date: '2026-05-01' })).toBeNull()
    })

    it("rejects an update that takes another jump's number", async () => {
      const userId = await harness.createUser()
      await harness.repository.create(userId, { jumpNumber: 1, date: '2026-05-01' })
      const second = await harness.repository.create(userId, { jumpNumber: 2, date: '2026-05-01' })

      await expect(harness.repository.update(userId, second.id, { jumpNumber: 1, date: '2026-05-01' })).rejects.toBeInstanceOf(DuplicateJumpNumberError)
    })

    it('deletes a jump for good & moves every later jump down by 1, archived ones too', async () => {
      const userId = await harness.createUser()
      // created newest 1st, so the order they're stored in isn't the order of their numbers. The Drizzle
      // adapter's own test (drizzle-jump-renumber.test.ts) forces the worst case on Postgres.
      const jumpsByNumber = new Map<number, string>()
      for (const jumpNumber of [5, 4, 3, 2, 1]) jumpsByNumber.set(jumpNumber, (await harness.repository.create(userId, { jumpNumber, date: '2026-06-01' })).id)
      const idOf = (jumpNumber: number) => jumpsByNumber.get(jumpNumber) ?? ''
      await harness.repository.archive(userId, idOf(5))

      const deleted = await harness.repository.deletePermanently(userId, idOf(2))
      expect(deleted?.jumpNumber).toBe(2)
      expect(await harness.repository.findById(userId, idOf(2))).toBeNull()
      expect((await harness.repository.listByUser(userId)).map((jump) => [jump.id, jump.jumpNumber])).toEqual([
        [idOf(1), 1],
        [idOf(3), 2],
        [idOf(4), 3],
      ])

      // the archived jump moved from 5 to 4 as well, so 4 is taken & 5 is free again
      expect(await harness.repository.nextJumpNumber(userId)).toBe(5)
      await expect(harness.repository.create(userId, { jumpNumber: 4, date: '2026-06-02' })).rejects.toBeInstanceOf(DuplicateJumpNumberError)
      expect((await harness.repository.create(userId, { jumpNumber: 5, date: '2026-06-02' })).jumpNumber).toBe(5)
    })

    it("deletes an archived jump too, & never touches another user's jumps", async () => {
      const userA = await harness.createUser()
      const userB = await harness.createUser()
      const jumpsOfA = [await harness.repository.create(userA, { jumpNumber: 1, date: '2026-06-01' }), await harness.repository.create(userA, { jumpNumber: 2, date: '2026-06-01' })]
      for (const jumpNumber of [1, 2, 3]) await harness.repository.create(userB, { jumpNumber, date: '2026-06-01' })

      expect(await harness.repository.deletePermanently(userB, jumpsOfA[0]?.id ?? '')).toBeNull()
      expect((await harness.repository.listByUser(userA)).map((jump) => jump.jumpNumber)).toEqual([1, 2])

      await harness.repository.archive(userA, jumpsOfA[0]?.id ?? '')
      expect((await harness.repository.deletePermanently(userA, jumpsOfA[0]?.id ?? ''))?.jumpNumber).toBe(1)
      expect((await harness.repository.listByUser(userA)).map((jump) => jump.jumpNumber)).toEqual([1])
      expect((await harness.repository.listByUser(userB)).map((jump) => jump.jumpNumber)).toEqual([1, 2, 3])
    })

    it("lists archived jumps, most recently archived 1st, & only the user's own", async () => {
      const userA = await harness.createUser()
      const userB = await harness.createUser()
      const jumpsOfA = [1, 2, 3].map((jumpNumber) => harness.repository.create(userA, { jumpNumber, date: '2026-07-01' }))
      const [first, , third] = await Promise.all(jumpsOfA)
      const jumpOfB = await harness.repository.create(userB, { jumpNumber: 1, date: '2026-07-01' })

      expect(await harness.repository.listArchivedByUser(userA)).toEqual([])
      await harness.repository.archive(userA, first?.id ?? '')
      await harness.repository.archive(userA, third?.id ?? '')
      await harness.repository.archive(userB, jumpOfB.id)

      const archived = await harness.repository.listArchivedByUser(userA)
      expect(archived.map((jump) => jump.jumpNumber)).toEqual([3, 1])
      expect(archived.every((jump) => jump.userId === userA && jump.archivedAt !== null)).toBe(true)
    })

    it("restores an archived jump with its number, & won't restore someone else's", async () => {
      const userA = await harness.createUser()
      const userB = await harness.createUser()
      const jump = await harness.repository.create(userA, { jumpNumber: 7, date: '2026-07-01' })
      await harness.repository.archive(userA, jump.id)

      expect(await harness.repository.restore(userB, jump.id)).toBeNull()
      expect(await harness.repository.findById(userA, jump.id)).toBeNull()

      const restored = await harness.repository.restore(userA, jump.id)
      expect(restored).toMatchObject({ id: jump.id, jumpNumber: 7, archivedAt: null })
      expect(await harness.repository.findById(userA, jump.id)).not.toBeNull()
      expect(await harness.repository.listArchivedByUser(userA)).toEqual([])

      // restoring again changes nothing, & a jump that doesn't exist gives null
      expect((await harness.repository.restore(userA, jump.id))?.archivedAt).toBeNull()
      expect(await harness.repository.restore(userA, randomUUID())).toBeNull()
      expect(await harness.repository.restore(userA, 'not-a-uuid')).toBeNull()
    })

    it("returns null when there's no such jump to delete", async () => {
      const userId = await harness.createUser()
      expect(await harness.repository.deletePermanently(userId, randomUUID())).toBeNull()
      expect(await harness.repository.deletePermanently(userId, 'not-a-uuid')).toBeNull()
    })
  })
}

export type DropZoneRepositoryHarness = {
  repository: DropZoneRepository
  /** a user who can request drop zones. Any requester named in the seed can request them too */
  createUser: () => Promise<string>
  dispose?: () => Promise<void>
}

// the catalogue is shared, but a request is only seen by whoever made it until it's verified (ADR 0004)
export function runDropZoneRepositoryContract(
  name: string,
  createHarness: (
    seed: readonly DropZone[],
  ) => Promise<DropZoneRepositoryHarness>,
): void {
  describe(name, () => {
    let harness: DropZoneRepositoryHarness | undefined

    async function start(seed: readonly DropZone[] = []): Promise<DropZoneRepositoryHarness> {
      harness = await createHarness(seed)
      return harness
    }

    afterEach(async () => {
      await harness?.dispose?.()
      harness = undefined
    })

    it('returns an empty list when there are no drop zones', async () => {
      const { repository } = await start()
      expect(await repository.list()).toEqual([])
    })

    it('lists drop zones sorted by name', async () => {
      const zulu = makeDropZone('Zulu DZ')
      const alpha = makeDropZone('Alpha DZ')
      const mike = makeDropZone('Mike DZ')

      const { repository } = await start([zulu, alpha, mike])
      const zones = await repository.list()
      expect(zones.map((zone) => zone.name)).toEqual([
        'Alpha DZ',
        'Mike DZ',
        'Zulu DZ',
      ])
      expect(zones.map((zone) => zone.id)).toEqual([
        alpha.id,
        mike.id,
        zulu.id,
      ])
    })

    it('leaves unverified requests out of the catalogue', async () => {
      const { repository, createUser } = await start([makeDropZone('Alpha DZ')])
      await repository.createRequest(await createUser(), { name: 'Bravo DZ', country: 'United Kingdom' })

      expect((await repository.list()).map((zone) => zone.name)).toEqual(['Alpha DZ'])
    })

    it('shows a request to the person who asked for it & nobody else', async () => {
      const { repository, createUser } = await start([makeDropZone('Alpha DZ'), makeDropZone('Charlie DZ')])
      const requesterId = await createUser()
      const otherUserId = await createUser()
      await repository.createRequest(requesterId, { name: 'Bravo DZ', country: 'United Kingdom' })

      const seenByRequester = await repository.listVisibleTo(requesterId)
      expect(seenByRequester.map((zone) => [zone.name, zone.verifiedAt === null])).toEqual([
        ['Alpha DZ', false],
        ['Bravo DZ', true],
        ['Charlie DZ', false],
      ])
      expect((await repository.listVisibleTo(otherUserId)).map((zone) => zone.name)).toEqual(['Alpha DZ', 'Charlie DZ'])
    })

    it("saves a request unverified, as the requester's, with just a name & country", async () => {
      const { repository, createUser } = await start()
      const userId = await createUser()

      const request = await repository.createRequest(userId, { name: 'Bravo DZ', country: 'United Kingdom' })
      expect(request).toMatchObject({ name: 'Bravo DZ', country: 'United Kingdom', latitude: null, longitude: null, iataCode: null, createdByUserId: userId, verifiedAt: null })
      expect(request.createdAt).toBeInstanceOf(Date)
      expect((await repository.listVisibleTo(userId)).map((zone) => zone.id)).toEqual([request.id])
    })

    it("lists a user's own requests oldest 1st, verified ones included", async () => {
      const requesterId = randomUUID()
      const verifiedEarlier = { ...makeDropZone('Charlie DZ'), createdByUserId: requesterId, createdAt: new Date('2026-01-01T09:00:00Z'), verifiedAt: new Date('2026-01-02T09:00:00Z') }
      const { repository, createUser } = await start([makeDropZone('Alpha DZ'), verifiedEarlier])
      const waiting = await repository.createRequest(requesterId, { name: 'Bravo DZ', country: 'United Kingdom' })
      await repository.createRequest(await createUser(), { name: 'Delta DZ', country: 'Spain' })

      const requests = await repository.listRequestsBy(requesterId)
      expect(requests.map((request) => [request.dropZone.id, request.sentAt])).toEqual([
        [verifiedEarlier.id, null],
        [waiting.id, null],
      ])
      expect(requests[0]?.dropZone.verifiedAt).toEqual(verifiedEarlier.verifiedAt)
    })

    it('marks a request as sent', async () => {
      const { repository, createUser } = await start()
      const userId = await createUser()
      const request = await repository.createRequest(userId, { name: 'Bravo DZ', country: 'United Kingdom' })
      const sentAt = new Date('2026-12-19T10:00:00Z')

      expect(await repository.markRequestSent(userId, request.id, sentAt)).toBe(true)
      expect((await repository.listRequestsBy(userId))[0]?.sentAt).toEqual(sentAt)
    })

    it("only marks the user's own unverified requests as sent", async () => {
      const requesterId = randomUUID()
      const verified = { ...makeDropZone('Charlie DZ'), createdByUserId: requesterId }
      const { repository, createUser } = await start([verified])
      const otherUserId = await createUser()
      const request = await repository.createRequest(requesterId, { name: 'Bravo DZ', country: 'United Kingdom' })
      const sentAt = new Date('2026-12-19T10:00:00Z')

      expect(await repository.markRequestSent(otherUserId, request.id, sentAt)).toBe(false)
      expect(await repository.markRequestSent(requesterId, verified.id, sentAt)).toBe(false)
      expect(await repository.markRequestSent(requesterId, randomUUID(), sentAt)).toBe(false)
      expect(await repository.markRequestSent(requesterId, 'not-a-uuid', sentAt)).toBe(false)
      expect((await repository.listRequestsBy(requesterId)).map((each) => each.sentAt)).toEqual([null, null])
    })
  })
}

function makeDropZone(name: string): DropZone {
  return {
    id: randomUUID(),
    name,
    country: 'United Kingdom',
    latitude: null,
    longitude: null,
    iataCode: null,
    createdByUserId: null,
    createdAt: new Date(),
    verifiedAt: new Date(),
  }
}

export type TagRepositoryHarness = {
  tags: TagRepository
  jumps: JumpRepository
  createUser: () => Promise<string>
  dispose?: () => Promise<void>
}

function tagNamesOn(tagsByJump: Map<string, Array<{ name: string }>>, jumpId: string): string[] | undefined {
  return tagsByJump.get(jumpId)?.map((tag) => tag.name)
}

// tags hang on jumps, so the harness hands over a jump repository sharing the same storage. The jump
// repository is what puts tags on a jump, in the same step as saving the jump.
export function runTagRepositoryContract(name: string, createHarness: () => Promise<TagRepositoryHarness>): void {
  describe(name, () => {
    let harness: TagRepositoryHarness

    beforeEach(async () => {
      harness = await createHarness()
    })

    afterEach(async () => {
      await harness?.dispose?.()
    })

    it('lists tags in category order, then by name with numbers sorted naturally', async () => {
      const userId = await harness.createUser()
      await harness.tags.create(userId, { name: '2-way', category: 'custom' })
      await harness.tags.create(userId, { name: 'Formation', category: 'discipline', canonicalKey: 'fs' })
      await harness.tags.create(userId, { name: 'AFF 10', category: 'progression' })
      await harness.tags.create(userId, { name: 'AFF 2', category: 'progression' })

      const listed = await harness.tags.listByUser(userId)
      expect(listed.map((tag) => tag.name)).toEqual(['AFF 2', 'AFF 10', 'Formation', '2-way'])
      expect(listed.find((tag) => tag.name === 'Formation')?.canonicalKey).toBe('fs')
      expect(listed.find((tag) => tag.name === '2-way')?.canonicalKey).toBeNull()
    })

    it('rejects a 2nd tag with the same name for the same user only', async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      await harness.tags.create(userId, { name: 'Formation', category: 'discipline' })

      await expect(harness.tags.create(userId, { name: 'Formation', category: 'custom' })).rejects.toBeInstanceOf(DuplicateTagNameError)
      await expect(harness.tags.create(otherUserId, { name: 'Formation', category: 'discipline' })).resolves.toMatchObject({ name: 'Formation' })
    })

    it("doesn't expose one user's tags to another", async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      await harness.tags.create(userId, { name: 'Solo', category: 'discipline' })

      expect(await harness.tags.listByUser(otherUserId)).toEqual([])
    })

    it("saves a jump's tags with the jump & replaces them only when an edit includes tags", async () => {
      const userId = await harness.createUser()
      const solo = await harness.tags.create(userId, { name: 'Solo', category: 'discipline' })
      const hopAndPop = await harness.tags.create(userId, { name: 'Hop & pop', category: 'event_type' })
      const student = await harness.tags.create(userId, { name: 'Student', category: 'role' })
      const jump = await harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-01', tagIds: [hopAndPop.id, solo.id] })
      expect(tagNamesOn(await harness.tags.tagsByJump(userId), jump.id)).toEqual(['Solo', 'Hop & pop'])

      await harness.jumps.update(userId, jump.id, { jumpNumber: 1, date: '2026-05-01', tagIds: [solo.id, student.id] })
      expect(tagNamesOn(await harness.tags.tagsByJump(userId), jump.id)).toEqual(['Solo', 'Student'])

      await harness.jumps.update(userId, jump.id, { jumpNumber: 1, date: '2026-05-02' })
      expect(tagNamesOn(await harness.tags.tagsByJump(userId), jump.id)).toEqual(['Solo', 'Student'])

      await harness.jumps.update(userId, jump.id, { jumpNumber: 1, date: '2026-05-02', tagIds: [] })
      expect((await harness.tags.tagsByJump(userId)).has(jump.id)).toBe(false)
    })

    it("ignores tag ids that aren't the user's own", async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const ownTag = await harness.tags.create(userId, { name: 'Solo', category: 'discipline' })
      const someoneElsesTag = await harness.tags.create(otherUserId, { name: 'Formation', category: 'discipline' })

      const jump = await harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-01', tagIds: [ownTag.id, someoneElsesTag.id, randomUUID(), 'not-a-tag-id'] })

      expect((await harness.tags.tagsByJump(userId)).get(jump.id)?.map((tag) => tag.id)).toEqual([ownTag.id])
      expect((await harness.tags.tagsByJump(otherUserId)).size).toBe(0)
    })

    it("saves nothing, tags included, when the jump itself can't be saved", async () => {
      const userId = await harness.createUser()
      const solo = await harness.tags.create(userId, { name: 'Solo', category: 'discipline' })
      const firstJump = await harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-01', tagIds: [solo.id] })
      const secondJump = await harness.jumps.create(userId, { jumpNumber: 2, date: '2026-05-01' })

      await expect(harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-02', tagIds: [solo.id] })).rejects.toBeInstanceOf(DuplicateJumpNumberError)
      await expect(harness.jumps.update(userId, secondJump.id, { jumpNumber: 1, date: '2026-05-01', tagIds: [solo.id] })).rejects.toBeInstanceOf(DuplicateJumpNumberError)

      expect([...(await harness.tags.tagsByJump(userId)).keys()]).toEqual([firstJump.id])
    })

    it("won't tag someone else's jump or an archived one", async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const jump = await harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-01' })
      const ownTag = await harness.tags.create(userId, { name: 'Solo', category: 'discipline' })
      const someoneElsesTag = await harness.tags.create(otherUserId, { name: 'Solo', category: 'discipline' })

      expect(await harness.jumps.update(otherUserId, jump.id, { jumpNumber: 1, date: '2026-05-01', tagIds: [someoneElsesTag.id] })).toBeNull()
      await harness.jumps.archive(userId, jump.id)
      expect(await harness.jumps.update(userId, jump.id, { jumpNumber: 1, date: '2026-05-01', tagIds: [ownTag.id] })).toBeNull()

      expect((await harness.tags.tagsByJump(userId)).size).toBe(0)
      expect((await harness.tags.tagsByJump(otherUserId)).size).toBe(0)
    })

    it('renames a tag, keeping its id & key, but not onto a name already taken', async () => {
      const userId = await harness.createUser()
      const formation = await harness.tags.create(userId, { name: 'Formation', category: 'discipline', canonicalKey: 'fs' })
      await harness.tags.create(userId, { name: 'Solo', category: 'discipline' })

      expect(await harness.tags.rename(userId, formation.id, 'FS')).toMatchObject({ id: formation.id, name: 'FS', canonicalKey: 'fs' })
      await expect(harness.tags.rename(userId, formation.id, 'Solo')).rejects.toBeInstanceOf(DuplicateTagNameError)
      expect((await harness.tags.listByUser(userId)).map((tag) => tag.name)).toEqual(['FS', 'Solo'])
    })

    it("won't rename or remove someone else's tag", async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const ownTag = await harness.tags.create(userId, { name: 'Solo', category: 'discipline' })

      expect(await harness.tags.rename(otherUserId, ownTag.id, 'Mine now')).toBeNull()
      expect(await harness.tags.remove(otherUserId, ownTag.id)).toBe(false)
      expect(await harness.tags.remove(userId, 'not-a-tag-id')).toBe(false)
      expect((await harness.tags.listByUser(userId)).map((tag) => tag.name)).toEqual(['Solo'])
    })

    it('retires a tag & brings it back, leaving it on past jumps throughout', async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const solo = await harness.tags.create(userId, { name: 'Solo', category: 'discipline' })
      const jump = await harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-01', tagIds: [solo.id] })
      expect(solo.retiredAt).toBeNull()

      expect((await harness.tags.setRetired(userId, solo.id, true))?.retiredAt).toBeInstanceOf(Date)
      expect((await harness.tags.listByUser(userId))[0]?.retiredAt).toBeInstanceOf(Date)
      expect(tagNamesOn(await harness.tags.tagsByJump(userId), jump.id)).toEqual(['Solo'])

      expect((await harness.tags.setRetired(userId, solo.id, false))?.retiredAt).toBeNull()
      expect(await harness.tags.setRetired(otherUserId, solo.id, true)).toBeNull()
      expect(await harness.tags.setRetired(userId, 'not-a-tag-id', true)).toBeNull()
    })

    it('takes a removed tag off every jump', async () => {
      const userId = await harness.createUser()
      const solo = await harness.tags.create(userId, { name: 'Solo', category: 'discipline' })
      const boogie = await harness.tags.create(userId, { name: 'Boogie', category: 'event_type' })
      const firstJump = await harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-01', tagIds: [solo.id, boogie.id] })
      const secondJump = await harness.jumps.create(userId, { jumpNumber: 2, date: '2026-05-01', tagIds: [boogie.id] })

      expect(await harness.tags.remove(userId, boogie.id)).toBe(true)
      const tagsByJump = await harness.tags.tagsByJump(userId)
      expect(tagNamesOn(tagsByJump, firstJump.id)).toEqual(['Solo'])
      expect(tagsByJump.has(secondJump.id)).toBe(false)
    })
  })
}

export type EquipmentRepositoryHarness = {
  equipment: EquipmentRepository
  jumps: JumpRepository
  createUser: () => Promise<string>
  dispose?: () => Promise<void>
}

function gearOn(equipmentByJump: Map<string, Array<{ model: string | null }>>, jumpId: string): Array<string | null> | undefined {
  return equipmentByJump.get(jumpId)?.map((item) => item.model)
}

// gear follows the same pattern as tags: the jump repository links it, in the same step as saving the jump
export function runEquipmentRepositoryContract(name: string, createHarness: () => Promise<EquipmentRepositoryHarness>): void {
  describe(name, () => {
    let harness: EquipmentRepositoryHarness

    beforeEach(async () => {
      harness = await createHarness()
    })

    afterEach(async () => {
      await harness?.dispose?.()
    })

    it('lists gear in kind order & keeps a purchase date as the calendar day it was', async () => {
      const userId = await harness.createUser()
      await harness.equipment.create(userId, { kind: 'helmet', make: 'Cookie', model: 'G4', purchasedOn: '2025-07-12' })
      await harness.equipment.create(userId, { kind: 'altimeter', make: 'L&B', model: 'Viso II+' })

      const listed = await harness.equipment.listByUser(userId)
      expect(listed.map((item) => item.model)).toEqual(['Viso II+', 'G4'])
      expect(listed[1]).toMatchObject({ purchasedOn: '2025-07-12', retiredAt: null, sizeFt2: null })
    })

    it('updates details, keeping the id', async () => {
      const userId = await harness.createUser()
      const canopy = await harness.equipment.create(userId, { kind: 'main_canopy', make: 'Performance Designs', model: 'Sabre3', sizeFt2: 190 })

      const updated = await harness.equipment.update(userId, canopy.id, { kind: 'main_canopy', make: 'Performance Designs', model: 'Sabre3', sizeFt2: 170, notes: 'relined' })
      expect(updated).toMatchObject({ id: canopy.id, sizeFt2: 170, notes: 'relined' })
    })

    it("keeps one user's gear away from everyone else", async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const helmet = await harness.equipment.create(userId, { kind: 'helmet', model: 'G4' })

      expect(await harness.equipment.listByUser(otherUserId)).toEqual([])
      expect(await harness.equipment.update(otherUserId, helmet.id, { kind: 'helmet', model: 'Mine now' })).toBeNull()
      expect(await harness.equipment.setRetired(otherUserId, helmet.id, true)).toBeNull()
      expect(await harness.equipment.remove(otherUserId, helmet.id)).toBe(false)
      expect(await harness.equipment.remove(userId, 'not-an-id')).toBe(false)
      expect((await harness.equipment.listByUser(userId)).map((item) => item.model)).toEqual(['G4'])
    })

    it('saves gear with a jump & replaces it only when an edit includes gear', async () => {
      const userId = await harness.createUser()
      const helmet = await harness.equipment.create(userId, { kind: 'helmet', model: 'G4' })
      const altimeter = await harness.equipment.create(userId, { kind: 'altimeter', model: 'Viso II+' })
      const jump = await harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-01', equipmentIds: [helmet.id, altimeter.id] })
      expect(gearOn(await harness.equipment.equipmentByJump(userId), jump.id)).toEqual(['Viso II+', 'G4'])

      await harness.jumps.update(userId, jump.id, { jumpNumber: 1, date: '2026-05-01', equipmentIds: [helmet.id] })
      expect(gearOn(await harness.equipment.equipmentByJump(userId), jump.id)).toEqual(['G4'])

      await harness.jumps.update(userId, jump.id, { jumpNumber: 1, date: '2026-05-02' })
      expect(gearOn(await harness.equipment.equipmentByJump(userId), jump.id)).toEqual(['G4'])

      await harness.jumps.update(userId, jump.id, { jumpNumber: 1, date: '2026-05-02', equipmentIds: [] })
      expect((await harness.equipment.equipmentByJump(userId)).has(jump.id)).toBe(false)
    })

    it("ignores gear ids that aren't the user's own", async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const ownHelmet = await harness.equipment.create(userId, { kind: 'helmet', model: 'G4' })
      const someoneElsesHelmet = await harness.equipment.create(otherUserId, { kind: 'helmet', model: 'Tonfly' })

      const jump = await harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-01', equipmentIds: [ownHelmet.id, someoneElsesHelmet.id, randomUUID(), 'not-an-id'] })

      expect((await harness.equipment.equipmentByJump(userId)).get(jump.id)?.map((item) => item.id)).toEqual([ownHelmet.id])
      expect((await harness.equipment.equipmentByJump(otherUserId)).size).toBe(0)
    })

    it("saves nothing, gear included, when the jump itself can't be saved", async () => {
      const userId = await harness.createUser()
      const helmet = await harness.equipment.create(userId, { kind: 'helmet', model: 'G4' })
      const firstJump = await harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-01', equipmentIds: [helmet.id] })
      const secondJump = await harness.jumps.create(userId, { jumpNumber: 2, date: '2026-05-01' })

      await expect(harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-02', equipmentIds: [helmet.id] })).rejects.toBeInstanceOf(DuplicateJumpNumberError)
      await expect(harness.jumps.update(userId, secondJump.id, { jumpNumber: 1, date: '2026-05-01', equipmentIds: [helmet.id] })).rejects.toBeInstanceOf(DuplicateJumpNumberError)

      expect([...(await harness.equipment.equipmentByJump(userId)).keys()]).toEqual([firstJump.id])
    })

    it('retires gear & brings it back, leaving it on past jumps throughout', async () => {
      const userId = await harness.createUser()
      const goggles = await harness.equipment.create(userId, { kind: 'goggles', model: 'Flexvue' })
      const jump = await harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-01', equipmentIds: [goggles.id] })

      expect((await harness.equipment.setRetired(userId, goggles.id, true))?.retiredAt).toBeInstanceOf(Date)
      expect(gearOn(await harness.equipment.equipmentByJump(userId), jump.id)).toEqual(['Flexvue'])
      expect((await harness.equipment.setRetired(userId, goggles.id, false))?.retiredAt).toBeNull()
    })

    it('takes deleted gear off every jump', async () => {
      const userId = await harness.createUser()
      const helmet = await harness.equipment.create(userId, { kind: 'helmet', model: 'G4' })
      const goggles = await harness.equipment.create(userId, { kind: 'goggles', model: 'Flexvue' })
      const firstJump = await harness.jumps.create(userId, { jumpNumber: 1, date: '2026-05-01', equipmentIds: [helmet.id, goggles.id] })
      const secondJump = await harness.jumps.create(userId, { jumpNumber: 2, date: '2026-05-01', equipmentIds: [goggles.id] })

      expect(await harness.equipment.remove(userId, goggles.id)).toBe(true)
      const equipmentByJump = await harness.equipment.equipmentByJump(userId)
      expect(gearOn(equipmentByJump, firstJump.id)).toEqual(['G4'])
      expect(equipmentByJump.has(secondJump.id)).toBe(false)
    })
  })
}

export type ProgressionRepositoryHarness = {
  progression: ProgressionRepository
  jumps: JumpRepository
  createUser: () => Promise<string>
  dispose?: () => Promise<void>
}

// awards can point at the jump they were signed on, so the harness hands over a jump repository sharing
// the same storage, the way the tag & gear contracts do
export function runProgressionRepositoryContract(name: string, createHarness: () => Promise<ProgressionRepositoryHarness>): void {
  describe(name, () => {
    let harness: ProgressionRepositoryHarness

    beforeEach(async () => {
      harness = await createHarness()
    })

    afterEach(async () => {
      await harness?.dispose?.()
    })

    it('records licences & grades with their dates, & lists licences 1st', async () => {
      const userId = await harness.createUser()
      expect(await harness.progression.listQualifications(userId)).toEqual([])

      await harness.progression.recordQualification(userId, { code: 'FS1', awardedOn: '2025-09-20', awardedBy: 'Advanced instructor' })
      await harness.progression.recordQualification(userId, { code: 'B', awardedOn: '2026-08-02' })
      await harness.progression.recordQualification(userId, { code: 'A', awardedOn: '2025-06-14' })

      const listed = await harness.progression.listQualifications(userId)
      expect(listed.map((qualification) => `${qualification.kind} ${qualification.code} ${qualification.awardedOn}`)).toEqual(['licence A 2025-06-14', 'licence B 2026-08-02', 'grade FS1 2025-09-20'])
      expect(listed[2]).toMatchObject({ userId, awardedBy: 'Advanced instructor', jumpId: null })
      expect(listed[0].awardedBy).toBeNull()
    })

    it('refuses a licence or grade already held, though another jumper can hold the same one', async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      await harness.progression.recordQualification(userId, { code: 'A', awardedOn: '2025-06-14' })

      await expect(harness.progression.recordQualification(userId, { code: 'A', awardedOn: '2025-07-01' })).rejects.toBeInstanceOf(DuplicateQualificationError)
      await expect(harness.progression.recordQualification(otherUserId, { code: 'A', awardedOn: '2025-07-01' })).resolves.toMatchObject({ userId: otherUserId, code: 'A' })
      expect(await harness.progression.listQualifications(userId)).toHaveLength(1)
    })

    it('corrects an award by removing it & recording it again, & only ever removes your own', async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const mistyped = await harness.progression.recordQualification(userId, { code: 'CT1', awardedOn: '2026-07-14' })

      expect(await harness.progression.listQualifications(otherUserId)).toEqual([])
      expect(await harness.progression.removeQualification(otherUserId, mistyped.id)).toBe(false)
      expect(await harness.progression.removeQualification(userId, 'not-an-id')).toBe(false)

      expect(await harness.progression.removeQualification(userId, mistyped.id)).toBe(true)
      await harness.progression.recordQualification(userId, { code: 'CT1', awardedOn: '2026-07-04' })
      expect((await harness.progression.listQualifications(userId)).map((qualification) => qualification.awardedOn)).toEqual(['2026-07-04'])
    })

    it("links the jump an award was signed on, but never someone else's jump or an archived one", async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const ownJump = await harness.jumps.create(userId, { jumpNumber: 18, date: '2025-06-14' })
      const archivedJump = await harness.jumps.create(userId, { jumpNumber: 19, date: '2025-06-15' })
      await harness.jumps.archive(userId, archivedJump.id)
      const someoneElsesJump = await harness.jumps.create(otherUserId, { jumpNumber: 18, date: '2025-06-14' })

      const linked = await harness.progression.recordQualification(userId, { code: 'A', awardedOn: '2025-06-14', jumpId: ownJump.id })
      const onArchivedJump = await harness.progression.recordQualification(userId, { code: 'FS1', awardedOn: '2025-06-15', jumpId: archivedJump.id })
      const onSomeoneElsesJump = await harness.progression.recordSignOff(userId, { qualificationCode: 'JM1', itemKey: 'jm1-spotting', signedOn: '2025-06-14', jumpId: someoneElsesJump.id })

      expect(linked.jumpId).toBe(ownJump.id)
      expect(onArchivedJump.jumpId).toBeNull()
      expect(onSomeoneElsesJump.jumpId).toBeNull()
    })

    it("records sign-offs towards a grade that isn't held yet, in checklist order", async () => {
      const userId = await harness.createUser()
      await harness.progression.recordSignOff(userId, { qualificationCode: 'JM1', itemKey: 'jm1-packing-brief', signedOn: '2026-08-15', signedBy: 'Instructor' })
      await harness.progression.recordSignOff(userId, { qualificationCode: 'JM1', itemKey: 'jm1-spotting', signedOn: '2026-08-22' })

      const listed = await harness.progression.listSignOffs(userId)
      expect(listed.map((signOff) => signOff.itemKey)).toEqual(['jm1-spotting', 'jm1-packing-brief'])
      expect(listed[1]).toMatchObject({ userId, qualificationCode: 'JM1', signedOn: '2026-08-15', signedBy: 'Instructor', jumpId: null })
      expect(await harness.progression.listQualifications(userId)).toEqual([])
    })

    it('refuses an item already signed & removes one signed by mistake, but only your own', async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const spotting = await harness.progression.recordSignOff(userId, { qualificationCode: 'JM1', itemKey: 'jm1-spotting', signedOn: '2026-08-22' })

      await expect(harness.progression.recordSignOff(userId, { qualificationCode: 'JM1', itemKey: 'jm1-spotting', signedOn: '2026-08-23' })).rejects.toBeInstanceOf(DuplicateSignOffError)
      expect(await harness.progression.listSignOffs(otherUserId)).toEqual([])
      expect(await harness.progression.removeSignOff(otherUserId, spotting.id)).toBe(false)
      expect(await harness.progression.removeSignOff(userId, 'not-an-id')).toBe(false)

      expect(await harness.progression.removeSignOff(userId, spotting.id)).toBe(true)
      expect(await harness.progression.listSignOffs(userId)).toEqual([])
    })
  })
}

export type UserRepositoryHarness = {
  repository: UserRepository
  /** Puts a user row in place the way the app did before sign-in existed: an email, no identity. */
  seedUser: (email: string, displayName?: string | null) => Promise<string>
  dispose?: () => Promise<void>
}

export function runUserRepositoryContract(name: string, createHarness: () => Promise<UserRepositoryHarness>): void {
  describe(name, () => {
    let harness: UserRepositoryHarness

    beforeEach(async () => {
      harness = await createHarness()
    })

    afterEach(async () => {
      await harness?.dispose?.()
    })

    const identity = (overrides: Partial<ExternalIdentity> = {}): ExternalIdentity => ({
      providerUserId: randomUUID(),
      email: `${randomUUID()}@example.test`,
      displayName: 'Jo Skydiver',
      ...overrides,
    })

    it('creates a user the first time an identity signs in', async () => {
      const signingIn = identity()

      const { user, created } = await harness.repository.findOrCreateByExternalIdentity(signingIn)

      expect(created).toBe(true)
      expect(user.entraObjectId).toBe(signingIn.providerUserId)
      expect(user.email).toBe(signingIn.email)
      expect(user.displayName).toBe('Jo Skydiver')
    })

    it('returns the same user on every later sign-in, and does not report it as created', async () => {
      const signingIn = identity()
      const first = await harness.repository.findOrCreateByExternalIdentity(signingIn)

      const second = await harness.repository.findOrCreateByExternalIdentity(signingIn)

      expect(second.created).toBe(false)
      expect(second.user.id).toBe(first.user.id)
    })

    it('links an identity to a row that already had that email, rather than creating a second user', async () => {
      const email = `${randomUUID()}@example.test`
      const existingUserId = await harness.seedUser(email)
      const signingIn = identity({ email })

      const { user, created } = await harness.repository.findOrCreateByExternalIdentity(signingIn)

      expect(created).toBe(false)
      expect(user.id).toBe(existingUserId)
      expect(user.entraObjectId).toBe(signingIn.providerUserId)
    })

    it('matches that existing row even when the provider sends the email in different case', async () => {
      const email = `${randomUUID()}@example.test`
      const existingUserId = await harness.seedUser(email)

      const { user } = await harness.repository.findOrCreateByExternalIdentity(identity({ email: email.toUpperCase() }))

      expect(user.id).toBe(existingUserId)
    })

    it('keeps the display name the row already had when linking an identity', async () => {
      const email = `${randomUUID()}@example.test`
      await harness.seedUser(email, 'Charlie')

      const { user } = await harness.repository.findOrCreateByExternalIdentity(identity({ email, displayName: 'Entra Name' }))

      expect(user.displayName).toBe('Charlie')
    })

    it('matches on the provider id after linking, even if the email later changes', async () => {
      const email = `${randomUUID()}@example.test`
      const existingUserId = await harness.seedUser(email)
      const signingIn = identity({ email })
      await harness.repository.findOrCreateByExternalIdentity(signingIn)

      const { user, created } = await harness.repository.findOrCreateByExternalIdentity({
        ...signingIn,
        email: `${randomUUID()}@example.test`,
      })

      expect(created).toBe(false)
      expect(user.id).toBe(existingUserId)
    })

    it('finds a user by id, and returns null for an id that is not a user', async () => {
      const { user } = await harness.repository.findOrCreateByExternalIdentity(identity())

      expect(await harness.repository.findById(user.id)).not.toBeNull()
      expect(await harness.repository.findById(randomUUID())).toBeNull()
      expect(await harness.repository.findById('not-a-uuid')).toBeNull()
    })
  })
}

export type LogbookPageRepositoryHarness = {
  pages: LogbookPageRepository
  jumps: JumpRepository
  createUser: () => Promise<string>
  dispose?: () => Promise<void>
}

// a jump remembers the page it was read from, so the harness hands over a jump repository sharing the
// same storage, the way the progression contract does (ADR 0005)
export function runLogbookPageRepositoryContract(name: string, createHarness: () => Promise<LogbookPageRepositoryHarness>): void {
  describe(name, () => {
    let harness: LogbookPageRepositoryHarness

    beforeEach(async () => {
      harness = await createHarness()
    })

    afterEach(async () => {
      await harness?.dispose?.()
    })

    const newPage = (userId: string) => {
      const id = randomUUID()
      return { id, storageKey: `users/${userId}/logbook-pages/${id}.jpg`, contentType: 'image/jpeg', sizeBytes: 412_000, ocrModel: 'gemini-3.8-flash' }
    }

    it("saves a page's record & finds it again, but only for its owner", async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const page = newPage(userId)

      const created = await harness.pages.create(userId, page)
      expect(created).toMatchObject({ ...page, userId })
      expect(created.createdAt).toBeInstanceOf(Date)

      expect(await harness.pages.findById(userId, page.id)).toEqual(created)
      expect(await harness.pages.findById(otherUserId, page.id)).toBeNull()
      expect(await harness.pages.findById(userId, 'not-an-id')).toBeNull()
    })

    it('deletes only your own page, & the jumps read from it stay without the link', async () => {
      const userId = await harness.createUser()
      const otherUserId = await harness.createUser()
      const page = await harness.pages.create(userId, newPage(userId))
      const readFromPage = await harness.jumps.create(userId, { jumpNumber: 41, date: '2026-06-06', ocrSourceId: page.id })
      expect(readFromPage.ocrSourceId).toBe(page.id)

      expect(await harness.pages.delete(otherUserId, page.id)).toBeNull()
      expect(await harness.pages.delete(userId, 'not-an-id')).toBeNull()
      expect(await harness.pages.findById(userId, page.id)).not.toBeNull()

      expect(await harness.pages.delete(userId, page.id)).toMatchObject({ id: page.id })
      expect(await harness.pages.findById(userId, page.id)).toBeNull()
      expect(await harness.jumps.findById(userId, readFromPage.id)).toMatchObject({ jumpNumber: 41, ocrSourceId: null })
    })
  })
}
