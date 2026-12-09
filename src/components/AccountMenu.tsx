'use client'

import { CircleUserRound, LogOut, SlidersHorizontal } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { signOutAction } from '~/app/(marketing)/login/actions'
import type { Account } from '~/lib/account'

const menuItem =
  'flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-left font-semibold text-ink transition-colors hover:bg-haze'

export function AccountMenu({ account }: { account: Account }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const panelId = useId()

  // a link inside the menu was followed, so the menu has done its job
  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  if (account.kind === 'signed-out') {
    return (
      <Link
        href="/login"
        className="inline-flex min-h-11 items-center rounded-control px-3 text-meta font-semibold text-ink-soft transition-colors hover:bg-haze hover:text-ink"
      >
        Sign in
      </Link>
    )
  }

  const label = account.kind === 'signed-in' ? `Account: ${account.name ?? account.email ?? 'signed in'}` : 'Account'

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={label}
        className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full transition-colors hover:bg-haze hover:text-ink ${
          open ? 'bg-haze text-ink' : 'text-ink-soft'
        }`}
      >
        <CircleUserRound className="h-7 w-7" strokeWidth={1.5} aria-hidden="true" />
      </button>

      {open ? (
        <div
          id={panelId}
          className="absolute top-full right-0 z-50 mt-2 w-[min(20rem,calc(100vw-2.5rem))] rounded-panel border border-line bg-paper p-4"
        >
          <AccountDetails account={account} />
          <div className="mt-4 border-t border-line pt-2">
            <Link href="/settings" className={menuItem}>
              <SlidersHorizontal className="h-4 w-4 text-ink-soft" aria-hidden="true" />
              Settings
            </Link>
            {account.kind === 'signed-in' ? (
              <form action={signOutAction}>
                <button type="submit" className={menuItem}>
                  <LogOut className="h-4 w-4 text-ink-soft" aria-hidden="true" />
                  Sign out
                </button>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function AccountDetails({ account }: { account: Account }) {
  if (account.kind === 'signed-in') {
    return (
      <>
        <div className="flex items-start gap-3">
          <CircleUserRound className="h-10 w-10 shrink-0 text-ink-soft" strokeWidth={1.25} aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-semibold break-words text-ink">{account.name ?? 'Signed in'}</p>
            {account.email ? <p className="mt-0.5 break-all text-meta text-ink-soft">{account.email}</p> : null}
          </div>
        </div>
        <p className="mt-3 text-meta text-ink-faint">Signed in with Microsoft</p>
      </>
    )
  }

  const copy =
    account.kind === 'demo'
      ? { title: 'Sample logbook', body: 'You are looking at demo data. Nothing here is saved, and it resets on restart.' }
      : {
          title: 'Local development',
          body: 'Running as the DEV_USER_ID user, not through Microsoft. Add the Entra variables to .env.local to test the real sign-in.',
        }

  return (
    <div className="flex items-start gap-3">
      <CircleUserRound className="h-10 w-10 shrink-0 text-ink-soft" strokeWidth={1.25} aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold text-ink">{copy.title}</p>
        <p className="mt-0.5 text-meta text-ink-soft">{copy.body}</p>
      </div>
    </div>
  )
}
