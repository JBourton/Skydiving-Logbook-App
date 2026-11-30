import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { addStarterTagsAction, createTagAction, deleteTagAction, renameTagAction } from '~/app/(app)/settings/actions'
import { EmptyState, PageHeader, Readout, Section, TextLink } from '~/components/Primitives'
import { ThemeToggle } from '~/components/ThemeToggle'
import { missingStarterTags, starterTagSettings } from '~/domain/starter-tags'
import { type Tag, tagCategories } from '~/domain/tag'
import { pluralise, tagCategoryLabels } from '~/lib/format'
import { type LogbookView, loadLogbook } from '~/lib/logbook-view'

export const metadata: Metadata = { title: 'Settings' }

const quietButton = 'inline-flex min-h-14 items-center rounded-control bg-haze px-6 font-bold hover:bg-haze-strong'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const tagStatus = String((Array.isArray(params.tags) ? params.tags[0] : params.tags) ?? '')
  const view = await loadLogbook()
  const theme = (await cookies()).get('theme')?.value === 'dark' ? 'dark' : 'light'
  const { profile } = view.previewOnly

  return (
    <>
      <PageHeader title="Settings" />

      <Section title="Appearance" description="Light is tuned for reading outdoors. Dark is there for the drive home.">
        <ThemeToggle initialTheme={theme} />
      </Section>

      <Section title="Licence & grades" description="Copied from your British Skydiving licence card. Progress & currency are worked out from these.">
        {profile.licence ? (
          <Readout
            items={[
              { label: 'Licence', value: profile.licence === 'student' ? 'Student' : `${profile.licence} licence` },
              { label: 'Grades', value: profile.grades.length > 0 ? profile.grades.join(', ') : 'None yet' },
            ]}
          />
        ) : (
          <EmptyState title="Not recorded yet">Saving your licence & grades needs a small addition to the database, which is the next schema change on the list.</EmptyState>
        )}
      </Section>

      <TagSettings view={view} status={tagStatus} />

      <Section title="Export & backup" description="Your logbook is yours. The JSON backup has every jump & the drop zones they reference.">
        <div className="flex flex-wrap gap-3">
          {/* a plain <a>, not <Link>: this is a file download from a route handler, not a page */}
          <a href="/api/export" download className={quietButton}>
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

      <Section title="Account">
        <p className="text-ink-soft">
          {view.isDemo ? 'You are looking at a sample logbook.' : 'Signed in for local development.'} Sign-in with Microsoft Entra ID arrives with the auth milestone.{' '}
          <TextLink href="/about">About this app</TextLink>
        </p>
      </Section>
    </>
  )
}

const tagProblemMessages: Record<string, string> = {
  'duplicate-name': 'You already have a tag with that name.',
  'invalid-name': 'Tag names need between 1 & 40 characters.',
  'not-found': "That tag doesn't exist any more.",
}

const tagDoneMessages: Record<string, string> = {
  added: 'Tag added.',
  renamed: 'Tag renamed.',
  deleted: 'Tag deleted & taken off its jumps.',
}

// the actions send back a short code instead of a sentence, so nobody can put made-up text on this page via the URL
function tagStatusMessage(status: string): { text: string; isProblem: boolean } | null {
  const starterMatch = /^starter-added-(\d+)$/.exec(status)
  if (starterMatch) {
    const addedCount = Number(starterMatch[1])
    return { text: addedCount === 0 ? 'You already had every starter tag.' : `Added ${pluralise(addedCount, 'starter tag')}.`, isProblem: false }
  }
  if (status in tagProblemMessages) return { text: tagProblemMessages[status], isProblem: true }
  if (status in tagDoneMessages) return { text: tagDoneMessages[status], isProblem: false }
  return null
}

