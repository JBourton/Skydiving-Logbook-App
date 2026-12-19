'use client'

import { AlertTriangle, Check } from 'lucide-react'
import Link from 'next/link'
import { useActionState, useState, type ReactNode } from 'react'
import { DropZoneRequester } from '~/components/DropZoneRequester'
import { GearIcon } from '~/components/GearIcon'
import { deployAltitudeWarning, minimumOpeningHeightFt } from '~/domain/deploy-altitude'
import { type LicenceAward, licenceOn } from '~/domain/qualification'
import type { EquipmentKind } from '~/domain/equipment'
import { missingFields, type MissingJumpField } from '~/domain/jump-completeness'
import { estimateFreefallSeconds } from '~/domain/logbook-insights'
import { type Tag, tagCategories } from '~/domain/tag'
import { tagCategoryLabels, todayIsoDate } from '~/lib/format'
import { type DropZoneOption, type DropZoneRequestResult, emptyJumpFormState, type JumpFormField, type JumpFormState, type JumpFormValues } from '~/lib/form-state'

const formSettings = {
  quickExitAltitudesFt: [5000, 10000, 13000, 15000],
}

const missingFieldNames: Record<MissingJumpField, string> = {
  exitAltitudeFt: 'exit altitude',
  deployAltitudeFt: 'deploy altitude',
  delaySeconds: 'delay',
  dropZoneId: 'drop zone',
}

type JumpFormProps = {
  action: (state: JumpFormState, formData: FormData) => Promise<JumpFormState>
  initialValues: JumpFormValues
  dropZones: readonly DropZoneOption[]
  /** asks for a drop zone that isn't listed; left out, the form offers no "Not listed? Request it" */
  requestDropZone?: (details: { name: string; country: string }) => Promise<DropZoneRequestResult>
  aircraftSuggestions: readonly string[]
  prefilledFromJumpNumber: number | null
  /** your dated licences, so the deploy warning uses the licence held on the jump's own date */
  licenceHistory?: readonly LicenceAward[]
  tags: readonly TagOption[]
  initialTagIds: readonly string[]
  carriedOverTagNames?: readonly string[]
  equipment: readonly EquipmentOption[]
  initialEquipmentIds: readonly string[]
  carriedOverEquipmentNames?: readonly string[]
}

export type TagOption = Pick<Tag, 'id' | 'name' | 'category'>

export type EquipmentOption = { id: string; kind?: EquipmentKind; name: string; hint?: string }

function toNumberOrNull(value: string): number | null {
  return value.trim() === '' || Number.isNaN(Number(value)) ? null : Number(value)
}

