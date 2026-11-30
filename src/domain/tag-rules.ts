import { addMonths } from './calendar-date'
import type { Tag, TagCategory } from './tag'

export type StarterTag = { name: string; category: TagCategory; canonicalKey: string }

// every tag rule lives here & nowhere else, so changing one is a 1-file job:
// the starter set, which tags carry over to the next jump, & which old tags Settings suggests retiring.
// Add, remove or rename a starter tag & the "Add starter tags" button in Settings offers whatever's new.
// Keys must stay unique & shouldn't change once used, because they're how code still recognises a
// tag after it's been renamed.
export const tagRuleSettings: {
  starterTags: readonly StarterTag[]
  carryOverCategories: readonly TagCategory[]
  retireSuggestion: { categories: readonly TagCategory[]; unusedForMonths: number }
} = {
  starterTags: [
    { name: 'Consolidation', category: 'progression', canonicalKey: 'consol' },
    { name: 'CT1 training', category: 'progression', canonicalKey: 'ct1' },
    { name: 'JM1 training', category: 'progression', canonicalKey: 'jm1' },
    { name: 'Solo', category: 'discipline', canonicalKey: 'solo' },
    { name: 'Formation', category: 'discipline', canonicalKey: 'fs' },
    { name: 'Freefly', category: 'discipline', canonicalKey: 'ff' },
    { name: 'Tracking', category: 'discipline', canonicalKey: 'tr' },
    { name: 'Canopy', category: 'discipline', canonicalKey: 'canopy' },
    { name: 'Hop & pop', category: 'event_type', canonicalKey: 'hop-pop' },
    { name: 'Boogie', category: 'event_type', canonicalKey: 'boogie' },
    { name: 'Display', category: 'event_type', canonicalKey: 'display' },
    { name: 'Student', category: 'role', canonicalKey: 'student' },
    { name: 'Coached', category: 'role', canonicalKey: 'coached' },
  ],
  // these pre-tick on the next jump. Progression & role tags don't, since a sign-off or a coached jump
  // is a one-off, & neither do your own tags like "2-way"
  carryOverCategories: ['discipline', 'event_type'],
  // progression tags you've moved past (AFF levels, consol jumps) are the ones that pile up, so those
  // get offered for retiring once they've gone unused this long
  retireSuggestion: { categories: ['progression'], unusedForMonths: 6 },
}

/** Starter tags the user doesn't have yet, matched by canonical key so a renamed starter tag still counts. */
export function missingStarterTags(existingTags: readonly Pick<Tag, 'canonicalKey'>[]): StarterTag[] {
  const existingKeys = new Set(existingTags.map((tag) => tag.canonicalKey))
  return tagRuleSettings.starterTags.filter((starterTag) => !existingKeys.has(starterTag.canonicalKey))
}

/** The previous jump's tags that should already be ticked on the next one. Retired tags never are. */
export function tagsToCarryOver<T extends Pick<Tag, 'category' | 'retiredAt'>>(previousJumpTags: readonly T[]): T[] {
  return previousJumpTags.filter((tag) => tag.retiredAt === null && tagRuleSettings.carryOverCategories.includes(tag.category))
}

/** Active tags in the suggested categories that were used once, but not for a while. Never-used tags are left alone. */
export function tagsToSuggestRetiring<T extends Pick<Tag, 'id' | 'category' | 'retiredAt'>>(
  tags: readonly T[],
  lastUsedOnByTagId: ReadonlyMap<string, string>,
  today: string,
): T[] {
  const { categories, unusedForMonths } = tagRuleSettings.retireSuggestion
  const cutOff = addMonths(today, -unusedForMonths)
  return tags.filter((tag) => {
    const lastUsedOn = lastUsedOnByTagId.get(tag.id)
    return tag.retiredAt === null && categories.includes(tag.category) && lastUsedOn !== undefined && lastUsedOn < cutOff
  })
}
