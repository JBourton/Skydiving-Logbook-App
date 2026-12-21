import type { LogbookPage, NewLogbookPage } from '~/domain/logbook-page'
import type { InMemoryStore } from '~/adapters/memory/store'
import type { LogbookPageRepository } from '~/ports/logbook-page-repository'

export class InMemoryLogbookPageRepository implements LogbookPageRepository {
  constructor(private readonly store: InMemoryStore) {}

  async create(userId: string, page: NewLogbookPage): Promise<LogbookPage> {
    const created: LogbookPage = { ...page, userId, createdAt: new Date() }
    this.store.logbookPages.push(created)
    return { ...created }
  }

  async findById(userId: string, id: string): Promise<LogbookPage | null> {
    const page = this.store.logbookPages.find((candidate) => candidate.id === id && candidate.userId === userId)
    return page ? { ...page } : null
  }

  async delete(userId: string, id: string): Promise<LogbookPage | null> {
    const index = this.store.logbookPages.findIndex((candidate) => candidate.id === id && candidate.userId === userId)
    if (index === -1) return null
    const [page] = this.store.logbookPages.splice(index, 1)
    // what Postgres's ON DELETE SET NULL does: the jumps stay, without the link to their page
    for (const jump of this.store.jumps) if (jump.ocrSourceId === id) jump.ocrSourceId = null
    return { ...page }
  }
}
