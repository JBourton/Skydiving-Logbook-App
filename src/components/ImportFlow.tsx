'use client'

import { AlertTriangle, Camera } from 'lucide-react'
import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import { DropZoneRequester } from '~/components/DropZoneRequester'
import { Button } from '~/components/Primitives'
import { deployAltitudeWarning } from '~/domain/deploy-altitude'
import { missingFields } from '~/domain/jump-completeness'
import { estimateFreefallSeconds } from '~/domain/logbook-insights'
import { type LicenceAward, licenceOn } from '~/domain/qualification'
import { type DropZoneOption, type DropZoneRequestResult, emptyReviewSaveState, type JumpFormField, type JumpFormValues, type PageReadResult, type ReviewSaveState } from '~/lib/form-state'
import { shrinkPagePhoto } from '~/lib/shrink-page-photo'

// the scan screen (ADR 0005): choose a photo, have it read, then check every jump against the photo
// before any of it is saved. The photo's shrunk here in the browser 1st, which is what lets it through to the server

type ReviewDraft = { position: number; keep: boolean; values: JumpFormValues; dropZoneWritten: string | null }

/** A page that's been read: its record's id, the photo to check against & the jumps read off it. */
type ReadPage = { pageId: string; photoUrl: string; drafts: ReviewDraft[] }

type ImportFlowProps = {
  canReadPages: boolean
  isDemo: boolean
  dropZones: readonly DropZoneOption[]
  readPage: (formData: FormData) => Promise<PageReadResult>
  discardPage: (pageId: string) => Promise<void>
  requestDropZone: (details: { name: string; country: string }) => Promise<DropZoneRequestResult>
  action: (state: ReviewSaveState, formData: FormData) => Promise<ReviewSaveState>
  licenceHistory: readonly LicenceAward[]
}

const readProblems: Record<Exclude<PageReadResult['outcome'], 'read'> | 'could-not-open', string> = {
  'could-not-open': "That photo couldn't be opened here. Try taking it again, or choose a JPEG.",
  'not-a-photo': "That doesn't look like a photo of a page. Try another one.",
  'nothing-read': 'No jumps could be read from that photo. A flat, well-lit page that fills the photo reads best.',
  'not-connected': "Reading pages needs the page reader, which isn't connected yet.",
  busy: 'The page reader is busy, or its free allowance has run out for now. Try again in a few minutes.',
  failed: "The page couldn't be read just now. Try again in a minute.",
}

// shared by every jump without errors, so it's the same object each render & DraftReview only reacts to real ones
const noErrors: Partial<Record<JumpFormField, string>> = {}

function numberOrNull(value: string): number | null {
  return value.trim() === '' || Number.isNaN(Number(value)) ? null : Number(value)
}

function likelyMisreadDeploy(deployFt: number | null): number | null {
  if (deployFt === null || deployFt >= 1000) return null
  const corrected = deployFt * 10
  return corrected >= 2000 && corrected <= 6000 ? corrected : null
}

type Check = { tone: 'warn' | 'caution'; message: string; fix?: { label: string; field: JumpFormField; value: string } }

