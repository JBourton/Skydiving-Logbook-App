'use client'

import {
  BookOpen,
  Camera,
  ChevronRight,
  Compass,
  Menu,
  NotebookText,
  Package,
  PenLine,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { JumpProfile } from '~/components/JumpProfile'
import { PWAInstallButton } from '~/components/PWAInstall'
import { type Theme, ThemeToggle } from '~/components/ThemeToggle'

const desktopDestinations = [
  { href: '/', label: 'Today' },
  { href: '/jumps', label: 'Logbook' },
  { href: '/progress', label: 'Progress' },
  { href: '/stats', label: 'Stats' },
  { href: '/gear', label: 'Gear' },
]

const sheetDestinations = [
  { href: '/stats', label: 'Stats', icon: TrendingUp },
  { href: '/gear', label: 'Gear', icon: Package },
  { href: '/jumps/import', label: 'Scan logbook pages', icon: Camera },
  { href: '/wrapped', label: 'Year in review', icon: BookOpen },
  { href: '/beta', label: 'Beta visuals', icon: Sparkles },
  { href: '/settings', label: 'Settings', icon: SlidersHorizontal },
]

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  if (href === '/jumps') return pathname === '/jumps' || /^\/jumps\/(?!new|import)/.test(pathname)
  return pathname.startsWith(href)
}

export function Wordmark() {
  return (
    <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 whitespace-nowrap shrink-0 font-serif text-title font-semibold tracking-tight text-ink">
      <JumpProfile exitAltitudeFt={13000} deployAltitudeFt={3500} height={22} label="" />
      <span>Skydive Log</span>
    </Link>
  )
}

export function AppNav({ theme }: { theme: Theme }) {
  const pathname = usePathname()
  const [sheetOpen, setSheetOpen] = useState(false)

  useEffect(() => {
    setSheetOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!sheetOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheetOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [sheetOpen])

  return (
    <>
      {/* Desktop: strict 3-zone single-row header */}
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-[76rem] items-center justify-between gap-8 px-5 py-3 md:px-10 md:py-4">
          <Wordmark />

          <nav aria-label="Main" className="hidden items-center gap-6 md:flex">
            {desktopDestinations.map((destination) => {
              const active = isActive(pathname, destination.href)
              return (
                <Link
                  key={destination.href}
                  href={destination.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative inline-flex min-h-11 items-center whitespace-nowrap shrink-0 text-body font-semibold transition-colors duration-150 ${
                    active ? 'text-ink' : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  {destination.label}
                  {active ? <span aria-hidden="true" className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-margin-rule" /> : null}
                </Link>
              )
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/settings"
              aria-label="Settings"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control text-ink-soft transition-colors hover:bg-haze hover:text-ink md:hidden"
            >
              <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
            </Link>
            <Link
              href="/jumps/new"
              className="hidden min-h-11 items-center gap-2 whitespace-nowrap shrink-0 rounded-control bg-ink px-4 text-meta font-semibold text-paper transition-colors duration-150 hover:bg-ink-soft md:inline-flex"
            >
              <PenLine className="h-4 w-4" aria-hidden="true" />
              Log jump
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile: fixed bottom tab bar kept compact (<10% viewport height) with >=44px hit targets */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur-sm pb-[max(0.35rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-5 items-center px-2 pt-1.5">
          <li>
            <MobileTab href="/" label="Today" icon={BookOpen} active={isActive(pathname, '/')} />
          </li>
          <li>
            <MobileTab href="/jumps" label="Logbook" icon={NotebookText} active={isActive(pathname, '/jumps')} />
          </li>
          <li className="flex justify-center">
            <Link
              href="/jumps/new"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-control bg-ink px-3.5 text-meta font-semibold text-paper transition-transform duration-150 active:scale-[0.97]"
            >
              <PenLine className="h-4 w-4" aria-hidden="true" />
              Log
            </Link>
          </li>
          <li>
            <MobileTab href="/progress" label="Progress" icon={Compass} active={isActive(pathname, '/progress')} />
          </li>
          <li>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-expanded={sheetOpen}
              className={`flex min-h-11 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                sheetOpen ? 'text-ink' : 'text-ink-soft'
              }`}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      {/* Mobile More Bottom Sheet */}
      {sheetOpen ? (
        <div className="fixed inset-0 z-50 flex items-end bg-ink/35 backdrop-blur-[2px] md:hidden" onClick={() => setSheetOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More logbook sections"
            onClick={(event) => event.stopPropagation()}
            className="w-full rounded-t-panel border-t border-line bg-paper px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-line pb-3">
              <span className="font-serif text-title font-semibold text-ink">Logbook folio</span>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Close menu"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-control text-ink-soft hover:bg-haze hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <ul className="divide-y divide-line">
              {sheetDestinations.map((item) => {
                const Icon = item.icon
                const active = isActive(pathname, item.href)
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-12 items-center justify-between py-2.5 font-semibold ${active ? 'text-margin-rule' : 'text-ink'}`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-ink-soft" aria-hidden="true" />
                        {item.label}
                      </span>
                      <ChevronRight className="h-4 w-4 text-ink-faint" aria-hidden="true" />
                    </Link>
                  </li>
                )
              })}
            </ul>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <ThemeToggle initialTheme={theme} />
              <PWAInstallButton compact />
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

function MobileTab({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string
  label: string
  icon: typeof BookOpen
  active: boolean
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`relative flex min-h-11 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
        active ? 'text-ink' : 'text-ink-soft'
      }`}
    >
      {active ? <span aria-hidden="true" className="absolute top-0 h-0.5 w-6 bg-margin-rule" /> : null}
      <Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
      <span>{label}</span>
    </Link>
  )
}
