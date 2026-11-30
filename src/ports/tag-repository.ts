import type { NewTag, Tag } from '~/domain/tag'

export interface TagRepository {
  /** The user's tags, in category order then by name (see compareTags). */
  listByUser(userId: string): Promise<Tag[]>

  /** Creates a tag. Throws DuplicateTagNameError if the user already has a tag with that exact name. */
  create(userId: string, newTag: NewTag): Promise<Tag>

  /**
   * The tags on each of the user's jumps (they're put there by JumpRepository, together with the jump), keyed by jump id, each list in the same order as
   * listByUser. Jumps with no tags are left out.
   */
  tagsByJump(userId: string): Promise<Map<string, Tag[]>>

  /**
   * Renames a tag, keeping its id & canonical key. Returns null when the tag isn't the user's, &
   * throws DuplicateTagNameError when the user already has another tag with that name.
   */
  rename(userId: string, tagId: string, name: string): Promise<Tag | null>

  /**
   * Retires a tag (hidden from the jump form, kept on past jumps) or brings it back. Returns null
   * when the tag isn't the user's.
   */
  setRetired(userId: string, tagId: string, retired: boolean): Promise<Tag | null>

  /** Deletes a tag & takes it off every jump. Returns false when the tag isn't the user's. */
  remove(userId: string, tagId: string): Promise<boolean>
}
