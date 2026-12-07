import { redirect } from 'next/navigation'
import { auth } from '~/lib/auth'
import { isSignInConfigured } from '~/lib/auth-env'
import { demoSettings } from '~/lib/demo-data'
import { isDemoMode } from '~/lib/services'

// the single seam between pages & identity. Every page & server action asks this for the userId,
// which is why sign-in landing meant changing this function and almost nothing else.
export async function getCurrentUserId(): Promise<string> {
  if (isDemoMode()) return demoSettings.userId

  // asking Auth.js anything before Entra is configured just earns a MissingSecret on every request
  if (isSignInConfigured()) {
    const session = await auth()
    const signedInUserId = session?.user?.id
    if (typeof signedInUserId === 'string' && signedInUserId.length > 0) return signedInUserId

    // sign-in is set up but there's no valid session: the cookie is missing, expired or forged.
    // An expired session is the everyday case & deserves the sign-in page, not an error page.
    // redirect() throws too, so this still fails closed.
    redirect('/login')
  }

  // before sign-in is configured, local development borrows a fixed user. I refuse it in production
  // so an unauthenticated deploy can't quietly expose a real logbook.
  const developmentUserId = process.env.DEV_USER_ID
  if (developmentUserId && process.env.NODE_ENV !== 'production') return developmentUserId

  throw new Error('No signed-in user. Sign in, or set DEV_USER_ID in .env.local for local development, or DATA_SOURCE=demo to use sample data.')
}

/** The signed-in person's name or email, for the "signed in as" line. Null in demo mode & local development. */
export async function getCurrentUserLabel(): Promise<string | null> {
  if (isDemoMode() || !isSignInConfigured()) return null
  const session = await auth()
  return session?.user?.name ?? session?.user?.email ?? null
}
