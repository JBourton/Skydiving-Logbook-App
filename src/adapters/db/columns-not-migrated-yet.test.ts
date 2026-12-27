import { getTableColumns, getTableName, type Table } from 'drizzle-orm'
import { pgTable, text } from 'drizzle-orm/pg-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dropZones, equipment, jumpEquipment, jumps, jumpTags, logbookPages, qualifications, signOffs, tags, users } from '~/adapters/db/schema'
import { createTestDatabase } from '~/test-support/pglite'
import { DrizzleDropZoneRepository } from './drizzle-drop-zone-repository'
import { DrizzleEquipmentRepository } from './drizzle-equipment-repository'
import { DrizzleJumpRepository } from './drizzle-jump-repository'
import { DrizzleLogbookPageRepository } from './drizzle-logbook-page-repository'
import { DrizzleProgressionRepository } from './drizzle-progression-repository'
import { DrizzleTagRepository } from './drizzle-tag-repository'
import { DrizzleUserRepository } from './drizzle-user-repository'

// a migration merges before the Migrate workflow runs, so for a while schema.ts can hold a column the
// database doesn't have. I fake that by giving each table a pretend column once its rows are in.
// Only reads, updates & deletes are checked, since Drizzle's inserts still name every column in schema.ts.

const rowTables = [users, dropZones, equipment, tags, logbookPages, jumps, qualifications, signOffs]
// these come separately, since saving a jump's tags & gear inserts into them
const linkTables = [jumpTags, jumpEquipment]

type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>

let database: TestDatabase

beforeEach(async () => {
  database = await createTestDatabase()
})

afterEach(async () => {
  for (const table of [...rowTables, ...linkTables]) delete (getTableColumns(table) as Record<string, unknown>).notMigratedYet
  await database.client.close()
})

async function addPretendColumn(tablesToChange: readonly Table[]) {
  for (const table of tablesToChange) {
    const { notMigratedYet } = getTableColumns(pgTable(getTableName(table), { notMigratedYet: text('not_migrated_yet') }))
    Object.assign(getTableColumns(table), { notMigratedYet })
    // proof the fake works: a bare select() now asks for a column that isn't there
    await expect(database.db.select().from(table)).rejects.toThrow('not_migrated_yet')
  }
}

async function seedLogbook() {
  const { db } = database
  const users = new DrizzleUserRepository(db)
  const { user } = await users.findOrCreateByExternalIdentity({ providerUserId: 'entra-1', email: 'jumper@example.test', displayName: 'Jumper' })
  const tag = await new DrizzleTagRepository(db).create(user.id, { name: 'FS', category: 'discipline', canonicalKey: 'fs' })
  const rig = await new DrizzleEquipmentRepository(db).create(user.id, { kind: 'main_canopy', sizeFt2: 170 })
  const jumpRepository = new DrizzleJumpRepository(db)
  const firstJump = await jumpRepository.create(user.id, { jumpNumber: 1, date: '2026-05-01', tagIds: [tag.id], equipmentIds: [rig.id] })
  const secondJump = await jumpRepository.create(user.id, { jumpNumber: 2, date: '2026-05-02' })
  return { userId: user.id, tag, rig, firstJump, secondJump }
}

