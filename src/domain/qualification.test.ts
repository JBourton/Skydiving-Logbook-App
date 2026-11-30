import { describe, expect, it } from 'vitest'
import { currencyStatus } from './currency'
import { currentLicence, licenceOn, type Qualification, recordedLicence } from './qualification'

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
