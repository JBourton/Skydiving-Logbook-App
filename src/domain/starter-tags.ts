import type { Tag, TagCategory } from './tag'

export type StarterTag = { name: string; category: TagCategory; canonicalKey: string }

// the starter tags & the carry-over rule live here & nowhere else, so changing either is a 1-file job.
// Add, remove or rename a line & the "Add starter tags" button in Settings offers whatever's new.
// Keys must stay unique & shouldn't change once used, because they're how code still recognises a
// tag after it's been renamed.
export const starterTagSettings: { tags: readonly StarterTag[]; carryOverCategories: readonly TagCategory[] } = {
  tags: [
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
}

/** Starter tags the user doesn't have yet, matched by canonical key so a renamed starter tag still counts. */
export function missingStarterTags(existingTags: readonly Pick<Tag, 'canonicalKey'>[]): StarterTag[] {
  const existingKeys = new Set(existingTags.map((tag) => tag.canonicalKey))
  return starterTagSettings.tags.filter((starterTag) => !existingKeys.has(starterTag.canonicalKey))
}

/** The previous jump's tags that should already be ticked on the next one. */
export function tagsToCarryOver<T extends Pick<Tag, 'category'>>(previousJumpTags: readonly T[]): T[] {
  return previousJumpTags.filter((tag) => starterTagSettings.carryOverCategories.includes(tag.category))
}
