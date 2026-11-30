import { randomUUID } from 'node:crypto'
import { createInMemoryStore, type InMemoryStore } from '~/adapters/memory/store'
import { compareTags, DuplicateTagNameError, type NewTag, type Tag } from '~/domain/tag'
import type { TagRepository } from '~/ports/tag-repository'

export class InMemoryTagRepository implements TagRepository {
  constructor(private readonly store: InMemoryStore = createInMemoryStore()) {}

  async listByUser(userId: string): Promise<Tag[]> {
    return this.store.tags.filter((tag) => tag.userId === userId).sort(compareTags).map((tag) => ({ ...tag }))
  }

  async create(userId: string, newTag: NewTag): Promise<Tag> {
    if (this.store.tags.some((tag) => tag.userId === userId && tag.name === newTag.name)) throw new DuplicateTagNameError(userId, newTag.name)

    const tag: Tag = { id: randomUUID(), userId, name: newTag.name, category: newTag.category, canonicalKey: newTag.canonicalKey ?? null, retiredAt: null, createdAt: new Date() }
    this.store.tags.push(tag)
    return { ...tag }
  }

  async tagsByJump(userId: string): Promise<Map<string, Tag[]>> {
    const usersTags = new Map(this.store.tags.filter((tag) => tag.userId === userId).map((tag) => [tag.id, tag]))
    const tagsByJumpId = new Map<string, Tag[]>()
    for (const link of this.store.jumpTags) {
      const tag = usersTags.get(link.tagId)
      if (tag) tagsByJumpId.set(link.jumpId, [...(tagsByJumpId.get(link.jumpId) ?? []), { ...tag }])
    }
    for (const jumpsTags of tagsByJumpId.values()) jumpsTags.sort(compareTags)
    return tagsByJumpId
  }

  async rename(userId: string, tagId: string, name: string): Promise<Tag | null> {
    const tag = this.store.tags.find((candidate) => candidate.userId === userId && candidate.id === tagId)
    if (!tag) return null
    if (this.store.tags.some((other) => other.userId === userId && other.id !== tagId && other.name === name)) throw new DuplicateTagNameError(userId, name)

    tag.name = name
    return { ...tag }
  }

  async setRetired(userId: string, tagId: string, retired: boolean): Promise<Tag | null> {
    const tag = this.store.tags.find((candidate) => candidate.userId === userId && candidate.id === tagId)
    if (!tag) return null

    tag.retiredAt = retired ? new Date() : null
    return { ...tag }
  }

  async remove(userId: string, tagId: string): Promise<boolean> {
    const index = this.store.tags.findIndex((tag) => tag.userId === userId && tag.id === tagId)
    if (index === -1) return false

    this.store.tags.splice(index, 1)
    // the same tidy-up Postgres does through the foreign key's ON DELETE CASCADE
    this.store.jumpTags.splice(0, this.store.jumpTags.length, ...this.store.jumpTags.filter((link) => link.tagId !== tagId))
    return true
  }
}
