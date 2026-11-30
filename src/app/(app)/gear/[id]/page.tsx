import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { deleteEquipmentAction, setEquipmentRetiredAction, updateEquipmentAction } from '~/app/(app)/gear/actions'
import { EquipmentFields, GearStatus } from '~/components/GearParts'
import { JumpList } from '~/components/JumpList'
import { PageHeader, Readout, Section, TextLink } from '~/components/Primitives'
import { equipmentName } from '~/domain/equipment'
import { equipmentKindLabels, formatDate, pluralise } from '~/lib/format'
import { equipmentUsage, loadLogbook, minimumOpeningFtFor } from '~/lib/logbook-view'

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
  const isCanopy = item.kind === 'main_canopy' || item.kind === 'reserve_canopy'
  const bought = item.purchasedOn ? `, bought ${formatDate(item.purchasedOn)}` : ''

  return (
    <>
      <div className="pt-8 md:pt-12">
        <TextLink href="/gear">Gear</TextLink>
      </div>
      <PageHeader
        title={equipmentName(item) || kindLabel}
        lede={`${kindLabel}${bought}. ${pluralise(jumpsWithItem.length, 'jump')}${isRetired ? ', now retired' : ''}.`}
      />
      <GearStatus status={status} />

      <Section title="Details">
        <Readout
          columns={3}
          items={[
            { label: 'Kind', value: kindLabel },
            ...(isCanopy ? [{ label: 'Size', value: item.sizeFt2 === null ? 'Not recorded' : `${item.sizeFt2} ft²` }] : []),
            { label: 'Serial number', value: item.serialNumber ?? 'Not recorded' },
            { label: 'Bought', value: item.purchasedOn ? formatDate(item.purchasedOn) : 'Not recorded' },
            { label: 'Last jumped', value: lastUsedOn ? formatDate(lastUsedOn) : 'Not yet' },
          ]}
        />
        {item.notes ? <p className="mt-8 max-w-[40rem] text-title leading-relaxed">{item.notes}</p> : null}
      </Section>

      <Section title="Change it">
        <details className="max-w-[44rem]">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-ink-soft underline decoration-2 underline-offset-4 hover:text-ink">
            Edit the details
          </summary>
          <form action={updateEquipmentAction.bind(null, item.id)} className="mt-4 rounded-panel bg-haze p-5 [&_input]:bg-paper [&_select]:bg-paper [&_textarea]:bg-paper">
            <EquipmentFields item={item} />
            <button type="submit" className="mt-6 min-h-14 rounded-control bg-ink px-6 font-bold text-paper hover:bg-ink-soft">
              Save changes
            </button>
          </form>
        </details>
        <div className="mt-6 flex flex-wrap items-start gap-3">
          <form action={setEquipmentRetiredAction.bind(null, item.id, !isRetired)}>
            <button type="submit" className="min-h-14 rounded-control bg-haze px-6 font-bold hover:bg-haze-strong">
              {isRetired ? 'Bring back into use' : 'Retire'}
            </button>
          </form>
          <details>
            <summary className="inline-flex min-h-14 cursor-pointer items-center rounded-control px-4 font-bold text-warn">Delete</summary>
            <form action={deleteEquipmentAction.bind(null, item.id)} className="mt-3 max-w-[28rem] rounded-panel bg-warn-soft p-5">
              <p>
                Deleting takes it off {pluralise(jumpsWithItem.length, 'jump')} for good. If it's been sold or worn out, Retire keeps the history.
              </p>
              <button type="submit" className="mt-4 min-h-12 rounded-control bg-warn px-5 font-bold text-paper">
                Delete for good
              </button>
            </form>
          </details>
        </div>
      </Section>

      <Section title="Jumps it's been on">
        {jumpsWithItem.length > 0 ? (
          <JumpList rows={view.rowsNewestFirst(jumpsWithItem)} minimumOpeningFt={minimumOpeningFtFor(view)} />
        ) : (
          <p className="text-ink-soft">None yet. Tick it in the jump form when you log your next jump.</p>
        )}
      </Section>
    </>
  )
}
