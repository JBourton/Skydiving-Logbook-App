import { describe, expect, it } from 'vitest'
import { deployAltitudeWarning, minimumOpeningHeightFt } from './deploy-altitude'

describe('deploy altitude warning', () => {
  it('follows the Operations Manual opening heights for each licence', () => {
    expect(minimumOpeningHeightFt).toEqual({ student: 3000, A: 3000, B: 3000, C: 2500, D: 2500 })
  })

  it('warns when the pull is right at the minimum, since the minimum is for a fully open canopy', () => {
    expect(deployAltitudeWarning(3000, 'A')).toContain('right at the 3,000 ft minimum')
  })

  it('stays quiet once the pull is above the minimum', () => {
    expect(deployAltitudeWarning(3001, 'A')).toBeNull()
  })

  it('warns below the minimum & names both heights', () => {
    const warning = deployAltitudeWarning(2999, 'B')
    expect(warning).toContain('2,999 ft is below')
    expect(warning).toContain('3,000 ft minimum')
  })

  it('uses the lower 2,500 ft minimum for C licence jumpers & above', () => {
    expect(deployAltitudeWarning(2800, 'C')).toBeNull()
    expect(deployAltitudeWarning(2800, 'B')).toContain('B licence & below')
    expect(deployAltitudeWarning(2400, 'D')).toContain('C licence & above')
  })

  it('treats zero as a real altitude below the minimum', () => {
    expect(deployAltitudeWarning(0)).toContain('0 ft is below')
  })

  it('returns null when there is no altitude to check', () => {
    expect(deployAltitudeWarning(null)).toBeNull()
    expect(deployAltitudeWarning(undefined)).toBeNull()
  })
})
