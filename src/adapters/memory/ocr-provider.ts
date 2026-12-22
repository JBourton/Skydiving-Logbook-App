import type { JumpDraft } from '~/domain/jump'
import type { PagePhoto } from '~/domain/logbook-page'
import { type DropZoneChoice, type OcrProvider, PageReaderBusyError } from '~/ports/ocr-provider'

// stands in for Gemini in the tests & in demo mode, so neither needs a key or the network. It reads
// every photo as the same page, & setting isBusy or isDown shows how the app copes when the real 1 can't read
export class InMemoryOcrProvider implements OcrProvider {
  readonly modelName: string
  readonly pagesRead: Array<{ photo: PagePhoto; dropZones: DropZoneChoice[] }> = []
  isBusy = false
  isDown = false
  private readonly drafts: readonly JumpDraft[]

  constructor(options: { drafts?: readonly JumpDraft[]; modelName?: string } = {}) {
    this.drafts = options.drafts ?? []
    this.modelName = options.modelName ?? 'in-memory-reader'
  }

  async extractJumpsFromImage(photo: PagePhoto, dropZones: readonly DropZoneChoice[]): Promise<JumpDraft[]> {
    if (this.isBusy) throw new PageReaderBusyError('the stand-in reader is set to busy')
    if (this.isDown) throw new Error('the stand-in reader is down')
    this.pagesRead.push({ photo, dropZones: [...dropZones] })
    return this.drafts.map((draft) => ({ ...draft }))
  }
}
