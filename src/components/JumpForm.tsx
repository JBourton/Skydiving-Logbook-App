'use client'

import Link from 'next/link'
import { useActionState, useState, type ReactNode } from 'react'
import { deployAltitudeWarning, minimumOpeningHeightFt } from '~/domain/deploy-altitude'
import { missingFields, type MissingJumpField } from '~/domain/jump-completeness'
import { estimateFreefallSeconds } from '~/domain/logbook-insights'
import type { LicenceLevel } from '~/domain/progression'
import { type Tag, tagCategories } from '~/domain/tag'
import { tagCategoryLabels } from '~/lib/format'
import { emptyJumpFormState, type JumpFormField, type JumpFormState, type JumpFormValues } from '~/lib/form-state'

const formSettings = {
  // the heights most UK loads go to, so the common case is 1 tap rather than 5 keystrokes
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
  dropZones: ReadonlyArray<{ id: string; name: string; country: string }>
  aircraftSuggestions: readonly string[]
  prefilledFromJumpNumber: number | null
  /** which opening-height minimum the deploy warning uses; A until the licence is stored */
  licence?: LicenceLevel
  /** every tag the user has, for the picker */
  tags: readonly TagOption[]
  /** ticked when the form opens: carried over for a new jump, or the jump's own tags when editing */
  initialTagIds: readonly string[]
  carriedOverTagNames?: readonly string[]
}

export type TagOption = Pick<Tag, 'id' | 'name' | 'category'>

function toNumberOrNull(value: string): number | null {
  return value.trim() === '' || Number.isNaN(Number(value)) ? null : Number(value)
}

