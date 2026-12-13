import { AlertTriangle, ArrowLeft, ArrowRight, Pencil } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { archiveJumpAction, deleteJumpAction } from '~/app/(app)/jumps/actions'
import { GearIcon } from '~/components/GearIcon'
import { AltitudeTape } from '~/components/JumpProfile'
import { ButtonLink, Readout, Section, TagChips, TextLink } from '~/components/Primitives'
import { deployAltitudeWarning } from '~/domain/deploy-altitude'
import { equipmentName } from '~/domain/equipment'
import { missingFields } from '~/domain/jump-completeness'
import { equipmentKindLabels, formatDuration, formatFeet, formatLongDate } from '~/lib/format'
import { licenceOnDate, loadLogbook, minimumOpeningFtOn } from '~/lib/logbook-view'

type JumpPageProps = { params: Promise<{ id: string }> }

const missingFieldNames = { exitAltitudeFt: 'exit altitude', deployAltitudeFt: 'deploy altitude', delaySeconds: 'delay', dropZoneId: 'drop zone' }

export async function generateMetadata({ params }: JumpPageProps): Promise<Metadata> {
  const { id } = await params
  const view = await loadLogbook()
  const jump = view.jumps.find((candidate) => candidate.id === id)
  return { title: jump ? `Jump ${jump.jumpNumber}` : 'Jump' }
}

