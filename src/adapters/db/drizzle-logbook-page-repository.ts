import { and, eq } from 'drizzle-orm'
import { type Database, isUuid } from '~/adapters/db/postgres'
import { logbookPages } from '~/adapters/db/schema'
import type { LogbookPage, NewLogbookPage } from '~/domain/logbook-page'
import type { LogbookPageRepository } from '~/ports/logbook-page-repository'

// I name every column rather than calling a bare select(), the same as the drop zone repository, so a
// later migration adding a column can't break this before the Migrate workflow has run (ADR 0004)
const logbookPageColumns = {
  id: logbookPages.id,
  userId: logbookPages.userId,
  storageKey: logbookPages.storageKey,
  contentType: logbookPages.contentType,
  sizeBytes: logbookPages.sizeBytes,
  ocrModel: logbookPages.ocrModel,
  createdAt: logbookPages.createdAt,
}

export class DrizzleLogbookPageRepository implements LogbookPageRepository {
  constructor(private readonly db: Database) {}

  async create(userId: string, page: NewLogbookPage): Promise<LogbookPage> {
    const [row] = await this.db.insert(logbookPages).values({ ...page, userId }).returning(logbookPageColumns)
    if (!row) throw new Error('Logbook page insert returned no row')
    return row
  }

  async findById(userId: string, id: string): Promise<LogbookPage | null> {
    if (!isUuid(id)) return null
    const [row] = await this.db.select(logbookPageColumns).from(logbookPages).where(and(eq(logbookPages.id, id), eq(logbookPages.userId, userId)))
    return row ?? null
  }

  async delete(userId: string, id: string): Promise<LogbookPage | null> {
    if (!isUuid(id)) return null
    // jumps read from the page lose the link by themselves, through the foreign key's ON DELETE SET NULL
    const [row] = await this.db.delete(logbookPages).where(and(eq(logbookPages.id, id), eq(logbookPages.userId, userId))).returning(logbookPageColumns)
    return row ?? null
  }
}
