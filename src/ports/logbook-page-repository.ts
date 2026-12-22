import type { LogbookPage, NewLogbookPage } from '~/domain/logbook-page'

// the record of each photographed page (ADR 0005). The photo itself lives in object storage, so a
// page's record is saved after its photo & deleted after it, which keeps a record from ever pointing at nothing
export interface LogbookPageRepository {
  /** Saves the record of a page whose photo is already stored. */
  create(userId: string, page: NewLogbookPage): Promise<LogbookPage>

  /** Returns null when there's no such page, or it's someone else's. */
  findById(userId: string, id: string): Promise<LogbookPage | null>

  /**
   * Deletes a page's record once its photo has gone. Jumps read from it stay, without the link.
   * Returns the deleted page, or null when no page belongs to `userId` under `id`.
   */
  delete(userId: string, id: string): Promise<LogbookPage | null>
}
