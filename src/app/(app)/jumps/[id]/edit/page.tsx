import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { updateJumpAction } from '~/app/(app)/jumps/actions'
import { JumpForm } from '~/components/JumpForm'
import { PageHeader, TextLink } from '~/components/Primitives'
import { toJumpFormValues } from '~/lib/jump-form'
import { equipmentOption, licenceHistoryFor, loadLogbook } from '~/lib/logbook-view'

type EditJumpPageProps = { params: Promise<{ id: string }> }

export const metadata: Metadata = { title: 'Edit jump' }

export default async function EditJumpPage({ params }: EditJumpPageProps) {
  const { id } = await params
  const view = await loadLogbook()
  const jump = view.jumps.find((candidate) => candidate.id === id)
  if (!jump) notFound()

  const tagIdsOnThisJump = new Set((view.tagsByJump.get(jump.id) ?? []).map((tag) => tag.id))
  const equipmentIdsOnThisJump = new Set((view.equipmentByJump.get(jump.id) ?? []).map((item) => item.id))
  const aircraftSuggestions = [...new Set(view.jumps.map((candidate) => candidate.aircraft).filter((aircraft): aircraft is string => Boolean(aircraft)).reverse())]

  return (
    <>
      <div className="pt-8 md:pt-10">
        <TextLink href={`/jumps/${jump.id}`} className="inline-flex items-center gap-1.5 text-meta">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Jump {jump.jumpNumber}
        </TextLink>
      </div>
      <PageHeader title={`Edit jump ${jump.jumpNumber}`} lede="Handwritten logbooks have mistakes too. Changes replace what's saved." />
      <JumpForm
        action={updateJumpAction.bind(null, jump.id)}
        initialValues={toJumpFormValues(jump)}
        dropZones={view.dropZones.map(({ id: dropZoneId, name, country }) => ({ id: dropZoneId, name, country }))}
        aircraftSuggestions={aircraftSuggestions}
        tags={view.tags
          .filter((tag) => tag.retiredAt === null || tagIdsOnThisJump.has(tag.id))
          .map(({ id: tagId, name, category }) => ({ id: tagId, name, category }))}
        initialTagIds={[...tagIdsOnThisJump]}
        equipment={view.equipment.filter((item) => item.retiredAt === null || equipmentIdsOnThisJump.has(item.id)).map(equipmentOption)}
        initialEquipmentIds={[...equipmentIdsOnThisJump]}
        licenceHistory={licenceHistoryFor(view)}
        prefilledFromJumpNumber={null}
      />
    </>
  )
}
