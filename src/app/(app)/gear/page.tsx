import type { Metadata } from 'next'
import Link from 'next/link'
import { createEquipmentAction } from '~/app/(app)/gear/actions'
import { GearIcon } from '~/components/GearIcon'
import { EquipmentFields } from '~/components/EquipmentFields'
import { GearStatus } from '~/components/GearParts'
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
      <PageHeader title="Gear" lede="What you own and how much it's jumped. Rented rigs aren't listed; each jump records its canopy size instead." />
      <GearStatus status={status} />

      {inUse.length > 0 ? (
        <Section title="In use">
          <GearList items={inUse} usage={usage} />
        </Section>
      ) : null}
      {retired.length > 0 ? (
        <Section title="Retired" description="Hidden from the jump form, and still on every jump they were used on.">
          <GearList items={retired} usage={usage} />
        </Section>
      ) : null}

      <Section id="add" title={view.equipment.length === 0 ? 'Add your 1st piece of gear' : 'Add gear'} description="Each piece then shows every jump it's been on, and the jump form offers it when you log.">
        <form action={createEquipmentAction} className="max-w-[44rem]">
          <EquipmentFields />
          <button type="submit" className="mt-6 min-h-12 rounded-control bg-ink px-6 font-semibold text-paper transition-colors hover:bg-ink-soft">
            Add to your gear
          </button>
        </form>
      </Section>
    </>
  )
}

function GearList({ items, usage }: { items: readonly EquipmentItem[]; usage: ReadonlyMap<string, EquipmentUsage> }) {
  return (
    <ul className="max-w-[48rem] divide-y divide-line border-t border-line">
      {items.map((item) => (
        <li key={item.id}>
          <Link href={`/gear/${item.id}`} className="grid grid-cols-[auto_1fr_auto] items-center gap-4 px-2 py-4 transition-colors hover:bg-haze">
            <span className={`flex h-10 w-10 items-center justify-center rounded-control border border-line bg-haze/55 ${item.retiredAt ? 'text-ink-soft' : 'text-ink'}`}>
              <GearIcon kind={item.kind} className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-meta text-ink-soft">{equipmentKindLabels[item.kind]}</p>
              <p className={`truncate text-title font-semibold ${item.retiredAt ? 'text-ink-soft' : 'text-ink'}`}>{equipmentName(item) || equipmentKindLabels[item.kind]}</p>
            </div>
            <div className="text-right font-ledger">
              <p className="font-semibold text-ink">{pluralise(usage.get(item.id)?.jumpCount ?? 0, 'jump')}</p>
              {item.purchasedOn ? <p className="text-meta text-ink-soft">since {formatDate(item.purchasedOn)}</p> : null}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
