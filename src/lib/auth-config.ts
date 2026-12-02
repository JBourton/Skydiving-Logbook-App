import type { NextAuthConfig } from 'next-auth'
import MicrosoftEntraId from 'next-auth/providers/microsoft-entra-id'
import { isSignInConfigured } from '~/lib/auth-env'

// The provider half of the Auth.js config. Kept apart from auth.ts so the database-touching
// callbacks live in one place, and apart from auth-env.ts so the proxy never imports Auth.js.

export const authConfig = {
  providers: isSignInConfigured()
    ? [
        MicrosoftEntraId({
          clientId: process.env.AUTH_MICROSOFT_ENTRA_ID_ID,
          clientSecret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
          issuer: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
        }),
      ]
    : [],
  // no session table, so no database adapter: the session is a signed httpOnly cookie (ADR 0002)
  session: { strategy: 'jwt' },
  pages: { signIn: '/login', error: '/login' },
  // Vercel sets the host itself; this is here so the same build works behind any other proxy
  trustHost: true,
} satisfies NextAuthConfig
