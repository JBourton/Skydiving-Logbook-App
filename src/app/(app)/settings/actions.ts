'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { DuplicateQualificationError, signedOnFrom } from '~/domain/qualification'
import { missingStarterTags } from '~/domain/tag-rules'
import { DuplicateTagNameError, type Tag } from '~/domain/tag'
import { getCurrentUserId } from '~/lib/current-user'
import { parseAwardForm } from '~/lib/progression-form'
import { getServices } from '~/lib/services'
import { parseNewTag, parseTagName } from '~/lib/tag-form'

// server actions for the tags & licence sections of /settings. Each finishes by sending you back to the section
// with a short status code, which the page turns into a sentence.

function backToTags(status: string): never {
  revalidatePath('/', 'layout')
  redirect(`/settings?tags=${status}#tags`)
}

export async function addStarterTagsAction(): Promise<void> {
  const userId = await getCurrentUserId()
  const { tagRepository } = getServices()
  let addedCount = 0

  for (const starterTag of missingStarterTags(await tagRepository.listByUser(userId))) {
    try {
      await tagRepository.create(userId, starterTag)
      addedCount += 1
    } catch (addStarterTagError) {
      // one of your own tags already has this name, so I leave yours be instead of adding a 2nd
      if (!(addStarterTagError instanceof DuplicateTagNameError)) throw addStarterTagError
    }
  }
  backToTags(`starter-added-${addedCount}`)
}

export async function createTagAction(formData: FormData): Promise<void> {
  const userId = await getCurrentUserId()
  const newTag = parseNewTag(Object.fromEntries(formData))
  if (!newTag) backToTags('invalid-name')

  try {
    await getServices().tagRepository.create(userId, newTag)
  } catch (createTagError) {
    if (createTagError instanceof DuplicateTagNameError) backToTags('duplicate-name')
    throw createTagError
  }
  backToTags('added')
}

export async function renameTagAction(tagId: string, formData: FormData): Promise<void> {
  const userId = await getCurrentUserId()
  const name = parseTagName(formData.get('name'))
  if (!name) backToTags('invalid-name')

  let renamedTag: Tag | null
  try {
    renamedTag = await getServices().tagRepository.rename(userId, tagId, name)
  } catch (renameTagError) {
    if (renameTagError instanceof DuplicateTagNameError) backToTags('duplicate-name')
    throw renameTagError
  }
  backToTags(renamedTag ? 'renamed' : 'not-found')
}

export async function setTagRetiredAction(tagId: string, retired: boolean): Promise<void> {
  const userId = await getCurrentUserId()
  const tag = await getServices().tagRepository.setRetired(userId, tagId, retired)
  backToTags(tag ? (retired ? 'retired' : 'restored') : 'not-found')
}

// the "tidy up" suggestion sends every suggested tag at once
export async function retireTagsAction(formData: FormData): Promise<void> {
  const userId = await getCurrentUserId()
  const { tagRepository } = getServices()
  let retiredCount = 0
  for (const tagId of formData.getAll('tagIds')) {
    if (typeof tagId === 'string' && (await tagRepository.setRetired(userId, tagId, true))) retiredCount += 1
  }
  backToTags(`retired-${retiredCount}`)
}

export async function deleteTagAction(tagId: string): Promise<void> {
  const userId = await getCurrentUserId()
  const removed = await getServices().tagRepository.remove(userId, tagId)
  backToTags(removed ? 'deleted' : 'not-found')
}

// ─── licence & grades ────────────────────────────────────────────────────────

function backToLicence(status: string): never {
  revalidatePath('/', 'layout')
  redirect(`/settings?licence=${status}#licence`)
}

// prerequisites only warn (ADR 0003), so nothing here checks them: the page notes anything the logbook
// doesn't show yet next to the award. A duplicate is the 1 thing refused, because it's a data problem.
export async function recordQualificationAction(formData: FormData): Promise<void> {
  const userId = await getCurrentUserId()
  const form = parseAwardForm(Object.fromEntries(formData))
  if (!form) backToLicence('invalid')

  const { jumpRepository, progressionRepository } = getServices()
  const signedOn = signedOnFrom(form.awardedOn, form.jumpNumber, await jumpRepository.listByUser(userId))
  if (typeof signedOn === 'string') backToLicence(signedOn)

  try {
    await progressionRepository.recordQualification(userId, { code: form.code, awardedOn: signedOn.date, awardedBy: form.awardedBy, jumpId: signedOn.jumpId })
  } catch (recordQualificationError) {
    if (recordQualificationError instanceof DuplicateQualificationError) backToLicence('duplicate')
    throw recordQualificationError
  }
  backToLicence('recorded')
}

export async function removeQualificationAction(qualificationId: string): Promise<void> {
  const userId = await getCurrentUserId()
  const removed = await getServices().progressionRepository.removeQualification(userId, qualificationId)
  backToLicence(removed ? 'removed' : 'not-found')
}
