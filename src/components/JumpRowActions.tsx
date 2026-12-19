'use client'

import { Archive, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ConfirmStrip } from '~/components/ConfirmStrip'
import { useDismissable } from '~/components/use-dismissable'

// closed: just the buttons. menu: the narrow-screen list of edit, archive & delete. The 2 confirm
// stages cover the row with a strip asking whether to go ahead, which wide screens go straight to.
type RowActionsStage = 'closed' | 'menu' | 'confirm-archive' | 'confirm-delete'

// no display or hover colour here, since each button sets its own & 2 of either would fight
const iconButton = 'h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-soft transition-colors hover:bg-haze-strong'
const menuItem = 'flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-left font-semibold transition-colors hover:bg-haze'

type JumpRowActionsProps = {
  jumpId: string
  jumpNumber: number
  archiveJumpAction: () => Promise<void>
  deleteJumpAction: () => Promise<void>
}

export function JumpRowActions({ jumpId, jumpNumber, archiveJumpAction, deleteJumpAction }: JumpRowActionsProps) {
  const [stage, setStage] = useState<RowActionsStage>('closed')
  const containerRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLButtonElement | null>(null)
  const firstMenuItemRef = useRef<HTMLAnchorElement>(null)
  const confirmButtonRef = useRef<HTMLButtonElement>(null)
  const editHref = `/jumps/${jumpId}/edit?from=logbook`

  function open(nextStage: RowActionsStage, opener: HTMLButtonElement) {
    // I remember which button opened things, so closing them puts keyboard focus back there
    openerRef.current = opener
    setStage(nextStage)
  }

  function closeAndRefocus() {
    setStage('closed')
    openerRef.current?.focus()
  }

  useEffect(() => {
    if (stage === 'menu') firstMenuItemRef.current?.focus()
    if (stage === 'confirm-archive' || stage === 'confirm-delete') confirmButtonRef.current?.focus()
  }, [stage])

  useDismissable(stage !== 'closed', containerRef, () => setStage('closed'), openerRef)

  // not positioned itself, so the menu & strips place themselves against the row (the <li>)
  return (
    <div ref={containerRef} className="flex w-11 shrink-0 items-center justify-end @4xl:w-[8.25rem]">
      {/* narrow rows only have room for 1 button, so it opens a menu with all 3 */}
      <button
        type="button"
        onClick={(event) => open('menu', event.currentTarget)}
        aria-label={`Actions for jump ${jumpNumber}`}
        aria-expanded={stage === 'menu'}
        className={`inline-flex hover:text-ink @4xl:hidden ${iconButton}`}
      >
        <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
      </button>

      <Link href={editHref} aria-label={`Edit jump ${jumpNumber}`} title={`Edit jump ${jumpNumber}`} className={`hidden hover:text-ink @4xl:inline-flex ${iconButton}`}>
        <Pencil className="h-4 w-4" aria-hidden="true" />
      </Link>
      <button
        type="button"
        onClick={(event) => open('confirm-archive', event.currentTarget)}
        aria-label={`Archive jump ${jumpNumber}`}
        title={`Archive jump ${jumpNumber}`}
        className={`hidden hover:text-ink @4xl:inline-flex ${iconButton}`}
      >
        <Archive className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={(event) => open('confirm-delete', event.currentTarget)}
        aria-label={`Delete jump ${jumpNumber} for good`}
        title={`Delete jump ${jumpNumber} for good`}
        className={`hidden hover:text-warn @4xl:inline-flex ${iconButton}`}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>

      {stage === 'menu' ? (
        <div className="absolute top-full right-2 z-20 -mt-1 w-52 rounded-panel border border-line bg-paper p-1.5">
          <Link ref={firstMenuItemRef} href={editHref} className={`${menuItem} text-ink`}>
            <Pencil className="h-4 w-4 text-ink-soft" aria-hidden="true" />
            Edit
          </Link>
          <button type="button" onClick={() => setStage('confirm-archive')} className={`${menuItem} text-ink`}>
            <Archive className="h-4 w-4 text-ink-soft" aria-hidden="true" />
            Archive
          </button>
          <button type="button" onClick={() => setStage('confirm-delete')} className={`${menuItem} text-warn`}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete for good
          </button>
        </div>
      ) : null}

      {stage === 'confirm-archive' ? (
        <ConfirmStrip
          action={archiveJumpAction}
          isWarning={false}
          question={`Archive jump ${jumpNumber}?`}
          consequence="It leaves your logbook and stats, keeps its number, and can be restored."
          confirmLabel="Archive"
          pendingLabel="Archiving…"
          confirmButtonRef={confirmButtonRef}
          onCancel={closeAndRefocus}
        />
      ) : null}
      {stage === 'confirm-delete' ? (
        <ConfirmStrip
          action={deleteJumpAction}
          isWarning
          question={`Delete jump ${jumpNumber} for good?`}
          consequence="Any later jumps move down by 1."
          confirmLabel="Delete"
          pendingLabel="Deleting…"
          confirmButtonRef={confirmButtonRef}
          onCancel={closeAndRefocus}
        />
      ) : null}
    </div>
  )
}
