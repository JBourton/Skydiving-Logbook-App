'use client'

import { Archive, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'

// closed: just the buttons. menu: the narrow-screen list of edit, archive & delete. The 2 confirm
// stages cover the row with a strip asking whether to go ahead, which wide screens go straight to.
type RowActionsStage = 'closed' | 'menu' | 'confirm-archive' | 'confirm-delete'

// no display or hover colour here, since each button sets its own & 2 of either would fight
const iconButton = 'h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-soft transition-colors hover:bg-haze-strong'
const menuItem = 'flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-left font-semibold transition-colors hover:bg-haze'
const stripButton = 'inline-flex min-h-10 shrink-0 items-center rounded-control px-3.5 text-meta font-semibold transition-colors'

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

  useEffect(() => {
    if (stage === 'closed') return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setStage('closed')
      openerRef.current?.focus()
    }
    // a click somewhere else means they've moved on, so focus stays wherever they clicked
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setStage('closed')
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [stage])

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
          consequence="It leaves your logbook and stats but keeps its number."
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

type ConfirmStripProps = {
  action: () => Promise<void>
  isWarning: boolean
  question: string
  consequence: string
  confirmLabel: string
  pendingLabel: string
  confirmButtonRef: RefObject<HTMLButtonElement | null>
  onCancel: () => void
}

function ConfirmStrip({ action, isWarning, question, consequence, confirmLabel, pendingLabel, confirmButtonRef, onCancel }: ConfirmStripProps) {
  return (
    // at least as tall as the row, & taller when a narrow screen wraps the words, rather than spilling out
    <form action={action} className={`absolute inset-x-0 top-0 z-10 flex min-h-full items-center gap-2 border-y px-3 py-2 ${isWarning ? 'border-warn/35 bg-warn-soft' : 'border-line bg-haze'}`}>
      <div className="mr-auto min-w-0">
        <p className={`font-semibold ${isWarning ? 'text-warn' : 'text-ink'}`}>{question}</p>
        <p className="text-meta text-ink-soft">{consequence}</p>
      </div>
      <ConfirmButton buttonRef={confirmButtonRef} label={confirmLabel} pendingLabel={pendingLabel} colours={isWarning ? 'bg-warn text-paper' : 'bg-ink text-paper'} />
      <button type="button" onClick={onCancel} className={`${stripButton} text-ink hover:bg-paper`}>
        Cancel
      </button>
    </form>
  )
}

// a child of the form, because useFormStatus only sees the form it's rendered inside
function ConfirmButton({ buttonRef, label, pendingLabel, colours }: { buttonRef: RefObject<HTMLButtonElement | null>; label: string; pendingLabel: string; colours: string }) {
  const { pending } = useFormStatus()
  return (
    <button ref={buttonRef} type="submit" disabled={pending} className={`${stripButton} ${colours} disabled:opacity-60`}>
      {pending ? pendingLabel : label}
    </button>
  )
}
