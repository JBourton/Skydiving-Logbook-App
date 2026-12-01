// British Skydiving licence & grade requirements, taken from the Operations Manual Section 2
// (Apr 2024 issue) & Form 190B (Issue 9, Aug 2025). Since the 2021 canopy rewrite the old
// CH/CP grades live under Canopy Training (CT1 to CT4), so CP1 from the original plan is now CT3.
// Anything a logbook can't prove (sign-offs, written exams) comes back as `met: null`.

// lowest 1st: this is the order every "at least a B licence" check reads
export const licenceLevels = ['student', 'A', 'B', 'C', 'D'] as const

export type LicenceLevel = (typeof licenceLevels)[number]

// the licences that can actually be recorded. `student` isn't one of them, because nobody is
// awarded it: no licence on record means student (ADR 0003)
export const licenceCodes = ['A', 'B', 'C', 'D'] as const satisfies readonly LicenceLevel[]

export type LicenceCode = (typeof licenceCodes)[number]

export const gradeCodes = ['JM1', 'CT1', 'CT2', 'CT3', 'FS1', 'FF1', 'CF1', 'TR1'] as const

export type GradeCode = (typeof gradeCodes)[number]

export type ProgressionSnapshot = {
  /** null when the licence hasn't been recorded anywhere yet */
  licence: LicenceLevel | null
  grades: readonly GradeCode[]
  totalJumps: number
  jumpsInLast2Months: number
  jumpsInLast12Months: number
}

export type Requirement = {
  label: string
  /** true or false when the logbook can tell, null when it needs an instructor's sign-off */
  met: boolean | null
  current?: number
  target?: number
}

export type ProgressionTarget = {
  code: string
  name: string
  achieved: boolean
  requirements: Requirement[]
}

export const gradeNames: Record<GradeCode, string> = {
  JM1: 'Jump Master 1',
  CT1: 'Canopy Training 1',
  CT2: 'Canopy Training 2',
  CT3: 'Canopy Training 3',
  FS1: 'Formation Skydiving 1',
  FF1: 'Freefly 1',
  CF1: 'Canopy Formation 1',
  TR1: 'Tracking 1',
}

// grade 1s that count as the "further Grade 1" for a C licence, i.e. anything beyond the B licence pair
const FURTHER_GRADE_ONES: readonly GradeCode[] = ['FS1', 'FF1', 'CF1', 'TR1']

export type SignOffItem = {
  /** what a signed item is stored under, so the wording can be reworded & the tick stays put */
  key: string
  label: string
}

/**
 * The sign-off items for the grades on the licence route, paraphrased from Section 2 para 6.
 * Keys are a contract, the same way tag canonical keys are. Reword a label whenever the manual
 * changes, but never rename a key once it's been used, or the sign-offs recorded under it are stranded.
 */
export const gradeSignOffs: Partial<Record<GradeCode, readonly SignOffItem[]>> = {
  JM1: [
    { key: 'jm1-spotting', label: 'Spot correctly from at least 10,000 ft' },
    { key: 'jm1-duties-brief', label: 'Jumpmaster duties brief, including an intro to the Operations Manual' },
    { key: 'jm1-flight-line-checks', label: 'Flight-line checks brief for A licence jumpers and above' },
    { key: 'jm1-packing-brief', label: 'Ram-air packing, inspection and basic fault-finding brief' },
  ],
  CT1: [
    { key: 'ct1-landing-pattern', label: 'Correct landing pattern and safe landing on 5 jumps' },
    { key: 'ct1-accuracy-50m', label: '5 pre-declared landings inside a 50 m circle' },
    { key: 'ct1-stall-and-flat-turns', label: 'Stall point, deep brakes and flat turns on 3 jumps' },
    { key: 'ct1-rear-riser-avoidance', label: 'Rear-riser avoidance turns on 3 jumps' },
    { key: 'ct1-written-exam', label: 'CT1 written exam' },
  ],
  CT2: [
    { key: 'ct2-toggle-stall', label: 'Toggle stall point, deep brakes and flat turns on 3 jumps' },
    { key: 'ct2-rear-riser-flight', label: 'Rear-riser stall point and riser flight on 3 jumps' },
    { key: 'ct2-pattern-without-conflict', label: 'Pattern flown without conflicting with others' },
    { key: 'ct2-accuracy-25m', label: '5 pre-declared landings inside a 25 m circle' },
    { key: 'ct2-rear-riser-avoidance', label: 'Rear-riser avoidance turns on 3 jumps' },
    { key: 'ct2-distractions-brief', label: 'Brief on distractions under canopy' },
    { key: 'ct2-written-exam', label: 'CT2 written exam' },
  ],
}

/** Whether a key off a form belongs to that grade's checklist, for checking input at the app boundary. */
export function isSignOffItemKey(grade: GradeCode, key: string): boolean {
  return (gradeSignOffs[grade] ?? []).some((item) => item.key === key)
}

/** Whether a code off a form or an OCR draft is one the domain knows. */
export function isLicenceCode(code: string): code is LicenceCode {
  return (licenceCodes as readonly string[]).includes(code)
}

export function isGradeCode(code: string): code is GradeCode {
  return (gradeCodes as readonly string[]).includes(code)
}

/** The highest of the licences given, or null when there are none. */
export function highestLicence(licences: readonly LicenceLevel[]): LicenceLevel | null {
  return licences.reduce<LicenceLevel | null>((highest, licence) => (highest === null || licenceLevels.indexOf(licence) > licenceLevels.indexOf(highest) ? licence : highest), null)
}

