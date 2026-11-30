import { and, eq } from 'drizzle-orm'
import { type Database, isUniqueViolation, isUuid } from '~/adapters/db/postgres'
import { jumpTags, tags } from '~/adapters/db/schema'
import { compareTags, DuplicateTagNameError, type NewTag, type Tag } from '~/domain/tag'
import type { TagRepository } from '~/ports/tag-repository'

function toTag(row: typeof tags.$inferSelect): Tag {
  return { id: row.id, userId: row.userId, name: row.name, category: row.category, canonicalKey: row.canonicalKey, retiredAt: row.retiredAt, createdAt: row.createdAt }
}

export class DrizzleTagRepository implements TagRepository {
  constructor(private readonly db: Database) {}

  async listByUser(userId: string): Promise<Tag[]> {
    const rows = await this.db.select().from(tags).where(eq(tags.userId, userId))
    // sorted here instead of in SQL, since Postgres's text sort would put "AFF 10" before "AFF 2"
    return rows.map(toTag).sort(compareTags)
  }

  async create(userId: string, newTag: NewTag): Promise<Tag> {
    try {
      const [row] = await this.db
        .insert(tags)
        .values({ userId, name: newTag.name, category: newTag.category, canonicalKey: newTag.canonicalKey ?? null })
        .returning()
      if (!row) throw new Error('Tag insert returned no row')
      return toTag(row)
    } catch (createTagError) {
      if (isUniqueViolation(createTagError, 'tags_user_name_unique')) throw new DuplicateTagNameError(userId, newTag.name)
      throw createTagError
    }
  }

  async tagsByJump(userId: string): Promise<Map<string, Tag[]>> {
    // 1 query for every link, joined to its tag, & only tags this user owns
    const rows = await this.db.select().from(jumpTags).innerJoin(tags, eq(jumpTags.tagId, tags.id)).where(eq(tags.userId, userId))

    const tagsByJumpId = new Map<string, Tag[]>()
    for (const row of rows) {
      tagsByJumpId.set(row.jump_tags.jumpId, [...(tagsByJumpId.get(row.jump_tags.jumpId) ?? []), toTag(row.tags)])
    }
    for (const jumpsTags of tagsByJumpId.values()) jumpsTags.sort(compareTags)
    return tagsByJumpId
  }

  async rename(userId: string, tagId: string, name: string): Promise<Tag | null> {
    if (!isUuid(tagId)) return null
    try {
      const [row] = await this.db.update(tags).set({ name }).where(and(eq(tags.userId, userId), eq(tags.id, tagId))).returning()
      return row ? toTag(row) : null
    } catch (renameTagError) {
      if (isUniqueViolation(renameTagError, 'tags_user_name_unique')) throw new DuplicateTagNameError(userId, name)
      throw renameTagError
    }
  }

  async setRetired(userId: string, tagId: string, retired: boolean): Promise<Tag | null> {
    if (!isUuid(tagId)) return null
    const [row] = await this.db.update(tags).set({ retiredAt: retired ? new Date() : null }).where(and(eq(tags.userId, userId), eq(tags.id, tagId))).returning()
    return row ? toTag(row) : null
  }

  async remove(userId: string, tagId: string): Promise<boolean> {
    if (!isUuid(tagId)) return false
    // the jump_tags rows go too, through the foreign key's ON DELETE CASCADE
    const removed = await this.db.delete(tags).where(and(eq(tags.userId, userId), eq(tags.id, tagId))).returning({ id: tags.id })
    return removed.length > 0
  }
}
