'use client'

import type { RefObject } from 'react'
import { useFormStatus } from 'react-dom'

export const stripButton = 'inline-flex min-h-10 shrink-0 items-center rounded-control px-3.5 text-meta font-semibold transition-colors'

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

// covers the row it sits in, so that row needs to be relative. At least as tall as the row, & taller
// when a narrow screen wraps the words, rather than spilling out.
export function ConfirmStrip({ action, isWarning, question, consequence, confirmLabel, pendingLabel, confirmButtonRef, onCancel }: ConfirmStripProps) {
  return (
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
