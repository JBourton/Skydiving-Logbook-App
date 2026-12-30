import { randomUUID } from 'node:crypto'
import { createInMemoryStore, type InMemoryStore } from '~/adapters/memory/store'
import { DuplicateJumpNumberError, firstClashingJumpNumber, type Jump, type NewJump, type NewJumpWithoutLinks } from '~/domain/jump'
import type { JumpRepository } from '~/ports/jump-repository'

// the fields a NewJump sets, shared by create & update
function jumpFields(newJump: NewJump) {
  return {
    jumpNumber: newJump.jumpNumber,
    date: newJump.date,
    dropZoneId: newJump.dropZoneId ?? null,
    aircraft: newJump.aircraft ?? null,
    exitAltitudeFt: newJump.exitAltitudeFt ?? null,
    deployAltitudeFt: newJump.deployAltitudeFt ?? null,
    delaySeconds: newJump.delaySeconds ?? null,
    canopySizeFt2: newJump.canopySizeFt2 ?? null,
    description: newJump.description ?? null,
    authoriser: newJump.authoriser ?? null,
  }
}

// a brand new row for the store, with the id & timestamps Postgres would fill in
function createdJump(userId: string, newJump: NewJump, now: Date): Jump {
  return { id: randomUUID(), userId, ...jumpFields(newJump), ocrSourceId: newJump.ocrSourceId ?? null, createdAt: now, updatedAt: now, archivedAt: null }
}

// the store's arrays are shared with the other in-memory repositories, so I swap their contents rather than the arrays
function replaceContents<Item>(target: Item[], items: readonly Item[]): void {
  target.splice(0, target.length, ...items)
}

export class InMemoryJumpRepository implements JumpRepository {
  constructor(private readonly store: InMemoryStore = createInMemoryStore()) {}

  async create(userId: string, newJump: NewJump): Promise<Jump> {
    if (this.store.jumps.some((jump) => jump.userId === userId && jump.jumpNumber === newJump.jumpNumber)) {
      throw new DuplicateJumpNumberError(userId, newJump.jumpNumber)
    }

    const jump = createdJump(userId, newJump, new Date())
    // nothing below awaits, so the jump & its tags land together, like the Drizzle adapter's single statement
    this.store.jumps.push(jump)
    if (newJump.tagIds !== undefined) this.replaceTags(userId, jump.id, newJump.tagIds)
    if (newJump.equipmentIds !== undefined) this.replaceEquipment(userId, jump.id, newJump.equipmentIds)
    return { ...jump }
  }

  async createMany(userId: string, newJumps: readonly NewJumpWithoutLinks[]): Promise<Jump[]> {
    // the whole list is checked before any of it is added, so a clash part way through leaves nothing behind
    const takenNumbers = this.store.jumps.filter((jump) => jump.userId === userId).map((jump) => jump.jumpNumber)
    const clashingNumber = firstClashingJumpNumber(takenNumbers, newJumps.map((newJump) => newJump.jumpNumber))
    if (clashingNumber !== null) throw new DuplicateJumpNumberError(userId, clashingNumber)

    const now = new Date()
    const createdJumps = newJumps.map((newJump) => createdJump(userId, newJump, now))
    this.store.jumps.push(...createdJumps)
    return createdJumps.map((jump) => ({ ...jump })).sort((a, b) => a.jumpNumber - b.jumpNumber)
  }

  async findById(userId: string, id: string): Promise<Jump | null> {
    const jump = this.store.jumps.find((candidate) => candidate.userId === userId && candidate.id === id && candidate.archivedAt === null)
    return jump ? { ...jump } : null
  }

  async listByUser(userId: string): Promise<Jump[]> {
    return this.store.jumps
      .filter((jump) => jump.userId === userId && jump.archivedAt === null)
      .sort((a, b) => a.jumpNumber - b.jumpNumber)
      .map((jump) => ({ ...jump }))
  }

  async update(userId: string, id: string, changes: NewJump): Promise<Jump | null> {
    const index = this.store.jumps.findIndex((jump) => jump.userId === userId && jump.id === id && jump.archivedAt === null)
    const existing = this.store.jumps[index]
    if (!existing) return null

    if (this.store.jumps.some((jump) => jump.userId === userId && jump.id !== id && jump.jumpNumber === changes.jumpNumber)) {
      throw new DuplicateJumpNumberError(userId, changes.jumpNumber)
    }

    const updated: Jump = { ...existing, ...jumpFields(changes), updatedAt: new Date() }
    this.store.jumps[index] = updated
    if (changes.tagIds !== undefined) this.replaceTags(userId, id, changes.tagIds)
    if (changes.equipmentIds !== undefined) this.replaceEquipment(userId, id, changes.equipmentIds)
    return { ...updated }
  }

