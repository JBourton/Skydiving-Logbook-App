import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, max, notInArray, sql } from 'drizzle-orm'
import { type Database, isUniqueViolation, isUuid } from '~/adapters/db/postgres'
import { equipment, jumpEquipment, jumpTags, jumps, tags } from '~/adapters/db/schema'
import {
  DuplicateJumpNumberError,
  firstClashingJumpNumber,
  type Jump,
  type NewJump,
  type NewJumpWithoutLinks,
} from '~/domain/jump'
import type { JumpRepository } from '~/ports/jump-repository'

// kept as an export so existing imports of Database from this file still work
export type { Database }

// named for the same reason as the drop zone repository's columns (ADR 0004). A select() from 1 of the
// CTEs below is fine, since a CTE only has the columns its returning() names
const jumpColumns = {
  id: jumps.id,
  userId: jumps.userId,
  jumpNumber: jumps.jumpNumber,
  date: jumps.date,
  dropZoneId: jumps.dropZoneId,
  aircraft: jumps.aircraft,
  exitAltitudeFt: jumps.exitAltitudeFt,
  deployAltitudeFt: jumps.deployAltitudeFt,
  delaySeconds: jumps.delaySeconds,
  canopySizeFt2: jumps.canopySizeFt2,
  description: jumps.description,
  authoriser: jumps.authoriser,
  ocrSourceId: jumps.ocrSourceId,
  createdAt: jumps.createdAt,
  updatedAt: jumps.updatedAt,
  archivedAt: jumps.archivedAt,
}

function isDuplicateJumpNumberError(error: unknown): boolean {
  return isUniqueViolation(error, 'jumps_user_number_unique')
}

