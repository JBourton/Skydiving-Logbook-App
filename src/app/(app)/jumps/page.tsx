import { Camera, PenLine, Search } from 'lucide-react'
import type { Metadata } from 'next'
import { archiveJumpFromLogbookAction, deleteJumpFromLogbookAction } from '~/app/(app)/jumps/actions'
import { JumpList } from '~/components/JumpList'
import { ButtonLink, EmptyState, PageHeader, TextLink } from '~/components/Primitives'
import { monthOf } from '~/domain/calendar-date'
import type { Jump } from '~/domain/jump'
import { formatMonth, pluralise } from '~/lib/format'
import { archivedJumpCount, type LogbookView, loadLogbook, totalJumpCount } from '~/lib/logbook-view'

export const metadata: Metadata = { title: 'Logbook' }

type SearchParams = Promise<Record<string, string | string[] | undefined>>

type LogbookFilters = { search: string; dropZoneId: string; tag: string; from: string; to: string }

function readFilters(params: Record<string, string | string[] | undefined>): LogbookFilters {
  const read = (key: string) => {
    const raw = params[key]
    return ((Array.isArray(raw) ? raw[0] : raw) ?? '').trim()
  }
  return { search: read('q'), dropZoneId: read('dz'), tag: read('tag'), from: read('from'), to: read('to') }
}

function matchesFilters(jump: Jump, filters: LogbookFilters, view: LogbookView): boolean {
  if (filters.dropZoneId && jump.dropZoneId !== filters.dropZoneId) return false
  if (filters.from && jump.date < filters.from) return false
  if (filters.to && jump.date > filters.to) return false
  if (filters.tag && !view.tagNamesFor(jump.id).includes(filters.tag)) return false
  if (!filters.search) return true

  const searchableText = [String(jump.jumpNumber), jump.description, jump.aircraft, jump.authoriser, view.dropZoneName(jump.dropZoneId), ...view.tagNamesFor(jump.id)]
    .join(' ')
    .toLowerCase()
  return filters.search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => searchableText.includes(word))
}

export default async function LogbookPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const [view, archivedCount] = await Promise.all([loadLogbook(), archivedJumpCount()])
  const filters = readFilters(params)
  const isFiltered = Object.values(filters).some(Boolean)
  const matchingJumps = view.jumps.filter((jump) => matchesFilters(jump, filters, view))
  const savedJumpNumber = Number(Array.isArray(params.saved) ? params.saved[0] : params.saved) || undefined
  const firstJump = view.jumps[0]

  return (
    <>
      <PageHeader
        title="Logbook"
        lede={<LogbookSummary view={view} archivedCount={archivedCount} />}
      >
        <ButtonLink href="/jumps/new">
          <PenLine className="h-4 w-4" aria-hidden="true" />
          Log jump
        </ButtonLink>
        <ButtonLink href="/jumps/import" variant="quiet">
          <Camera className="h-4 w-4" aria-hidden="true" />
          Scan pages
        </ButtonLink>
      </PageHeader>

      {view.jumps.length > 0 ? <Filters filters={filters} isFiltered={isFiltered} view={view} /> : null}

      <div className="mt-8">
        {view.jumps.length === 0 ? (
          <EmptyState title="No jumps yet" action={<ButtonLink href="/jumps/new">Log your 1st jump</ButtonLink>}>
            Every jump you log or scan in lands here, newest at the top.
          </EmptyState>
        ) : matchingJumps.length === 0 ? (
          <EmptyState title="No jumps match" action={<TextLink href="/jumps">Clear the filters</TextLink>}>
            Try fewer words, or a wider date range.
          </EmptyState>
        ) : (
          <>
            {isFiltered ? (
              <p className="mb-4 font-ledger text-meta text-ink-soft">
                {matchingJumps.length} of {pluralise(view.jumps.length, 'jump')}
              </p>
            ) : null}
            <JumpList rows={view.rowsNewestFirst(matchingJumps)} highlightJumpNumber={savedJumpNumber} rowActions={{ archiveJumpAction: archiveJumpFromLogbookAction, deleteJumpAction: deleteJumpFromLogbookAction }}
            />
          </>
        )}
      </div>
    </>
  )
}

function Filters({ filters, isFiltered, view }: { filters: LogbookFilters; isFiltered: boolean; view: LogbookView }) {
  return (
    <details open={isFiltered} className="group mt-6 border-b border-line bg-haze/55">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <Search className="h-4 w-4 text-ink-soft" aria-hidden="true" />
          Search &amp; filter
        </span>
        <span className="text-meta font-normal text-ink-soft group-open:hidden">{isFiltered ? 'Filters active' : 'Text, drop zone, tag or date'}</span>
      </summary>
      <form method="get" className="grid gap-4 border-t border-line px-4 py-5 sm:grid-cols-2 lg:grid-cols-6">
        <label className="sm:col-span-2 lg:col-span-2">
          <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Search</span>
          <input type="search" name="q" defaultValue={filters.search} placeholder="Notes, aircraft, people, number" />
        </label>
        <label>
          <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Drop zone</span>
          <select name="dz" defaultValue={filters.dropZoneId}>
            <option value="">Any</option>
            {view.dropZones.map((dropZone) => (
              <option key={dropZone.id} value={dropZone.id}>
                {dropZone.name}
              </option>
            ))}
          </select>
        </label>
        {view.tags.length > 0 ? (
          <label>
            <span className="mb-1.5 block text-meta font-semibold text-ink-soft">Tag</span>
            <select name="tag" defaultValue={filters.tag}>
              <option value="">Any</option>
              {view.tags.map((tag) => (
                <option key={tag.id} value={tag.name}>
                  {tag.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label>
          <span className="mb-1.5 block text-meta font-semibold text-ink-soft">From</span>
          <input type="date" name="from" defaultValue={filters.from} />
        </label>
        <label>
          <span className="mb-1.5 block text-meta font-semibold text-ink-soft">To</span>
          <input type="date" name="to" defaultValue={filters.to} />
        </label>
        <div className="flex items-center gap-5 sm:col-span-2 lg:col-span-6">
          <button type="submit" className="min-h-11 rounded-control bg-ink px-5 font-semibold text-paper transition-colors hover:bg-ink-soft">
            Show jumps
          </button>
          {isFiltered ? <TextLink href="/jumps">Clear</TextLink> : null}
        </div>
      </form>
    </details>
  )
}

// "63 jumps since April 2025." & once anything's archived, a quiet link to it: "… · 2 archived"
function LogbookSummary({ view, archivedCount }: { view: LogbookView; archivedCount: number }) {
  const firstJump = view.jumps[0]
  const jumpSummary = firstJump ? `${pluralise(totalJumpCount(view.jumps), 'jump')} since ${formatMonth(monthOf(firstJump.date))}` : null
  if (archivedCount === 0) return jumpSummary ? `${jumpSummary}.` : null

  return (
    <>
      {jumpSummary ? `${jumpSummary} · ` : null}
      <TextLink href="/jumps/archived">{archivedCount} archived</TextLink>
    </>
  )
}