export function licenceAtLeast(licence: LicenceLevel | null, minimum: LicenceLevel): boolean | null {
  if (licence === null) return null
  return licenceLevels.indexOf(licence) >= licenceLevels.indexOf(minimum)
}

export function nextLicence(licence: LicenceLevel | null): LicenceLevel | null {
  if (licence === null) return null
  return licenceLevels[licenceLevels.indexOf(licence) + 1] ?? null
}

function jumpCountRequirement(totalJumps: number, target: number, label = `${target} jumps`): Requirement {
  return { label, met: totalJumps >= target, current: Math.min(totalJumps, target), target }
}

function holdsGrade(snapshot: ProgressionSnapshot, grade: GradeCode): Requirement {
  return { label: grade, met: snapshot.grades.includes(grade) }
}

function holdsLicence(snapshot: ProgressionSnapshot, licence: LicenceLevel): Requirement {
  return { label: `${licence} licence`, met: licenceAtLeast(snapshot.licence, licence) }
}

function signedOffOnceHeld(snapshot: ProgressionSnapshot, licence: LicenceLevel, label: string): Requirement {
  // written exams aren't in the logbook, but holding the licence proves they were passed
  return { label, met: licenceAtLeast(snapshot.licence, licence) ? true : null }
}

/** The A to D licence route with each requirement checked against the logbook. */
export function licenceRoute(snapshot: ProgressionSnapshot): ProgressionTarget[] {
  const hasFurtherGradeOne = FURTHER_GRADE_ONES.some((grade) => snapshot.grades.includes(grade))
  const route: Array<{ level: LicenceLevel; requirements: Requirement[] }> = [
    {
      level: 'A',
      requirements: [
        signedOffOnceHeld(snapshot, 'A', 'Category 8, or AFF plus 10 consolidation jumps'),
        signedOffOnceHeld(snapshot, 'A', 'CT written exam'),
      ],
    },
    {
      level: 'B',
      requirements: [holdsLicence(snapshot, 'A'), jumpCountRequirement(snapshot.totalJumps, 50), holdsGrade(snapshot, 'CT1'), holdsGrade(snapshot, 'JM1')],
    },
    {
      level: 'C',
      requirements: [
        holdsLicence(snapshot, 'B'),
        jumpCountRequirement(snapshot.totalJumps, 200),
        holdsGrade(snapshot, 'CT2'),
        { label: 'A further Grade 1, such as FS1 or FF1', met: hasFurtherGradeOne },
        signedOffOnceHeld(snapshot, 'C', 'C licence written exam'),
      ],
    },
    {
      level: 'D',
      requirements: [holdsLicence(snapshot, 'C'), jumpCountRequirement(snapshot.totalJumps, 1000)],
    },
  ]

  return route.map(({ level, requirements }) => ({
    code: level,
    name: `${level} licence`,
    achieved: licenceAtLeast(snapshot.licence, level) === true,
    requirements,
  }))
}

/** What each grade needs before it can be awarded; sign-offs themselves sit in `gradeSignOffs`. */
export function gradeTargets(snapshot: ProgressionSnapshot): ProgressionTarget[] {
  const prerequisites: Record<GradeCode, Requirement[]> = {
    JM1: [holdsLicence(snapshot, 'A')],
    CT1: [holdsLicence(snapshot, 'A')],
    CT2: [holdsLicence(snapshot, 'B')],
    CT3: [
      holdsLicence(snapshot, 'C'),
      holdsGrade(snapshot, 'CT2'),
      jumpCountRequirement(snapshot.totalJumps, 300),
      jumpCountRequirement(snapshot.jumpsInLast12Months, 100, '100 jumps in the last 12 months'),
    ],
    FS1: [holdsLicence(snapshot, 'A')],
    FF1: [holdsGrade(snapshot, 'FS1')],
    CF1: [
      holdsLicence(snapshot, 'B'),
      jumpCountRequirement(snapshot.totalJumps, 100),
      jumpCountRequirement(snapshot.jumpsInLast2Months, 5, '5 jumps in the last 2 months'),
    ],
    TR1: [holdsLicence(snapshot, 'B'), holdsGrade(snapshot, 'FS1')],
  }

  return (Object.keys(prerequisites) as GradeCode[]).map((grade) => ({
    code: grade,
    name: gradeNames[grade],
    achieved: snapshot.grades.includes(grade),
    requirements: prerequisites[grade],
  }))
}

/** Unmet or unknown requirements, in route order, for "what's left" summaries. */
export function outstandingRequirements(target: ProgressionTarget): Requirement[] {
  return target.requirements.filter((requirement) => requirement.met !== true)
}

/**
 * What the logbook can already see is missing for a licence or grade about to be recorded.
 * These only ever warn & never block (ADR 0003). The instructor who signed the card is the
 * authority, & a half-digitised logbook is often behind them, so the app says what looks odd &
 * records it anyway. Requirements it can't judge for itself stay quiet instead of crying wolf.
 */
export function prerequisiteWarnings(code: LicenceCode | GradeCode, snapshot: ProgressionSnapshot): Requirement[] {
  const target = [...licenceRoute(snapshot), ...gradeTargets(snapshot)].find((candidate) => candidate.code === code)
  return (target?.requirements ?? []).filter((requirement) => requirement.met === false)
}