  async archive(userId: string, id: string): Promise<Jump | null> {
    const index = this.store.jumps.findIndex((jump) => jump.userId === userId && jump.id === id)
    const existing = this.store.jumps[index]
    if (!existing) return null
    if (existing.archivedAt !== null) return { ...existing }

    const now = new Date()
    const archived: Jump = { ...existing, archivedAt: now, updatedAt: now }
    this.store.jumps[index] = archived
    return { ...archived }
  }

  async listArchivedByUser(userId: string): Promise<Jump[]> {
    const archivedTime = (jump: Jump) => jump.archivedAt?.getTime() ?? 0
    return this.store.jumps
      .filter((jump) => jump.userId === userId && jump.archivedAt !== null)
      .sort((a, b) => archivedTime(b) - archivedTime(a) || b.jumpNumber - a.jumpNumber)
      .map((jump) => ({ ...jump }))
  }

  async restore(userId: string, id: string): Promise<Jump | null> {
    const index = this.store.jumps.findIndex((jump) => jump.userId === userId && jump.id === id)
    const existing = this.store.jumps[index]
    if (!existing) return null
    if (existing.archivedAt === null) return { ...existing }

    const restored: Jump = { ...existing, archivedAt: null, updatedAt: new Date() }
    this.store.jumps[index] = restored
    return { ...restored }
  }

  async deletePermanently(userId: string, id: string): Promise<Jump | null> {
    const deleted = this.store.jumps.find((jump) => jump.userId === userId && jump.id === id)
    if (!deleted) return null

    // nothing below awaits, so the delete & the renumber land together, like the Drizzle statement
    const now = new Date()
    const remainingJumps = this.store.jumps
      .filter((jump) => jump.id !== id)
      .map((jump) => (jump.userId === userId && jump.jumpNumber > deleted.jumpNumber ? { ...jump, jumpNumber: jump.jumpNumber - 1, updatedAt: now } : jump))
    replaceContents(this.store.jumps, remainingJumps)

    // the database drops these links with the jump & keeps awards & sign-offs, just without the link
    replaceContents(this.store.jumpTags, this.store.jumpTags.filter((link) => link.jumpId !== id))
    replaceContents(this.store.jumpEquipment, this.store.jumpEquipment.filter((link) => link.jumpId !== id))
    replaceContents(this.store.qualifications, this.store.qualifications.map((award) => (award.jumpId === id ? { ...award, jumpId: null } : award)))
    replaceContents(this.store.signOffs, this.store.signOffs.map((signOff) => (signOff.jumpId === id ? { ...signOff, jumpId: null } : signOff)))
    return { ...deleted }
  }

  async nextJumpNumber(userId: string): Promise<number> {
    const numbers = this.store.jumps.filter((jump) => jump.userId === userId).map((jump) => jump.jumpNumber)
    return numbers.length === 0 ? 1 : Math.max(...numbers) + 1
  }

  // only the user's own tags are kept, mirroring the join to tags in the Drizzle statement
  private replaceTags(userId: string, jumpId: string, tagIds: readonly string[]): void {
    const ownedTagIds = this.store.tags.filter((tag) => tag.userId === userId && tagIds.includes(tag.id)).map((tag) => tag.id)
    const otherJumpsLinks = this.store.jumpTags.filter((link) => link.jumpId !== jumpId)
    this.store.jumpTags.splice(0, this.store.jumpTags.length, ...otherJumpsLinks, ...ownedTagIds.map((tagId) => ({ jumpId, tagId })))
  }

  private replaceEquipment(userId: string, jumpId: string, equipmentIds: readonly string[]): void {
    const ownedIds = this.store.equipment.filter((item) => item.userId === userId && equipmentIds.includes(item.id)).map((item) => item.id)
    const otherJumpsLinks = this.store.jumpEquipment.filter((link) => link.jumpId !== jumpId)
    this.store.jumpEquipment.splice(0, this.store.jumpEquipment.length, ...otherJumpsLinks, ...ownedIds.map((equipmentId) => ({ jumpId, equipmentId })))
  }
}
