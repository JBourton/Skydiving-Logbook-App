import { type EquipmentItem, equipmentKinds } from '~/domain/equipment'
import { equipmentKindLabels } from '~/lib/format'

// the bits the gear list & the gear item page share: the form fields & the status line

const gearMessages: Record<string, { text: string; isProblem: boolean }> = {
  added: { text: 'Added to your gear.', isProblem: false },
  updated: { text: 'Saved.', isProblem: false },
  retired: { text: 'Retired. It stays on your past jumps & leaves the jump form.', isProblem: false },
  restored: { text: 'Back in use.', isProblem: false },
  deleted: { text: 'Deleted & taken off its jumps.', isProblem: false },
  invalid: { text: "Check the details: sizes are whole numbers from 50 to 400 ft², & dates can't be in the future.", isProblem: true },
  'not-found': { text: "That piece of gear doesn't exist any more.", isProblem: true },
}

// actions send a short code instead of a sentence, so nobody can put made-up text on the page via the URL
export function GearStatus({ status }: { status: string }) {
  const message = gearMessages[status]
  if (!message) return null
  return (
    <p role="status" className={`mt-6 max-w-[44rem] rounded-control px-4 py-3 font-bold ${message.isProblem ? 'bg-caution-soft text-caution' : 'bg-haze'}`}>
      {message.text}
    </p>
  )
}

export function EquipmentFields({ item }: { item?: EquipmentItem }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="sm:col-span-2">
        <span className="mb-1.5 block text-meta text-ink-soft">Kind</span>
        <select name="kind" defaultValue={item?.kind ?? 'helmet'}>
          {equipmentKinds.map((kind) => (
            <option key={kind} value={kind}>
              {equipmentKindLabels[kind]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="mb-1.5 block text-meta text-ink-soft">Make</span>
        <input type="text" name="make" defaultValue={item?.make ?? ''} maxLength={60} placeholder="Cookie" autoComplete="off" />
      </label>
      <label>
        <span className="mb-1.5 block text-meta text-ink-soft">Model</span>
        <input type="text" name="model" defaultValue={item?.model ?? ''} maxLength={60} placeholder="G4" autoComplete="off" />
      </label>
      <label>
        <span className="mb-1.5 block text-meta text-ink-soft">Size (ft², canopies only)</span>
        <input type="number" inputMode="numeric" name="sizeFt2" defaultValue={item?.sizeFt2 ?? ''} />
      </label>
      <label>
        <span className="mb-1.5 block text-meta text-ink-soft">Bought on</span>
        <input type="date" name="purchasedOn" defaultValue={item?.purchasedOn ?? ''} />
      </label>
      <label className="sm:col-span-2">
        <span className="mb-1.5 block text-meta text-ink-soft">Serial number</span>
        <input type="text" name="serialNumber" defaultValue={item?.serialNumber ?? ''} maxLength={60} autoComplete="off" />
      </label>
      <label className="sm:col-span-2">
        <span className="mb-1.5 block text-meta text-ink-soft">Notes</span>
        <textarea name="notes" rows={3} defaultValue={item?.notes ?? ''} maxLength={500} placeholder="Reserve repack due, AAD service date, where it came from" />
      </label>
    </div>
  )
}
