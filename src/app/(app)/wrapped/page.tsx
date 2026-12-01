import type { Metadata } from 'next'
import Link from 'next/link'
import { EmptyState, PageHeader } from '~/components/Primitives'
import { freefallDistanceFt, personalBests, tally, totalFreefallSeconds } from '~/domain/logbook-insights'
import { formatDate, formatDuration, formatFeet, formatNumber, pluralise } from '~/lib/format'
import { type LogbookView, loadLogbook } from '~/lib/logbook-view'

export const metadata: Metadata = { title: 'Year in review' }

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function factsForYear(view: LogbookView, year: string) {
  const jumps = view.jumps.filter((jump) => jump.date.startsWith(year))
  const bests = personalBests(jumps)
  const favouriteDropZone = [...tally(jumps, (jump) => jump.dropZoneId)].sort((a, b) => b[1] - a[1])[0]
  const progressionTags = [...new Set(jumps.flatMap((jump) => (view.tagsByJump.get(jump.id) ?? []).filter((tag) => tag.category === 'progression').map((tag) => tag.name)))]
  const firstJump = jumps[0]

  return [
    { figure: formatNumber(jumps.length), words: jumps.length === 1 ? 'jump this year.' : 'jumps this year.' },
    { figure: formatDuration(totalFreefallSeconds(jumps)), words: 'in freefall, between the door and the canopy.' },
    { figure: formatFeet(freefallDistanceFt(jumps)), words: 'fallen before deploying.' },
    favouriteDropZone
      ? {
          figure: formatNumber(favouriteDropZone[1]),
          words: `jumps at ${view.dropZoneName(favouriteDropZone[0]) ?? 'your favourite drop zone'}, your most visited of ${pluralise(tally(jumps, (jump) => jump.dropZoneId).size, 'drop zone')}.`,
        }
      : null,
    bests.mostJumpsInOneDay ? { figure: formatNumber(bests.mostJumpsInOneDay.count), words: `jumps on ${formatDate(bests.mostJumpsInOneDay.date)}, your busiest day.` } : null,
    firstJump ? { figure: `#${firstJump.jumpNumber}`, words: `was your 1st jump of the year, on ${formatDate(firstJump.date)}.` } : null,
    progressionTags.length > 0 ? { figure: formatNumber(progressionTags.length), words: `${progressionTags.length === 1 ? 'step' : 'steps'} up the progression ladder: ${progressionTags.join(', ')}.` } : null,
  ].filter((fact) => fact !== null)
}

export default async function WrappedPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const view = await loadLogbook()
  const years = [...new Set(view.jumps.map((jump) => jump.date.slice(0, 4)))].sort().reverse()
  const requestedYear = String(Array.isArray(params.year) ? params.year[0] : (params.year ?? ''))
  const year = years.includes(requestedYear) ? requestedYear : years[0]

  if (!year) {
    return (
      <>
        <PageHeader title="Year in review" />
        <EmptyState title="Nothing to look back on yet">Your 1st year in review appears after your 1st jump.</EmptyState>
      </>
    )
  }

  return (
    <>
      <header className="border-b border-line pt-8 pb-6 md:pt-12">
        <p className="font-ledger text-meta text-margin-rule">Year in review</p>
        <h1 className="mt-2 font-serif text-figure md:text-[6.5rem] md:leading-none">{year}</h1>
        {years.length > 1 ? (
          <nav aria-label="Other years" className="mt-6 flex flex-wrap gap-6">
            {years.map((candidate) => (
              <Link
                key={candidate}
                href={`/wrapped?year=${candidate}`}
                aria-current={candidate === year ? 'page' : undefined}
                className="inline-flex min-h-11 items-center border-b-2 border-transparent font-ledger text-body font-semibold text-ink-soft transition-colors hover:text-ink aria-[current=page]:border-margin-rule aria-[current=page]:text-ink"
              >
                {candidate}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>
      <ol className="divide-y divide-line">
        {factsForYear(view, year).map((fact) => (
          <li key={fact.words} className="grid gap-x-10 gap-y-2 py-9 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:items-baseline">
            <span className="font-ledger text-figure font-semibold text-ink">{fact.figure}</span>
            <span className="max-w-[32rem] font-serif text-heading font-normal text-ink">{fact.words}</span>
          </li>
        ))}
      </ol>
    </>
  )
}
