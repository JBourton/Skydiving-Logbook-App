import type { Metadata } from 'next'
import Link from 'next/link'
import { createEquipmentAction } from '~/app/(app)/gear/actions'
import { EquipmentFields, GearStatus } from '~/components/GearParts'
import { PageHeader, Section } from '~/components/Primitives'
import { type EquipmentItem, equipmentName } from '~/domain/equipment'
import { equipmentKindLabels, formatDate, pluralise } from '~/lib/format'
import { type EquipmentUsage, equipmentUsage, loadLogbook } from '~/lib/logbook-view'

export const metadata: Metadata = { title: 'Gear' }

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function GearPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const status = String((Array.isArray(params.gear) ? params.gear[0] : params.gear) ?? '')
  const view = await loadLogbook()
  const usage = equipmentUsage(view)
  const inUse = view.equipment.filter((item) => item.retiredAt === null)
  const retired = view.equipment.filter((item) => item.retiredAt !== null)

  return (
    <>
      <PageHeader title="Gear" lede="What you own & how much it's jumped. Rented rigs aren't listed; each jump records its canopy size instead." />
      <GearStatus status={status} />

      {inUse.length > 0 ? (
        <Section title="In use">
          <GearList items={inUse} usage={usage} />
        </Section>
      ) : null}
      {retired.length > 0 ? (
        <Section title="Retired" description="Hidden from the jump form, & still on every jump they were used on.">
          <GearList items={retired} usage={usage} />
        </Section>
      ) : null}

      <Section id="add" title={view.equipment.length === 0 ? 'Add your 1st piece of gear' : 'Add gear'} description="Each piece then shows every jump it's been on, & the jump form offers it when you log.">
        <form action={createEquipmentAction} className="max-w-[44rem]">
          <EquipmentFields />
          <button type="submit" className="mt-6 min-h-14 rounded-control bg-ink px-6 font-bold text-paper hover:bg-ink-soft">
            Add to your gear
          </button>
        </form>
      </Section>
    </>
  )
}

function GearList({ items, usage }: { items: readonly EquipmentItem[]; usage: ReadonlyMap<string, EquipmentUsage> }) {
  return (
    <ul className="flex max-w-[48rem] flex-col gap-1">
      {items.map((item) => (
        <li key={item.id}>
          <Link href={`/gear/${item.id}`} className="grid grid-cols-[1fr_auto] items-center gap-4 rounded-control px-3 py-4 hover:bg-haze">
            <div>
              <p className="text-meta text-ink-soft">{equipmentKindLabels[item.kind]}</p>
              <p className={`text-title font-bold ${item.retiredAt ? 'text-ink-soft' : ''}`}>{equipmentName(item) || equipmentKindLabels[item.kind]}</p>
            </div>
            <div className="text-right">
              <p className="font-bold">{pluralise(usage.get(item.id)?.jumpCount ?? 0, 'jump')}</p>
              {item.purchasedOn ? <p className="text-meta text-ink-soft">since {formatDate(item.purchasedOn)}</p> : null}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
