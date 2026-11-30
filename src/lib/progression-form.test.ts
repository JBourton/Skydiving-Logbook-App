import { describe, expect, it } from 'vitest'
import { parseAwardForm, parseSignOffForm } from './progression-form'

describe('the licence & grade form', () => {
  it('accepts a licence or grade the domain knows, turning empty boxes into nothing', () => {
    expect(parseAwardForm({ code: 'B', awardedOn: '2026-08-02', jumpNumber: '', awardedBy: '  ' })).toEqual({ code: 'B', awardedOn: '2026-08-02', jumpNumber: null, awardedBy: null })
    expect(parseAwardForm({ code: 'JM1', jumpNumber: ' 64 ' })).toMatchObject({ code: 'JM1', awardedOn: null, jumpNumber: 64 })
  })

  it("turns away codes it doesn't know, including student, which is never recorded", () => {
    expect(parseAwardForm({ code: 'WS1', awardedOn: '2026-08-02' })).toBeNull()
    expect(parseAwardForm({ code: 'student', awardedOn: '2026-08-02' })).toBeNull()
  })

  it("turns away dates that don't exist or haven't happened, & jump numbers that can't be", () => {
    expect(parseAwardForm({ code: 'A', awardedOn: '2026-02-31' })).toBeNull()
    expect(parseAwardForm({ code: 'A', awardedOn: '2999-01-01' })).toBeNull()
    expect(parseAwardForm({ code: 'A', jumpNumber: '12.5' })).toBeNull()
    expect(parseAwardForm({ code: 'A', jumpNumber: '0' })).toBeNull()
  })
})

describe('the sign-off form', () => {
  it("accepts an item from that grade's checklist & turns down one borrowed from another", () => {
    expect(parseSignOffForm({ qualificationCode: 'JM1', itemKey: 'jm1-spotting', signedOn: '2026-08-22' })).toMatchObject({ qualificationCode: 'JM1', itemKey: 'jm1-spotting' })
    expect(parseSignOffForm({ qualificationCode: 'CT1', itemKey: 'jm1-spotting', signedOn: '2026-08-22' })).toBeNull()
  })
})
