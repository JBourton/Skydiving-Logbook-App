import { describe, expect, it } from 'vitest'
import { missingStarterTags, tagRuleSettings, tagsToCarryOver, tagsToSuggestRetiring } from './tag-rules'

describe('starter tags', () => {
  it('keeps every name & key unique, so the list stays safe to edit', () => {
    const { starterTags } = tagRuleSettings
    expect(new Set(starterTags.map((tag) => tag.name)).size).toBe(starterTags.length)
    expect(new Set(starterTags.map((tag) => tag.canonicalKey)).size).toBe(starterTags.length)
  })

  it('offers the whole set to someone with no tags yet', () => {
    expect(missingStarterTags([])).toHaveLength(tagRuleSettings.starterTags.length)
  })

  it('treats a renamed starter tag as already there, going by its key', () => {
    const missing = missingStarterTags([{ canonicalKey: 'fs' }, { canonicalKey: null }])
    expect(missing.map((tag) => tag.canonicalKey)).not.toContain('fs')
    expect(missing).toHaveLength(tagRuleSettings.starterTags.length - 1)
  })
})

describe('carrying tags over', () => {
  it('carries discipline & event tags to the next jump, but not progression, role, your own or retired ones', () => {
    const retiredOn = new Date('2026-01-01')
    const previousJumpTags = [
      { name: 'Formation', category: 'discipline', retiredAt: null },
      { name: 'Boogie', category: 'event_type', retiredAt: null },
      { name: 'Wingsuit', category: 'discipline', retiredAt: retiredOn },
      { name: 'JM1 training', category: 'progression', retiredAt: null },
      { name: 'Coached', category: 'role', retiredAt: null },
      { name: '2-way', category: 'custom', retiredAt: null },
    ] as const
    expect(tagsToCarryOver(previousJumpTags).map((tag) => tag.name)).toEqual(['Formation', 'Boogie'])
  })
})

describe('suggesting tags to retire', () => {
  it('picks progression tags unused for over 6 months & leaves recent, unused, retired & other tags alone', () => {
    const tags = [
      { id: 'aff-1', category: 'progression', retiredAt: null },
      { id: 'ct1', category: 'progression', retiredAt: null },
      { id: 'jm1', category: 'progression', retiredAt: null },
      { id: 'consol', category: 'progression', retiredAt: new Date('2026-01-01') },
      { id: 'solo', category: 'discipline', retiredAt: null },
    ] as const
    const lastUsedOn = new Map([['aff-1', '2025-05-10'], ['ct1', '2026-07-11'], ['consol', '2025-06-01'], ['solo', '2025-01-01']])
    expect(tagsToSuggestRetiring(tags, lastUsedOn, '2026-11-30').map((tag) => tag.id)).toEqual(['aff-1'])
  })
})
