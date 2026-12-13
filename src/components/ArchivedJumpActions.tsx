'use client'

import { ArchiveRestore, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { ConfirmStrip, stripButton } from '~/components/ConfirmStrip'
import { useDismissable } from '~/components/use-dismissable'

type ArchivedJumpActionsProps = {
  jumpNumber: number
  restoreJumpAction: () => Promise<void>
  deleteJumpAction: () => Promise<void>
}

// restoring puts a jump back exactly as it was, so it needs no confirming. Deleting for good does.
export function ArchivedJumpActions({ jumpNumber, restoreJumpAction, deleteJumpAction }: ArchivedJumpActionsProps) {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const deleteButtonRef = useRef<HTMLButtonElement>(null)
  const confirmButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (isConfirmingDelete) confirmButtonRef.current?.focus()
  }, [isConfirmingDelete])

  useDismissable(isConfirmingDelete, containerRef, () => setIsConfirmingDelete(false), deleteButtonRef)

  return (
    <div ref={containerRef} className="flex shrink-0 items-center gap-1">
      <form action={restoreJumpAction}>
        <RestoreButton jumpNumber={jumpNumber} />
      </form>
      <button
        ref={deleteButtonRef}
        type="button"
        onClick={() => setIsConfirmingDelete(true)}
        aria-label={`Delete jump ${jumpNumber} for good`}
        title={`Delete jump ${jumpNumber} for good`}
        className="inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-soft transition-colors hover:bg-haze-strong hover:text-warn"
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>

      {isConfirmingDelete ? (
        <ConfirmStrip
          action={deleteJumpAction}
          isWarning
          question={`Delete jump ${jumpNumber} for good?`}
          consequence="Any later jumps move down by 1."
          confirmLabel="Delete"
          pendingLabel="Deleting…"
          confirmButtonRef={confirmButtonRef}
          onCancel={() => {
            setIsConfirmingDelete(false)
            deleteButtonRef.current?.focus()
          }}
        />
      ) : null}
    </div>
  )
}

function RestoreButton({ jumpNumber }: { jumpNumber: number }) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending} aria-label={`Restore jump ${jumpNumber}`} className={`${stripButton} gap-2 border border-line text-ink hover:border-ink hover:bg-haze disabled:opacity-60`}>
      <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
      {/* the label needs room, so phones get the icon alone, which the aria-label already names */}
      <span className="hidden @lg:inline">{pending ? 'Restoring…' : 'Restore'}</span>
    </button>
  )
}
