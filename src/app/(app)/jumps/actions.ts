'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { dropZoneRequestSettings } from '~/domain/drop-zone'
import { DuplicateJumpNumberError, type NewJump } from '~/domain/jump'
import { getCurrentUserId } from '~/lib/current-user'
import { parseDropZoneRequest } from '~/lib/drop-zone-request-form'
import { requestDropZone, sendUnsentDropZoneRequests } from '~/lib/drop-zone-requests'
import type { DropZoneRequestResult, JumpFormState, ReviewSaveState } from '~/lib/form-state'
import { parseJumpForm } from '~/lib/jump-form'
import { log } from '~/lib/log'
import { dropZoneOption } from '~/lib/logbook-view'
import { getServices } from '~/lib/services'

// server actions for the logbook routes (/jumps/new, /jumps/[id] & /jumps/import). Each one gets
// the userId from the session seam & never from the form, per AGENTS.md hard rule 2.

function idsFrom(formData: FormData, field: 'tagIds' | 'equipmentIds'): string[] {
  return formData.getAll(field).filter((value): value is string => typeof value === 'string')
}

// a jump can only point at a drop zone this user can see: the catalogue, or 1 they requested themselves
async function unknownDropZoneError(userId: string, dropZoneId: string | null | undefined): Promise<string | null> {
  if (!dropZoneId) return null
  const dropZones = await getServices().dropZoneRepository.listVisibleTo(userId)
  return dropZones.some((dropZone) => dropZone.id === dropZoneId) ? null : 'Pick a drop zone from the list'
}

// the jump form's "Not listed? Request it" (ADR 0004). The drop zone is saved & picked straight away, &
// its GitHub issue gets opened after the response, so a slow or unreachable GitHub never holds the form up
export async function requestDropZoneAction(input: { name: string; country: string }): Promise<DropZoneRequestResult> {
  const userId = await getCurrentUserId()
  const parsed = parseDropZoneRequest(input)
  if (!parsed.ok) return { outcome: 'invalid', fieldErrors: parsed.fieldErrors }

  const outcome = await requestDropZone(getServices(), userId, parsed.details)
  if (outcome.kind === 'limit-reached') return { outcome: 'limit-reached', maxRequestsPerDay: dropZoneRequestSettings.maxRequestsPerDay }

  if (outcome.kind === 'requested') after(() => sendRequestsInBackground(userId))
  return { outcome: outcome.kind, dropZone: dropZoneOption(outcome.dropZone) }
}

// this runs after the response, where nobody's waiting to see an error, so anything that goes wrong is logged
async function sendRequestsInBackground(userId: string): Promise<void> {
  try {
    await sendUnsentDropZoneRequests(getServices(), userId)
  } catch (sendRequestsError) {
    log.error('sending drop zone requests failed', { error: sendRequestsError })
  }
}

export async function createJumpAction(_previousState: JumpFormState, formData: FormData): Promise<JumpFormState> {
  const userId = await getCurrentUserId()
  const parsed = parseJumpForm(Object.fromEntries(formData))
  if ('state' in parsed) return parsed.state

  const dropZoneError = await unknownDropZoneError(userId, parsed.newJump.dropZoneId)
  if (dropZoneError) return { formError: null, fieldErrors: { dropZoneId: dropZoneError } }

  try {
    // the jump, its ticked tags & its gear are saved in 1 step, so there's never a jump missing either
    await getServices().jumpRepository.create(userId, { ...parsed.newJump, tagIds: idsFrom(formData, 'tagIds'), equipmentIds: idsFrom(formData, 'equipmentIds') })
  } catch (saveJumpError) {
    if (saveJumpError instanceof DuplicateJumpNumberError) {
      return { formError: null, fieldErrors: { jumpNumber: `Jump ${parsed.newJump.jumpNumber} is already in your logbook` } }
    }
    throw saveJumpError
  }

  revalidatePath('/', 'layout')
  redirect(`/jumps?saved=${parsed.newJump.jumpNumber}`)
}

