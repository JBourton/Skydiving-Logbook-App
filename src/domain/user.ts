// The person a logbook belongs to. Which identity provider signed them in is an adapter concern,
// so the domain only knows that a user may have an external identity attached, never whose it is.

export type User = {
  id: string
  email: string
  displayName: string | null
  /** Entra's object id for this person, once they've signed in at least once. */
  entraObjectId: string | null
  createdAt: Date
  updatedAt: Date
}

/**
 * What an identity provider tells us about whoever just signed in.
 *
 * `providerUserId` is Entra's `oid` claim: stable for the life of the account and never reused,
 * which is exactly what an email address is not. Emails get reassigned and people change theirs,
 * so the provider id is what a user row is matched on once the two are linked.
 */
export type ExternalIdentity = {
  providerUserId: string
  email: string
  displayName: string | null
}

/** `created` is true only for a brand-new row, which is what decides whether starter tags get seeded. */
export type ResolvedUser = {
  user: User
  created: boolean
}

/** Emails are compared and stored lowercased, since Entra's casing isn't guaranteed to be stable. */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase()
}