// the values a NewJump sets, shared by create & update. ocrSourceId stays out of updates, since it
// records where a jump came from
function jumpValues(newJump: NewJump) {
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

// everything a brand new row sets, which is the only time ocrSourceId gets written
function newJumpRow(userId: string, newJump: NewJump) {
  return { userId, ...jumpValues(newJump), ocrSourceId: newJump.ocrSourceId ?? null }
}

// INSERT ... SELECT needs every link-table column in table order, created_at included
function linkCreatedAt() {
  return sql<Date>`now()`.as('created_at')
}

// `id IN (...)` that matches nothing for an empty list, instead of being invalid SQL
function idIn(column: typeof tags.id | typeof equipment.id, ids: readonly string[]) {
  return ids.length > 0 ? inArray(column, [...ids]) : sql`false`
}

export class DrizzleJumpRepository implements JumpRepository {
  constructor(private readonly db: Database) {}

  async create(userId: string, newJump: NewJump): Promise<Jump> {
    const values = newJumpRow(userId, newJump)
    const candidateTagIds = (newJump.tagIds ?? []).filter(isUuid)
    const candidateEquipmentIds = (newJump.equipmentIds ?? []).filter(isUuid)

    try {
      if (candidateTagIds.length === 0 && candidateEquipmentIds.length === 0) {
        const [row] = await this.db.insert(jumps).values(values).returning(jumpColumns)
        if (!row) throw new Error('Jump insert returned no row')
        return row
      }

      // 1 statement: insert the jump, then link it to whichever of those tags & gear the user owns.
      // Postgres runs a statement all-or-nothing, so the jump & its links are saved together or not at all.
      const insertedJump = this.db.$with('inserted_jump').as(this.db.insert(jumps).values(values).returning(jumpColumns))
      const addedTagLinks = this.db.$with('added_tag_links').as(
        this.db
          .insert(jumpTags)
          .select(
            this.db
              .select({ jumpId: insertedJump.id, tagId: tags.id, createdAt: linkCreatedAt() })
              .from(insertedJump)
              .innerJoin(tags, and(eq(tags.userId, userId), idIn(tags.id, candidateTagIds))),
          )
          .returning({ tagId: jumpTags.tagId }),
      )
      const addedEquipmentLinks = this.db.$with('added_equipment_links').as(
        this.db
          .insert(jumpEquipment)
          .select(
            this.db
              .select({ jumpId: insertedJump.id, equipmentId: equipment.id, createdAt: linkCreatedAt() })
              .from(insertedJump)
              .innerJoin(equipment, and(eq(equipment.userId, userId), idIn(equipment.id, candidateEquipmentIds))),
          )
          .returning({ equipmentId: jumpEquipment.equipmentId }),
      )
      const [row] = await this.db.with(insertedJump, addedTagLinks, addedEquipmentLinks).select().from(insertedJump)
      if (!row) throw new Error('Jump insert returned no row')
      return row
    } catch (createJumpError) {
      if (isDuplicateJumpNumberError(createJumpError)) throw new DuplicateJumpNumberError(userId, newJump.jumpNumber)
      throw createJumpError
    }
  }

  async createMany(userId: string, newJumps: readonly NewJumpWithoutLinks[]): Promise<Jump[]> {
    // an insert with no rows isn't valid SQL
    if (newJumps.length === 0) return []

    try {
      // 1 statement with a row per jump, so Postgres saves the lot or none of it. Neon's HTTP driver can't
      // hold a transaction open, & this way it doesn't need to.
      const createdJumps = await this.db
        .insert(jumps)
        .values(newJumps.map((newJump) => newJumpRow(userId, newJump)))
        .returning(jumpColumns)
      return createdJumps.sort((a, b) => a.jumpNumber - b.jumpNumber)
    } catch (createJumpsError) {
      if (!isDuplicateJumpNumberError(createJumpsError)) throw createJumpsError
      const clashingNumber = await this.findClashingNumber(userId, newJumps.map((newJump) => newJump.jumpNumber))
      // null means whatever clashed has gone again since, so all I can pass on is Postgres's own error
      throw clashingNumber === null ? createJumpsError : new DuplicateJumpNumberError(userId, clashingNumber)
    }
  }

  async findById(userId: string, id: string): Promise<Jump | null> {
    const [row] = await this.db
      .select(jumpColumns)
      .from(jumps)
      .where(
        and(
          eq(jumps.userId, userId),
          eq(jumps.id, id),
          isNull(jumps.archivedAt),
        ),
      )
      .limit(1)

    return row ?? null
  }

  async listByUser(userId: string): Promise<Jump[]> {
    const rows = await this.db
      .select(jumpColumns)
      .from(jumps)
      .where(and(eq(jumps.userId, userId), isNull(jumps.archivedAt)))
      .orderBy(asc(jumps.jumpNumber))

    return rows
  }

  async update(userId: string, id: string, changes: NewJump): Promise<Jump | null> {
    const updateJump = this.db
      .update(jumps)
      .set({ ...jumpValues(changes), updatedAt: new Date() })
      .where(and(eq(jumps.userId, userId), eq(jumps.id, id), isNull(jumps.archivedAt)))
      .returning(jumpColumns)

    try {
      if (changes.tagIds === undefined && changes.equipmentIds === undefined) {
        const [row] = await updateJump
        return row ?? null
      }

      // 1 statement again: update the jump, then for tags &/or gear, unlink what's no longer wanted &
      // link what's new. Removals & additions touch different rows, so they can't trip over each other.
      const updatedJump = this.db.$with('updated_jump').as(updateJump)
      const updatedJumpId = () => this.db.select({ id: updatedJump.id }).from(updatedJump)

      const tagLinkChanges = (tagIds: readonly string[]) => {
        const wantedTags = this.db.$with('wanted_tags').as(this.db.select({ id: tags.id }).from(tags).where(and(eq(tags.userId, userId), idIn(tags.id, tagIds.filter(isUuid)))))
        const removed = this.db.$with('removed_tag_links').as(
          this.db
            .delete(jumpTags)
            .where(and(inArray(jumpTags.jumpId, updatedJumpId()), notInArray(jumpTags.tagId, this.db.select({ id: wantedTags.id }).from(wantedTags))))
            .returning({ tagId: jumpTags.tagId }),
        )
        const added = this.db.$with('added_tag_links').as(
          this.db
            .insert(jumpTags)
            .select(this.db.select({ jumpId: updatedJump.id, tagId: wantedTags.id, createdAt: linkCreatedAt() }).from(updatedJump).innerJoin(wantedTags, sql`true`))
            .onConflictDoNothing()
            .returning({ tagId: jumpTags.tagId }),
        )
        return [wantedTags, removed, added] as const
      }

      const equipmentLinkChanges = (equipmentIds: readonly string[]) => {
        const wantedEquipment = this.db
          .$with('wanted_equipment')
          .as(this.db.select({ id: equipment.id }).from(equipment).where(and(eq(equipment.userId, userId), idIn(equipment.id, equipmentIds.filter(isUuid)))))
        const removed = this.db.$with('removed_equipment_links').as(
          this.db
            .delete(jumpEquipment)
            .where(and(inArray(jumpEquipment.jumpId, updatedJumpId()), notInArray(jumpEquipment.equipmentId, this.db.select({ id: wantedEquipment.id }).from(wantedEquipment))))
            .returning({ equipmentId: jumpEquipment.equipmentId }),
        )
        const added = this.db.$with('added_equipment_links').as(
          this.db
            .insert(jumpEquipment)
            .select(
              this.db.select({ jumpId: updatedJump.id, equipmentId: wantedEquipment.id, createdAt: linkCreatedAt() }).from(updatedJump).innerJoin(wantedEquipment, sql`true`),
            )
            .onConflictDoNothing()
            .returning({ equipmentId: jumpEquipment.equipmentId }),
        )
        return [wantedEquipment, removed, added] as const
      }

      const [row] = await this.db
        .with(
          updatedJump,
          ...(changes.tagIds === undefined ? [] : tagLinkChanges(changes.tagIds)),
          ...(changes.equipmentIds === undefined ? [] : equipmentLinkChanges(changes.equipmentIds)),
        )
        .select()
        .from(updatedJump)
      return row ?? null
    } catch (updateJumpError) {
      if (isDuplicateJumpNumberError(updateJumpError)) throw new DuplicateJumpNumberError(userId, changes.jumpNumber)
      throw updateJumpError
    }
  }

  async archive(userId: string, id: string): Promise<Jump | null> {
    const now = new Date()
    const [archived] = await this.db
      .update(jumps)
      .set({ archivedAt: now, updatedAt: now })
      .where(
        and(
          eq(jumps.userId, userId),
          eq(jumps.id, id),
          isNull(jumps.archivedAt),
        ),
      )
      .returning(jumpColumns)

    if (archived) return archived

    const [existing] = await this.db
      .select(jumpColumns)
      .from(jumps)
      .where(and(eq(jumps.userId, userId), eq(jumps.id, id)))
      .limit(1)

    return existing ?? null
  }

  async listArchivedByUser(userId: string): Promise<Jump[]> {
    const rows = await this.db
      .select(jumpColumns)
      .from(jumps)
      .where(and(eq(jumps.userId, userId), isNotNull(jumps.archivedAt)))
      .orderBy(desc(jumps.archivedAt), desc(jumps.jumpNumber))

    return rows
  }

  async restore(userId: string, id: string): Promise<Jump | null> {
    if (!isUuid(id)) return null

    const [restored] = await this.db
      .update(jumps)
      .set({ archivedAt: null, updatedAt: new Date() })
      .where(and(eq(jumps.userId, userId), eq(jumps.id, id), isNotNull(jumps.archivedAt)))
      .returning(jumpColumns)
    if (restored) return restored

    // nothing to restore, either because it isn't archived (so I return it as it is) or it isn't theirs
    const [existing] = await this.db
      .select(jumpColumns)
      .from(jumps)
      .where(and(eq(jumps.userId, userId), eq(jumps.id, id)))
      .limit(1)
    return existing ?? null
  }

  async deletePermanently(userId: string, id: string): Promise<Jump | null> {
    if (!isUuid(id)) return null

    // 1 statement: delete the jump, then move every later jump of the user's down by 1, archived ones
    // included since they still hold their numbers. jumps_user_number_unique is deferrable (migration
    // 0003), so it's checked when the statement finishes, not as each row moves. The links go with the
    // jump through on delete cascade, & awards & sign-offs just lose theirs (on delete set null).
    const deletedJump = this.db.$with('deleted_jump').as(this.db.delete(jumps).where(and(eq(jumps.userId, userId), eq(jumps.id, id))).returning(jumpColumns))
    const movedJumps = this.db.$with('moved_jumps').as(
      this.db
        .update(jumps)
        .set({ jumpNumber: sql`${jumps.jumpNumber} - 1`, updatedAt: new Date() })
        .where(and(eq(jumps.userId, userId), gt(jumps.jumpNumber, sql`(${this.db.select({ jumpNumber: deletedJump.jumpNumber }).from(deletedJump)})`)))
        .returning({ id: jumps.id }),
    )
    const [row] = await this.db.with(deletedJump, movedJumps).select().from(deletedJump)
    return row ?? null
  }

  async nextJumpNumber(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ highest: max(jumps.jumpNumber) })
      .from(jumps)
      .where(eq(jumps.userId, userId))

    const highest = row?.highest
    return highest == null ? 1 : Number(highest) + 1
  }

  // Postgres only names the clashing number inside its error text, so I look it up instead
  private async findClashingNumber(userId: string, newNumbers: readonly number[]): Promise<number | null> {
    const takenRows = await this.db
      .select({ jumpNumber: jumps.jumpNumber })
      .from(jumps)
      .where(and(eq(jumps.userId, userId), inArray(jumps.jumpNumber, [...newNumbers])))
    return firstClashingJumpNumber(takenRows.map((row) => row.jumpNumber), newNumbers)
  }
}
