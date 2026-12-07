import type { ExternalIdentity, ResolvedUser, User } from '~/domain/user'

export interface UserRepository {
  /** The user, or null when no user has that id (including when the id isn't a uuid at all). */
  findById(userId: string): Promise<User | null>

  /**
   * Turns an identity-provider profile into this app's user.
   *
   * Matching order is the provider's user id, then email. The email fallback is what links a row
   * that existed before sign-in did (one made by `pnpm db:create-dev-user`, say) to the identity
   * instead of creating a second row beside it; from then on the provider id is what matches.
   * A row is created when neither matches.
   */
  findOrCreateByExternalIdentity(identity: ExternalIdentity): Promise<ResolvedUser>
}
