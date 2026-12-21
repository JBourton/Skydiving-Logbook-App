import { addMonths } from '~/domain/calendar-date'
import { minimumOpeningHeightFt } from '~/domain/deploy-altitude'
import type { DropZone } from '~/domain/drop-zone'
import { type EquipmentItem, equipmentName } from '~/domain/equipment'
import type { Jump } from '~/domain/jump'
import type { LicenceLevel, ProgressionSnapshot } from '~/domain/progression'
import { currentLicence, gradesHeld, type LicenceAward, licenceOn, type Qualification, recordedLicence, type SignOff } from '~/domain/qualification'
import type { Tag } from '~/domain/tag'
import { getCurrentUserId } from '~/lib/current-user'
import type { PreviewOnlyData } from '~/lib/demo-data'
import type { DropZoneOption } from '~/lib/form-state'
import { equipmentKindLabels, todayIsoDate } from '~/lib/format'
import { getPreviewOnlyData, getServices, isDemoMode } from '~/lib/services'

// every page starts by loading the same slice of the logbook, so I do it once here rather than
// repeating the userId + repository + lookup dance in 15 route files

export type JumpListRow = {
  jump: Jump
  dropZoneName: string | null
  tagNames: string[]
  /** the height the canopy had to be open by on this jump, from the licence held on its date */
  minimumOpeningFt: number
}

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
  /** all the user's gear, retired items included */
  equipment: EquipmentItem[]
  /** the gear used on each jump, keyed by jump id */
  equipmentByJump: ReadonlyMap<string, EquipmentItem[]>
  /** the licences & grades held, licences 1st */
  qualifications: Qualification[]
  /** checklist items signed towards grades, in checklist order */
  signOffs: SignOff[]
  previewOnly: PreviewOnlyData
  dropZoneName: (dropZoneId: string | null) => string | null
  tagNamesFor: (jumpId: string) => string[]
  rowsNewestFirst: (jumps: readonly Jump[]) => JumpListRow[]
}

