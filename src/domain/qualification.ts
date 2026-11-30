import { type GradeCode, highestLicence, isLicenceCode, type LicenceCode, type LicenceLevel } from './progression'

// a licence or grade you hold, & the checklist items an instructor has signed towards one. These are
// awarded on the ground rather than on a jump, although each one can point at the jump it was signed
// on. ADR 0003 has the reasoning & the table shapes behind these types.

export type QualificationKind = 'licence' | 'grade'

export type Qualification = {
  id: string
  userId: string
  kind: QualificationKind
  /** 'A' to 'D' for a licence, or a grade code like 'JM1' */
  code: LicenceCode | GradeCode
  /** 'YYYY-MM-DD' */
  awardedOn: string
  awardedBy: string | null
  /** the jump it was signed on, when there was one */
  jumpId: string | null
  createdAt: Date
}

export type NewQualification = {
  kind: QualificationKind
  code: LicenceCode | GradeCode
  awardedOn: string
  awardedBy?: string | null
  jumpId?: string | null
}

export type SignOff = {
  id: string
  userId: string
  /** the grade the item counts towards, which usually isn't held yet. That's rather the point of it */
  qualificationCode: GradeCode
  /** a stable key from `gradeSignOffs`, like 'jm1-spotting' */
  itemKey: string
  /** 'YYYY-MM-DD' */
  signedOn: string
  signedBy: string | null
  jumpId: string | null
  createdAt: Date
}

export type NewSignOff = {
  qualificationCode: GradeCode
  itemKey: string
  signedOn: string
  signedBy?: string | null
  jumpId?: string | null
}

type HeldQualification = Pick<Qualification, 'kind' | 'code'>

function licencesHeld(qualifications: readonly HeldQualification[]): LicenceLevel[] {
  return qualifications
    .filter((qualification) => qualification.kind === 'licence')
    .map((qualification) => qualification.code)
    .filter(isLicenceCode)
}

/** The highest licence on record, or null when there isn't one. Null means "not recorded", not "student". */
export function recordedLicence(qualifications: readonly HeldQualification[]): LicenceLevel | null {
  return highestLicence(licencesHeld(qualifications))
}

/**
 * The licence the rules are judged by. Nothing recorded means student, which is the strictest set of
 * rules the app knows, so a logbook that hasn't been filled in yet errs the safe way.
 * Dates are ignored on purpose here: a licence typed in with the wrong year is still one you hold.
 */
export function currentLicence(qualifications: readonly HeldQualification[]): LicenceLevel {
  return recordedLicence(qualifications) ?? 'student'
}

/**
 * The licence held on a given day, so an old jump can be judged by the rules that applied to it
 * instead of today's. Before your 1st licence you were a student, which is what an early date gets.
 */
export function licenceOn(qualifications: readonly Pick<Qualification, 'kind' | 'code' | 'awardedOn'>[], date: string): LicenceLevel {
  return highestLicence(licencesHeld(qualifications.filter((qualification) => qualification.awardedOn <= date))) ?? 'student'
}