export async function updateJumpAction(jumpId: string, afterSave: 'jump' | 'logbook', _previousState: JumpFormState, formData: FormData): Promise<JumpFormState> {
  const userId = await getCurrentUserId()
  const parsed = parseJumpForm(Object.fromEntries(formData))
  if ('state' in parsed) return parsed.state

  const dropZoneError = await unknownDropZoneError(userId, parsed.newJump.dropZoneId)
  if (dropZoneError) return { formError: null, fieldErrors: { dropZoneId: dropZoneError } }

  try {
    const updated = await getServices().jumpRepository.update(userId, jumpId, {
      ...parsed.newJump,
      tagIds: idsFrom(formData, 'tagIds'),
      equipmentIds: idsFrom(formData, 'equipmentIds'),
    })
    if (!updated) return { formError: 'That jump has been archived or deleted, so it can no longer be edited.', fieldErrors: {} }
  } catch (updateJumpError) {
    if (updateJumpError instanceof DuplicateJumpNumberError) {
      return { formError: null, fieldErrors: { jumpNumber: `Jump ${parsed.newJump.jumpNumber} is already in your logbook` } }
    }
    throw updateJumpError
  }

  revalidatePath('/', 'layout')
  // an edit started from the logbook goes back there with the row highlighted. afterSave comes back
  // from the browser, so anything but 'logbook' means the jump page & it can only pick 1 of these 2.
  redirect(afterSave === 'logbook' ? `/jumps?saved=${parsed.newJump.jumpNumber}` : `/jumps/${jumpId}`)
}

export async function archiveJumpAction(jumpId: string): Promise<void> {
  const userId = await getCurrentUserId()
  await getServices().jumpRepository.archive(userId, jumpId)
  revalidatePath('/', 'layout')
  redirect('/jumps')
}

// deleting for good closes the gap, so every later jump moves down by 1 (see JumpRepository.deletePermanently)
export async function deleteJumpAction(jumpId: string): Promise<void> {
  const userId = await getCurrentUserId()
  await getServices().jumpRepository.deletePermanently(userId, jumpId)
  revalidatePath('/', 'layout')
  redirect('/jumps')
}

// the buttons on the logbook's rows & the Archived jumps screen. Same as above, but no redirect, so the
// row drops out & your search & filters stay as they were.
export async function archiveJumpFromLogbookAction(jumpId: string): Promise<void> {
  const userId = await getCurrentUserId()
  await getServices().jumpRepository.archive(userId, jumpId)
  revalidatePath('/', 'layout')
}

// back as it was, number, tags & gear included
export async function restoreJumpAction(jumpId: string): Promise<void> {
  const userId = await getCurrentUserId()
  await getServices().jumpRepository.restore(userId, jumpId)
  revalidatePath('/', 'layout')
}

export async function deleteJumpFromLogbookAction(jumpId: string): Promise<void> {
  const userId = await getCurrentUserId()
  await getServices().jumpRepository.deletePermanently(userId, jumpId)
  revalidatePath('/', 'layout')
}

export async function saveReviewedJumpsAction(_previousState: ReviewSaveState, formData: FormData): Promise<ReviewSaveState> {
  const userId = await getCurrentUserId()
  const submittedDrafts: unknown = JSON.parse(String(formData.get('drafts') ?? '[]'))
  if (!Array.isArray(submittedDrafts) || submittedDrafts.length === 0) {
    return { formError: 'Tick at least 1 jump to save.', errorsByDraft: {} }
  }

  // validate every ticked draft before saving any, so a bad row never leaves half a page saved
  const errorsByDraft: ReviewSaveState['errorsByDraft'] = {}
  const jumpsToSave: Array<{ position: number; newJump: NewJump }> = []
  submittedDrafts.forEach((draft: { position: number; values: Record<string, unknown> }) => {
    const parsed = parseJumpForm(draft.values)
    if ('state' in parsed) errorsByDraft[draft.position] = parsed.state.fieldErrors
    else jumpsToSave.push({ position: draft.position, newJump: parsed.newJump })
  })

  const { jumpRepository } = getServices()
  const existingNumbers = new Set((await jumpRepository.listByUser(userId)).map((jump) => jump.jumpNumber))
  for (const { position, newJump } of jumpsToSave) {
    if (existingNumbers.has(newJump.jumpNumber)) errorsByDraft[position] = { jumpNumber: `Jump ${newJump.jumpNumber} is already in your logbook` }
    existingNumbers.add(newJump.jumpNumber)
  }
  if (Object.keys(errorsByDraft).length > 0) return { formError: 'Some jumps need another look before saving.', errorsByDraft }

  for (const { newJump } of jumpsToSave) await jumpRepository.create(userId, newJump)

  revalidatePath('/', 'layout')
  redirect(`/jumps?saved=${Math.max(...jumpsToSave.map((entry) => entry.newJump.jumpNumber))}`)
}
