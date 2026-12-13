import { ArchivedJumpActions } from '~/components/ArchivedJumpActions'
import { formatDate } from '~/lib/format'
import type { ArchivedJumpRow } from '~/lib/logbook-view'

type ArchivedJumpListProps = {
  rows: readonly ArchivedJumpRow[]
  restoreJumpAction: (jumpId: string) => Promise<void>
  deleteJumpAction: (jumpId: string) => Promise<void>
}

// plain rows rather than links, since an archived jump has no page of its own until it's restored
export function ArchivedJumpList({ rows, restoreJumpAction, deleteJumpAction }: ArchivedJumpListProps) {
  return (
    <ol aria-label="Archived jumps, most recently archived first" className="@container divide-y divide-line border-y border-line">
      {rows.map(({ jump, dropZoneName }) => (
        <li key={jump.id} className="relative flex items-center gap-3 px-3 py-3.5">
          {/* narrow: number & date on 1 line, like the logbook's rows. Wide: 1 line of columns, where
              `contents` lets the number & date join the grid as cells of their own. */}
          <div className="min-w-0 flex-1 @2xl:grid @2xl:grid-cols-[3.5rem_8.5rem_1fr_auto] @2xl:items-baseline @2xl:gap-x-3">
            <p className="flex items-baseline gap-3 @2xl:contents">
              <span className="font-ledger text-title font-semibold text-ink-soft">{jump.jumpNumber}</span>
              <span className="font-ledger text-meta text-ink-soft @2xl:text-body @2xl:text-ink">{formatDate(jump.date)}</span>
            </p>
            <p className="truncate text-ink">{dropZoneName ?? 'No drop zone'}</p>
            {jump.archivedAt ? <p className="font-ledger text-meta text-ink-soft">Archived {formatDate(jump.archivedAt.toISOString().slice(0, 10))}</p> : null}
          </div>
          <ArchivedJumpActions
            jumpNumber={jump.jumpNumber}
            restoreJumpAction={restoreJumpAction.bind(null, jump.id)}
            deleteJumpAction={deleteJumpAction.bind(null, jump.id)}
          />
        </li>
      ))}
    </ol>
  )
}
