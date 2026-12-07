// Environment questions about sign-in, kept in their own file with no imports at all.
//
// src/proxy.ts runs before every matched request, so whatever it imports lands in that bundle.
// Pulling these out of auth-config.ts keeps Auth.js, the Entra provider and (through services.ts)
// Drizzle out of the proxy entirely.

/** Routes that need a signed-in user. Everything else (/about, /contact, /login) stays public. */
const PRIVATE_PREFIXES = ['/jumps', '/gear', '/progress', '/settings', '/stats', '/wrapped', '/beta'] as const

export function isPrivatePath(pathname: string): boolean {
  return pathname === '/' || PRIVATE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

/**
 * True once the Entra App Registration's details are in the environment. Until then the provider
 * list is empty, the sign-in button stays disabled, the proxy waves everything through and
 * getCurrentUserId() falls back to DEV_USER_ID — so a demo deploy and a fresh clone both work with
 * no Entra tenant anywhere, and nothing calls Auth.js only to find it has no secret to work with.
 */
export function isSignInConfigured(): boolean {
  return Boolean(
    process.env.AUTH_MICROSOFT_ENTRA_ID_ID &&
      process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET &&
      process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
  )
}

export function isDemoData(): boolean {
  return process.env.DATA_SOURCE === 'demo'
}

/**
 * Entra object ids allowed to sign in, from AUTH_ALLOWED_USER_IDS (comma separated).
 * Empty means no allowlist, which is the one change ARCHITECTURE §5 describes for going multi-user.
 * It isn't "open to the internet" even then: the App Registration is single-tenant.
 */
export function allowedProviderUserIds(): string[] {
  return (process.env.AUTH_ALLOWED_USER_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id.length > 0)
}