export function JumpForm({
  action,
  initialValues,
  dropZones,
  requestDropZone,
  aircraftSuggestions,
  prefilledFromJumpNumber,
  licenceHistory = [],
  tags,
  initialTagIds,
  carriedOverTagNames = [],
  equipment,
  initialEquipmentIds,
  carriedOverEquipmentNames = [],
}: JumpFormProps) {
  const [state, formAction, isSaving] = useActionState(action, emptyJumpFormState)
  const [values, setValues] = useState(initialValues)
  const [dropZoneOptions, setDropZoneOptions] = useState(dropZones)
  const [selectedTagIds, setSelectedTagIds] = useState(() => new Set(initialTagIds))
  const [selectedEquipmentIds, setSelectedEquipmentIds] = useState(() => new Set(initialEquipmentIds))
  const toggleTag = (tagId: string) => setSelectedTagIds((current) => toggled(current, tagId))
  const toggleEquipment = (equipmentId: string) => setSelectedEquipmentIds((current) => toggled(current, equipmentId))
  const setField = (field: JumpFormField, value: string) => setValues((current) => ({ ...current, [field]: value }))
  // a drop zone requested from here joins the list & is picked for this jump straight away
  const pickRequestedDropZone = (dropZone: DropZoneOption) => {
    setDropZoneOptions((current) => (current.some((option) => option.id === dropZone.id) ? current : [...current, dropZone].sort((a, b) => a.name.localeCompare(b.name))))
    setField('dropZoneId', dropZone.id)
  }

  const exitFt = toNumberOrNull(values.exitAltitudeFt)
  const deployFt = toNumberOrNull(values.deployAltitudeFt)
  // the warning follows the licence held on the jump's own date, & a blank date means today's licence
  const licence = licenceOn(licenceHistory, values.date || todayIsoDate())
  const deployWarning = deployAltitudeWarning(deployFt, licence)
  const estimatedDelay = exitFt !== null && deployFt !== null ? estimateFreefallSeconds(exitFt, deployFt) : null
  const stillMissing = missingFields({
    exitAltitudeFt: exitFt,
    deployAltitudeFt: deployFt,
    delaySeconds: toNumberOrNull(values.delaySeconds),
    dropZoneId: values.dropZoneId || null,
  })
  const fieldProps = (field: JumpFormField) => ({
    id: field,
    name: field,
    value: values[field],
    onChange: (event: { target: { value: string } }) => setField(field, event.target.value),
    'aria-invalid': state.fieldErrors[field] ? true : undefined,
    'aria-describedby': state.fieldErrors[field] ? `${field}-error` : undefined,
  })

  return (
    <form action={formAction} className="mt-8 max-w-[46rem]" noValidate>
      {prefilledFromJumpNumber !== null ? (
        <p className="mb-6 border-b border-line pb-4 text-meta text-ink-soft">
          Drop zone, aircraft, heights and canopy are carried over from <span className="font-ledger font-semibold text-ink">jump {prefilledFromJumpNumber}</span>.
        </p>
      ) : null}

      {state.formError ? (
        <p role="alert" className="mb-6 flex items-center gap-2.5 rounded-control border border-warn/35 bg-warn-soft px-4 py-3 font-semibold text-warn">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{state.formError}</span>
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2">
        <Field label="Jump number" field="jumpNumber" error={state.fieldErrors.jumpNumber}>
          <input {...fieldProps('jumpNumber')} type="number" inputMode="numeric" required />
        </Field>
        <Field label="Date" field="date" error={state.fieldErrors.date}>
          <input {...fieldProps('date')} type="date" required />
        </Field>

        <Field label="Drop zone" field="dropZoneId" error={state.fieldErrors.dropZoneId} wide>
          <select {...fieldProps('dropZoneId')}>
            <option value="">Not recorded</option>
            {dropZoneOptions.map((dropZone) => (
              <option key={dropZone.id} value={dropZone.id}>
                {`${dropZone.name}, ${dropZone.country}${dropZone.isVerified ? '' : ' (waiting to be checked)'}`}
              </option>
            ))}
          </select>
          {requestDropZone ? <DropZoneRequester requestDropZone={requestDropZone} dropZones={dropZoneOptions} onPicked={pickRequestedDropZone} /> : null}
        </Field>

        <Field label="Exit altitude (ft)" field="exitAltitudeFt" error={state.fieldErrors.exitAltitudeFt} wide>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input {...fieldProps('exitAltitudeFt')} type="number" inputMode="numeric" step={500} className="sm:max-w-48" />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Common exit altitudes">
              {formSettings.quickExitAltitudesFt.map((altitudeFt) => (
                <button
                  key={altitudeFt}
                  type="button"
                  onClick={() => setField('exitAltitudeFt', String(altitudeFt))}
                  aria-pressed={exitFt === altitudeFt}
                  className="min-h-11 whitespace-nowrap rounded-control border border-line bg-paper px-3.5 font-ledger text-meta font-semibold text-ink-soft transition-colors duration-150 hover:border-ink hover:text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
                >
                  {altitudeFt / 1000}k
                </button>
              ))}
            </div>
          </div>
        </Field>

        <Field label="Deploy altitude (ft)" field="deployAltitudeFt" error={state.fieldErrors.deployAltitudeFt}>
          <input {...fieldProps('deployAltitudeFt')} type="number" inputMode="numeric" step={500} />
          <p className="mt-2 text-meta text-ink-soft">
            Where you pulled. Canopy must be open by <span className="font-ledger">{minimumOpeningHeightFt[licence].toLocaleString('en-GB')} ft</span>.
          </p>
        </Field>
        <Field label="Delay (seconds)" field="delaySeconds" error={state.fieldErrors.delaySeconds}>
          <input {...fieldProps('delaySeconds')} type="number" inputMode="numeric" />
          {estimatedDelay !== null && values.delaySeconds === '' ? (
            <button
              type="button"
              onClick={() => setField('delaySeconds', String(estimatedDelay))}
              className="mt-2 text-meta font-semibold text-ink-soft underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink"
            >
              Use about {estimatedDelay} s for these heights
            </button>
          ) : null}
        </Field>

        <Field label="Aircraft" field="aircraft" error={state.fieldErrors.aircraft}>
          <input {...fieldProps('aircraft')} type="text" list="aircraft-suggestions" autoComplete="off" />
          <datalist id="aircraft-suggestions">
            {aircraftSuggestions.map((aircraft) => (
              <option key={aircraft} value={aircraft} />
            ))}
          </datalist>
        </Field>
        <Field label="Canopy size (ft²)" field="canopySizeFt2" error={state.fieldErrors.canopySizeFt2}>
          <input {...fieldProps('canopySizeFt2')} type="number" inputMode="numeric" />
        </Field>

        <OptionPicker
          legend="Tags"
          name="tagIds"
          groups={tagCategories.map((category) => ({ label: tagCategoryLabels[category], options: tags.filter((tag) => tag.category === category) }))}
          selectedIds={selectedTagIds}
          onToggle={toggleTag}
          carriedOverNames={carriedOverTagNames}
          emptyHint={
            <>
              No tags yet. Add the starter set in{' '}
              <Link href="/settings#tags" className="font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
                Settings
              </Link>
              , then come back.
            </>
          }
        />
        <OptionPicker
          legend="Gear"
          name="equipmentIds"
          groups={[{ label: null, options: equipment }]}
          selectedIds={selectedEquipmentIds}
          onToggle={toggleEquipment}
          carriedOverNames={carriedOverEquipmentNames}
          emptyHint={
            <>
              No gear yet. Add what you own on the{' '}
              <Link href="/gear#add" className="font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
                Gear
              </Link>{' '}
              page.
            </>
          }
        />

        <Field label="What happened" field="description" error={state.fieldErrors.description} wide>
          <textarea {...fieldProps('description')} rows={4} placeholder="Dive plan, what went well, what to work on" />
        </Field>
        <Field label="Signed off by" field="authoriser" error={state.fieldErrors.authoriser} wide>
          <input {...fieldProps('authoriser')} type="text" autoComplete="off" placeholder="Instructor or witness" className="font-signature" />
        </Field>
      </div>

      <div className="mt-8 flex flex-col gap-3" aria-live="polite">
        {deployWarning ? (
          <p className="flex items-center gap-2.5 rounded-control border border-warn/35 bg-warn-soft px-4 py-3 font-semibold text-warn">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{deployWarning}</span>
          </p>
        ) : null}
        {stillMissing.length > 0 ? (
          <p className="text-meta text-ink-soft">
            Not filled in yet: {stillMissing.map((field) => missingFieldNames[field]).join(', ')}. You can save now and add them later.
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSaving}
        className="mt-6 inline-flex min-h-14 w-full items-center justify-center rounded-control bg-ink px-7 text-title font-semibold text-paper transition-colors duration-150 hover:bg-ink-soft disabled:opacity-60 sm:w-auto sm:min-w-72"
      >
        {isSaving ? 'Saving…' : `Save jump ${values.jumpNumber || ''}`.trim()}
      </button>
    </form>
  )
}

function Field({ label, field, error, wide = false, children }: { label: string; field: JumpFormField; error?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? 'sm:col-span-2' : ''}>
      <label htmlFor={field} className="mb-1.5 block text-meta font-semibold text-ink-soft">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${field}-error`} className="mt-1.5 text-meta font-semibold text-warn">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function toggled(current: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(current)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

type OptionPickerProps = {
  legend: string
  name: string
  groups: ReadonlyArray<{ label: string | null; options: ReadonlyArray<{ id: string; kind?: EquipmentKind; name: string; hint?: string }> }>
  selectedIds: ReadonlySet<string>
  onToggle: (id: string) => void
  carriedOverNames: readonly string[]
  emptyHint: ReactNode
}

function OptionPicker({ legend, name, groups, selectedIds, onToggle, carriedOverNames, emptyHint }: OptionPickerProps) {
  const groupsWithOptions = groups.filter((group) => group.options.length > 0)
  return (
    <fieldset className="sm:col-span-2 border-t border-line pt-5">
      <legend className="mb-3 block text-meta font-semibold text-ink-soft">{legend}</legend>
      {groupsWithOptions.length === 0 ? (
        <p className="text-meta text-ink-soft">{emptyHint}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {groupsWithOptions.map((group) => (
            <div key={group.label ?? legend} role="group" aria-label={group.label ?? legend} className="flex flex-wrap items-center gap-2">
              {group.label ? (
                <span aria-hidden="true" className="w-full font-ledger text-meta text-ink-faint sm:w-28">
                  {group.label}
                </span>
              ) : null}
              {group.options.map((option) => {
                const checked = selectedIds.has(option.id)
                return (
                  <label
                    key={option.id}
                    className={`inline-flex min-h-11 cursor-pointer select-none items-center gap-2 whitespace-nowrap rounded-control border px-3.5 text-meta font-semibold transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-route ${
                      checked
                        ? 'border-ink bg-ink text-paper'
                        : 'border-line bg-paper text-ink-soft hover:border-ink hover:text-ink'
                    }`}
                  >
                    <input type="checkbox" name={name} value={option.id} checked={checked} onChange={() => onToggle(option.id)} className="sr-only" />
                    {option.kind ? (
                      <GearIcon kind={option.kind} className="h-4 w-4" />
                    ) : checked ? (
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                    <span>{option.name}</span>
                    {option.hint ? <span className={`font-normal ${checked ? 'text-paper/75' : 'text-ink-faint'}`}>{option.hint}</span> : null}
                  </label>
                )
              })}
            </div>
          ))}
        </div>
      )}
      {carriedOverNames.length > 0 ? <p className="mt-3 text-meta text-ink-soft">Carried over: {carriedOverNames.join(', ')}.</p> : null}
    </fieldset>
  )
}
