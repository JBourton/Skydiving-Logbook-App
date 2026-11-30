import type { LicenceLevel } from './progression'

// British Skydiving Operations Manual, Section 8 para 4 (Feb 2024 issue). These are the heights by
// which the main canopy has to be fully inflated & controllable, not the heights to pull at.
export const minimumOpeningHeightFt: Record<LicenceLevel, number> = {
  student: 3000,
  A: 3000,
  B: 3000,
  C: 2500,
  D: 2500,
}

function licenceGroup(licence: LicenceLevel): string {
  return minimumOpeningHeightFt[licence] === minimumOpeningHeightFt.C ? 'C licence & above' : 'B licence & below'
}

/**
 * `deployAltitudeFt` is where deployment started. A canopy needs height to open, so a pull at or
 * below the minimum can't have been fully open by it. Above the minimum the logbook can't tell how
 * high it finished opening, so nothing is flagged there.
 */
export function deployAltitudeWarning(deployAltitudeFt: number | null | undefined, licence: LicenceLevel = 'A'): string | null {
  if (typeof deployAltitudeFt !== 'number') return null
  const minimumFt = minimumOpeningHeightFt[licence]
  if (deployAltitudeFt > minimumFt) return null

  const position = deployAltitudeFt < minimumFt ? 'below' : 'right at'
  return `Deploy altitude ${deployAltitudeFt.toLocaleString('en-GB')} ft is ${position} the ${minimumFt.toLocaleString('en-GB')} ft minimum opening height for ${licenceGroup(licence)}. The canopy has to be fully open by then, so the pull needs to be higher.`
}
