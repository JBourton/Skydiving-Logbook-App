import type { Metadata } from 'next'
import { signInAction } from '~/app/(marketing)/login/actions'
import { TextLink } from '~/components/Primitives'
import { isSignInConfigured } from '~/lib/auth-env'
import { isDemoMode } from '~/lib/services'

export const metadata: Metadata = { title: 'Sign in' }

const signInButton =
  'min-h-14 w-full rounded-control bg-ink px-6 text-title font-semibold text-paper transition-colors hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto sm:min-w-80'

export default function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const canSignIn = isSignInConfigured() && !isDemoMode()

  return (
    <section className="pt-16 md:pt-24">
      <p className="mb-2 font-ledger text-meta text-margin-rule">Private access</p>
      <h1 className="font-serif text-display">Sign in</h1>
      <p className="mt-4 text-title text-ink-soft">This logbook is private. Sign in with the Microsoft account it belongs to.</p>
      <div className="mt-8 border-t border-line pt-8">
        {canSignIn ? (
          <form action={signInAction}>
            <button type="submit" className={signInButton}>
              Sign in with Microsoft
            </button>
          </form>
        ) : (
          <>
            <button type="button" disabled className={signInButton}>
              Sign in with Microsoft
            </button>
            <p className="mt-3 text-meta text-ink-soft">Sign-in arrives with Microsoft Entra ID.</p>
          </>
        )}
        <SignInProblem searchParams={searchParams} />
        {isDemoMode() ? (
          <p className="mt-8">
            <TextLink href="/">Look around the sample logbook</TextLink>
          </p>
        ) : null}
      </div>
    </section>
  )
}

/**
 * Auth.js sends failures back here as ?error=. AccessDenied is the one that matters: it's the
 * allowlist in AUTH_ALLOWED_USER_IDS turning someone away, and it should read as deliberate
 * rather than broken.
 */
async function SignInProblem({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const error = (await searchParams).error
  if (typeof error !== 'string') return null

  const message =
    error === 'AccessDenied'
      ? 'That account is not on the list for this logbook.'
      : 'Sign-in did not finish. Have another go, and if it keeps happening the server logs will say why.'

  return (
    <p role="alert" className="mt-5 max-w-[32rem] rounded-control border border-warn/35 bg-warn-soft px-4 py-3 font-semibold text-warn">
      {message}
    </p>
  )
}
