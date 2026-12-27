import { Download } from 'lucide-react'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import {
  addStarterTagsAction,
  createTagAction,
  deleteTagAction,
  recordQualificationAction,
  removeQualificationAction,
  renameTagAction,
  retireTagsAction,
  sendDropZoneRequestsAgainAction,
  setTagRetiredAction,
} from '~/app/(app)/settings/actions'
import { signOutAction } from '~/app/(marketing)/login/actions'
import { PWAInstallButton } from '~/components/PWAInstall'
import { PageHeader, Section, TextLink } from '~/components/Primitives'
import { ThemeToggle } from '~/components/ThemeToggle'
import { type DropZoneRequest, unsentRequests } from '~/domain/drop-zone'
import { gradeCodes, gradeNames, isGradeCode, licenceCodes, prerequisiteWarnings } from '~/domain/progression'
import type { Qualification } from '~/domain/qualification'
import { type Tag, tagCategories } from '~/domain/tag'
import { missingStarterTags, tagRuleSettings, tagsToSuggestRetiring } from '~/domain/tag-rules'
import { getCurrentUserLabel } from '~/lib/current-user'
import { formatDate, pluralise, tagCategoryLabels } from '~/lib/format'
import { type LogbookView, loadLogbook, progressionSnapshotFor, signedOnJumpText, tagLastUsedOn } from '~/lib/logbook-view'
import { getServices } from '~/lib/services'

export const metadata: Metadata = { title: 'Settings' }

// I leave whitespace-nowrap off here, so a long label wraps on a phone rather than pushing the page sideways
const quietButton =
  'inline-flex min-h-12 items-center gap-2 rounded-control border border-line bg-paper px-5 py-2 font-semibold text-ink transition-colors hover:border-ink hover:bg-haze'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const tagStatus = String((Array.isArray(params.tags) ? params.tags[0] : params.tags) ?? '')
  const licenceStatus = String((Array.isArray(params.licence) ? params.licence[0] : params.licence) ?? '')
  const requestStatus = String((Array.isArray(params.requests) ? params.requests[0] : params.requests) ?? '')
  const view = await loadLogbook()
  const dropZoneRequests = await getServices().dropZoneRepository.listRequestsBy(view.userId)
  const theme = (await cookies()).get('theme')?.value === 'dark' ? 'dark' : 'light'

  return (
    <>
      <PageHeader title="Settings" />

      <Section title="Appearance & app" description="Light paper is tuned for reading outdoors. Dark is there for the drive home.">
        <div className="flex flex-wrap items-center gap-3">
          <ThemeToggle initialTheme={theme} />
          <PWAInstallButton />
        </div>
      </Section>

      <LicenceSettings view={view} status={licenceStatus} />

      <TagSettings view={view} status={tagStatus} />

      <DropZoneRequestSettings requests={dropZoneRequests} status={requestStatus} />

      <Section title="Export & backup" description="Your logbook is yours. The JSON backup has every jump and the drop zones they reference.">
        <div className="flex flex-wrap gap-3">
          <a href="/api/export" download className={quietButton}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download JSON backup
          </a>
          <button type="button" disabled className={`${quietButton} opacity-45`}>
            British Skydiving PDF (beta, coming)
          </button>
          <button type="button" disabled className={`${quietButton} opacity-45`}>
            Currency reminders calendar (beta, coming)
          </button>
        </div>
      </Section>

      <AccountSettings isDemo={view.isDemo} />
    </>
  )
}

const licenceProblemMessages: Record<string, string> = {
  duplicate: 'You already hold that. To correct it, remove it and record it again.',
  invalid: 'Check the date and jump number, then try again.',
  'needs-a-date': 'Give the date it was awarded, or the number of the jump it was signed on.',
  'jump-not-found': "There's no jump with that number in your logbook.",
  'not-found': "That record doesn't exist any more.",
}

const licenceDoneMessages: Record<string, string> = {
  recorded: 'Recorded.',
  removed: 'Removed. If that was a correction, record it again with the right details.',
}

function licenceStatusMessage(status: string): { text: string; isProblem: boolean } | null {
  if (status in licenceProblemMessages) return { text: licenceProblemMessages[status], isProblem: true }
  if (status in licenceDoneMessages) return { text: licenceDoneMessages[status], isProblem: false }
  return null
}

