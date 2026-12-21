'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { dropZoneRequestSettings } from '~/domain/drop-zone'
import { DuplicateJumpNumberError, type NewJump } from '~/domain/jump'
import { logbookPagePhotoSettings } from '~/domain/logbook-page'
import { getCurrentUserId } from '~/lib/current-user'
import { parseDropZoneRequest } from '~/lib/drop-zone-request-form'
import { requestDropZone, sendUnsentDropZoneRequests } from '~/lib/drop-zone-requests'
import type { DropZoneRequestResult, JumpFormState, PageReadResult, ReviewSaveState } from '~/lib/form-state'
import { parseJumpForm, toJumpFormValues } from '~/lib/jump-form'
import { log } from '~/lib/log'
import { discardLogbookPage, pageScanningServices, readLogbookPage } from '~/lib/logbook-scans'
import { dropZoneOption } from '~/lib/logbook-view'
import { getServices } from '~/lib/services'
import { PageReaderBusyError } from '~/ports/ocr-provider'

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

// the scan screen's "Read page" (ADR 0005). Someone's waiting on this 1 & can try again with the same
// photo, so a failure is logged & turned into an answer rather than thrown at them
export async function readLogbookPageAction(formData: FormData): Promise<PageReadResult> {
  const userId = await getCurrentUserId()
  const scanning = pageScanningServices(getServices())
  if (!scanning) return { outcome: 'not-connected' }

  const photo = formData.get('photo')
  // checked here as well as in the domain, so an oversized upload never gets read into memory
  if (!(photo instanceof File) || photo.size > logbookPagePhotoSettings.maxBytes) return { outcome: 'not-a-photo' }

  try {
    const outcome = await readLogbookPage(scanning, userId, { bytes: new Uint8Array(await photo.arrayBuffer()), contentType: photo.type })
    if (outcome.kind !== 'read') return { outcome: outcome.kind }
    return { outcome: 'read', pageId: outcome.page.id, drafts: outcome.drafts.map((draft) => ({ values: toJumpFormValues(draft), dropZoneWritten: draft.dropZoneWritten ?? null })) }
  } catch (readPageError) {
    log.error('reading a logbook page failed', { userId, error: readPageError })
    return { outcome: readPageError instanceof PageReaderBusyError ? 'busy' : 'failed' }
  }
}

// "Start again" on the review screen. A page that can't be thrown away just stays, with nothing pointing
// at it, so a failure is logged rather than put in front of someone who's moving on
export async function discardLogbookPageAction(pageId: string): Promise<void> {
  const userId = await getCurrentUserId()
  const { storageProvider, logbookPageRepository } = getServices()
  if (!storageProvider) return
  try {
    await discardLogbookPage({ storageProvider, logbookPageRepository }, userId, pageId)
  } catch (discardPageError) {
    log.error('throwing a logbook page away failed', { userId, pageId, error: discardPageError })
  }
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
