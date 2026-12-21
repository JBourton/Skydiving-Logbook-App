import type { JumpDraft } from '~/domain/jump'
import type { PagePhoto } from '~/domain/logbook-page'

// reads the jumps off a photographed logbook page (ADR 0005). What comes back is always a JumpDraft,
// since OCR output is only a suggestion until the review screen has been through it

/** A drop zone the reader may match the page against. */
export type DropZoneChoice = { id: string; name: string; country: string }

/**
 * Thrown when the reader is refusing for now, because it's busy or the free allowance has run out, so
 * the app can say "try again later" without knowing which provider is behind it.
 */
export class PageReaderBusyError extends Error {
  constructor(detail: string) {
    super(`The page reader is busy: ${detail}`)
    this.name = 'PageReaderBusyError'
  }
}

export interface OcrProvider {
  /** which model does the reading, stored with every page it reads */
  readonly modelName: string

  /**
   * Reads every jump written on the page, top to bottom. A draft's dropZoneId is the id of 1 of
   * `dropZones` or null, & dropZoneWritten keeps what the page actually says. Resolves with no drafts
   * for a page with no jumps on it, & rejects when the page couldn't be read at all.
   */
  extractJumpsFromImage(photo: PagePhoto, dropZones: readonly DropZoneChoice[]): Promise<JumpDraft[]>
}