function awardTitle(qualification: Qualification): string {
  return isGradeCode(qualification.code) ? `${qualification.code}, ${gradeNames[qualification.code]}` : `${qualification.code} licence`
}

function awardedLine(view: LogbookView, qualification: Qualification): string {
  const onJump = signedOnJumpText(view, qualification.jumpId)
  return `Awarded ${formatDate(qualification.awardedOn)}${qualification.awardedBy ? ` by ${qualification.awardedBy}` : ''}${onJump ? ` on ${onJump}` : ''}.`
}

function LicenceSettings({ view, status }: { view: LogbookView; status: string }) {
  const message = licenceStatusMessage(status)
  const snapshot = progressionSnapshotFor(view)
  const heldCodes = new Set<string>(view.qualifications.map((qualification) => qualification.code))
  const licencesToRecord = licenceCodes.filter((code) => !heldCodes.has(code))
  const gradesToRecord = gradeCodes.filter((code) => !heldCodes.has(code))

  return (
    <Section id="licence" title="Licence & grades" description="Copied from your British Skydiving licence card. Progress and currency are worked out from these.">
      {message ? (
        <p role="status" className={`mb-6 rounded-control border px-4 py-3 font-semibold ${message.isProblem ? 'border-caution/35 bg-caution-soft text-caution' : 'border-line bg-haze text-ink'}`}>
          {message.text}
        </p>
      ) : null}

      {view.qualifications.length > 0 ? (
        <ul className="max-w-[44rem] divide-y divide-line border-t border-line">
          {view.qualifications.map((qualification) => (
            <AwardRow key={qualification.id} view={view} qualification={qualification} missing={prerequisiteWarnings(qualification.code, snapshot).map((requirement) => requirement.label)} />
          ))}
        </ul>
      ) : (
        <p className="max-w-[44rem] text-ink-soft">Nothing recorded yet, so currency follows student rules, the strictest there are. Record your licence below and Today uses yours instead.</p>
      )}

      {licencesToRecord.length + gradesToRecord.length > 0 ? (
        <form action={recordQualificationAction} className="mt-8 grid max-w-[44rem] gap-3 sm:grid-cols-2 sm:items-end">
          <label>
            <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Licence or grade</span>
            <select name="code" required defaultValue="">
              <option value="" disabled>
                Choose one
              </option>
              {licencesToRecord.length > 0 ? (
                <optgroup label="Licences">
                  {licencesToRecord.map((code) => (
                    <option key={code} value={code}>
                      {code} licence
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {gradesToRecord.length > 0 ? (
                <optgroup label="Grades">
                  {gradesToRecord.map((code) => (
                    <option key={code} value={code}>
                      {code}, {gradeNames[code]}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </label>
          <label>
            <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Awarded on</span>
            <input type="date" name="awardedOn" max={view.today} />
          </label>
          <label>
            <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Jump it was signed on</span>
            <input type="number" name="jumpNumber" min={1} inputMode="numeric" />
          </label>
          <label>
            <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Signed by</span>
            <input type="text" name="awardedBy" maxLength={80} autoComplete="off" />
          </label>
          <p className="text-meta text-ink-soft sm:col-span-2">Lost the date? Leave it empty and give the jump it was signed on, and that jump's date is used.</p>
          <button type="submit" className="min-h-[3.125rem] rounded-control bg-ink px-6 font-semibold text-paper transition-colors hover:bg-ink-soft sm:justify-self-start">
            Record
          </button>
        </form>
      ) : null}
    </Section>
  )
}

// prerequisites warn & never block (ADR 0003), so anything the logbook can't see yet is noted quietly
// under the award instead of stopping it. Corrections are a remove & a fresh record, so that's all the row offers.
function AwardRow({ view, qualification, missing }: { view: LogbookView; qualification: Qualification; missing: string[] }) {
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-2 py-2 hover:bg-haze [&::-webkit-details-marker]:hidden">
          <span>
            <span className="font-semibold text-ink">{awardTitle(qualification)}</span>
            <span className="block text-meta text-ink-soft">{awardedLine(view, qualification)}</span>
            {missing.length > 0 ? <span className="block text-meta text-ink-soft">Not in your logbook yet: {missing.join(', ')}.</span> : null}
          </span>
          <span className="shrink-0 text-meta font-semibold text-ink-soft underline decoration-line underline-offset-4 group-open:no-underline">
            <span className="group-open:hidden">Edit</span>
            <span className="hidden group-open:inline">Close</span>
          </span>
        </summary>
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-panel border border-line bg-haze p-4">
          <p className="text-meta">To correct a date or signer, remove it and record it again.</p>
          <form action={removeQualificationAction.bind(null, qualification.id)}>
            <button type="submit" className="min-h-11 rounded-control border border-warn/35 bg-warn-soft px-5 font-semibold text-warn">
              Remove
            </button>
          </form>
        </div>
      </details>
    </li>
  )
}

const tagProblemMessages: Record<string, string> = {
  'duplicate-name': 'You already have a tag with that name.',
  'invalid-name': 'Tag names need between 1 and 40 characters.',
  'not-found': "That tag doesn't exist any more.",
}

const tagDoneMessages: Record<string, string> = {
  added: 'Tag added.',
  renamed: 'Tag renamed.',
  deleted: 'Tag deleted and taken off its jumps.',
  retired: 'Tag retired. It stays on your past jumps.',
  restored: 'Tag brought back.',
}

function tagStatusMessage(status: string): { text: string; isProblem: boolean } | null {
  const starterMatch = /^starter-added-(\d+)$/.exec(status)
  if (starterMatch) {
    const addedCount = Number(starterMatch[1])
    return { text: addedCount === 0 ? 'You already had every starter tag.' : `Added ${pluralise(addedCount, 'starter tag')}.`, isProblem: false }
  }
  const retiredMatch = /^retired-(\d+)$/.exec(status)
  if (retiredMatch) return { text: `Retired ${pluralise(Number(retiredMatch[1]), 'tag')}. They stay on your past jumps.`, isProblem: false }
  if (status in tagProblemMessages) return { text: tagProblemMessages[status], isProblem: true }
  if (status in tagDoneMessages) return { text: tagDoneMessages[status], isProblem: false }
  return null
}

function TagSettings({ view, status }: { view: LogbookView; status: string }) {
  const message = tagStatusMessage(status)
  const missing = missingStarterTags(view.tags)
  const isWholeSetMissing = missing.length === tagRuleSettings.starterTags.length
  const suggestedForRetiring = tagsToSuggestRetiring(view.tags, tagLastUsedOn(view), view.today)
  const activeTags = view.tags.filter((tag) => tag.retiredAt === null)
  const retiredTags = view.tags.filter((tag) => tag.retiredAt !== null)
  const activeJumpIds = new Set(view.jumps.map((jump) => jump.id))
  const jumpsPerTag = new Map<string, number>()
  for (const [jumpId, jumpsTags] of view.tagsByJump) {
    if (!activeJumpIds.has(jumpId)) continue
    for (const tag of jumpsTags) jumpsPerTag.set(tag.id, (jumpsPerTag.get(tag.id) ?? 0) + 1)
  }

  return (
    <Section id="tags" title="Tags" description="Yours to add, rename, retire and delete. Discipline tags drive the per-discipline currency on Today.">
      {message ? (
        <p
          role="status"
          className={`mb-6 rounded-control border px-4 py-3 font-semibold ${
            message.isProblem ? 'border-caution/35 bg-caution-soft text-caution' : 'border-line bg-haze text-ink'
          }`}
        >
          {message.text}
        </p>
      ) : null}

      {missing.length > 0 ? (
        <form action={addStarterTagsAction} className="mb-8 max-w-[44rem] rounded-panel border border-line bg-haze px-5 py-5">
          <p className="font-semibold text-ink">{isWholeSetMissing ? 'Start with the starter set' : `${pluralise(missing.length, 'starter tag')} you don't have yet`}</p>
          <p className="mt-1 text-meta text-ink-soft">{missing.map((tag) => tag.name).join(', ')}</p>
          <button type="submit" className="mt-4 min-h-11 rounded-control bg-ink px-5 font-semibold text-paper transition-colors hover:bg-ink-soft">
            {isWholeSetMissing ? 'Add the starter set' : 'Add them'}
          </button>
        </form>
      ) : null}

      {suggestedForRetiring.length > 0 ? (
        <form action={retireTagsAction} className="mb-8 max-w-[44rem] rounded-panel border border-line bg-haze px-5 py-5">
          {suggestedForRetiring.map((tag) => (
            <input key={tag.id} type="hidden" name="tagIds" value={tag.id} />
          ))}
          <p className="font-semibold text-ink">Tidy up {pluralise(suggestedForRetiring.length, 'old tag')}</p>
          <p className="mt-1 text-meta text-ink-soft">
            {suggestedForRetiring.map((tag) => tag.name).join(', ')} {suggestedForRetiring.length === 1 ? "hasn't" : "haven't"} been used for over{' '}
            {tagRuleSettings.retireSuggestion.unusedForMonths} months. Retiring hides them from the jump form, and they stay on your past jumps.
          </p>
          <button type="submit" className="mt-4 min-h-11 rounded-control bg-ink px-5 font-semibold text-paper transition-colors hover:bg-ink-soft">
            {suggestedForRetiring.length === 1 ? 'Retire it' : 'Retire them'}
          </button>
        </form>
      ) : null}

      {activeTags.length > 0 ? (
        <div className="flex max-w-[44rem] flex-col gap-6">
          {tagCategories.map((category) => {
            const tagsInCategory = activeTags.filter((tag) => tag.category === category)
            if (tagsInCategory.length === 0) return null
            return (
              <div key={category}>
                <h3 className="font-ledger text-meta font-semibold text-ink-soft">{tagCategoryLabels[category]}</h3>
                <ul className="mt-2 divide-y divide-line border-t border-line">
                  {tagsInCategory.map((tag) => (
                    <TagRow key={tag.id} tag={tag} jumpCount={jumpsPerTag.get(tag.id) ?? 0} />
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      ) : null}

      {retiredTags.length > 0 ? (
        <div className="mt-8 max-w-[44rem]">
          <h3 className="font-ledger text-meta font-semibold text-ink-soft">Retired, so hidden from the jump form</h3>
          <ul className="mt-2 divide-y divide-line border-t border-line">
            {retiredTags.map((tag) => (
              <TagRow key={tag.id} tag={tag} jumpCount={jumpsPerTag.get(tag.id) ?? 0} />
            ))}
          </ul>
        </div>
      ) : null}

      <form action={createTagAction} className="mt-8 grid max-w-[44rem] gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-end">
        <label>
          <span className="mb-1.5 block text-meta font-semibold text-ink-soft">New tag</span>
          <input type="text" name="name" required maxLength={40} placeholder="4-way" autoComplete="off" />
        </label>
        <label>
          <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Kind</span>
          <select name="category" defaultValue="custom">
            {tagCategories.map((category) => (
              <option key={category} value={category}>
                {tagCategoryLabels[category]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="min-h-[3.125rem] rounded-control bg-ink px-6 font-semibold text-paper transition-colors hover:bg-ink-soft">
          Add tag
        </button>
      </form>
    </Section>
  )
}

function TagRow({ tag, jumpCount }: { tag: Tag; jumpCount: number }) {
  const isRetired = tag.retiredAt !== null
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-2 hover:bg-haze [&::-webkit-details-marker]:hidden">
          <span>
            <span className={`font-semibold ${isRetired ? 'text-ink-soft' : 'text-ink'}`}>{tag.name}</span>{' '}
            <span className="font-ledger text-meta text-ink-soft">· {pluralise(jumpCount, 'jump')}</span>
          </span>
          <span className="text-meta font-semibold text-ink-soft underline decoration-line underline-offset-4 group-open:no-underline">
            <span className="group-open:hidden">Edit</span>
            <span className="hidden group-open:inline">Close</span>
          </span>
        </summary>
        <div className="mb-3 flex flex-col gap-3 rounded-panel border border-line bg-haze p-4">
          <form action={renameTagAction.bind(null, tag.id)} className="flex gap-2">
            <input type="text" name="name" defaultValue={tag.name} required maxLength={40} aria-label={`New name for ${tag.name}`} autoComplete="off" />
            <button type="submit" className="min-h-[3.125rem] shrink-0 rounded-control bg-ink px-5 font-semibold text-paper transition-colors hover:bg-ink-soft">
              Rename
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            <form action={setTagRetiredAction.bind(null, tag.id, !isRetired)}>
              <button type="submit" className="min-h-11 rounded-control border border-line bg-paper px-5 font-semibold text-ink transition-colors hover:border-ink">
                {isRetired ? 'Bring back' : 'Retire'}
              </button>
            </form>
            <form action={deleteTagAction.bind(null, tag.id)}>
              <button type="submit" className="min-h-11 rounded-control border border-warn/35 bg-warn-soft px-5 font-semibold text-warn">
                {jumpCount > 0 ? `Delete and take off ${pluralise(jumpCount, 'jump')}` : 'Delete'}
              </button>
            </form>
          </div>
        </div>
      </details>
    </li>
  )
}

async function AccountSettings({ isDemo }: { isDemo: boolean }) {
  const signedInAs = await getCurrentUserLabel()

  return (
    <Section title="Account">
      <p className="text-ink-soft">
        {isDemo
          ? 'You are looking at a sample logbook.'
          : signedInAs
            ? `Signed in as ${signedInAs} with Microsoft Entra ID.`
            : 'Signed in for local development, using DEV_USER_ID rather than Microsoft Entra ID.'}{' '}
        <TextLink href="/about">About this app</TextLink>
      </p>
      {signedInAs ? (
        <form action={signOutAction} className="mt-5">
          <button type="submit" className={quietButton}>
            Sign out
          </button>
        </form>
      ) : null}
    </Section>
  )
}

// ─── drop zone requests (ADR 0004) ─────────────────────────────────────────

const dropZoneRequestStatusLabels = {
  verified: 'In the catalogue',
  sent: 'Waiting to be checked',
  unsent: 'Not sent yet',
}

function dropZoneRequestStatus(request: DropZoneRequest): keyof typeof dropZoneRequestStatusLabels {
  if (request.dropZone.verifiedAt !== null) return 'verified'
  return request.sentAt === null ? 'unsent' : 'sent'
}

function dropZoneRequestMessage(status: string): { text: string; isProblem: boolean } | null {
  if (status === 'still-unsent') return { text: "Couldn't send them to be checked just now. They're saved and still yours to use, so try again later.", isProblem: true }
  const sentMatch = /^sent-(\d+)$/.exec(status)
  if (!sentMatch) return null
  const sentCount = Number(sentMatch[1])
  if (sentCount === 0) return { text: 'Nothing was waiting to be sent.', isProblem: false }
  return { text: `Sent ${pluralise(sentCount, 'request')}, so ${sentCount === 1 ? "it's" : "they're"} waiting to be checked.`, isProblem: false }
}

// your own requests & where each one's got to. Sending normally happens by itself, so the button only
// shows up for requests GitHub couldn't take at the time
function DropZoneRequestSettings({ requests, status }: { requests: readonly DropZoneRequest[]; status: string }) {
  const message = dropZoneRequestMessage(status)
  const hasUnsent = unsentRequests(requests).length > 0

  return (
    <Section id="drop-zone-requests" title="Drop zone requests" description="Drop zones you've asked to be added. You can log jumps at one straight away, and only you see it until it's been checked.">
      {message ? (
        <p role="status" className={`mb-6 rounded-control border px-4 py-3 font-semibold ${message.isProblem ? 'border-caution/35 bg-caution-soft text-caution' : 'border-line bg-haze text-ink'}`}>
          {message.text}
        </p>
      ) : null}

      {requests.length > 0 ? (
        <ul className="max-w-[44rem] divide-y divide-line border-t border-line">
          {requests.map((request) => {
            const requestStatus = dropZoneRequestStatus(request)
            return (
              <li key={request.dropZone.id} className="flex min-h-12 items-center justify-between gap-4 px-2 py-2.5">
                <span>
                  <span className="font-semibold text-ink">{request.dropZone.name}</span>
                  <span className="block text-meta text-ink-soft">{request.dropZone.country}</span>
                </span>
                <span className={`shrink-0 text-meta font-semibold ${requestStatus === 'unsent' ? 'text-caution' : 'text-ink-soft'}`}>{dropZoneRequestStatusLabels[requestStatus]}</span>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="max-w-[44rem] text-ink-soft">Nothing requested yet. When a drop zone isn't in the list as you log a jump, choose “Not listed? Request it” under the drop zone.</p>
      )}

      {hasUnsent ? (
        <form action={sendDropZoneRequestsAgainAction} className="mt-5">
          <button type="submit" className={quietButton}>
            Send again
          </button>
        </form>
      ) : null}
    </Section>
  )
}
