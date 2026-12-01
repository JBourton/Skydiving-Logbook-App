import Link from 'next/link'
import { JumpProfile } from '~/components/JumpProfile'
import { TagChips } from '~/components/Primitives'
import { missingFields } from '~/domain/jump-completeness'
import { formatDate, formatDuration, formatFeet } from '~/lib/format'
import type { JumpListRow } from '~/lib/logbook-view'

// Paper logbook column layout: profile bar, jump number (inside the crimson margin), date, drop zone, aircraft, exit, deploy, delay, canopy
const ledgerColumns = '@4xl:grid-cols-[12px_4.25rem_7.75rem_minmax(9rem,1fr)_7.5rem_5.75rem_5.75rem_4.25rem_4.25rem]'

export function JumpList({ rows, highlightJumpNumber, minimumOpeningFt }: { rows: readonly JumpListRow[]; highlightJumpNumber?: number; minimumOpeningFt?: number }) {
  return (
    <div className="@container border-t border-line">
      <div
        aria-hidden="true"
        className={`hidden items-center gap-x-3 border-b border-margin-rule/65 bg-haze/55 px-3 py-2.5 font-ledger text-meta text-ink-soft @4xl:grid ${ledgerColumns}`}
      >
        <span />
        <span className="border-r border-margin-rule/45 pr-2">No.</span>
        <span>Date</span>
        <span>Drop zone</span>
        <span>Aircraft</span>
        <span className="text-right">Exit</span>
        <span className="text-right">Deploy</span>
        <span className="text-right">Delay</span>
        <span className="text-right">Canopy</span>
      </div>
      <ol aria-label="Jumps, newest first" className="divide-y divide-line">
        {rows.map((row) => (
          <JumpListItem key={row.jump.id} row={row} isHighlighted={row.jump.jumpNumber === highlightJumpNumber} minimumOpeningFt={minimumOpeningFt} />
        ))}
      </ol>
    </div>
  )
}

function JumpListItem({ row, isHighlighted, minimumOpeningFt }: { row: JumpListRow; isHighlighted: boolean; minimumOpeningFt?: number }) {
  const { jump } = row
  const isIncomplete = missingFields(jump).length > 0

  return (
    <li>
      <Link
        href={`/jumps/${jump.id}`}
        className={`grid grid-cols-[12px_1fr_auto] items-center gap-x-4 px-3 py-3.5 transition-colors duration-150 hover:bg-haze @4xl:gap-x-3 @4xl:py-3 ${ledgerColumns} ${
          isHighlighted ? 'just-saved' : ''
        }`}
      >
        <JumpProfile exitAltitudeFt={jump.exitAltitudeFt} deployAltitudeFt={jump.deployAltitudeFt} minimumOpeningFt={minimumOpeningFt} />

        <div className="min-w-0 @4xl:contents">
          <p className="flex items-baseline gap-3 @4xl:contents">
            <span className="font-ledger text-title font-semibold text-ink @4xl:border-r @4xl:border-margin-rule/45 @4xl:pr-2">
              {jump.jumpNumber}
            </span>
            <span className="font-ledger text-meta text-ink-soft @4xl:text-body @4xl:text-ink">{formatDate(jump.date)}</span>
          </p>
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{row.dropZoneName ?? 'Drop zone not recorded'}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 empty:hidden">
              <TagChips names={row.tagNames} />
              {isIncomplete ? (
                <span className="font-ledger text-meta font-semibold text-caution">
                  {row.tagNames.length > 0 ? '· Incomplete' : 'Incomplete'}
                </span>
              ) : null}
            </div>
          </div>
          <p className="hidden truncate text-ink-soft @4xl:block">{jump.aircraft ?? ''}</p>
        </div>

        <p className="text-right font-ledger @4xl:contents">
          <span className="block font-semibold text-ink @4xl:text-right">
            {jump.exitAltitudeFt === null ? '–' : formatFeet(jump.exitAltitudeFt)}
          </span>
          <span className="hidden text-right text-ink-soft @4xl:block">
            {jump.deployAltitudeFt === null ? '–' : formatFeet(jump.deployAltitudeFt)}
          </span>
          <span className="block text-meta text-ink-soft @4xl:text-right @4xl:text-body @4xl:text-ink">
            {jump.delaySeconds === null ? '–' : formatDuration(jump.delaySeconds)}
          </span>
          <span className="hidden text-right text-ink-soft @4xl:block">
            {jump.canopySizeFt2 === null ? '–' : `${jump.canopySizeFt2} ft²`}
          </span>
        </p>
      </Link>
    </li>
  )
}
