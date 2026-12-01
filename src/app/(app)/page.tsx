import { AlertTriangle, Camera, PenLine } from 'lucide-react'
import { ActivityHeatmap } from '~/components/Charts'
import { GearIcon } from '~/components/GearIcon'
import { JumpList } from '~/components/JumpList'
import { JumpProfile } from '~/components/JumpProfile'
import { ButtonLink, EmptyState, Readout, Section, TextLink } from '~/components/Primitives'
import { RequirementList } from '~/components/ProgressRoute'
import { daysBetween } from '~/domain/calendar-date'
import { currencySettings, currencyStatus, disciplineRecency } from '~/domain/currency'
import { equipmentName } from '~/domain/equipment'
import { jumpsOnThisDay, jumpsPerDay, lastJumpDate, personalBests, rollingTotals, totalFreefallSeconds } from '~/domain/logbook-insights'
import { licenceRoute } from '~/domain/progression'
import { recordedLicence } from '~/domain/qualification'
import { equipmentKindLabels, formatDate, formatDaysAgo, formatDuration, formatFeet, formatLongDate, pluralise } from '~/lib/format'
import { equipmentUsage, type LogbookView, lastJumpDateByDiscipline, licenceForRules, loadLogbook, minimumOpeningFtFor, progressionSnapshotFor, totalJumpCount } from '~/lib/logbook-view'
import { getServices } from '~/lib/services'

const todaySettings = {
  skylineJumps: 40,
  skylineJumpsOnPhones: 16,
  recentJumps: 4,
  gearItems: 3,
  currencyNudgeDays: 21,
}

export default async function TodayPage() {
  const view = await loadLogbook()
  const nextJumpNumber = await getServices().jumpRepository.nextJumpNumber(view.userId)

  return (
    <>
      <header className="border-b border-line pt-8 pb-7 md:pt-12">
        <p className="mb-2 font-ledger text-meta text-margin-rule">Today&apos;s folio</p>
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <h1 className="font-serif text-heading md:text-display">{formatLongDate(view.today)}</h1>
          <div className="flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/jumps/new" className="min-h-12">
              <PenLine className="h-4 w-4" aria-hidden="true" />
              Log jump {nextJumpNumber}
            </ButtonLink>
            <ButtonLink href="/jumps/import" variant="quiet" className="min-h-12">
              <Camera className="h-4 w-4" aria-hidden="true" />
              Scan pages
            </ButtonLink>
          </div>
        </div>
      </header>
      {view.jumps.length === 0 ? (
        <div className="mt-10">
          <EmptyState title="Your logbook is empty">
            Log your most recent jump above, or scan your paper logbook a page at a time and check each jump before it&apos;s saved.
          </EmptyState>
        </div>
      ) : (
        <Dashboard view={view} />
      )}
    </>
  )
}

