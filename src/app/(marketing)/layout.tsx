import Link from 'next/link'
import type { ReactNode } from 'react'
import { Wordmark } from '~/components/AppNav'

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[46rem] flex-col px-5 md:px-10">
      <header className="flex items-center justify-between border-b border-line py-5">
        <Wordmark />
        <Link href="/login" className="text-meta font-semibold text-ink-soft underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink">
          Sign in
        </Link>
      </header>
      <main className="flex-1 pb-24">{children}</main>
      <footer className="border-t border-line py-6">
        <nav aria-label="Public pages" className="flex flex-wrap gap-6 text-meta font-semibold text-ink-soft">
          <Link href="/about" className="hover:text-ink whitespace-nowrap">
            About
          </Link>
          <Link href="/contact" className="hover:text-ink whitespace-nowrap">
            Contact
          </Link>
          <Link href="/login" className="hover:text-ink whitespace-nowrap">
            Sign in
          </Link>
        </nav>
      </footer>
    </div>
  )
}
