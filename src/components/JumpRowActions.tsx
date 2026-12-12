'use client'

import { MoreHorizontal, Pencil, Trash2, X } from 'lucide-react'
import Link from 'next/link'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'

// closed: just the buttons. choosing: the narrow-screen strip offering edit or delete.
// confirming: the strip asking whether to delete, which wide screens go straight to from the bin.
type RowActionsStage = 'closed' | 'choosing' | 'confirming'

// no display or hover colour here, since each button sets its own & 2 of either would fight
const iconButton = 'h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-soft transition-colors hover:bg-haze-strong'
const stripButton = 'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-control px-3.5 text-meta font-semibold transition-colors'

export function JumpRowActions({ jumpId, jumpNumber, deleteJumpAction }: { jumpId: string; jumpNumber: number; deleteJumpAction: () => Promise<void> }) {
  const [stage, setStage] = useState<RowActionsStage>('closed')
  const containerRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLButtonElement | null>(null)
  const editInStripRef = useRef<HTMLAnchorElement>(null)
  const confirmDeleteRef = useRef<HTMLButtonElement>(null)
  const editHref = `/jumps/${jumpId}/edit?from=logbook`

  function open(nextStage: RowActionsStage, opener: HTMLButtonElement) {
    // I remember which button opened the strip, so closing it puts keyboard focus back there
    openerRef.current = opener
    setStage(nextStage)
  }

  function closeAndRefocus() {
    setStage('closed')
    openerRef.current?.focus()
  }

  useEffect(() => {
    if (stage === 'choosing') editInStripRef.current?.focus()
    if (stage === 'confirming') confirmDeleteRef.current?.focus()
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

  return (
    <div ref={containerRef} className="flex w-11 shrink-0 items-center justify-end @4xl:w-[5.5rem]">
      {/* narrow rows only have room for 1 button, so it opens a strip with both choices */}
      <button
        type="button"
        onClick={(event) => open('choosing', event.currentTarget)}
        aria-label={`Edit or delete jump ${jumpNumber}`}
        aria-expanded={stage !== 'closed'}
        className={`inline-flex hover:text-ink @4xl:hidden ${iconButton}`}
      >
        <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
      </button>

      <Link href={editHref} aria-label={`Edit jump ${jumpNumber}`} title={`Edit jump ${jumpNumber}`} className={`hidden hover:text-ink @4xl:inline-flex ${iconButton}`}>
        <Pencil className="h-4 w-4" aria-hidden="true" />
      </Link>
      <button
        type="button"
        onClick={(event) => open('confirming', event.currentTarget)}
        aria-label={`Delete jump ${jumpNumber}`}
        title={`Delete jump ${jumpNumber}`}
        className={`hidden hover:text-warn @4xl:inline-flex ${iconButton}`}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>

      {stage === 'choosing' ? (
        <div className="absolute inset-0 z-10 flex items-center gap-2 border-y border-ink/15 bg-paper px-3">
          <p className="mr-auto font-ledger text-meta text-ink-soft">Jump {jumpNumber}</p>
          <Link ref={editInStripRef} href={editHref} className={`${stripButton} border border-line text-ink hover:border-ink hover:bg-haze`}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit
          </Link>
          <button type="button" onClick={() => setStage('confirming')} className={`${stripButton} border border-warn/35 text-warn hover:bg-warn-soft`}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete
          </button>
          <button type="button" onClick={closeAndRefocus} aria-label="Close" className={`inline-flex hover:text-ink ${iconButton}`}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {stage === 'confirming' ? (
        <form action={deleteJumpAction} className="absolute inset-0 z-10 flex items-center gap-2 border-y border-warn/35 bg-warn-soft px-3">
          <div className="mr-auto min-w-0">
            <p className="font-semibold text-warn">Delete jump {jumpNumber}?</p>
            <p className="truncate text-meta text-ink-soft">You can&apos;t reuse number {jumpNumber}.</p>
          </div>
          <ConfirmDeleteButton buttonRef={confirmDeleteRef} />
          <button type="button" onClick={closeAndRefocus} className={`${stripButton} text-ink hover:bg-paper`}>
            Cancel
          </button>
        </form>
      ) : null}
    </div>
  )
}

// a child of the form, because useFormStatus only sees the form it's rendered inside
function ConfirmDeleteButton({ buttonRef }: { buttonRef: RefObject<HTMLButtonElement | null> }) {
  const { pending } = useFormStatus()
  return (
    <button ref={buttonRef} type="submit" disabled={pending} className={`${stripButton} bg-warn text-paper disabled:opacity-60`}>
      {pending ? 'Deleting…' : 'Delete'}
    </button>
  )
}
