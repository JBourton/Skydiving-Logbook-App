'use client'

import { Check } from 'lucide-react'
import { type KeyboardEvent, useId, useState, useTransition } from 'react'
import { Button } from '~/components/Primitives'
import { dropZoneRequestSettings } from '~/domain/drop-zone'
import type { DropZoneOption, DropZoneRequestResult } from '~/lib/form-state'

// "Not listed? Request it" under the jump form's drop zone picker (ADR 0004). It lives inside the jump
// form, so its inputs have no name & never post with the jump, & Enter sends the request, not the jump.

type DropZoneRequesterProps = {
  requestDropZone: (details: { name: string; country: string }) => Promise<DropZoneRequestResult>
  dropZones: readonly DropZoneOption[]
  onPicked: (dropZone: DropZoneOption) => void
  /** the name to start from, such as what a scanned page says */
  initialName?: string
  /** the picker to move back to once a drop zone is picked, where a page has more than 1 */
  pickerId?: string
}

// the country used most often comes 1st, so the usual one is already filled in
function countriesByUse(dropZones: readonly DropZoneOption[]): string[] {
  const timesUsed = new Map<string, number>()
  for (const dropZone of dropZones) timesUsed.set(dropZone.country, (timesUsed.get(dropZone.country) ?? 0) + 1)
  return [...timesUsed.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([country]) => country)
}

function pickedMessage(result: DropZoneRequestResult | null): string | null {
  if (result?.outcome === 'requested') return `Requested ${result.dropZone.name} and picked it for this jump. Only you can see it until it's been checked.`
  if (result?.outcome === 'already-listed') return `${result.dropZone.name} is already in the list, so it's picked for this jump.`
  return null
}

export function DropZoneRequester({ requestDropZone, dropZones, onPicked, initialName = '', pickerId = 'dropZoneId' }: DropZoneRequesterProps) {
  const countries = countriesByUse(dropZones)
  const [isOpen, setIsOpen] = useState(false)
  const [name, setName] = useState(initialName)
  const [country, setCountry] = useState(countries[0] ?? '')
  const [result, setResult] = useState<DropZoneRequestResult | null>(null)
  const [isRequesting, startRequesting] = useTransition()
  const panelId = useId()

  const sendRequest = () => {
    if (isRequesting) return
    startRequesting(async () => {
      const requestResult = await requestDropZone({ name, country })
      setResult(requestResult)
      if (requestResult.outcome !== 'requested' && requestResult.outcome !== 'already-listed') return
      onPicked(requestResult.dropZone)
      setIsOpen(false)
      setName('')
      // back to the picker, which now shows the drop zone just picked
      document.getElementById(pickerId)?.focus()
    })
  }

  const sendOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    sendRequest()
  }

  const fieldErrors = result?.outcome === 'invalid' ? result.fieldErrors : {}
  const picked = pickedMessage(result)

  if (!isOpen) {
    return (
      <div className="mt-2">
        {picked ? (
          <p role="status" className="mb-1.5 flex items-start gap-2 text-meta text-ink">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{picked}</span>
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => {
            setIsOpen(true)
            setResult(null)
          }}
          className="text-meta font-semibold text-ink-soft underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink"
        >
          Not listed? Request it
        </button>
      </div>
    )
  }

  return (
    <div role="group" aria-labelledby={`${panelId}-title`} className="mt-3 rounded-panel border border-line bg-haze p-4">
      <p id={`${panelId}-title`} className="font-semibold text-ink">
        Request a drop zone
      </p>
      <p className="mt-1 text-meta text-ink-soft">It's saved and picked for this jump straight away. Only you can see it until it's been checked.</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${panelId}-name`} className="mb-1.5 block text-meta font-semibold text-ink-soft">
            Name
          </label>
          <input
            id={`${panelId}-name`}
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={sendOnEnter}
            autoComplete="off"
            autoFocus
            maxLength={dropZoneRequestSettings.maxNameLength}
            aria-invalid={fieldErrors.name ? true : undefined}
            aria-describedby={fieldErrors.name ? `${panelId}-name-error` : undefined}
          />
          {fieldErrors.name ? (
            <p id={`${panelId}-name-error`} className="mt-1.5 text-meta font-semibold text-caution">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>
        <div>
          <label htmlFor={`${panelId}-country`} className="mb-1.5 block text-meta font-semibold text-ink-soft">
            Country
          </label>
          <input
            id={`${panelId}-country`}
            type="text"
            list={`${panelId}-countries`}
            value={country}
            onChange={(event) => setCountry(event.target.value)}
            onKeyDown={sendOnEnter}
            autoComplete="off"
            maxLength={dropZoneRequestSettings.maxCountryLength}
            aria-invalid={fieldErrors.country ? true : undefined}
            aria-describedby={fieldErrors.country ? `${panelId}-country-error` : undefined}
          />
          <datalist id={`${panelId}-countries`}>
            {countries.map((knownCountry) => (
              <option key={knownCountry} value={knownCountry} />
            ))}
          </datalist>
          {fieldErrors.country ? (
            <p id={`${panelId}-country-error`} className="mt-1.5 text-meta font-semibold text-caution">
              {fieldErrors.country}
            </p>
          ) : null}
        </div>
      </div>

      {result?.outcome === 'limit-reached' ? (
        <p role="alert" className="mt-3 text-meta font-semibold text-caution">
          You've made {result.maxRequestsPerDay} requests in the last day, which is the most there can be. Try again tomorrow.
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" onClick={sendRequest} disabled={isRequesting}>
          {isRequesting ? 'Requesting…' : 'Request drop zone'}
        </Button>
        <Button type="button" variant="quiet" onClick={() => setIsOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
