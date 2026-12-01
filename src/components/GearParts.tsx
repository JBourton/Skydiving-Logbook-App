import { GearIcon } from '~/components/GearIcon'
import { type EquipmentItem, equipmentKinds } from '~/domain/equipment'
import { equipmentKindLabels } from '~/lib/format'

const gearMessages: Record<string, { text: string; isProblem: boolean }> = {
  added: { text: 'Added to your gear.', isProblem: false },
  updated: { text: 'Saved.', isProblem: false },
  retired: { text: 'Retired. It stays on your past jumps and leaves the jump form.', isProblem: false },
  restored: { text: 'Back in use.', isProblem: false },
  deleted: { text: 'Deleted and taken off its jumps.', isProblem: false },
  invalid: { text: "Check the details: sizes are whole numbers from 50 to 400 ft², and dates can't be in the future.", isProblem: true },
  'not-found': { text: "That piece of gear doesn't exist any more.", isProblem: true },
}

export function GearStatus({ status }: { status: string }) {
  const message = gearMessages[status]
  if (!message) return null
  return (
    <p
      role="status"
      className={`mt-6 max-w-[44rem] rounded-control border px-4 py-3 font-semibold ${
        message.isProblem ? 'border-caution/35 bg-caution-soft text-caution' : 'border-line bg-haze text-ink'
      }`}
    >
      {message.text}
    </p>
  )
}

export function EquipmentFields({ item }: { item?: EquipmentItem }) {
  const selectedKind = item?.kind ?? 'helmet'

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 block text-meta font-semibold text-ink-soft">Kind</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {equipmentKinds.map((kind) => (
            <label
              key={kind}
              className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-control border border-line bg-paper px-2 py-2.5 text-center text-meta font-semibold text-ink-soft transition-colors duration-150 hover:border-ink hover:text-ink has-checked:border-ink has-checked:bg-ink has-checked:text-paper has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-route"
            >
              <input type="radio" name="kind" value={kind} defaultChecked={selectedKind === kind} className="sr-only" />
              <GearIcon kind={kind} className="h-5 w-5" />
              <span className="leading-tight">{equipmentKindLabels[kind]}</span>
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
      <label>
        <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Size (ft², canopies only)</span>
        <input type="number" inputMode="numeric" name="sizeFt2" defaultValue={item?.sizeFt2 ?? ''} />
      </label>
      <label>
        <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Bought on</span>
        <input type="date" name="purchasedOn" defaultValue={item?.purchasedOn ?? ''} />
      </label>
      <label className="sm:col-span-2">
        <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Serial number</span>
        <input type="text" name="serialNumber" defaultValue={item?.serialNumber ?? ''} maxLength={60} autoComplete="off" />
      </label>
      <label className="sm:col-span-2">
        <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Notes</span>
        <textarea name="notes" rows={3} defaultValue={item?.notes ?? ''} maxLength={500} placeholder="Reserve repack due, AAD service date, where it came from" />
      </label>
    </div>
  )
}