export function JumpForm({ action, initialValues, dropZones, aircraftSuggestions, prefilledFromJumpNumber, licence = 'A', tags, initialTagIds, carriedOverTagNames = [] }: JumpFormProps) {
  const [state, formAction, isSaving] = useActionState(action, emptyJumpFormState)
  const [values, setValues] = useState(initialValues)
  // controlled like every other field, because React resets uncontrolled inputs after each submit
  const [selectedTagIds, setSelectedTagIds] = useState(() => new Set(initialTagIds))
  const toggleTag = (tagId: string) =>
    setSelectedTagIds((current) => {
      const next = new Set(current)
      if (next.has(tagId)) next.delete(tagId)
      else next.add(tagId)
      return next
    })
  const setField = (field: JumpFormField, value: string) => setValues((current) => ({ ...current, [field]: value }))

  const exitFt = toNumberOrNull(values.exitAltitudeFt)
  const deployFt = toNumberOrNull(values.deployAltitudeFt)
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
        <p className="mb-6 text-meta text-ink-soft">Drop zone, aircraft, heights & canopy are carried over from jump {prefilledFromJumpNumber}.</p>
      ) : null}

      {state.formError ? (
        <p role="alert" className="mb-6 rounded-control bg-warn-soft px-4 py-3 font-bold text-warn">
          {state.formError}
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
            {dropZones.map((dropZone) => (
              <option key={dropZone.id} value={dropZone.id}>
                {dropZone.name}, {dropZone.country}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Exit altitude (ft)" field="exitAltitudeFt" error={state.fieldErrors.exitAltitudeFt} wide>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input {...fieldProps('exitAltitudeFt')} type="number" inputMode="numeric" step={500} className="sm:max-w-48" />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Common exit altitudes">
              {formSettings.quickExitAltitudesFt.map((altitudeFt) => (
                <button
                  key={altitudeFt}
                  type="button"
                  onClick={() => setField('exitAltitudeFt', String(altitudeFt))}
                  aria-pressed={exitFt === altitudeFt}
                  className="min-h-12 rounded-full bg-haze px-4 font-bold text-ink-soft hover:bg-haze-strong aria-pressed:bg-ink aria-pressed:text-paper"
                >
                  {altitudeFt / 1000}k
                </button>
              ))}
            </div>
          </div>
        </Field>

        <Field label="Deploy altitude (ft)" field="deployAltitudeFt" error={state.fieldErrors.deployAltitudeFt}>
          <input {...fieldProps('deployAltitudeFt')} type="number" inputMode="numeric" step={500} />
          <p className="mt-2 text-meta text-ink-soft">Where you pulled. The canopy has to be fully open by {minimumOpeningHeightFt[licence].toLocaleString('en-GB')} ft.</p>
        </Field>
        <Field label="Delay (seconds)" field="delaySeconds" error={state.fieldErrors.delaySeconds}>
          <input {...fieldProps('delaySeconds')} type="number" inputMode="numeric" />
          {estimatedDelay !== null && values.delaySeconds === '' ? (
            <button type="button" onClick={() => setField('delaySeconds', String(estimatedDelay))} className="mt-2 text-meta font-bold text-ink-soft underline decoration-2 underline-offset-4">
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

        <TagPicker tags={tags} selectedTagIds={selectedTagIds} onToggle={toggleTag} carriedOverTagNames={carriedOverTagNames} />

        <Field label="What happened" field="description" error={state.fieldErrors.description} wide>
          <textarea {...fieldProps('description')} rows={4} placeholder="Dive plan, what went well, what to work on" />
        </Field>
        <Field label="Signed off by" field="authoriser" error={state.fieldErrors.authoriser} wide>
          <input {...fieldProps('authoriser')} type="text" autoComplete="off" placeholder="Instructor or witness" />
        </Field>
      </div>

      <div className="mt-8 flex flex-col gap-3" aria-live="polite">
        {deployWarning ? <p className="rounded-control bg-warn-soft px-4 py-3 font-bold text-warn">{deployWarning}</p> : null}
        {stillMissing.length > 0 ? (
          <p className="text-meta text-ink-soft">
            Not filled in yet: {stillMissing.map((field) => missingFieldNames[field]).join(', ')}. You can save now & add them later.
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSaving}
        className="mt-6 min-h-16 w-full rounded-control bg-ink px-6 text-title font-bold text-paper hover:bg-ink-soft disabled:opacity-60 sm:w-auto sm:min-w-72"
      >
        {isSaving ? 'Saving…' : `Save jump ${values.jumpNumber || ''}`.trim()}
      </button>
    </form>
  )
}

function Field({ label, field, error, wide = false, children }: { label: string; field: JumpFormField; error?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? 'sm:col-span-2' : ''}>
      <label htmlFor={field} className="mb-2 block text-meta text-ink-soft">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${field}-error`} className="mt-2 text-meta font-bold text-warn">
          {error}
        </p>
      ) : null}
    </div>
  )
}

type TagPickerProps = {
  tags: readonly TagOption[]
  selectedTagIds: ReadonlySet<string>
  onToggle: (tagId: string) => void
  carriedOverTagNames: readonly string[]
}

// each tag is a real checkbox hidden inside a chip, so it still works with a keyboard & a screen reader
function TagPicker({ tags, selectedTagIds, onToggle, carriedOverTagNames }: TagPickerProps) {
  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-2 block text-meta text-ink-soft">Tags</legend>
      {tags.length === 0 ? (
        <p className="text-meta text-ink-soft">
          No tags yet. Add the starter set in{' '}
          <Link href="/settings#tags" className="font-bold text-ink underline decoration-2 underline-offset-4">
            Settings
          </Link>
          , then come back.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {tagCategories.map((category) => {
            const tagsInCategory = tags.filter((tag) => tag.category === category)
            if (tagsInCategory.length === 0) return null
            return (
              <div key={category} role="group" aria-label={tagCategoryLabels[category]} className="flex flex-wrap items-center gap-2">
                <span aria-hidden="true" className="w-full text-meta text-ink-faint sm:w-24">
                  {tagCategoryLabels[category]}
                </span>
                {tagsInCategory.map((tag) => (
                  <label
                    key={tag.id}
                    className="inline-flex min-h-11 cursor-pointer select-none items-center rounded-full bg-haze px-4 font-bold text-ink-soft hover:bg-haze-strong has-checked:bg-ink has-checked:text-paper has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-route"
                  >
                    <input type="checkbox" name="tagIds" value={tag.id} checked={selectedTagIds.has(tag.id)} onChange={() => onToggle(tag.id)} className="sr-only" />
                    {tag.name}
                  </label>
                ))}
              </div>
            )
          })}
        </div>
      )}
      {carriedOverTagNames.length > 0 ? <p className="mt-3 text-meta text-ink-soft">Ticked from your last jump: {carriedOverTagNames.join(', ')}.</p> : null}
    </fieldset>
  )
}
