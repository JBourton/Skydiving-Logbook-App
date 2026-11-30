import type { NewTag, Tag } from '~/domain/tag'

export interface TagRepository {
  /** The user's tags, in category order then by name (see compareTags). */
  listByUser(userId: string): Promise<Tag[]>

  /** Creates a tag. Throws DuplicateTagNameError if the user already has a tag with that exact name. */
  create(userId: string, newTag: NewTag): Promise<Tag>

  /**
   * The tags on each of the user's jumps, keyed by jump id, each list in the same order as
   * listByUser. Jumps with no tags are left out.
   */
  tagsByJump(userId: string): Promise<Map<string, Tag[]>>

  /**
   * Replaces a jump's tags with `tagIds`. Ids that aren't the user's own tags are ignored. Returns
   * false, changing nothing, when the jump isn't one of the user's active jumps.
   */
  setJumpTags(userId: string, jumpId: string, tagIds: readonly string[]): Promise<boolean>

  /**
   * Renames a tag, keeping its id & canonical key. Returns null when the tag isn't the user's, &
   * throws DuplicateTagNameError when the user already has another tag with that name.
   */
  rename(userId: string, tagId: string, name: string): Promise<Tag | null>

  /** Deletes a tag & takes it off every jump. Returns false when the tag isn't the user's. */
  remove(userId: string, tagId: string): Promise<boolean>
}
