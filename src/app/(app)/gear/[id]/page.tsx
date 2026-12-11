import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { deleteEquipmentAction, setEquipmentRetiredAction, updateEquipmentAction } from '~/app/(app)/gear/actions'
import { GearIcon } from '~/components/GearIcon'
import { EquipmentFields } from '~/components/EquipmentFields'
import { GearStatus } from '~/components/GearParts'
import { JumpList } from '~/components/JumpList'
import { PageHeader, Readout, Section, TextLink } from '~/components/Primitives'
import { equipmentDetailFieldsToShow, equipmentName } from '~/domain/equipment'
import { equipmentKindLabels, formatDate, pluralise } from '~/lib/format'
import { equipmentUsage, loadLogbook } from '~/lib/logbook-view'

type GearItemPageProps = {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export const metadata: Metadata = { title: 'Gear' }

export default async function GearItemPage({ params, searchParams }: GearItemPageProps) {
  const { id } = await params
  const query = await searchParams
  const status = String((Array.isArray(query.gear) ? query.gear[0] : query.gear) ?? '')
  const view = await loadLogbook()
  const item = view.equipment.find((candidate) => candidate.id === id)
  if (!item) notFound()

  const jumpsWithItem = view.jumps.filter((jump) => (view.equipmentByJump.get(jump.id) ?? []).some((linked) => linked.id === item.id))
  const lastUsedOn = equipmentUsage(view).get(item.id)?.lastUsedOn ?? null
  const isRetired = item.retiredAt !== null
  const kindLabel = equipmentKindLabels[item.kind]
  const details = equipmentDetailFieldsToShow(item.kind, item)
  const bought = item.purchasedOn ? `, bought ${formatDate(item.purchasedOn)}` : ''

  return (
    <>
      <div className="pt-8 md:pt-10">
        <TextLink href="/gear" className="inline-flex items-center gap-1.5 text-meta">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Gear
        </TextLink>
      </div>
      <PageHeader
        title={equipmentName(item) || kindLabel}
        lede={`${kindLabel}${bought}. ${pluralise(jumpsWithItem.length, 'jump')}${isRetired ? ', now retired' : ''}.`}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-control border border-line bg-haze/55 text-ink">
          <GearIcon kind={item.kind} className="h-6 w-6" />
        </span>
      </PageHeader>
      <GearStatus status={status} />

      <Section title="Details">
        <Readout
          columns={3}
          items={[
            { label: 'Kind', value: kindLabel },
            ...(details.size ? [{ label: 'Size', value: item.sizeFt2 === null ? 'Not recorded' : `${item.sizeFt2} ft²` }] : []),
            ...(details.serial ? [{ label: 'Serial number', value: item.serialNumber ?? 'Not recorded' }] : []),
            { label: 'Bought', value: item.purchasedOn ? formatDate(item.purchasedOn) : 'Not recorded' },
            { label: 'Last jumped', value: lastUsedOn ? formatDate(lastUsedOn) : 'Not yet' },
          ]}
        />
        {item.notes ? <p className="mt-6 max-w-[40rem] text-title leading-relaxed text-ink">{item.notes}</p> : null}
      </Section>

      <Section title="Change it">
        <details className="max-w-[44rem]">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-ink-soft underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink">
            Edit the details
          </summary>
          <form action={updateEquipmentAction.bind(null, item.id)} className="mt-4 rounded-panel border border-line bg-haze p-5">
            <EquipmentFields item={item} />
            <button type="submit" className="mt-6 min-h-12 rounded-control bg-ink px-6 font-semibold text-paper transition-colors hover:bg-ink-soft">
              Save changes
            </button>
          </form>
        </details>
        <div className="mt-6 flex flex-wrap items-start gap-3">
          <form action={setEquipmentRetiredAction.bind(null, item.id, !isRetired)}>
            <button type="submit" className="min-h-12 rounded-control border border-line bg-paper px-5 font-semibold text-ink transition-colors hover:border-ink hover:bg-haze">
              {isRetired ? 'Bring back into use' : 'Retire'}
            </button>
          </form>
          <details>
            <summary className="inline-flex min-h-12 cursor-pointer items-center rounded-control px-4 font-semibold text-warn">Delete</summary>
            <form action={deleteEquipmentAction.bind(null, item.id)} className="mt-3 max-w-[28rem] rounded-panel border border-warn/35 bg-warn-soft p-5">
              <p>
                Deleting takes it off {pluralise(jumpsWithItem.length, 'jump')} for good. If it&apos;s been sold or worn out, Retire keeps the history.
              </p>
              <button type="submit" className="mt-4 min-h-11 rounded-control bg-warn px-5 font-semibold text-paper">
                Delete for good
              </button>
            </form>
          </details>
        </div>
      </Section>

      <Section title="Jumps it's been on">
        {jumpsWithItem.length > 0 ? (
          <JumpList rows={view.rowsNewestFirst(jumpsWithItem)} />
        ) : (
          <p className="text-ink-soft">None yet. Tick it in the jump form when you log your next jump.</p>
        )}
      </Section>
    </>
  )
}
