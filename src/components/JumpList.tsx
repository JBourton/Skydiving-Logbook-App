import Link from 'next/link'
import { JumpProfile } from '~/components/JumpProfile'
import { JumpRowActions } from '~/components/JumpRowActions'
import { TagChips } from '~/components/Primitives'
import { missingFields } from '~/domain/jump-completeness'
import { formatDate, formatDuration, formatFeet } from '~/lib/format'
import type { JumpListRow } from '~/lib/logbook-view'

// Paper logbook column layout: profile bar, jump number (inside the crimson margin), date, drop zone, aircraft, exit, deploy, delay, canopy
const ledgerColumns = '@4xl:grid-cols-[12px_4.25rem_7.75rem_minmax(9rem,1fr)_7.5rem_5.75rem_5.75rem_4.25rem_4.25rem]'

type JumpListProps = {
  rows: readonly JumpListRow[]
  highlightJumpNumber?: number
  // passing these turns on each row's edit, archive & delete buttons
  rowActions?: JumpRowActionHandlers
}

type JumpRowActionHandlers = {
  archiveJumpAction: (jumpId: string) => Promise<void>
  deleteJumpAction: (jumpId: string) => Promise<void>
}

export function JumpList({ rows, highlightJumpNumber, rowActions }: JumpListProps) {
  return (
    <div className="@container border-t border-line">
      <div aria-hidden="true" className="hidden items-center border-b border-margin-rule/65 bg-haze/55 py-2.5 font-ledger text-meta text-ink-soft @4xl:flex">
        <div className={`grid min-w-0 flex-1 items-center gap-x-3 px-3 ${ledgerColumns}`}>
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
        {/* matches the row buttons' width, so the headings stay over their columns */}
        {rowActions ? <span className="w-[8.25rem] shrink-0" /> : null}
      </div>
      <ol aria-label="Jumps, newest first" className="divide-y divide-line">
        {rows.map((row) => (
          <JumpListItem key={row.jump.id} row={row} isHighlighted={row.jump.jumpNumber === highlightJumpNumber} rowActions={rowActions} />
        ))}
      </ol>
    </div>
  )
}

function JumpListItem({ row, isHighlighted, rowActions }: { row: JumpListRow; isHighlighted: boolean; rowActions?: JumpRowActionHandlers }) {
  const { jump } = row
  const isIncomplete = missingFields(jump).length > 0

  // the buttons sit beside the link rather than inside it, since a button inside a link isn't valid
  // HTML & a click on it would open the jump too. The row is relative so the confirm strip can cover it.
  return (
    <li className={`relative flex items-stretch transition-colors duration-150 hover:bg-haze ${isHighlighted ? 'just-saved' : ''}`}>
      <Link
        href={`/jumps/${jump.id}`}
        className={`grid min-w-0 flex-1 grid-cols-[12px_1fr_auto] items-center gap-x-4 px-3 py-3.5 @4xl:gap-x-3 @4xl:py-3 ${ledgerColumns}`}
      >
        <JumpProfile exitAltitudeFt={jump.exitAltitudeFt} deployAltitudeFt={jump.deployAltitudeFt} minimumOpeningFt={row.minimumOpeningFt} />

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
      {rowActions ? (
        <JumpRowActions
          jumpId={jump.id}
          jumpNumber={jump.jumpNumber}
          archiveJumpAction={rowActions.archiveJumpAction.bind(null, jump.id)}
          deleteJumpAction={rowActions.deleteJumpAction.bind(null, jump.id)}
        />
      ) : null}
    </li>
  )
}
