import type { Metadata } from 'next'
import { createJumpAction, requestDropZoneAction } from '~/app/(app)/jumps/actions'
import { JumpForm } from '~/components/JumpForm'
import { PageHeader } from '~/components/Primitives'
import { equipmentToCarryOver } from '~/domain/equipment'
import { tagsToCarryOver } from '~/domain/tag-rules'
import { toJumpFormValues } from '~/lib/jump-form'
import { dropZoneOption, equipmentOption, licenceHistoryFor, loadLogbook } from '~/lib/logbook-view'
import { getServices } from '~/lib/services'

export const metadata: Metadata = { title: 'Log a jump' }

export default async function NewJumpPage() {
  const view = await loadLogbook()
  const nextJumpNumber = await getServices().jumpRepository.nextJumpNumber(view.userId)
  const lastJump = view.jumps.at(-1) ?? null
  // discipline & event tags carry over like the sticky fields below; tag-rules.ts decides which
  const carriedOverTags = lastJump ? tagsToCarryOver(view.tagsByJump.get(lastJump.id) ?? []) : []
  // you jump the same kit, so all of the last jump's gear comes along unless it's been retired
  const carriedOverEquipment = lastJump ? equipmentToCarryOver(view.equipmentByJump.get(lastJump.id) ?? []) : []
  // most recent aircraft 1st, so the suggestion list leads with what you're likely in today
  const aircraftSuggestions = [...new Set(view.jumps.map((jump) => jump.aircraft).filter((aircraft): aircraft is string => Boolean(aircraft)).reverse())]

  // between loads the next jump is usually the last one again, so the sticky fields carry over
  const initialValues = toJumpFormValues({
    jumpNumber: nextJumpNumber,
    date: view.today,
    dropZoneId: lastJump?.dropZoneId,
    aircraft: lastJump?.aircraft,
    exitAltitudeFt: lastJump?.exitAltitudeFt,
    deployAltitudeFt: lastJump?.deployAltitudeFt,
    canopySizeFt2: lastJump?.canopySizeFt2,
  })

  return (
    <>
      <PageHeader title="Log a jump" lede="Only the number and date are needed. Everything else can wait until you're back on the ground for longer." />
      <JumpForm
        action={createJumpAction}
        initialValues={initialValues}
        dropZones={view.dropZones.map(dropZoneOption)}
        requestDropZone={requestDropZoneAction}
        aircraftSuggestions={aircraftSuggestions}
        tags={view.tags.filter((tag) => tag.retiredAt === null).map(({ id, name, category }) => ({ id, name, category }))}
        initialTagIds={carriedOverTags.map((tag) => tag.id)}
        carriedOverTagNames={carriedOverTags.map((tag) => tag.name)}
        equipment={view.equipment.filter((item) => item.retiredAt === null).map(equipmentOption)}
        initialEquipmentIds={carriedOverEquipment.map((item) => item.id)}
        carriedOverEquipmentNames={carriedOverEquipment.map((item) => equipmentOption(item).name)}
        licenceHistory={licenceHistoryFor(view)}
        prefilledFromJumpNumber={lastJump?.jumpNumber ?? null}
      />
    </>
  )
}
