import type { Jump } from '~/domain/jump'
import type { Tag } from '~/domain/tag'

export type JumpTagLink = { jumpId: string; tagId: string }

// the in-memory stand-in for the database: 1 store shared by every in-memory repository, the same
// way the Drizzle repositories share 1 Postgres. A jump & its tags live in the same place, so they
// can be saved together.
export type InMemoryStore = {
  jumps: Jump[]
  tags: Tag[]
  jumpTags: JumpTagLink[]
}

export function createInMemoryStore(seed: Partial<InMemoryStore> = {}): InMemoryStore {
  return {
    jumps: (seed.jumps ?? []).map((jump) => ({ ...jump })),
    tags: (seed.tags ?? []).map((tag) => ({ ...tag })),
    jumpTags: (seed.jumpTags ?? []).map((link) => ({ ...link })),
  }
}
