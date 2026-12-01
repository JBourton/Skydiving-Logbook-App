import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'About' }

export default function AboutPage() {
  return (
    <article className="pt-12 md:pt-20">
      <p className="mb-2 font-ledger text-meta text-margin-rule">Colophon</p>
      <h1 className="font-serif text-display">A skydiving logbook for reading on the ground</h1>
      <div className="mt-8 flex flex-col gap-5 border-t border-line pt-8 text-title leading-relaxed text-ink">
        <p>
          It&apos;s a private, digital copy of a paper logbook. Photograph a page and an AI vision model reads the handwriting, but nothing is saved until you&apos;ve checked every jump against the photo.
        </p>
        <p>From there it keeps track of currency, the route to your next British Skydiving licence, your gear and your personal bests.</p>
        <p className="text-body text-ink-soft">
          It&apos;s built with Next.js, TypeScript and Postgres in a ports-and-adapters layout, so the OCR model, database, storage and sign-in provider can each be swapped without touching the rest.{' '}
          <a
            href="https://github.com/JBourton/Skydiving-Logbook-App"
            className="font-semibold text-ink underline decoration-1.5 underline-offset-4 decoration-line hover:decoration-margin-rule"
          >
            The source is on GitHub
          </a>
          .
        </p>
      </div>
    </article>
  )
}