describe('Drizzle repositories with a column the database does not have yet', () => {
  it('reads, updates, archives & deletes jumps', async () => {
    const { userId, tag, rig, firstJump, secondJump } = await seedLogbook()
    const repository = new DrizzleJumpRepository(database.db)
    await addPretendColumn(rowTables)

    const changes = { jumpNumber: 2, date: '2026-05-03' }
    expect(await repository.update(userId, secondJump.id, changes)).toMatchObject(changes)
    expect(await repository.update(userId, secondJump.id, { ...changes, tagIds: [tag.id], equipmentIds: [rig.id] })).toMatchObject(changes)
    expect(await repository.findById(userId, firstJump.id)).toEqual(firstJump)
    expect(await repository.listByUser(userId)).toHaveLength(2)
    expect(await repository.nextJumpNumber(userId)).toBe(3)
    expect((await repository.archive(userId, firstJump.id))?.archivedAt).toBeInstanceOf(Date)
    // a 2nd archive or restore changes nothing, so these go down the path that reads the jump back
    expect((await repository.archive(userId, firstJump.id))?.id).toBe(firstJump.id)
    expect(await repository.listArchivedByUser(userId)).toHaveLength(1)
    expect((await repository.restore(userId, firstJump.id))?.archivedAt).toBeNull()
    expect((await repository.restore(userId, firstJump.id))?.id).toBe(firstJump.id)
    expect((await repository.deletePermanently(userId, firstJump.id))?.id).toBe(firstJump.id)
  })

  it('reads & updates tags & gear, on their own & by jump', async () => {
    const { userId, tag, rig, firstJump } = await seedLogbook()
    const tagRepository = new DrizzleTagRepository(database.db)
    const gearRepository = new DrizzleEquipmentRepository(database.db)
    await addPretendColumn([...rowTables, ...linkTables])

    expect(await tagRepository.listByUser(userId)).toEqual([tag])
    expect((await tagRepository.tagsByJump(userId)).get(firstJump.id)).toEqual([tag])
    expect((await tagRepository.rename(userId, tag.id, 'FS 4'))?.name).toBe('FS 4')
    expect((await tagRepository.setRetired(userId, tag.id, true))?.retiredAt).toBeInstanceOf(Date)
    expect(await tagRepository.remove(userId, tag.id)).toBe(true)

    expect(await gearRepository.listByUser(userId)).toEqual([rig])
    expect((await gearRepository.equipmentByJump(userId)).get(firstJump.id)).toEqual([rig])
    expect((await gearRepository.update(userId, rig.id, { kind: 'main_canopy', sizeFt2: 150 }))?.sizeFt2).toBe(150)
    expect((await gearRepository.setRetired(userId, rig.id, true))?.retiredAt).toBeInstanceOf(Date)
    expect(await gearRepository.remove(userId, rig.id)).toBe(true)
  })

  it('reads & removes licences & sign-offs', async () => {
    const { userId } = await seedLogbook()
    const repository = new DrizzleProgressionRepository(database.db)
    const award = await repository.recordQualification(userId, { code: 'A', awardedOn: '2026-05-01' })
    const signOff = await repository.recordSignOff(userId, { qualificationCode: 'FS1', itemKey: 'item', signedOn: '2026-05-01' })
    await addPretendColumn(rowTables)

    expect(await repository.listQualifications(userId)).toEqual([award])
    expect(await repository.listSignOffs(userId)).toEqual([signOff])
    expect(await repository.removeQualification(userId, award.id)).toBe(true)
    expect(await repository.removeSignOff(userId, signOff.id)).toBe(true)
  })

  it('finds users & links a sign-in to a row with the same email', async () => {
    const { userId } = await seedLogbook()
    const repository = new DrizzleUserRepository(database.db)
    await addPretendColumn(rowTables)

    expect((await repository.findById(userId))?.email).toBe('jumper@example.test')
    const sameIdentity = { providerUserId: 'entra-1', email: 'jumper@example.test', displayName: 'Jumper' }
    expect((await repository.findOrCreateByExternalIdentity(sameIdentity)).user.id).toBe(userId)
    const newIdentity = { ...sameIdentity, providerUserId: 'entra-2' }
    expect((await repository.findOrCreateByExternalIdentity(newIdentity)).user.entraObjectId).toBe('entra-2')
  })

  it('reads drop zones & logbook pages, which named their columns already', async () => {
    const { userId } = await seedLogbook()
    const dropZoneRepository = new DrizzleDropZoneRepository(database.db)
    const pageRepository = new DrizzleLogbookPageRepository(database.db)
    const request = await dropZoneRepository.createRequest(userId, { name: 'Skydive Langar', country: 'United Kingdom' })
    const pageId = '00000000-0000-4000-8000-000000000001'
    const page = await pageRepository.create(userId, { id: pageId, storageKey: 'page.jpg', contentType: 'image/jpeg', sizeBytes: 1, ocrModel: 'model' })
    await addPretendColumn(rowTables)

    expect(await dropZoneRepository.list()).toEqual([])
    expect(await dropZoneRepository.listVisibleTo(userId)).toEqual([request])
    expect(await dropZoneRepository.listRequestsBy(userId)).toHaveLength(1)
    expect(await dropZoneRepository.markRequestSent(userId, request.id, new Date())).toBe(true)
    expect(await pageRepository.findById(userId, page.id)).toEqual(page)
    expect(await pageRepository.delete(userId, page.id)).toEqual(page)
  })
})
