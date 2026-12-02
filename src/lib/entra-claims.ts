import type { ExternalIdentity } from '~/domain/user'
import { allowedProviderUserIds } from '~/lib/auth-env'

// Reading an Entra id token, kept apart from auth.ts so it can be tested without loading Auth.js.

function claimString(claims: Record<string, unknown>, name: string): string | null {
  const value = claims[name]
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
}

/**
 * Pulls the bits we need out of an Entra id token, or null when it can't.
 *
 * `oid` is the object id: the same value for this person across every app in the tenant, which is
 * what `users.entra_object_id` stores. `sub` is only stable per application, so it's a last resort
 * rather than a first choice — matching on it would strand the user if the App Registration ever
 * gets replaced.
 */
export function toExternalIdentity(claims: Record<string, unknown>): ExternalIdentity | null {
  const providerUserId = claimString(claims, 'oid') ?? claimString(claims, 'sub')
  const email = claimString(claims, 'email') ?? claimString(claims, 'preferred_username') ?? claimString(claims, 'upn')
  if (!providerUserId || !email) return null

  return { providerUserId, email, displayName: claimString(claims, 'name') }
}

/** An empty allowlist lets anyone the App Registration admits in; see ARCHITECTURE §5. */
export function isAllowedToSignIn(providerUserId: string): boolean {
  const allowed = allowedProviderUserIds()
  return allowed.length === 0 || allowed.includes(providerUserId)
}
