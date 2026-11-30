// tags are the user's own labels for jumps. The category says what kind of label it is, & the
// canonical key lets code find a tag even after the user renames it, so nothing depends on a tag's name or id.

// same order as the tag_category enum in schema.ts, which is also the order tags are shown in
export const tagCategories = ['progression', 'discipline', 'event_type', 'role', 'custom'] as const

export type TagCategory = (typeof tagCategories)[number]

export type Tag = {
  id: string
  userId: string
  name: string
  category: TagCategory
  /** stable key for code to look a tag up by, like 'fs'; null for tags the user made up */
  canonicalKey: string | null
  /** set when retired: hidden from the jump form, but still on every past jump & in the filters */
  retiredAt: Date | null
  createdAt: Date
}

export type NewTag = {
  name: string
  category: TagCategory
  canonicalKey?: string | null
}

export class DuplicateTagNameError extends Error {
  readonly userId: string
  readonly tagName: string

  constructor(userId: string, tagName: string) {
    super(`User ${userId} already has a tag called ${tagName}`)
    this.name = 'DuplicateTagNameError'
    this.userId = userId
    this.tagName = tagName
  }
}

/** Category order 1st, then by name with numbers sorted naturally, so "AFF 2" comes before "AFF 10". */
export function compareTags(a: Pick<Tag, 'category' | 'name'>, b: Pick<Tag, 'category' | 'name'>): number {
  const categoryOrder = tagCategories.indexOf(a.category) - tagCategories.indexOf(b.category)
  return categoryOrder !== 0 ? categoryOrder : a.name.localeCompare(b.name, 'en-GB', { numeric: true })
}
