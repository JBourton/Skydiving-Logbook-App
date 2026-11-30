import { addMonths } from '~/domain/calendar-date'
import { minimumOpeningHeightFt } from '~/domain/deploy-altitude'
import type { DropZone } from '~/domain/drop-zone'
import type { Jump } from '~/domain/jump'
import type { LicenceLevel, ProgressionSnapshot } from '~/domain/progression'
import type { Tag } from '~/domain/tag'
import { getCurrentUserId } from '~/lib/current-user'
import type { GearKind, PreviewOnlyData } from '~/lib/demo-data'
import { todayIsoDate } from '~/lib/format'
import { getPreviewOnlyData, getServices, isDemoMode } from '~/lib/services'

// every page starts by loading the same slice of the logbook, so I do it once here rather than
// repeating the userId + repository + lookup dance in 15 route files

export type JumpListRow = { jump: Jump; dropZoneName: string | null; tagNames: string[] }

export type LogbookView = {
  userId: string
  today: string
  isDemo: boolean
  /** oldest 1st, as the repository returns them */
  jumps: Jump[]
  dropZones: DropZone[]
  /** every tag the user has, in display order */
  tags: Tag[]
  /** the tags on each jump, keyed by jump id */
  tagsByJump: ReadonlyMap<string, Tag[]>
  previewOnly: PreviewOnlyData
  dropZoneName: (dropZoneId: string | null) => string | null
  tagNamesFor: (jumpId: string) => string[]
  rowsNewestFirst: (jumps: readonly Jump[]) => JumpListRow[]
}

export async function loadLogbook(): Promise<LogbookView> {
  const userId = await getCurrentUserId()
  const { jumpRepository, dropZoneRepository, tagRepository } = getServices()
  const [jumps, dropZones, tags, tagsByJump] = await Promise.all([
    jumpRepository.listByUser(userId),
    dropZoneRepository.list(),
    tagRepository.listByUser(userId),
    tagRepository.tagsByJump(userId),
  ])
  const previewOnly = getPreviewOnlyData()
  const dropZoneNames = new Map(dropZones.map((dropZone) => [dropZone.id, dropZone.name]))

  const dropZoneName = (dropZoneId: string | null) => (dropZoneId === null ? null : (dropZoneNames.get(dropZoneId) ?? null))
  const tagNamesFor = (jumpId: string) => (tagsByJump.get(jumpId) ?? []).map((tag) => tag.name)

  return {
    userId,
    today: todayIsoDate(),
    isDemo: isDemoMode(),
    jumps,
    dropZones,
    tags,
    tagsByJump,
    previewOnly,
    dropZoneName,
    tagNamesFor,
    rowsNewestFirst: (selectedJumps) =>
      [...selectedJumps]
        .sort((a, b) => b.jumpNumber - a.jumpNumber)
        .map((jump) => ({ jump, dropZoneName: dropZoneName(jump.dropZoneId), tagNames: tagNamesFor(jump.id) })),
  }
}

/** Lifetime descents. The highest jump number wins, so a half-digitised logbook still counts right. */
export function totalJumpCount(jumps: readonly Jump[]): number {
  return jumps.reduce((highest, jump) => Math.max(highest, jump.jumpNumber), jumps.length)
}

export function progressionSnapshotFor(view: LogbookView): ProgressionSnapshot {
  const twoMonthsAgo = addMonths(view.today, -2)
  const twelveMonthsAgo = addMonths(view.today, -12)
  return {
    licence: view.previewOnly.profile.licence,
    grades: view.previewOnly.profile.grades,
    totalJumps: totalJumpCount(view.jumps),
    jumpsInLast2Months: view.jumps.filter((jump) => jump.date > twoMonthsAgo).length,
    jumpsInLast12Months: view.jumps.filter((jump) => jump.date > twelveMonthsAgo).length,
  }
}

/** The licence safety rules are judged against. Until the licence is stored, A is assumed. */
export function licenceForRules(view: LogbookView): LicenceLevel {
  return view.previewOnly.profile.licence ?? 'A'
}

export function minimumOpeningFtFor(view: LogbookView): number {
  return minimumOpeningHeightFt[licenceForRules(view)]
}

/** The date each tag was last used on an active jump, for spotting tags you've moved past. */
export function tagLastUsedOn(view: LogbookView): Map<string, string> {
  const lastUsed = new Map<string, string>()
  for (const jump of view.jumps) {
    for (const tag of view.tagsByJump.get(jump.id) ?? []) {
      const previous = lastUsed.get(tag.id)
      if (previous === undefined || jump.date > previous) lastUsed.set(tag.id, jump.date)
    }
  }
  return lastUsed
}

/** Most recent jump date per discipline tag, for the per-discipline currency countdowns. */
export function lastJumpDateByDiscipline(view: LogbookView): Map<string, string> {
  const lastDates = new Map<string, string>()
  for (const jump of view.jumps) {
    for (const tag of view.tagsByJump.get(jump.id) ?? []) {
      if (tag.category !== 'discipline') continue
      const previous = lastDates.get(tag.name)
      if (previous === undefined || jump.date > previous) lastDates.set(tag.name, jump.date)
    }
  }
  return lastDates
}

export const gearKindNames: Record<GearKind, string> = {
  container: 'Container',
  main_canopy: 'Main canopy',
  reserve_canopy: 'Reserve',
  aad: 'AAD',
  altimeter: 'Altimeter',
  helmet: 'Helmet',
  audible: 'Audible',
  jumpsuit: 'Jumpsuit',
  goggles: 'Goggles',
  other: 'Other',
}
