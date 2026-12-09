// What the account menu shows, decided from facts the server already has. Kept free of Auth.js
// imports so it can be unit tested on its own: current-user.ts does the asking, this does the deciding.

export type Account =
  | { kind: 'signed-in'; name: string | null; email: string | null }
  | { kind: 'demo' }
  | { kind: 'development' }
  | { kind: 'signed-out' }

type SessionUser = { id?: string | null; name?: string | null; email?: string | null }

function textOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

export function describeAccount(input: {
  isDemo: boolean
  signInConfigured: boolean
  sessionUser: SessionUser | null
}): Account {
  if (input.isDemo) return { kind: 'demo' }

  // without the Entra variables the app runs as the DEV_USER_ID user, so there's no one to sign out
  if (!input.signInConfigured) return { kind: 'development' }

  // a session with no user id is not a sign-in the rest of the app would accept, so don't show it as one
  const sessionUser = input.sessionUser
  if (!sessionUser || !textOrNull(sessionUser.id)) return { kind: 'signed-out' }

  return { kind: 'signed-in', name: textOrNull(sessionUser.name), email: textOrNull(sessionUser.email) }
}
