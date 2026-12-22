import type { DropZone } from '~/domain/drop-zone'
import type { JumpDraft } from '~/domain/jump'

// a photographed page of a paper logbook. The photo lives in object storage & this is the record of
// it, kept after its jumps are saved so a better model can read the page again 1 day (ADR 0005)

export const logbookPagePhotoSettings = {
  // the longest edge a photo is shrunk to in the browser. Plenty for handwriting, & Gemini scales
  // anything bigger down before reading it anyway
  longestEdgePx: 2000,
  // JPEG qualities tried in turn until the photo fits under maxBytes
  jpegQualities: [0.85, 0.75, 0.65, 0.55],
  // a server action takes 1 MB by default, & this leaves room for the rest of the form
  maxBytes: 1_000_000,
  contentType: 'image/jpeg',
}

/** A page photo as it's sent to be read & stored. */
export type PagePhoto = { bytes: Uint8Array; contentType: string }

export type LogbookPage = {
  id: string
  userId: string
  /** where the photo sits in object storage, always under its owner's own users/{userId}/ prefix */
  storageKey: string
  contentType: string
  sizeBytes: number
  /** which model read the page, so pages read by an older one can be found & read again */
  ocrModel: string
  createdAt: Date
}

export type NewLogbookPage = Pick<LogbookPage, 'id' | 'storageKey' | 'contentType' | 'sizeBytes' | 'ocrModel'>

/** Where a page's photo is stored. Every key starts with its owner's id, so 2 users' photos never share a path. */
export function logbookPageStorageKey(userId: string, pageId: string): string {
  return `users/${userId}/logbook-pages/${pageId}.jpg`
}

/** The size to draw a photo at so its longest edge fits `longestEdgePx`, keeping its shape. A smaller photo stays as it is. */
export function shrunkPhotoSize(width: number, height: number, longestEdgePx = logbookPagePhotoSettings.longestEdgePx): { width: number; height: number } {
  const scale = Math.min(1, longestEdgePx / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

// every JPEG starts with these 3 bytes, so a file that's only been renamed .jpg gets caught here
function startsLikeJpeg(bytes: Uint8Array): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
}

/** Whether a photo is one the server will read & store: a JPEG, shrunk to the size the browser aims for. */
export function isReadablePagePhoto(photo: PagePhoto): boolean {
  const { bytes, contentType } = photo
  return contentType === logbookPagePhotoSettings.contentType && bytes.byteLength > 3 && bytes.byteLength <= logbookPagePhotoSettings.maxBytes && startsLikeJpeg(bytes)
}

/**
 * The domain's own check on whatever a page reader matched (ADR 0005). A draft keeps its drop zone only
 * when it's 1 this user can see, & otherwise it's left for them to pick, with what the page says kept.
 */
export function keepVisibleDropZones(drafts: readonly JumpDraft[], visibleDropZones: ReadonlyArray<Pick<DropZone, 'id'>>): JumpDraft[] {
  const visibleIds = new Set(visibleDropZones.map((dropZone) => dropZone.id))
  return drafts.map((draft) => (draft.dropZoneId && !visibleIds.has(draft.dropZoneId) ? { ...draft, dropZoneId: null } : { ...draft }))
}
