import { and, eq, isNull, sql } from 'drizzle-orm'
import { type Database, isUniqueViolation, isUuid } from '~/adapters/db/postgres'
import { jumps, qualifications, signOffs } from '~/adapters/db/schema'
import { isGradeCode, isLicenceCode } from '~/domain/progression'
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

// named for the same reason as the drop zone repository's columns (ADR 0004)
const qualificationColumns = {
  id: qualifications.id,
  userId: qualifications.userId,
  kind: qualifications.kind,
  code: qualifications.code,
  awardedOn: qualifications.awardedOn,
  awardedBy: qualifications.awardedBy,
  jumpId: qualifications.jumpId,
  createdAt: qualifications.createdAt,
}

const signOffColumns = {
  id: signOffs.id,
  userId: signOffs.userId,
  qualificationCode: signOffs.qualificationCode,
  itemKey: signOffs.itemKey,
  signedOn: signOffs.signedOn,
  signedBy: signOffs.signedBy,
  jumpId: signOffs.jumpId,
  createdAt: signOffs.createdAt,
}

// codes are plain text in Postgres (ADR 0003), so they're checked on the way out as well as on the way in.
// A code the domain doesn't know means a grade was renamed without migrating its rows. That's a bug to
// fix, so I'd rather it fail loudly here than quietly vanish from someone's Progress page.
function toQualification(row: Pick<typeof qualifications.$inferSelect, keyof typeof qualificationColumns>): Qualification {
  const { code } = row
  if (!isLicenceCode(code) && !isGradeCode(code)) throw new Error(`Qualification ${row.id} has a code the domain doesn't know: ${code}`)
  return { id: row.id, userId: row.userId, kind: row.kind, code, awardedOn: row.awardedOn, awardedBy: row.awardedBy, jumpId: row.jumpId, createdAt: row.createdAt }
}

function toSignOff(row: Pick<typeof signOffs.$inferSelect, keyof typeof signOffColumns>): SignOff {
  const { qualificationCode } = row
  if (!isGradeCode(qualificationCode)) throw new Error(`Sign-off ${row.id} counts towards a grade the domain doesn't know: ${qualificationCode}`)
  return { id: row.id, userId: row.userId, qualificationCode, itemKey: row.itemKey, signedOn: row.signedOn, signedBy: row.signedBy, jumpId: row.jumpId, createdAt: row.createdAt }
}

export class DrizzleProgressionRepository implements ProgressionRepository {
  constructor(private readonly db: Database) {}

  // the jump is looked up inside the insert itself, so the link only lands when it's this user's own
  // active jump. It's 1 statement, & the same rule the jump repository applies to tags & gear.
  private ownActiveJumpId(userId: string, jumpId: string | null | undefined) {
    if (!jumpId || !isUuid(jumpId)) return null
    const ownActiveJump = this.db.select({ id: jumps.id }).from(jumps).where(and(eq(jumps.id, jumpId), eq(jumps.userId, userId), isNull(jumps.archivedAt)))
    return sql`(${ownActiveJump})`
  }

  async listQualifications(userId: string): Promise<Qualification[]> {
    const rows = await this.db.select(qualificationColumns).from(qualifications).where(eq(qualifications.userId, userId))
    return rows.map(toQualification).sort(compareQualifications)
  }

  async recordQualification(userId: string, newQualification: NewQualification): Promise<Qualification> {
    try {
      const [row] = await this.db
        .insert(qualifications)
        .values({
          userId,
          kind: qualificationKindOf(newQualification.code),
          code: newQualification.code,
          awardedOn: newQualification.awardedOn,
          awardedBy: newQualification.awardedBy ?? null,
          jumpId: this.ownActiveJumpId(userId, newQualification.jumpId),
        })
        .returning(qualificationColumns)
      if (!row) throw new Error('Qualification insert returned no row')
      return toQualification(row)
    } catch (recordQualificationError) {
      if (isUniqueViolation(recordQualificationError, 'qualifications_user_kind_code_unique')) throw new DuplicateQualificationError(userId, newQualification.code)
      throw recordQualificationError
    }
  }

  async removeQualification(userId: string, qualificationId: string): Promise<boolean> {
    if (!isUuid(qualificationId)) return false
    const removed = await this.db.delete(qualifications).where(and(eq(qualifications.userId, userId), eq(qualifications.id, qualificationId))).returning({ id: qualifications.id })
    return removed.length > 0
  }

  async listSignOffs(userId: string): Promise<SignOff[]> {
    const rows = await this.db.select(signOffColumns).from(signOffs).where(eq(signOffs.userId, userId))
    return rows.map(toSignOff).sort(compareSignOffs)
  }

  async recordSignOff(userId: string, newSignOff: NewSignOff): Promise<SignOff> {
    try {
      const [row] = await this.db
        .insert(signOffs)
        .values({
          userId,
          qualificationCode: newSignOff.qualificationCode,
          itemKey: newSignOff.itemKey,
          signedOn: newSignOff.signedOn,
          signedBy: newSignOff.signedBy ?? null,
          jumpId: this.ownActiveJumpId(userId, newSignOff.jumpId),
        })
        .returning(signOffColumns)
      if (!row) throw new Error('Sign-off insert returned no row')
      return toSignOff(row)
    } catch (recordSignOffError) {
      if (isUniqueViolation(recordSignOffError, 'sign_offs_user_item_unique')) throw new DuplicateSignOffError(userId, newSignOff.itemKey)
      throw recordSignOffError
    }
  }

  async removeSignOff(userId: string, signOffId: string): Promise<boolean> {
    if (!isUuid(signOffId)) return false
    const removed = await this.db.delete(signOffs).where(and(eq(signOffs.userId, userId), eq(signOffs.id, signOffId))).returning({ id: signOffs.id })
    return removed.length > 0
  }
}