function checksFor(draft: ReviewDraft, previousNumber: number | null, licenceHistory: readonly LicenceAward[]): Check[] {
  const { values } = draft
  const checks: Check[] = []
  const exitFt = numberOrNull(values.exitAltitudeFt)
  const deployFt = numberOrNull(values.deployAltitudeFt)

  if (values.jumpNumber === '') {
    const suggestion = previousNumber === null ? undefined : { label: `Use ${previousNumber + 1}`, field: 'jumpNumber' as const, value: String(previousNumber + 1) }
    checks.push({ tone: 'caution', message: "Couldn't read the jump number", fix: suggestion })
  }
  const misread = likelyMisreadDeploy(deployFt)
  // judged by the licence held on the draft's own date, & a draft without a date gets the strictest rules
  const warning = deployAltitudeWarning(deployFt, licenceOn(licenceHistory, values.date))
  if (warning) {
    checks.push({ tone: 'warn', message: warning, fix: misread ? { label: `Change to ${misread.toLocaleString('en-GB')} ft`, field: 'deployAltitudeFt', value: String(misread) } : undefined })
  }
  const missing = missingFields({ exitAltitudeFt: exitFt, deployAltitudeFt: deployFt, delaySeconds: numberOrNull(values.delaySeconds), dropZoneId: values.dropZoneId || null })
  if (missing.includes('delaySeconds')) {
    const estimate = exitFt !== null && deployFt !== null ? estimateFreefallSeconds(exitFt, deployFt) : null
    checks.push({ tone: 'caution', message: 'No delay written down', fix: estimate ? { label: `Use about ${estimate} s`, field: 'delaySeconds', value: String(estimate) } : undefined })
  }
  // the page names a drop zone that isn't in the list, so it's picked or requested by hand
  if (draft.dropZoneWritten && values.dropZoneId === '') checks.push({ tone: 'caution', message: `The page says "${draft.dropZoneWritten}", which isn't in your drop zones` })
  return checks
}

export function ImportFlow({ canReadPages, isDemo, dropZones, readPage, discardPage, requestDropZone, action, licenceHistory }: ImportFlowProps) {
  const [page, setPage] = useState<ReadPage | null>(null)
  const currentStep = page ? 2 : 1

  return (
    <div className="mt-6">
      <ol aria-label="Steps" className="flex flex-wrap gap-x-6 gap-y-2 border-b border-line pb-4 font-ledger text-meta">
        {['Add a photo', 'Check each jump', 'Save to your logbook'].map((label, index) => (
          <li key={label} aria-current={index + 1 === currentStep ? 'step' : undefined} className="text-ink-soft aria-[current=step]:font-semibold aria-[current=step]:text-ink">
            {index + 1}. {label}
          </li>
        ))}
      </ol>

      {page ? (
        <PageReview key={page.pageId} page={page} dropZones={dropZones} discardPage={discardPage} requestDropZone={requestDropZone} action={action} licenceHistory={licenceHistory} onStartAgain={() => setPage(null)} />
      ) : (
        <PhotoPicker canReadPages={canReadPages} isDemo={isDemo} readPage={readPage} onRead={setPage} />
      )}
    </div>
  )
}

type PhotoPickerProps = { canReadPages: boolean; isDemo: boolean; readPage: ImportFlowProps['readPage']; onRead: (page: ReadPage) => void }

function PhotoPicker({ canReadPages, isDemo, readPage, onRead }: PhotoPickerProps) {
  const [chosen, setChosen] = useState<{ file: File; previewUrl: string } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [isReading, startReading] = useTransition()

  const choose = (file: File | undefined) => {
    if (chosen) URL.revokeObjectURL(chosen.previewUrl)
    setProblem(null)
    setChosen(file ? { file, previewUrl: URL.createObjectURL(file) } : null)
  }

  const readChosenPage = () =>
    startReading(async () => {
      if (!chosen) return
      setProblem(null)
      const shrunk = await shrinkPagePhoto(chosen.file).catch(() => null)
      if (!shrunk) {
        setProblem(readProblems['could-not-open'])
        return
      }
      const formData = new FormData()
      formData.set('photo', new File([shrunk], 'logbook-page.jpg', { type: shrunk.type }))
      // a dropped connection rejects, which reads the same as any other failure from here
      const result = await readPage(formData).catch((): PageReadResult => ({ outcome: 'failed' }))
      if (result.outcome !== 'read') {
        setProblem(readProblems[result.outcome])
        return
      }
      URL.revokeObjectURL(chosen.previewUrl)
      const drafts = result.drafts.map((draft, position) => ({ position, keep: true, values: draft.values, dropZoneWritten: draft.dropZoneWritten }))
      onRead({ pageId: result.pageId, photoUrl: URL.createObjectURL(shrunk), drafts })
    })

  return (
    <div className="mt-8 max-w-[40rem]">
      <label className="flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-panel border border-dashed border-line bg-haze px-6 py-5 text-center transition-colors hover:border-ink">
        {chosen ? (
          <img src={chosen.previewUrl} alt="The photo you chose" className="max-h-72 rounded-control border border-line object-contain" />
        ) : (
          <Camera className="h-6 w-6 text-ink-soft" aria-hidden="true" />
        )}
        <span className="font-serif text-title font-semibold text-ink">{chosen ? 'Choose a different photo' : 'Choose a photo of a logbook page'}</span>
        <span className="text-meta text-ink-soft">On a phone this opens the camera. A flat, well-lit page reads best.</span>
        <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={isReading} onChange={(event) => choose(event.target.files?.[0])} />
      </label>
      <button type="button" onClick={readChosenPage} disabled={!canReadPages || !chosen || isReading} className="mt-6 min-h-12 rounded-control bg-ink px-6 font-semibold text-paper disabled:opacity-45">
        {isReading ? 'Reading the page…' : 'Read page'}
      </button>
      {isReading ? (
        <p role="status" className="mt-3 text-meta text-ink-soft">
          This can take up to a minute.
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="mt-3 flex items-start gap-2 text-meta font-semibold text-warn">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{problem}</span>
        </p>
      ) : null}
      {!canReadPages ? <p className="mt-3 text-meta text-ink-soft">{readProblems['not-connected']}</p> : null}
      {canReadPages && isDemo ? <p className="mt-3 text-meta text-ink-soft">This is the demo, so any photo reads as the same sample page.</p> : null}
    </div>
  )
}

