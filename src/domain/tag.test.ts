import { describe, expect, it } from 'vitest'
import { compareTags } from './tag'

describe('tag ordering', () => {
  it('puts progression tags before disciplines, events, roles & your own', () => {
    const unsorted = [
      { name: '2-way', category: 'custom' as const },
      { name: 'Hop & pop', category: 'event_type' as const },
      { name: 'Formation', category: 'discipline' as const },
      { name: 'Consolidation', category: 'progression' as const },
    ]
    expect([...unsorted].sort(compareTags).map((tag) => tag.name)).toEqual(['Consolidation', 'Formation', 'Hop & pop', '2-way'])
  })

  it('sorts numbers inside names naturally', () => {
    const affLevels = ['AFF 10', 'AFF 2', 'AFF 1'].map((name) => ({ name, category: 'progression' as const }))
    expect(affLevels.sort(compareTags).map((tag) => tag.name)).toEqual(['AFF 1', 'AFF 2', 'AFF 10'])
  })
})
