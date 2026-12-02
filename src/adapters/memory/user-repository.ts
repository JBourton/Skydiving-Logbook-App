import { randomUUID } from 'node:crypto'
import type { InMemoryStore } from '~/adapters/memory/store'
import { type ExternalIdentity, normaliseEmail, type ResolvedUser, type User } from '~/domain/user'
import type { UserRepository } from '~/ports/user-repository'

export class InMemoryUserRepository implements UserRepository {
  constructor(private readonly store: InMemoryStore) {}

  async findById(userId: string): Promise<User | null> {
    return this.store.users.find((user) => user.id === userId) ?? null
  }

  async findOrCreateByExternalIdentity(identity: ExternalIdentity): Promise<ResolvedUser> {
    const linked = this.store.users.find((user) => user.entraObjectId === identity.providerUserId)
    if (linked) return { user: linked, created: false }

    const sameEmail = this.store.users.find((user) => normaliseEmail(user.email) === normaliseEmail(identity.email))
    if (sameEmail) {
      sameEmail.entraObjectId = identity.providerUserId
      sameEmail.displayName = sameEmail.displayName ?? identity.displayName
      sameEmail.updatedAt = new Date()
      return { user: sameEmail, created: false }
    }

    const now = new Date()
    const created: User = {
      id: randomUUID(),
      email: normaliseEmail(identity.email),
      displayName: identity.displayName,
      entraObjectId: identity.providerUserId,
      createdAt: now,
      updatedAt: now,
    }
    this.store.users.push(created)
    return { user: created, created: true }
  }
}
