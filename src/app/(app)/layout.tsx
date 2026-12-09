import { cookies } from 'next/headers'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { AppNav } from '~/components/AppNav'
import { PWAInstallButton } from '~/components/PWAInstall'
import { ThemeToggle } from '~/components/ThemeToggle'
import { getCurrentAccount } from '~/lib/current-user'
import { isDemoMode } from '~/lib/services'

const colophonLinks = [
  { href: '/jumps/import', label: 'Scan pages' },
  { href: '/wrapped', label: 'Year in review' },
  { href: '/beta', label: 'Beta' },
  { href: '/settings', label: 'Settings' },
  { href: '/about', label: 'About' },
]

export default async function AppLayout({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get('theme')?.value === 'dark' ? 'dark' : 'light'
  const account = await getCurrentAccount()

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-ink focus:px-4 focus:py-3 focus:text-paper"
      >
        Skip to content
      </a>
      <AppNav theme={theme} account={account} />
      <main id="main" className="mx-auto w-full max-w-[76rem] flex-1 px-5 pb-28 md:px-10 md:pb-20">
        {children}
      </main>
      <footer className="border-t border-line bg-paper pb-24 md:pb-8">
        <div className="mx-auto flex max-w-[76rem] flex-col gap-4 px-5 pt-6 md:flex-row md:items-center md:justify-between md:px-10">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <nav aria-label="Logbook index" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-meta font-semibold text-ink-soft">
              {colophonLinks.map((link) => (
                <Link key={link.href} href={link.href} className="whitespace-nowrap hover:text-ink">
                  {link.label}
                </Link>
              ))}
            </nav>
            {isDemoMode() ? (
              <span className="text-meta text-ink-faint">Sample logbook · resets on restart</span>
            ) : null}
          </div>
          <div className="hidden items-center gap-4 md:flex">
            <PWAInstallButton compact />
            <ThemeToggle initialTheme={theme} />
          </div>
        </div>
      </footer>
    </div>
  )
}
