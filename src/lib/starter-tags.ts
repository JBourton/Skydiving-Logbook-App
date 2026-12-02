import { DuplicateTagNameError } from '~/domain/tag'
import { missingStarterTags } from '~/domain/tag-rules'
import type { TagRepository } from '~/ports/tag-repository'

/**
 * Gives a user whichever starter tags they don't have yet, and says how many that was.
 *
 * Used in two places: the "Add starter tags" button in Settings, and a brand-new user's first
 * sign-in. A tag the user already has under their own name is left alone rather than duplicated.
 */
export async function addMissingStarterTags(tagRepository: TagRepository, userId: string): Promise<number> {
  let addedCount = 0

  for (const starterTag of missingStarterTags(await tagRepository.listByUser(userId))) {
    try {
      await tagRepository.create(userId, starterTag)
      addedCount += 1
    } catch (addStarterTagError) {
      // one of the user's own tags already has this name, so theirs stays and we don't add a second
      if (!(addStarterTagError instanceof DuplicateTagNameError)) throw addStarterTagError
    }
  }
  return addedCount
}
