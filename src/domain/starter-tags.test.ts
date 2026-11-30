import { describe, expect, it } from 'vitest'
import { missingStarterTags, starterTagSettings, tagsToCarryOver } from './starter-tags'

describe('starter tags', () => {
  it('keeps every name & key unique, so the list stays safe to edit', () => {
    const { tags } = starterTagSettings
    expect(new Set(tags.map((tag) => tag.name)).size).toBe(tags.length)
    expect(new Set(tags.map((tag) => tag.canonicalKey)).size).toBe(tags.length)
  })

  it('offers the whole set to someone with no tags yet', () => {
    expect(missingStarterTags([])).toHaveLength(starterTagSettings.tags.length)
  })

  it('treats a renamed starter tag as already there, going by its key', () => {
    const missing = missingStarterTags([{ canonicalKey: 'fs' }, { canonicalKey: null }])
    expect(missing.map((tag) => tag.canonicalKey)).not.toContain('fs')
    expect(missing).toHaveLength(starterTagSettings.tags.length - 1)
  })

  it('carries discipline & event tags to the next jump, but not progression, role or your own', () => {
    const previousJumpTags = [
      { name: 'Formation', category: 'discipline' },
      { name: 'Boogie', category: 'event_type' },
      { name: 'JM1 training', category: 'progression' },
      { name: 'Coached', category: 'role' },
      { name: '2-way', category: 'custom' },
    ] as const
    expect(tagsToCarryOver(previousJumpTags).map((tag) => tag.name)).toEqual(['Formation', 'Boogie'])
  })
})
