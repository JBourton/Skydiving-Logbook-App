import NextAuth from 'next-auth'
import { authConfig } from '~/lib/auth-config'
import { isSignInConfigured } from '~/lib/auth-env'
import { isAllowedToSignIn, toExternalIdentity } from '~/lib/entra-claims'
import { getServices } from '~/lib/services'
import { addMissingStarterTags } from '~/lib/starter-tags'

// The Node-runtime half of Auth.js (see the note at the top of auth-env.ts).
// This one is allowed to touch the database, because only route handlers and server components
// load it — never the proxy.

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    signIn({ profile }) {
      if (!profile) return false
      const identity = toExternalIdentity(profile)
      return identity !== null && isAllowedToSignIn(identity.providerUserId)
    },

    /**
     * Runs on sign-in only: `profile` is supplied once, when the code is exchanged, and is
     * undefined on the reads that follow. So the user row is resolved once per sign-in, and every
     * request after that reads the id straight off the cookie with no database query at all.
     */
    async jwt({ token, profile }) {
      if (!profile) return token

      const identity = toExternalIdentity(profile)
      if (!identity) throw new Error('Entra returned a profile with no usable object id or email')

      const { userRepository, tagRepository } = getServices()
      const { user, created } = await userRepository.findOrCreateByExternalIdentity(identity)
      if (created) await addMissingStarterTags(tagRepository, user.id)

      token.userId = user.id
      // the account menu shows who signed in, so keep what we matched on rather than whatever the
      // provider happened to include (Entra often sends no email claim at all)
      token.name = identity.displayName ?? token.name
      token.email = identity.email
      // the Entra provider turns the profile photo into a base64 string, which would ride along in
      // the session cookie on every request. Nothing here shows it, so it doesn't get kept.
      delete token.picture
      return token
    },

    session({ session, token }) {
      // read back off the token as unknown & narrowed: the JWT is a bag of claims, and this one is ours
      const userId: unknown = token.userId
      if (typeof userId === 'string' && userId.length > 0) session.user.id = userId
      return session
    },
  },
})

export { isSignInConfigured }