export default async function JumpPage({ params }: JumpPageProps) {
  const { id } = await params
  const view = await loadLogbook()
  const position = view.jumps.findIndex((candidate) => candidate.id === id)
  const jump = view.jumps[position]
  if (!jump) notFound()

  const previousJump = view.jumps[position - 1]
  const nextJump = view.jumps[position + 1]
  const dropZone = view.dropZones.find((candidate) => candidate.id === jump.dropZoneId)
  const deployWarning = deployAltitudeWarning(jump.deployAltitudeFt, licenceOnDate(view, jump.date))
  const missing = missingFields(jump)
  const partners = view.previewOnly.partnersByJumpId.get(jump.id) ?? []
  const gearUsed = view.equipmentByJump.get(jump.id) ?? []
  const weather = view.previewOnly.weatherByJumpId.get(jump.id)

  return (
    <>
      <div className="pt-8 md:pt-10">
        <TextLink href="/jumps" className="inline-flex items-center gap-1.5 text-meta">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Logbook
        </TextLink>
      </div>
      <header className="mt-4 flex flex-wrap items-end justify-between gap-6 border-b border-line pb-6">
        <div>
          <p className="mb-1 font-ledger text-meta text-margin-rule">Entry #{jump.jumpNumber}</p>
          <h1 className="font-serif text-heading md:text-display">Jump {jump.jumpNumber}</h1>
          <p className="mt-2 text-title text-ink-soft">
            {formatLongDate(jump.date)}
            {dropZone ? ` · ${dropZone.name}, ${dropZone.country}` : ''}
          </p>
        </div>
        <ButtonLink href={`/jumps/${jump.id}/edit`} variant="quiet">
          <Pencil className="h-4 w-4" aria-hidden="true" />
          Edit jump
        </ButtonLink>
      </header>

      {deployWarning ? (
        <p className="mt-6 flex max-w-[44rem] items-center gap-2.5 rounded-control border border-warn/35 bg-warn-soft px-4 py-3 font-semibold text-warn">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{deployWarning}</span>
        </p>
      ) : null}

      <div className="mt-10 grid gap-x-16 gap-y-12 md:grid-cols-[13rem_minmax(0,1fr)]">
        <div className="pl-9">
          <AltitudeTape
            exitAltitudeFt={jump.exitAltitudeFt}
            deployAltitudeFt={jump.deployAltitudeFt}
            delayLabel={jump.delaySeconds === null ? null : formatDuration(jump.delaySeconds)}
            minimumOpeningFt={minimumOpeningFtOn(view, jump.date)}
          />
        </div>
        <div className="max-w-[40rem]">
          <Readout
            items={[
              { label: 'Aircraft', value: jump.aircraft ?? 'Not recorded' },
              { label: 'Canopy', value: jump.canopySizeFt2 === null ? 'Not recorded' : `${jump.canopySizeFt2} ft²` },
              { label: 'Delay', value: jump.delaySeconds === null ? 'Not recorded' : formatDuration(jump.delaySeconds) },
              {
                label: 'Signed off by',
                value: jump.authoriser ? <span className="font-signature text-heading font-normal">{jump.authoriser}</span> : 'Nobody yet',
              },
            ]}
          />
          {missing.length > 0 ? (
            <p className="mt-5 text-meta font-semibold text-caution">
              Not recorded: {missing.map((field) => missingFieldNames[field]).join(', ')}. <TextLink href={`/jumps/${jump.id}/edit`}>Fill them in</TextLink>
            </p>
          ) : null}

          {jump.description ? (
            <Section title="What happened">
              <p className="text-title leading-relaxed text-ink">{jump.description}</p>
            </Section>
          ) : null}
          {view.tagNamesFor(jump.id).length > 0 ? (
            <Section title="Tags">
              <TagChips names={view.tagNamesFor(jump.id)} />
            </Section>
          ) : null}
          {partners.length > 0 ? (
            <Section title="Jumped with">
              <p className="font-semibold text-ink">{partners.join(' · ')}</p>
            </Section>
          ) : null}
          {gearUsed.length > 0 ? (
            <Section title="Gear">
              <ul className="flex flex-wrap gap-x-6 gap-y-2.5">
                {gearUsed.map((item) => (
                  <li key={item.id} className="inline-flex items-center gap-2">
                    <GearIcon kind={item.kind} className="h-4 w-4 text-ink-soft" />
                    <TextLink href={`/gear/${item.id}`}>{equipmentName(item) || equipmentKindLabels[item.kind]}</TextLink>
                    {equipmentName(item) ? <span className="text-meta text-ink-soft">{equipmentKindLabels[item.kind].toLowerCase()}</span> : null}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          {weather ? (
            <Section title="Weather at the time" description="Beta. Looked up afterwards for the drop zone, not measured on the day.">
              <Readout
                columns={3}
                items={[
                  { label: 'Wind', value: `${weather.windKnots} kt`, hint: `gusting ${weather.gustKnots}` },
                  { label: 'Cloud base', value: formatFeet(weather.cloudBaseFt) },
                  { label: 'Temperature', value: `${weather.temperatureC} °C` },
                ]}
              />
            </Section>
          ) : null}
          {jump.ocrSourceId ? <p className="mt-10 font-ledger text-meta text-ink-soft">Read from a scanned logbook page and checked before saving.</p> : null}
        </div>
      </div>

      <nav aria-label="Neighbouring jumps" className="mt-14 flex justify-between gap-6 border-t border-line pt-6">
        {previousJump ? (
          <Link
            href={`/jumps/${previousJump.id}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line bg-paper px-4 font-ledger text-meta font-semibold text-ink transition-colors hover:border-ink hover:bg-haze"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Jump {previousJump.jumpNumber}
          </Link>
        ) : (
          <span />
        )}
        {nextJump ? (
          <Link
            href={`/jumps/${nextJump.id}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line bg-paper px-4 font-ledger text-meta font-semibold text-ink transition-colors hover:border-ink hover:bg-haze"
          >
            Jump {nextJump.jumpNumber}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : null}
      </nav>

      <details className="mt-12 max-w-[34rem]">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-meta font-semibold text-ink-soft hover:text-ink">Archive or delete this jump</summary>
        <div className="mt-3 grid gap-3">
          <form action={archiveJumpAction.bind(null, jump.id)} className="rounded-panel border border-line bg-haze p-5">
            <p className="text-ink">
              Archiving hides jump {jump.jumpNumber} from your logbook and stats but keeps its number, so the jumps after it stay as they are.
              You can restore it from Archived jumps, linked at the top of the logbook.
            </p>
            <button type="submit" className="mt-4 min-h-11 rounded-control bg-ink px-5 font-semibold text-paper">
              Archive jump {jump.jumpNumber}
            </button>
          </form>
          <form action={deleteJumpAction.bind(null, jump.id)} className="rounded-panel border border-warn/35 bg-warn-soft p-5">
            <p className="text-ink">
              Deleting removes jump {jump.jumpNumber} for good, with its tags and gear, and every later jump moves down by 1. Use it for a jump
              logged by mistake. There&apos;s no undo.
            </p>
            <button type="submit" className="mt-4 min-h-11 rounded-control bg-warn px-5 font-semibold text-paper">
              Delete jump {jump.jumpNumber} for good
            </button>
          </form>
        </div>
      </details>
    </>
  )
}
