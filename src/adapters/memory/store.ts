import type { EquipmentItem } from '~/domain/equipment'
import type { Jump } from '~/domain/jump'
import type { LogbookPage } from '~/domain/logbook-page'
import type { Qualification, SignOff } from '~/domain/qualification'
import type { Tag } from '~/domain/tag'
import type { User } from '~/domain/user'

export type JumpTagLink = { jumpId: string; tagId: string }

export type JumpEquipmentLink = { jumpId: string; equipmentId: string }

// the in-memory stand-in for the database: 1 store shared by every in-memory repository, the same
// way the Drizzle repositories share 1 Postgres. A jump & its tags live in the same place, so they
// can be saved together.
export type InMemoryStore = {
  users: User[]
  jumps: Jump[]
  tags: Tag[]
  jumpTags: JumpTagLink[]
  equipment: EquipmentItem[]
  jumpEquipment: JumpEquipmentLink[]
  qualifications: Qualification[]
  signOffs: SignOff[]
  logbookPages: LogbookPage[]
}

export function createInMemoryStore(seed: Partial<InMemoryStore> = {}): InMemoryStore {
  return {
    users: (seed.users ?? []).map((user) => ({ ...user })),
    jumps: (seed.jumps ?? []).map((jump) => ({ ...jump })),
    tags: (seed.tags ?? []).map((tag) => ({ ...tag })),
    jumpTags: (seed.jumpTags ?? []).map((link) => ({ ...link })),
    equipment: (seed.equipment ?? []).map((item) => ({ ...item })),
    jumpEquipment: (seed.jumpEquipment ?? []).map((link) => ({ ...link })),
    qualifications: (seed.qualifications ?? []).map((qualification) => ({ ...qualification })),
    signOffs: (seed.signOffs ?? []).map((signOff) => ({ ...signOff })),
    logbookPages: (seed.logbookPages ?? []).map((page) => ({ ...page })),
  }
}
