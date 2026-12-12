'use client'

import { useState } from 'react'
import { GearIcon } from '~/components/GearIcon'
import { type EquipmentItem, type EquipmentKind, equipmentDetailFieldsToShow, equipmentKinds } from '~/domain/equipment'
import { equipmentKindLabels } from '~/lib/format'

// a client component so the details can follow the kind you pick: a helmet has no size, a main canopy no serial number

type EquipmentFieldsItem = Pick<EquipmentItem, 'kind' | 'make' | 'model' | 'serialNumber' | 'sizeFt2' | 'purchasedOn' | 'notes'>

export function EquipmentFields({ item }: { item?: EquipmentFieldsItem }) {
  const [kind, setKind] = useState<EquipmentKind>(item?.kind ?? 'helmet')
  const show = equipmentDetailFieldsToShow(kind, item)

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 block text-meta font-semibold text-ink-soft">Kind</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {equipmentKinds.map((option) => (
            <label
              key={option}
              className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-control border border-line bg-paper px-2 py-2.5 text-center text-meta font-semibold text-ink-soft transition-colors duration-150 hover:border-ink hover:text-ink has-checked:border-ink has-checked:bg-ink has-checked:text-paper has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-route"
            >
              <input type="radio" name="kind" value={option} checked={kind === option} onChange={() => setKind(option)} className="sr-only" />
              <GearIcon kind={option} className="h-5 w-5" />
              <span className="leading-tight">{equipmentKindLabels[option]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Make</span>
        <input type="text" name="make" defaultValue={item?.make ?? ''} maxLength={60} placeholder="Cookie" autoComplete="off" />
      </label>
      <label>
        <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Model</span>
        <input type="text" name="model" defaultValue={item?.model ?? ''} maxLength={60} placeholder="G4" autoComplete="off" />
      </label>
      {show.size ? (
        <label>
          <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Size (ft²)</span>
          <input type="number" inputMode="numeric" name="sizeFt2" defaultValue={item?.sizeFt2 ?? ''} />
        </label>
      ) : null}
      {show.serial ? (
        <label>
          <span className="mb-1.5 block text-meta font-semibold text-ink-soft">
            Serial number <span className="font-normal">(optional)</span>
          </span>
          <input type="text" name="serialNumber" defaultValue={item?.serialNumber ?? ''} maxLength={60} autoComplete="off" />
        </label>
      ) : null}
      <label>
        <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Bought on</span>
        <input type="date" name="purchasedOn" defaultValue={item?.purchasedOn ?? ''} />
      </label>
      <label className="sm:col-span-2">
        <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Notes</span>
        <textarea name="notes" rows={3} defaultValue={item?.notes ?? ''} maxLength={500} placeholder="Reserve repack due, AAD service date, where it came from" />
      </label>
    </div>
  )
}
