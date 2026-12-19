import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requestDropZoneAction, updateJumpAction } from '~/app/(app)/jumps/actions'
import { JumpForm } from '~/components/JumpForm'
import { PageHeader, TextLink } from '~/components/Primitives'
import { toJumpFormValues } from '~/lib/jump-form'
import { dropZoneOption, equipmentOption, licenceHistoryFor, loadLogbook } from '~/lib/logbook-view'

type EditJumpPageProps = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

export const metadata: Metadata = { title: 'Edit jump' }

export default async function EditJumpPage({ params, searchParams }: EditJumpPageProps) {
  const { id } = await params
  const view = await loadLogbook()
  const jump = view.jumps.find((candidate) => candidate.id === id)
  if (!jump) notFound()

  // the logbook's edit buttons add ?from=logbook, so the back link & the save both return there
  const cameFromLogbook = (await searchParams).from === 'logbook'

  const tagIdsOnThisJump = new Set((view.tagsByJump.get(jump.id) ?? []).map((tag) => tag.id))
  const equipmentIdsOnThisJump = new Set((view.equipmentByJump.get(jump.id) ?? []).map((item) => item.id))
  const aircraftSuggestions = [...new Set(view.jumps.map((candidate) => candidate.aircraft).filter((aircraft): aircraft is string => Boolean(aircraft)).reverse())]

  return (
    <>
      <div className="pt-8 md:pt-10">
        <TextLink href={cameFromLogbook ? '/jumps' : `/jumps/${jump.id}`} className="inline-flex items-center gap-1.5 text-meta">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {cameFromLogbook ? 'Logbook' : `Jump ${jump.jumpNumber}`}
        </TextLink>
      </div>
      <PageHeader title={`Edit jump ${jump.jumpNumber}`} lede="Handwritten logbooks have mistakes too. Changes replace what's saved." />
      <JumpForm
        action={updateJumpAction.bind(null, jump.id, cameFromLogbook ? 'logbook' : 'jump')}
        initialValues={toJumpFormValues(jump)}
        dropZones={view.dropZones.map(dropZoneOption)}
        requestDropZone={requestDropZoneAction}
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
