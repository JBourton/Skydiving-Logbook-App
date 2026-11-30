import { randomUUID } from 'node:crypto'
import { createInMemoryStore, type InMemoryStore } from '~/adapters/memory/store'
import {
  compareQualifications,
  compareSignOffs,
  DuplicateQualificationError,
  DuplicateSignOffError,
  type NewQualification,
  type NewSignOff,
  type Qualification,
  qualificationKindOf,
  type SignOff,
} from '~/domain/qualification'
import type { ProgressionRepository } from '~/ports/progression-repository'

export class InMemoryProgressionRepository implements ProgressionRepository {
  constructor(private readonly store: InMemoryStore = createInMemoryStore()) {}

  // the rule the Drizzle adapter applies in SQL, & the jump repository applies to tags & gear: only the
  // user's own, active jumps get linked
  private ownActiveJumpId(userId: string, jumpId: string | null | undefined): string | null {
    if (!jumpId) return null
    return this.store.jumps.some((jump) => jump.id === jumpId && jump.userId === userId && jump.archivedAt === null) ? jumpId : null
  }

  async listQualifications(userId: string): Promise<Qualification[]> {
    return this.store.qualifications.filter((qualification) => qualification.userId === userId).sort(compareQualifications).map((qualification) => ({ ...qualification }))
  }

  async recordQualification(userId: string, newQualification: NewQualification): Promise<Qualification> {
    // the same rule as the unique constraint on (user_id, kind, code), & the kind comes from the code
    if (this.store.qualifications.some((qualification) => qualification.userId === userId && qualification.code === newQualification.code)) {
      throw new DuplicateQualificationError(userId, newQualification.code)
    }

    const qualification: Qualification = {
      id: randomUUID(),
      userId,
      kind: qualificationKindOf(newQualification.code),
      code: newQualification.code,
      awardedOn: newQualification.awardedOn,
      awardedBy: newQualification.awardedBy ?? null,
      jumpId: this.ownActiveJumpId(userId, newQualification.jumpId),
      createdAt: new Date(),
    }
    this.store.qualifications.push(qualification)
    return { ...qualification }
  }

  async removeQualification(userId: string, qualificationId: string): Promise<boolean> {
    const index = this.store.qualifications.findIndex((qualification) => qualification.userId === userId && qualification.id === qualificationId)
    if (index === -1) return false
    this.store.qualifications.splice(index, 1)
    return true
  }

  async listSignOffs(userId: string): Promise<SignOff[]> {
    return this.store.signOffs.filter((signOff) => signOff.userId === userId).sort(compareSignOffs).map((signOff) => ({ ...signOff }))
  }

  async recordSignOff(userId: string, newSignOff: NewSignOff): Promise<SignOff> {
    const alreadySigned = this.store.signOffs.some(
      (signOff) => signOff.userId === userId && signOff.qualificationCode === newSignOff.qualificationCode && signOff.itemKey === newSignOff.itemKey,
    )
    if (alreadySigned) throw new DuplicateSignOffError(userId, newSignOff.itemKey)

    const signOff: SignOff = {
      id: randomUUID(),
      userId,
      qualificationCode: newSignOff.qualificationCode,
      itemKey: newSignOff.itemKey,
      signedOn: newSignOff.signedOn,
      signedBy: newSignOff.signedBy ?? null,
      jumpId: this.ownActiveJumpId(userId, newSignOff.jumpId),
      createdAt: new Date(),
    }
    this.store.signOffs.push(signOff)
    return { ...signOff }
  }

  async removeSignOff(userId: string, signOffId: string): Promise<boolean> {
    const index = this.store.signOffs.findIndex((signOff) => signOff.userId === userId && signOff.id === signOffId)
    if (index === -1) return false
    this.store.signOffs.splice(index, 1)
    return true
  }
}