function Dashboard({ view }: { view: LogbookView }) {
  const rolling = rollingTotals(view.jumps, view.today)
  const bests = personalBests(view.jumps)
  const onThisDay = jumpsOnThisDay(view.jumps, view.today)
  const gearUsage = equipmentUsage(view)
  const jumpsWith = (itemId: string) => gearUsage.get(itemId)?.jumpCount ?? 0
  const activeGear = view.equipment.filter((item) => item.retiredAt === null).sort((a, b) => jumpsWith(b.id) - jumpsWith(a.id))

  return (
    <>
      <Skyline view={view} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-16 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div>
          <Section title="Currency">
            <CurrencySummary view={view} />
          </Section>
          <Section title="Recent jumps" action={<TextLink href="/jumps">Full logbook</TextLink>}>
            <JumpList rows={view.rowsNewestFirst(view.jumps).slice(0, todaySettings.recentJumps)} minimumOpeningFt={minimumOpeningFtFor(view)} />
          </Section>
          <Section title="The last 12 months" description="Each square is a day. The darker the ink, the more jumps.">
            <ActivityHeatmap jumpsPerDay={jumpsPerDay(view.jumps)} endDate={view.today} />
          </Section>
        </div>

        <div>
          <NextLicence view={view} />
          <Section title="Totals">
            <Readout
              items={[
                { label: 'All time', value: pluralise(totalJumpCount(view.jumps), 'jump'), hint: `${formatDuration(totalFreefallSeconds(view.jumps))} of freefall` },
                { label: 'Last 30 days', value: pluralise(rolling.last30Days, 'jump') },
                { label: 'Last 90 days', value: pluralise(rolling.last90Days, 'jump') },
                { label: 'Last 365 days', value: pluralise(rolling.last365Days, 'jump') },
              ]}
            />
          </Section>
          <Section title="Personal bests" action={<TextLink href="/stats">All stats</TextLink>}>
            <Readout
              items={[
                ...(bests.highestExitFt ? [{ label: 'Highest exit', value: formatFeet(bests.highestExitFt.value), hint: `Jump ${bests.highestExitFt.jumpNumber}` }] : []),
                ...(bests.longestDelaySeconds ? [{ label: 'Longest delay', value: formatDuration(bests.longestDelaySeconds.value), hint: `Jump ${bests.longestDelaySeconds.jumpNumber}` }] : []),
                ...(bests.mostJumpsInOneDay ? [{ label: 'Busiest day', value: pluralise(bests.mostJumpsInOneDay.count, 'jump'), hint: formatDate(bests.mostJumpsInOneDay.date) }] : []),
                { label: 'Drop zones', value: String(bests.dropZonesVisited) },
              ]}
            />
          </Section>
          {onThisDay.length > 0 ? (
            <Section title="On this day">
              <ul className="divide-y divide-line border-t border-line">
                {onThisDay.map((jump) => (
                  <li key={jump.id} className="py-2.5">
                    <span className="font-ledger text-meta text-ink-soft">{jump.date.slice(0, 4)} · </span>
                    <TextLink href={`/jumps/${jump.id}`}>jump {jump.jumpNumber}</TextLink>
                    {view.dropZoneName(jump.dropZoneId) ? <span className="text-ink-soft"> at {view.dropZoneName(jump.dropZoneId)}</span> : ''}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          {activeGear.length > 0 ? (
            <Section title="Gear" action={<TextLink href="/gear">All gear</TextLink>}>
              <ul className="divide-y divide-line border-t border-line">
                {activeGear.slice(0, todaySettings.gearItems).map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-4 py-3">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <GearIcon kind={item.kind} className="h-4 w-4 text-ink-soft" />
                      <span className="truncate">
                        <span className="font-semibold text-ink">{equipmentName(item) || equipmentKindLabels[item.kind]}</span>
                        {equipmentName(item) ? <span className="ml-2 text-meta text-ink-soft">{equipmentKindLabels[item.kind].toLowerCase()}</span> : null}
                      </span>
                    </span>
                    <span className="shrink-0 font-ledger font-semibold text-ink">{pluralise(jumpsWith(item.id), 'jump')}</span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      </div>
    </>
  )
}

function Skyline({ view }: { view: LogbookView }) {
  const recentJumps = view.jumps.slice(-todaySettings.skylineJumps)
  const hiddenOnPhones = recentJumps.length - todaySettings.skylineJumpsOnPhones

  return (
    <figure className="mt-10">
      <div className="flex h-28 items-end gap-[7px] border-b border-line pb-1">
        {recentJumps.map((jump, index) => (
          <div key={jump.id} className={index < hiddenOnPhones ? 'hidden sm:block' : ''}>
            <JumpProfile exitAltitudeFt={jump.exitAltitudeFt} deployAltitudeFt={jump.deployAltitudeFt} height={108} label={`Jump ${jump.jumpNumber}`} minimumOpeningFt={minimumOpeningFtFor(view)} />
          </div>
        ))}
      </div>
      <figcaption className="mt-2.5 text-meta text-ink-soft">Recent jumps, drawn from exit to deploy, then canopy to the ground</figcaption>
    </figure>
  )
}

function CurrencySummary({ view }: { view: LogbookView }) {
  const lastDate = lastJumpDate(view.jumps)
  const lastJump = view.jumps.at(-1)
  if (lastDate === null || lastJump === undefined) return null

  // with nothing recorded the strictest rules, student ones, apply (ADR 0003). That's "not told us yet"
  // rather than a safety problem though, so it gets a prompt instead of the red lapsed panel
  const isLicenceRecorded = recordedLicence(view.qualifications) !== null
  const licence = licenceForRules(view)
  const where = view.dropZoneName(lastJump.dropZoneId)
  const lastJumpLine = `Last jumped ${formatDaysAgo(daysBetween(lastDate, view.today))}${where ? ` at ${where}` : ''}.`
  const disciplines = disciplineRecency(lastJumpDateByDiscipline(view), view.today)
  const noLicencePrompt = (
    <>
      No licence recorded, so student rules apply. Got your A? Add it in <TextLink href="/settings#licence">Settings</TextLink>.
    </>
  )

  const status = currencyStatus(lastDate, licence, view.today)
  const firstStep = currencySettings[licence][0]
  if (status.state === 'lapsed') {
    if (!isLicenceRecorded) {
      return (
        <div>
          <p className="text-title font-semibold text-ink">{lastJumpLine}</p>
          <p className="mt-1 text-meta text-ink-soft">{noLicencePrompt}</p>
        </div>
      )
    }
    return (
      <div className="rounded-panel border border-warn/35 bg-warn-soft px-5 py-4">
        <p className="flex items-center gap-2 text-title font-semibold text-warn">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{status.consequence}</span>
        </p>
        <p className="mt-1 text-meta text-ink-soft">
          {lastJumpLine} Lapsed on {formatDate(status.lapsedOn)}.
        </p>
      </div>
    )
  }
  if (status.state !== 'current') return null

  const isNudge = status.daysLeft <= todaySettings.currencyNudgeDays
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="text-title font-semibold text-ink">Current until {formatDate(status.currentUntil)}</p>
        <p className={`font-ledger font-semibold ${isNudge ? 'text-caution' : 'text-ink-soft'}`}>
          {isNudge ? 'Expiring soon · ' : ''}
          {pluralise(status.daysLeft, 'day')} left
        </p>
      </div>
      <div className="mt-3 h-2 bg-haze-strong" role="img" aria-label={`${status.daysLeft} of ${status.windowDays} days of currency left`}>
        <div className={`h-2 ${isNudge ? 'bg-caution' : 'bg-ink'}`} style={{ width: `${Math.max(3, (status.daysLeft / status.windowDays) * 100)}%` }} />
      </div>
      <p className="mt-3 text-meta text-ink-soft">
        {lastJumpLine}{' '}
        {isLicenceRecorded ? `On ${licence === 'A' ? 'an' : 'a'} ${licence} licence, after ${firstStep.afterMonths} months away: ${firstStep.consequence.toLowerCase()}.` : noLicencePrompt}
      </p>
      {disciplines.length > 0 ? (
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 border-t border-line pt-4">
          {disciplines.map((entry) => (
            <div key={entry.discipline} className="flex items-baseline gap-2">
              <dt className="font-semibold text-ink">{entry.discipline}</dt>
              <dd className="font-ledger text-meta text-ink-soft">{formatDaysAgo(entry.daysSince)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  )
}

function NextLicence({ view }: { view: LogbookView }) {
  if (recordedLicence(view.qualifications) === null) {
    return (
      <Section title="Your next licence">
        <p className="text-ink-soft">
          Record your licence and grades in <TextLink href="/settings">Settings</TextLink> and this shows what&apos;s left for the next one.
        </p>
      </Section>
    )
  }
  const nextTarget = licenceRoute(progressionSnapshotFor(view)).find((target) => !target.achieved)
  return (
    <Section title={nextTarget ? `Towards your ${nextTarget.name}` : 'Licences'} action={<TextLink href="/progress">Route</TextLink>}>
      {nextTarget ? <RequirementList requirements={nextTarget.requirements} /> : <p>All 4 British Skydiving licences held.</p>}
    </Section>
  )
}
