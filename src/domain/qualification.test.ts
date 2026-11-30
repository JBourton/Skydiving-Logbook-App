import { describe, expect, it } from 'vitest'
import { currencyStatus } from './currency'
import { compareQualifications, currentLicence, gradesHeld, licenceOn, type Qualification, qualificationKindOf, recordedLicence, signedOnFrom } from './qualification'

function award(code: Qualification['code'], awardedOn: string, kind: Qualification['kind'] = 'licence'): Qualification {
  return { id: `qualification-${code}`, userId: 'jumper-1', kind, code, awardedOn, awardedBy: null, jumpId: null, createdAt: new Date(`${awardedOn}T12:00:00Z`) }
}

// A licence in Jun 2025, B a year later, with a grade in between to prove grades are ignored
const aThenB: Qualification[] = [award('A', '2025-06-14'), award('FS1', '2025-09-20', 'grade'), award('B', '2026-08-02')]

describe('the licence on record', () => {
  it('reads the highest licence held, whatever order the rows come in', () => {
    expect(recordedLicence(aThenB)).toBe('B')
    expect(recordedLicence([...aThenB].reverse())).toBe('B')
  })

  it('ignores grades, so FS1 on its own is still no licence', () => {
    expect(recordedLicence([award('FS1', '2025-09-20', 'grade')])).toBeNull()
  })

  it('tells "nothing recorded yet" apart from a jumper who really is a student', () => {
    expect(recordedLicence([])).toBeNull()
    expect(currentLicence([])).toBe('student')
  })

  it('falls back to the strictest currency rules when no licence is recorded', () => {
    // student currency runs out after 1 month, so a 2-month gap has lapsed for an unrecorded jumper
    const status = currencyStatus('2026-10-01', currentLicence([]), '2026-12-01')
    expect(status.state).toBe('lapsed')
    // the same gap is comfortably inside an A licence jumper's 3 months
    expect(currencyStatus('2026-10-01', currentLicence(aThenB.slice(0, 1)), '2026-12-01').state).toBe('current')
  })
})

describe('the licence held on a given day', () => {
  it('gives the licence held when an old jump was made, not the one held today', () => {
    expect(licenceOn(aThenB, '2026-09-01')).toBe('B')
    expect(licenceOn(aThenB, '2026-01-01')).toBe('A')
  })

  it('counts the day of the award itself as held', () => {
    expect(licenceOn(aThenB, '2025-06-14')).toBe('A')
    expect(licenceOn(aThenB, '2025-06-13')).toBe('student')
  })

  it('calls the days before your 1st licence student, which is what they were', () => {
    expect(licenceOn(aThenB, '2024-01-01')).toBe('student')
    expect(licenceOn([], '2026-12-01')).toBe('student')
  })

  it('leaves a licence dated in the future out, although you still hold it today', () => {
    const mistyped = [award('A', '2025-06-14'), award('B', '2027-08-02')]
    expect(licenceOn(mistyped, '2026-12-01')).toBe('A')
    expect(currentLicence(mistyped)).toBe('B')
  })
})

describe('reading & ordering awards', () => {
  it('lists licences 1st, lowest 1st, then grades in the order the domain gives them', () => {
    const shuffled = [award('CT1', '2026-07-04', 'grade'), award('B', '2026-08-02'), award('JM1', '2026-09-01', 'grade'), award('A', '2025-06-14')]
    expect([...shuffled].sort(compareQualifications).map((qualification) => qualification.code)).toEqual(['A', 'B', 'JM1', 'CT1'])
  })

  it('tells a licence from a grade by its code alone, & picks the grades out for the snapshot', () => {
    expect(qualificationKindOf('C')).toBe('licence')
    expect(qualificationKindOf('TR1')).toBe('grade')
    expect(gradesHeld(aThenB)).toEqual(['FS1'])
  })
})

describe('dating an award by the jump it was signed on', () => {
  const ownJumps = [{ id: 'jump-18', jumpNumber: 18, date: '2025-06-14' }]

  it('borrows the jump\'s date when the real one is lost, & links the jump', () => {
    expect(signedOnFrom(null, 18, ownJumps)).toEqual({ date: '2025-06-14', jumpId: 'jump-18' })
  })

  it('keeps a date that was given, linking the jump as well when there is one', () => {
    expect(signedOnFrom('2025-06-20', 18, ownJumps)).toEqual({ date: '2025-06-20', jumpId: 'jump-18' })
    expect(signedOnFrom('2025-06-20', null, ownJumps)).toEqual({ date: '2025-06-20', jumpId: null })
  })

  it("asks for a date when there's neither, & says when the jump number isn't yours", () => {
    expect(signedOnFrom(null, null, ownJumps)).toBe('needs-a-date')
    expect(signedOnFrom('2025-06-20', 99, ownJumps)).toBe('jump-not-found')
  })
})
