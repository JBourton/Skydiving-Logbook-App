import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="mx-auto max-w-[44rem] px-5 pt-20 md:px-10 md:pt-28">
      <div className="border-t-2 border-ink pt-8">
        <p className="font-ledger text-meta text-margin-rule">Entry missing</p>
        <h1 className="mt-2 font-serif text-display">Nothing logged on this page</h1>
        <p className="mt-4 text-title text-ink-soft">That jump or page does not exist, or it has been archived or deleted.</p>
        <Link
          href="/"
          className="mt-8 inline-flex min-h-12 items-center rounded-control bg-ink px-6 font-semibold text-paper transition-colors hover:bg-ink-soft"
        >
          Return to Today
        </Link>
      </div>
    </main>
  )
}
