import { eq, sql } from 'drizzle-orm'
import { type Database, isUniqueViolation, isUuid } from '~/adapters/db/postgres'
import { users } from '~/adapters/db/schema'
import { type ExternalIdentity, normaliseEmail, type ResolvedUser, type User } from '~/domain/user'
import type { UserRepository } from '~/ports/user-repository'

function toUser(row: typeof users.$inferSelect): User {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    entraObjectId: row.entraObjectId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export class DrizzleUserRepository implements UserRepository {
  constructor(private readonly db: Database) {}

  async findById(userId: string): Promise<User | null> {
    // Postgres errors on a malformed uuid rather than finding nothing, and this id can come from a
    // session cookie written by an older version of the app
    if (!isUuid(userId)) return null
    const [row] = await this.db.select().from(users).where(eq(users.id, userId))
    return row ? toUser(row) : null
  }

  async findOrCreateByExternalIdentity(identity: ExternalIdentity): Promise<ResolvedUser> {
    const linked = await this.findByProviderUserId(identity.providerUserId)
    if (linked) return { user: linked, created: false }

    const sameEmail = await this.findByEmail(identity.email)
    if (sameEmail) return { user: await this.linkIdentity(sameEmail.id, identity), created: false }

    try {
      const [row] = await this.db
        .insert(users)
        .values({
          email: normaliseEmail(identity.email),
          displayName: identity.displayName,
          entraObjectId: identity.providerUserId,
        })
        .returning()
      if (!row) throw new Error('User insert returned no row')
      return { user: toUser(row), created: true }
    } catch (createUserError) {
      // two first sign-ins at once: whoever lost the race reads the winner's row instead of failing
      const raced = await this.recoverFromRace(createUserError, identity)
      if (raced) return raced
      throw createUserError
    }
  }

  private async findByProviderUserId(providerUserId: string): Promise<User | null> {
    const [row] = await this.db.select().from(users).where(eq(users.entraObjectId, providerUserId))
    return row ? toUser(row) : null
  }

  private async findByEmail(email: string): Promise<User | null> {
    // compared lowercased on both sides, because rows written before sign-in existed kept whatever
    // casing was typed at the command line
    const [row] = await this.db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${normaliseEmail(email)}`)
    return row ? toUser(row) : null
  }

  private async linkIdentity(userId: string, identity: ExternalIdentity): Promise<User> {
    const [row] = await this.db
      .update(users)
      .set({
        entraObjectId: identity.providerUserId,
        // the provider's display name wins only when we don't already have one
        displayName: sql`coalesce(${users.displayName}, ${identity.displayName})`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning()
    if (!row) throw new Error(`User ${userId} disappeared while linking an identity to it`)
    return toUser(row)
  }

  private async recoverFromRace(error: unknown, identity: ExternalIdentity): Promise<ResolvedUser | null> {
    if (isUniqueViolation(error, 'users_entra_object_id_unique')) {
      const winner = await this.findByProviderUserId(identity.providerUserId)
      if (winner) return { user: winner, created: false }
    }
    if (isUniqueViolation(error, 'users_email_unique')) {
      const winner = await this.findByEmail(identity.email)
      if (winner) return { user: await this.linkIdentity(winner.id, identity), created: false }
    }
    return null
  }
}