function TagSettings({ view, status }: { view: LogbookView; status: string }) {
  const message = tagStatusMessage(status)
  const missing = missingStarterTags(view.tags)
  const isWholeSetMissing = missing.length === starterTagSettings.tags.length
  const activeJumpIds = new Set(view.jumps.map((jump) => jump.id))
  const jumpsPerTag = new Map<string, number>()
  for (const [jumpId, jumpsTags] of view.tagsByJump) {
    if (!activeJumpIds.has(jumpId)) continue
    for (const tag of jumpsTags) jumpsPerTag.set(tag.id, (jumpsPerTag.get(tag.id) ?? 0) + 1)
  }

  return (
    <Section id="tags" title="Tags" description="Yours to add, rename & delete. Discipline tags drive the per-discipline currency on Today.">
      {message ? (
        <p role="status" className={`mb-6 rounded-control px-4 py-3 font-bold ${message.isProblem ? 'bg-caution-soft text-caution' : 'bg-haze'}`}>
          {message.text}
        </p>
      ) : null}

      {missing.length > 0 ? (
        <form action={addStarterTagsAction} className="mb-8 max-w-[44rem] rounded-panel bg-haze px-5 py-5">
          <p className="font-bold">{isWholeSetMissing ? 'Start with the starter set' : `${pluralise(missing.length, 'starter tag')} you don't have yet`}</p>
          <p className="mt-1 text-meta text-ink-soft">{missing.map((tag) => tag.name).join(', ')}</p>
          <button type="submit" className="mt-4 min-h-12 rounded-control bg-ink px-5 font-bold text-paper hover:bg-ink-soft">
            {isWholeSetMissing ? 'Add the starter set' : 'Add them'}
          </button>
        </form>
      ) : null}

      {view.tags.length > 0 ? (
        <div className="flex max-w-[44rem] flex-col gap-6">
          {tagCategories.map((category) => {
            const tagsInCategory = view.tags.filter((tag) => tag.category === category)
            if (tagsInCategory.length === 0) return null
            return (
              <div key={category}>
                <h3 className="text-meta font-normal text-ink-soft">{tagCategoryLabels[category]}</h3>
                <ul className="mt-1">
                  {tagsInCategory.map((tag) => (
                    <TagRow key={tag.id} tag={tag} jumpCount={jumpsPerTag.get(tag.id) ?? 0} />
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      ) : null}

      <form action={createTagAction} className="mt-8 grid max-w-[44rem] gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-end">
        <label>
          <span className="mb-1.5 block text-meta text-ink-soft">New tag</span>
          <input type="text" name="name" required maxLength={40} placeholder="4-way" autoComplete="off" />
        </label>
        <label>
          <span className="mb-1.5 block text-meta text-ink-soft">Kind</span>
          <select name="category" defaultValue="custom">
            {tagCategories.map((category) => (
              <option key={category} value={category}>
                {tagCategoryLabels[category]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="min-h-[3.25rem] rounded-control bg-ink px-6 font-bold text-paper hover:bg-ink-soft">
          Add tag
        </button>
      </form>
    </Section>
  )
}

// editing sits behind a plain <details>, so renaming & deleting work before any JavaScript loads
function TagRow({ tag, jumpCount }: { tag: Tag; jumpCount: number }) {
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-control px-2 hover:bg-haze [&::-webkit-details-marker]:hidden">
          <span>
            <span className="font-bold">{tag.name}</span> <span className="text-meta text-ink-soft">{pluralise(jumpCount, 'jump')}</span>
          </span>
          <span className="text-meta font-bold text-ink-soft underline decoration-2 underline-offset-4 group-open:no-underline">
            <span className="group-open:hidden">Edit</span>
            <span className="hidden group-open:inline">Close</span>
          </span>
        </summary>
        <div className="mt-1 mb-3 flex flex-col gap-3 rounded-panel bg-haze p-4 sm:flex-row sm:items-center [&_input]:bg-paper">
          <form action={renameTagAction.bind(null, tag.id)} className="flex flex-1 gap-2">
            <input type="text" name="name" defaultValue={tag.name} required maxLength={40} aria-label={`New name for ${tag.name}`} autoComplete="off" />
            <button type="submit" className="min-h-[3.25rem] shrink-0 rounded-control bg-ink px-5 font-bold text-paper hover:bg-ink-soft">
              Rename
            </button>
          </form>
          <form action={deleteTagAction.bind(null, tag.id)}>
            <button type="submit" className="min-h-[3.25rem] rounded-control bg-warn-soft px-5 font-bold text-warn">
              {jumpCount > 0 ? `Delete & take off ${pluralise(jumpCount, 'jump')}` : 'Delete'}
            </button>
          </form>
        </div>
      </details>
    </li>
  )
}
