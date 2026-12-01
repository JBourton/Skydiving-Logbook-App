import type { Jump } from './jump'
import { type GradeCode, gradeCodes, gradeSignOffs, highestLicence, isGradeCode, isLicenceCode, type LicenceCode, type LicenceLevel, licenceLevels } from './progression'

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

// no kind here: licence & grade codes never overlap, so the repository works the kind out from the
// code, & a grade can't be recorded as a licence by mistake
export type NewQualification = {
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

/** Just enough of a licence row to say which licence was held on a day, & plain enough to hand to a client component. */
export type LicenceAward = Pick<Qualification, 'kind' | 'code' | 'awardedOn'>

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
export function licenceOn(qualifications: readonly LicenceAward[], date: string): LicenceLevel {
  return highestLicence(licencesHeld(qualifications.filter((qualification) => qualification.awardedOn <= date))) ?? 'student'
}

/** Licences & grades share 1 table, & their codes never overlap, so the code alone says which it is. */
export function qualificationKindOf(code: LicenceCode | GradeCode): QualificationKind {
  return isLicenceCode(code) ? 'licence' : 'grade'
}

/** The grades held, for the progression snapshot. */
export function gradesHeld(qualifications: readonly HeldQualification[]): GradeCode[] {
  return qualifications
    .filter((qualification) => qualification.kind === 'grade')
    .map((qualification) => qualification.code)
    .filter(isGradeCode)
}

// licences 1st, lowest to highest, then grades in the order the domain lists them
function qualificationRank(qualification: HeldQualification): number {
  if (qualification.kind === 'licence') return (licenceLevels as readonly string[]).indexOf(qualification.code)
  return licenceLevels.length + (gradeCodes as readonly string[]).indexOf(qualification.code)
}

/** Licences 1st, A to D, then grades in the domain's order (JM1, CT1, CT2...). */
export function compareQualifications(a: HeldQualification, b: HeldQualification): number {
  return qualificationRank(a) - qualificationRank(b)
}

type ListedSignOff = Pick<SignOff, 'qualificationCode' | 'itemKey'>

function checklistPosition(signOff: ListedSignOff): number {
  const position = (gradeSignOffs[signOff.qualificationCode] ?? []).findIndex((item) => item.key === signOff.itemKey)
  // an item the checklist no longer lists goes after the ones it does
  return position === -1 ? Number.MAX_SAFE_INTEGER : position
}

/** Grades in the domain's order, & each grade's items in checklist order. */
export function compareSignOffs(a: ListedSignOff, b: ListedSignOff): number {
  const gradeOrder = gradeCodes.indexOf(a.qualificationCode) - gradeCodes.indexOf(b.qualificationCode)
  return gradeOrder !== 0 ? gradeOrder : checklistPosition(a) - checklistPosition(b)
}

export class DuplicateQualificationError extends Error {
  readonly userId: string
  readonly qualificationCode: string

  constructor(userId: string, qualificationCode: string) {
    super(`User ${userId} already holds ${qualificationCode}`)
    this.name = 'DuplicateQualificationError'
    this.userId = userId
    this.qualificationCode = qualificationCode
  }
}

export class DuplicateSignOffError extends Error {
  readonly userId: string
  readonly itemKey: string

  constructor(userId: string, itemKey: string) {
    super(`User ${userId} already has ${itemKey} signed off`)
    this.name = 'DuplicateSignOffError'
    this.userId = userId
    this.itemKey = itemKey
  }
}

export type SignedOn = { date: string; jumpId: string | null }

/**
 * ADR 0003's rule for a lost date: an award borrows the date of the jump it was signed on, so a jump
 * number on its own is enough. A date that's given always wins, & a given jump stays linked either way.
 */
export function signedOnFrom(givenDate: string | null, jumpNumber: number | null, ownJumps: readonly Pick<Jump, 'id' | 'jumpNumber' | 'date'>[]): SignedOn | 'needs-a-date' | 'jump-not-found' {
  const jump = jumpNumber === null ? null : ownJumps.find((candidate) => candidate.jumpNumber === jumpNumber)
  if (jump === undefined) return 'jump-not-found'
  const date = givenDate ?? jump?.date ?? null
  if (date === null) return 'needs-a-date'
  return { date, jumpId: jump?.id ?? null }
}
