import type { Metadata } from 'next'
import { TextLink } from '~/components/Primitives'
import { isDemoMode } from '~/lib/services'

export const metadata: Metadata = { title: 'Sign in' }

export default function LoginPage() {
  return (
    <section className="pt-16 md:pt-24">
      <p className="mb-2 font-ledger text-meta text-margin-rule">Private access</p>
      <h1 className="font-serif text-display">Sign in</h1>
      <p className="mt-4 text-title text-ink-soft">This logbook is private. Sign in with the Microsoft account it belongs to.</p>
      <div className="mt-8 border-t border-line pt-8">
        <button
          type="button"
          disabled
          className="min-h-14 w-full rounded-control bg-ink px-6 text-title font-semibold text-paper opacity-45 sm:w-auto sm:min-w-80"
        >
          Sign in with Microsoft
        </button>
        <p className="mt-3 text-meta text-ink-soft">Sign-in arrives with Microsoft Entra ID.</p>
        {isDemoMode() ? (
          <p className="mt-8">
            <TextLink href="/">Look around the sample logbook</TextLink>
          </p>
        ) : null}
      </div>
    </section>
  )
}
