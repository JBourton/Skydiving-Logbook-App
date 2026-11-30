'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getCurrentUserId } from '~/lib/current-user'
import { parseEquipmentForm } from '~/lib/equipment-form'
import { getServices } from '~/lib/services'

// server actions for the gear pages. Each one sends you back with a short status code, the same way
// the tag actions do, & the page turns it into a sentence.

function backTo(path: string, status: string): never {
  revalidatePath('/', 'layout')
  redirect(`${path}?gear=${status}`)
}

const itemPath = (id: string) => `/gear/${encodeURIComponent(id)}`

export async function createEquipmentAction(formData: FormData): Promise<void> {
  const userId = await getCurrentUserId()
  const newItem = parseEquipmentForm(Object.fromEntries(formData))
  if (!newItem) backTo('/gear', 'invalid')

  const created = await getServices().equipmentRepository.create(userId, newItem)
  backTo(itemPath(created.id), 'added')
}

export async function updateEquipmentAction(id: string, formData: FormData): Promise<void> {
  const userId = await getCurrentUserId()
  const changes = parseEquipmentForm(Object.fromEntries(formData))
  if (!changes) backTo(itemPath(id), 'invalid')

  const updated = await getServices().equipmentRepository.update(userId, id, changes)
  backTo(updated ? itemPath(id) : '/gear', updated ? 'updated' : 'not-found')
}

export async function setEquipmentRetiredAction(id: string, retired: boolean): Promise<void> {
  const userId = await getCurrentUserId()
  const item = await getServices().equipmentRepository.setRetired(userId, id, retired)
  backTo(item ? itemPath(id) : '/gear', item ? (retired ? 'retired' : 'restored') : 'not-found')
}

export async function deleteEquipmentAction(id: string): Promise<void> {
  const userId = await getCurrentUserId()
  const removed = await getServices().equipmentRepository.remove(userId, id)
  backTo('/gear', removed ? 'deleted' : 'not-found')
}
