import { randomUUID } from 'node:crypto'
import { compareTags, DuplicateTagNameError, type NewTag, type Tag } from '~/domain/tag'
import type { JumpRepository } from '~/ports/jump-repository'
import type { TagRepository } from '~/ports/tag-repository'

export type JumpTagLink = { jumpId: string; tagId: string }

export class InMemoryTagRepository implements TagRepository {
  private readonly tags: Tag[]
  private readonly links: JumpTagLink[]

  // I ask the jump repository who owns a jump, the same question the Drizzle adapter asks the jumps table
  constructor(
    private readonly jumpRepository: JumpRepository,
    initialTags: readonly Tag[] = [],
    initialLinks: readonly JumpTagLink[] = [],
  ) {
    this.tags = initialTags.map((tag) => ({ ...tag }))
    this.links = initialLinks.map((link) => ({ ...link }))
  }

  async listByUser(userId: string): Promise<Tag[]> {
    return this.tags.filter((tag) => tag.userId === userId).sort(compareTags).map((tag) => ({ ...tag }))
  }

  async create(userId: string, newTag: NewTag): Promise<Tag> {
    if (this.tags.some((tag) => tag.userId === userId && tag.name === newTag.name)) throw new DuplicateTagNameError(userId, newTag.name)

    const tag: Tag = { id: randomUUID(), userId, name: newTag.name, category: newTag.category, canonicalKey: newTag.canonicalKey ?? null, createdAt: new Date() }
    this.tags.push(tag)
    return { ...tag }
  }

  async tagsByJump(userId: string): Promise<Map<string, Tag[]>> {
    const usersTags = new Map(this.tags.filter((tag) => tag.userId === userId).map((tag) => [tag.id, tag]))
    const tagsByJumpId = new Map<string, Tag[]>()
    for (const link of this.links) {
      const tag = usersTags.get(link.tagId)
      if (tag) tagsByJumpId.set(link.jumpId, [...(tagsByJumpId.get(link.jumpId) ?? []), { ...tag }])
    }
    for (const jumpsTags of tagsByJumpId.values()) jumpsTags.sort(compareTags)
    return tagsByJumpId
  }

  async setJumpTags(userId: string, jumpId: string, tagIds: readonly string[]): Promise<boolean> {
    if (!(await this.jumpRepository.findById(userId, jumpId))) return false

    const ownedTagIds = this.tags.filter((tag) => tag.userId === userId && tagIds.includes(tag.id)).map((tag) => tag.id)
    const otherJumpsLinks = this.links.filter((link) => link.jumpId !== jumpId)
    this.links.splice(0, this.links.length, ...otherJumpsLinks, ...ownedTagIds.map((tagId) => ({ jumpId, tagId })))
    return true
  }
}
