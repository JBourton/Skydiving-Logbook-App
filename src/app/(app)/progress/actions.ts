'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { DuplicateSignOffError, signedOnFrom } from '~/domain/qualification'
import { getCurrentUserId } from '~/lib/current-user'
import { parseSignOffForm } from '~/lib/progression-form'
import { getServices } from '~/lib/services'

// server actions for the sign-off checklists on /progress. Like the tag actions, each sends you back to
// the checklists with a short status code, which the page turns into a sentence.

function backToSignOffs(status: string): never {
  revalidatePath('/', 'layout')
  redirect(`/progress?signoff=${status}#sign-offs`)
}

// the grade & item come bound from the page, but they cross the network all the same, so the form
// boundary checks them against the domain's checklist like everything else (ADR 0003)
export async function recordSignOffAction(grade: string, itemKey: string, formData: FormData): Promise<void> {
  const userId = await getCurrentUserId()
  const form = parseSignOffForm({ ...Object.fromEntries(formData), qualificationCode: grade, itemKey })
  if (!form) backToSignOffs('invalid')

  const { jumpRepository, progressionRepository } = getServices()
  const signedOn = signedOnFrom(form.signedOn, form.jumpNumber, await jumpRepository.listByUser(userId))
  if (typeof signedOn === 'string') backToSignOffs(signedOn)

  try {
    await progressionRepository.recordSignOff(userId, { qualificationCode: form.qualificationCode, itemKey: form.itemKey, signedOn: signedOn.date, signedBy: form.signedBy, jumpId: signedOn.jumpId })
  } catch (recordSignOffError) {
    if (recordSignOffError instanceof DuplicateSignOffError) backToSignOffs('duplicate')
    throw recordSignOffError
  }
  backToSignOffs('recorded')
}

export async function removeSignOffAction(signOffId: string): Promise<void> {
  const userId = await getCurrentUserId()
  const removed = await getServices().progressionRepository.removeSignOff(userId, signOffId)
  backToSignOffs(removed ? 'removed' : 'not-found')
}