export async function loadLogbook(): Promise<LogbookView> {
  const userId = await getCurrentUserId()
  const { jumpRepository, dropZoneRepository, tagRepository, equipmentRepository, progressionRepository } = getServices()
  const [jumps, dropZones, tags, tagsByJump, equipment, equipmentByJump, qualifications, signOffs] = await Promise.all([
    jumpRepository.listByUser(userId),
    dropZoneRepository.listVisibleTo(userId),
    tagRepository.listByUser(userId),
    tagRepository.tagsByJump(userId),
    equipmentRepository.listByUser(userId),
    equipmentRepository.equipmentByJump(userId),
    progressionRepository.listQualifications(userId),
    progressionRepository.listSignOffs(userId),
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
    equipment,
    equipmentByJump,
    qualifications,
    signOffs,
    previewOnly,
    dropZoneName,
    tagNamesFor,
    rowsNewestFirst: (selectedJumps) =>
      [...selectedJumps]
        .sort((a, b) => b.jumpNumber - a.jumpNumber)
        .map((jump) => ({ jump, dropZoneName: dropZoneName(jump.dropZoneId), tagNames: tagNamesFor(jump.id), minimumOpeningFt: minimumOpeningHeightFt[licenceOn(qualifications, jump.date)] })),
  }
}

/** A drop zone as the jump form's picker needs it, so a request still waiting to be checked can be marked. */
export function dropZoneOption(dropZone: DropZone): DropZoneOption {
  return { id: dropZone.id, name: dropZone.name, country: dropZone.country, isVerified: dropZone.verifiedAt !== null }
}

/** Lifetime descents. The highest jump number wins, so a half-digitised logbook still counts right. */
export type ArchivedJumpRow = { jump: Jump; dropZoneName: string | null }

// the Archived jumps screen only needs these 2, so it skips the rest of loadLogbook
export async function loadArchivedJumps(): Promise<ArchivedJumpRow[]> {
  const userId = await getCurrentUserId()
  const { jumpRepository, dropZoneRepository } = getServices()
  const [archivedJumps, dropZones] = await Promise.all([jumpRepository.listArchivedByUser(userId), dropZoneRepository.listVisibleTo(userId)])
  const dropZoneNames = new Map(dropZones.map((dropZone) => [dropZone.id, dropZone.name]))
  return archivedJumps.map((jump) => ({ jump, dropZoneName: jump.dropZoneId === null ? null : (dropZoneNames.get(jump.dropZoneId) ?? null) }))
}

// just the count, for the logbook's link to the Archived jumps screen
export async function archivedJumpCount(): Promise<number> {
  const userId = await getCurrentUserId()
  return (await getServices().jumpRepository.listArchivedByUser(userId)).length
}

export function totalJumpCount(jumps: readonly Jump[]): number {
  return jumps.reduce((highest, jump) => Math.max(highest, jump.jumpNumber), jumps.length)
}

export function progressionSnapshotFor(view: LogbookView): ProgressionSnapshot {
  const twoMonthsAgo = addMonths(view.today, -2)
  const twelveMonthsAgo = addMonths(view.today, -12)
  return {
    licence: recordedLicence(view.qualifications),
    grades: gradesHeld(view.qualifications),
    totalJumps: totalJumpCount(view.jumps),
    jumpsInLast2Months: view.jumps.filter((jump) => jump.date > twoMonthsAgo).length,
    jumpsInLast12Months: view.jumps.filter((jump) => jump.date > twelveMonthsAgo).length,
  }
}

/**
 * The licence currency is judged by, which is the one held today. Nothing recorded means student, the
 * strictest rules (ADR 0003). Opening heights are judged jump by jump instead, by licenceOnDate().
 */
export function licenceForRules(view: LogbookView): LicenceLevel {
  return currentLicence(view.qualifications)
}

/** "jump 18" for an award's linked jump, "a jump since archived" when it's gone, or null when none was linked. */
export function signedOnJumpText(view: LogbookView, jumpId: string | null): string | null {
  if (jumpId === null) return null
  const jump = view.jumps.find((candidate) => candidate.id === jumpId)
  // archiving a jump keeps the link, so I say so instead of quietly hiding it
  return jump ? `jump ${jump.jumpNumber}` : 'a jump since archived'
}

/** The licence held on a given day, so each jump is judged by the rules that applied to it (ADR 0003). */
export function licenceOnDate(view: LogbookView, date: string): LicenceLevel {
  return licenceOn(view.qualifications, date)
}

/** The height the canopy had to be open by on a given day. */
export function minimumOpeningFtOn(view: LogbookView, date: string): number {
  return minimumOpeningHeightFt[licenceOnDate(view, date)]
}

/** Just the dated licence rows, plain enough to hand to a client component that judges jumps as you type. */
export function licenceHistoryFor(view: LogbookView): LicenceAward[] {
  return view.qualifications.filter((qualification) => qualification.kind === 'licence').map(({ kind, code, awardedOn }) => ({ kind, code, awardedOn }))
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


export type EquipmentUsage = { jumpCount: number; lastUsedOn: string | null }

/** How many active jumps each piece of gear has been on, & when it was last used. */
export function equipmentUsage(view: LogbookView): Map<string, EquipmentUsage> {
  const usage = new Map<string, EquipmentUsage>()
  for (const jump of view.jumps) {
    for (const item of view.equipmentByJump.get(jump.id) ?? []) {
      const current = usage.get(item.id) ?? { jumpCount: 0, lastUsedOn: null }
      const lastUsedOn = current.lastUsedOn === null || jump.date > current.lastUsedOn ? jump.date : current.lastUsedOn
      usage.set(item.id, { jumpCount: current.jumpCount + 1, lastUsedOn })
    }
  }
  return usage
}

/** A piece of gear as the jump form shows it: its name, with the kind as a quiet hint, or just the kind. */
export function equipmentOption(item: EquipmentItem): { id: string; kind: EquipmentItem['kind']; name: string; hint?: string } {
  const name = equipmentName(item)
  return name ? { id: item.id, kind: item.kind, name, hint: equipmentKindLabels[item.kind].toLowerCase() } : { id: item.id, kind: item.kind, name: equipmentKindLabels[item.kind] }
}
