import { DuplicateJumpNumberError, type NewJumpWithoutLinks } from '~/domain/jump'
import type { ReviewSaveState } from '~/lib/form-state'
import { parseJumpForm } from '~/lib/jump-form'
import type { DropZoneRepository } from '~/ports/drop-zone-repository'
import type { JumpRepository } from '~/ports/jump-repository'
import type { LogbookPageRepository } from '~/ports/logbook-page-repository'

// the review screen's save, & the checks it makes before anything is written. Everything here came back from
// the browser, so the page has to be this user's, each jump has to pass the same schema as manual entry, & each
// drop zone has to be 1 they can see. Every ticked jump is checked before any is saved, then they're all saved
// in 1 go, so a page never ends up half in the logbook.

export type ReviewedJumpsServices = {
  jumpRepository: JumpRepository
  dropZoneRepository: DropZoneRepository
  logbookPageRepository: LogbookPageRepository
}

export type ReviewedJumps = { kind: 'ready'; jumps: NewJumpWithoutLinks[] } | { kind: 'refused'; state: ReviewSaveState }

export type ReviewSave = { kind: 'saved'; lastJumpNumber: number } | { kind: 'refused'; state: ReviewSaveState }

export async function checkReviewedJumps(services: ReviewedJumpsServices, userId: string, pageId: string, submittedDrafts: unknown): Promise<ReviewedJumps> {
  const page = await services.logbookPageRepository.findById(userId, pageId)
  if (!page) return { kind: 'refused', state: { formError: "That page isn't in your logbook any more, so start again with its photo.", errorsByDraft: {} } }
  if (!Array.isArray(submittedDrafts) || submittedDrafts.length === 0) return { kind: 'refused', state: { formError: 'Tick at least 1 jump to save.', errorsByDraft: {} } }

  const errorsByDraft: ReviewSaveState['errorsByDraft'] = {}
  const jumpsToSave: Array<{ position: number; newJump: NewJumpWithoutLinks }> = []
  submittedDrafts.forEach((draft: { position: number; values: Record<string, unknown> }) => {
    const parsed = parseJumpForm(draft.values)
    if ('state' in parsed) errorsByDraft[draft.position] = parsed.state.fieldErrors
    else jumpsToSave.push({ position: draft.position, newJump: parsed.newJump })
  })

  const [existingJumps, archivedJumps, visibleDropZones] = await Promise.all([
    services.jumpRepository.listByUser(userId),
    services.jumpRepository.listArchivedByUser(userId),
    services.dropZoneRepository.listVisibleTo(userId),
  ])
  const existingNumbers = new Set(existingJumps.map((jump) => jump.jumpNumber))
  // an archived jump keeps its number but isn't in the logbook to be seen, so it gets a message of its own
  const archivedNumbers = new Set(archivedJumps.map((jump) => jump.jumpNumber))
  // the same rule manual entry follows: a jump only points at a drop zone this user can see (ADR 0004)
  const visibleDropZoneIds = new Set(visibleDropZones.map((dropZone) => dropZone.id))
  for (const { position, newJump } of jumpsToSave) {
    if (existingNumbers.has(newJump.jumpNumber)) errorsByDraft[position] = { jumpNumber: `Jump ${newJump.jumpNumber} is already in your logbook` }
    else if (archivedNumbers.has(newJump.jumpNumber)) errorsByDraft[position] = { jumpNumber: `One of your archived jumps is already number ${newJump.jumpNumber}` }
    if (newJump.dropZoneId && !visibleDropZoneIds.has(newJump.dropZoneId)) errorsByDraft[position] = { ...errorsByDraft[position], dropZoneId: 'Pick a drop zone from the list' }
    existingNumbers.add(newJump.jumpNumber)
  }
  if (Object.keys(errorsByDraft).length > 0) return { kind: 'refused', state: { formError: 'Some jumps need another look before saving.', errorsByDraft } }

  // which page each jump came from is set here, from the page checked above, & never from the form (ADR 0005)
  return { kind: 'ready', jumps: jumpsToSave.map(({ newJump }) => ({ ...newJump, ocrSourceId: page.id })) }
}

export async function saveReviewedJumps(services: ReviewedJumpsServices, userId: string, pageId: string, submittedDrafts: unknown): Promise<ReviewSave> {
  const checked = await checkReviewedJumps(services, userId, pageId, submittedDrafts)
  if (checked.kind === 'refused') return checked

  try {
    await services.jumpRepository.createMany(userId, checked.jumps)
  } catch (saveJumpsError) {
    if (!(saveJumpsError instanceof DuplicateJumpNumberError)) throw saveJumpsError
    // the number was free a moment ago, so it's just been logged somewhere else, like another tab. Checking
    // again finds it, along with any others, & marks the jumps they're on.
    const recheck = await checkReviewedJumps(services, userId, pageId, submittedDrafts)
    const formError = `Nothing was saved, because jump ${saveJumpsError.jumpNumber} has just been logged somewhere else. Change its number or untick it, then save again.`
    return { kind: 'refused', state: { formError, errorsByDraft: recheck.kind === 'refused' ? recheck.state.errorsByDraft : {} } }
  }
  return { kind: 'saved', lastJumpNumber: Math.max(...checked.jumps.map((newJump) => newJump.jumpNumber)) }
}
