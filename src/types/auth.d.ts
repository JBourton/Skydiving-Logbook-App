import type { DefaultSession } from 'next-auth'

// session.user.id and the token's userId are this app's own users.id, not anything Entra sent.
// Declared here so neither needs casting at the call site (AGENTS.md §2.4: no `any`, no ts-ignore).

declare module 'next-auth' {
  interface Session {
    user: { id: string } & DefaultSession['user']
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    userId?: string
  }
}