type PageReviewProps = Pick<ImportFlowProps, 'dropZones' | 'discardPage' | 'requestDropZone' | 'action' | 'licenceHistory'> & { page: ReadPage; onStartAgain: () => void }

function PageReview({ page, dropZones, discardPage, requestDropZone, action, licenceHistory, onStartAgain }: PageReviewProps) {
  const [state, formAction, isSaving] = useActionState(action, emptyReviewSaveState)
  const [drafts, setDrafts] = useState(page.drafts)
  const [dropZoneOptions, setDropZoneOptions] = useState(dropZones)
  const [isConfirmingStartAgain, setIsConfirmingStartAgain] = useState(false)
  const [isDiscarding, startDiscarding] = useTransition()
  const saveProblemRef = useRef<HTMLParagraphElement>(null)
  const keptDrafts = drafts.filter((draft) => draft.keep)

  // the save button sticks to the bottom of the screen, so on a phone the message can be a long way above it.
  // Moving focus there scrolls it into view, & every refused save is a new state, so it happens each time.
  useEffect(() => {
    if (state.formError) saveProblemRef.current?.focus()
  }, [state])

  const updateDraft = (position: number, change: Partial<ReviewDraft> | { field: JumpFormField; value: string }) =>
    setDrafts((current) =>
      current.map((draft) => {
        if (draft.position !== position) return draft
        return 'field' in change ? { ...draft, values: { ...draft.values, [change.field]: change.value } } : { ...draft, ...change }
      }),
    )

  // a drop zone requested from 1 jump joins every jump's list, & is picked for the jump it was asked from
  const pickRequestedDropZone = (position: number, dropZone: DropZoneOption) => {
    setDropZoneOptions((current) => (current.some((option) => option.id === dropZone.id) ? current : [...current, dropZone].sort((a, b) => a.name.localeCompare(b.name))))
    updateDraft(position, { field: 'dropZoneId', value: dropZone.id })
  }

  // nothing from this page has been saved, so its photo & record go too
  const startAgain = () =>
    startDiscarding(async () => {
      await discardPage(page.pageId)
      URL.revokeObjectURL(page.photoUrl)
      onStartAgain()
    })

  return (
    <form action={formAction} className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <input type="hidden" name="pageId" value={page.pageId} />
      <input type="hidden" name="drafts" value={JSON.stringify(keptDrafts.map(({ position, values }) => ({ position, values })))} />
      <div className="lg:sticky lg:top-6 lg:self-start">
        <a href={page.photoUrl} target="_blank" rel="noreferrer" className="block">
          <img src={page.photoUrl} alt="Your photo of the logbook page" className="max-h-[55vh] w-full rounded-panel border border-line bg-haze object-contain lg:max-h-none" />
        </a>
        <p className="mt-3 font-ledger text-meta text-ink-soft">Your photo. Tap it to open it full size.</p>
        {isConfirmingStartAgain ? (
          <div role="group" aria-labelledby="start-again-question" className="mt-4 rounded-panel border border-line bg-haze p-4">
            <p id="start-again-question" className="font-semibold text-ink">
              Throw this page away?
            </p>
            <p className="mt-1 text-meta text-ink-soft">The photo and the jumps read from it go, and nothing is saved.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <Button type="button" onClick={startAgain} disabled={isDiscarding}>
                {isDiscarding ? 'Throwing away…' : 'Throw it away'}
              </Button>
              <Button type="button" variant="quiet" onClick={() => setIsConfirmingStartAgain(false)}>
                Keep checking
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsConfirmingStartAgain(true)}
            className="mt-2 min-h-11 text-meta font-semibold text-ink-soft underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink"
          >
            Start again with another photo
          </button>
        )}
      </div>

      <div className="flex flex-col gap-5">
        {state.formError ? (
          <p ref={saveProblemRef} tabIndex={-1} role="alert" className="flex items-center gap-2.5 rounded-control border border-warn/35 bg-warn-soft px-4 py-3 font-semibold text-warn">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{state.formError}</span>
          </p>
        ) : null}
        {drafts.map((draft, index) => (
          <DraftReview
            key={draft.position}
            draft={draft}
            checks={checksFor(draft, numberOrNull(drafts[index - 1]?.values.jumpNumber ?? ''), licenceHistory)}
            errors={state.errorsByDraft[draft.position] ?? noErrors}
            dropZones={dropZoneOptions}
            requestDropZone={requestDropZone}
            onPickRequested={(dropZone) => pickRequestedDropZone(draft.position, dropZone)}
            onChange={(change) => updateDraft(draft.position, change)}
          />
        ))}
        <div className="sticky bottom-20 z-30 flex flex-col gap-2 border-t border-line bg-paper py-3 sm:flex-row sm:items-center md:bottom-0">
          <button
            type="submit"
            disabled={isSaving || keptDrafts.length === 0}
            className="min-h-14 rounded-control bg-ink px-7 text-title font-semibold text-paper transition-colors hover:bg-ink-soft disabled:opacity-50"
          >
            {isSaving ? 'Saving…' : `Save ${keptDrafts.length} ${keptDrafts.length === 1 ? 'jump' : 'jumps'}`}
          </button>
          {drafts.length > keptDrafts.length ? <p className="font-ledger text-meta text-ink-soft">{drafts.length - keptDrafts.length} left out</p> : null}
        </div>
      </div>
    </form>
  )
}

