'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { missingStarterTags } from '~/domain/tag-rules'
import { DuplicateTagNameError, type Tag } from '~/domain/tag'
import { getCurrentUserId } from '~/lib/current-user'
import { getServices } from '~/lib/services'
import { parseNewTag, parseTagName } from '~/lib/tag-form'

// server actions for the tags section of /settings. Each finishes by sending you back to the section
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