type DraftReviewProps = {
  draft: ReviewDraft
  checks: Check[]
  errors: Partial<Record<JumpFormField, string>>
  dropZones: readonly DropZoneOption[]
  requestDropZone: ImportFlowProps['requestDropZone']
  onPickRequested: (dropZone: DropZoneOption) => void
  onChange: (change: Partial<ReviewDraft> | { field: JumpFormField; value: string }) => void
}

function DraftReview({ draft, checks, errors, dropZones, requestDropZone, onPickRequested, onChange }: DraftReviewProps) {
  const hasErrors = Object.keys(errors).length > 0
  const needsAttention = checks.length > 0 || hasErrors
  const [isOpen, setIsOpen] = useState(needsAttention)
  // each jump on the page has its own picker, so each needs its own id for the label & for focus to come back to
  const dropZonePickerId = `dropZoneId-${draft.position}`

  // errors sit beside their fields, so a closed jump has to open for them to be seen
  useEffect(() => {
    if (Object.keys(errors).length > 0) setIsOpen(true)
  }, [errors])

  const input = (field: JumpFormField, label: string, type: 'number' | 'date' | 'text' = 'number', className = '') => (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-meta font-semibold text-ink-soft">{label}</span>
      <input
        type={type}
        inputMode={type === 'number' ? 'numeric' : undefined}
        value={draft.values[field]}
        onChange={(event) => onChange({ field, value: event.target.value })}
        aria-invalid={errors[field] ? true : undefined}
      />
      {errors[field] ? <span className="mt-1 block text-meta font-semibold text-warn">{errors[field]}</span> : null}
    </label>
  )

  return (
    <article className={`rounded-panel border px-5 py-4 ${draft.keep ? 'border-line bg-paper' : 'border-dashed border-line bg-haze/50 opacity-75'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={draft.keep} onChange={(event) => onChange({ keep: event.target.checked })} className="h-5 w-5 accent-[var(--ink)]" />
          <span className="font-ledger text-title font-semibold text-ink">{draft.values.jumpNumber ? `Jump ${draft.values.jumpNumber}` : 'Jump number unreadable'}</span>
        </label>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          className="min-h-11 rounded-control px-3 text-meta font-semibold text-ink-soft underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink"
        >
          {isOpen ? 'Done' : needsAttention ? 'Check' : 'Edit'}
        </button>
      </div>
      <p className={`text-meta ${needsAttention ? 'font-semibold text-caution' : 'text-ink-soft'}`}>
        {checks.length > 0 ? `${checks.length} ${checks.length === 1 ? 'thing' : 'things'} to check` : hasErrors ? 'Needs another look' : 'Looks complete'}
      </p>

      {checks.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-2">
          {checks.map((check) => (
            <li
              key={check.message}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-control border px-3.5 py-2.5 ${
                check.tone === 'warn' ? 'border-warn/35 bg-warn-soft text-warn' : 'border-caution/35 bg-caution-soft text-caution'
              }`}
            >
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {check.message}
              </span>
              {check.fix ? (
                <button
                  type="button"
                  onClick={() => check.fix && onChange({ field: check.fix.field, value: check.fix.value })}
                  className="min-h-10 rounded-control border border-line bg-paper px-3.5 text-meta font-semibold text-ink hover:border-ink"
                >
                  {check.fix.label}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {isOpen ? (
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 md:grid-cols-4">
          {input('jumpNumber', 'Jump number', 'number', 'col-span-2 sm:col-span-1')}
          {input('date', 'Date', 'date', 'col-span-2 sm:col-span-1')}
          <div className="col-span-2">
            <label htmlFor={dropZonePickerId} className="mb-1.5 block text-meta font-semibold text-ink-soft">
              Drop zone
            </label>
            <select id={dropZonePickerId} value={draft.values.dropZoneId} onChange={(event) => onChange({ field: 'dropZoneId', value: event.target.value })} aria-invalid={errors.dropZoneId ? true : undefined}>
              <option value="">Not recorded</option>
              {dropZones.map((dropZone) => (
                <option key={dropZone.id} value={dropZone.id}>
                  {`${dropZone.name}, ${dropZone.country}${dropZone.isVerified ? '' : ' (waiting to be checked)'}`}
                </option>
              ))}
            </select>
            {draft.dropZoneWritten ? <p className="mt-1.5 text-meta text-ink-soft">The page says &quot;{draft.dropZoneWritten}&quot;</p> : null}
            {errors.dropZoneId ? <span className="mt-1 block text-meta font-semibold text-warn">{errors.dropZoneId}</span> : null}
            <DropZoneRequester requestDropZone={requestDropZone} dropZones={dropZones} onPicked={onPickRequested} initialName={draft.dropZoneWritten ?? ''} pickerId={dropZonePickerId} />
          </div>
          {input('exitAltitudeFt', 'Exit (ft)')}
          {input('deployAltitudeFt', 'Deploy (ft)')}
          {input('delaySeconds', 'Delay (s)')}
          {input('canopySizeFt2', 'Canopy (ft²)')}
          {input('description', 'What happened', 'text', 'col-span-2 md:col-span-4')}
        </div>
      ) : (
        <p className="mt-2 truncate text-ink-soft">{draft.values.description || 'No notes'}</p>
      )}
    </article>
  )
}
