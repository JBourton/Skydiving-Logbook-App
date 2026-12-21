// form state types & their empty starting values. They're kept apart from the Zod schema in
// jump-form.ts so client components can import them without pulling Zod into the browser bundle.

export const jumpFormFields = [
  'jumpNumber',
  'date',
  'dropZoneId',
  'aircraft',
  'exitAltitudeFt',
  'deployAltitudeFt',
  'delaySeconds',
  'canopySizeFt2',
  'description',
  'authoriser',
] as const

export type JumpFormField = (typeof jumpFormFields)[number]

/** Every field as the string an <input> holds, so forms can be fully controlled. */
export type JumpFormValues = Record<JumpFormField, string>

export type JumpFormState = {
  formError: string | null
  fieldErrors: Partial<Record<JumpFormField, string>>
}

export const emptyJumpFormState: JumpFormState = { formError: null, fieldErrors: {} }

export type ReviewSaveState = {
  formError: string | null
  /** keyed by the draft's position on the review screen */
  errorsByDraft: Record<number, JumpFormState['fieldErrors']>
}

export const emptyReviewSaveState: ReviewSaveState = { formError: null, errorsByDraft: {} }

/** A drop zone as the jump form's picker shows it. One that isn't verified yet is the user's own request. */
export type DropZoneOption = { id: string; name: string; country: string; isVerified: boolean }

/** What asking for a missing drop zone from the jump form comes back with (ADR 0004). */
export type DropZoneRequestResult =
  | { outcome: 'requested' | 'already-listed'; dropZone: DropZoneOption }
  | { outcome: 'invalid'; fieldErrors: Partial<Record<'name' | 'country', string>> }
  | { outcome: 'limit-reached'; maxRequestsPerDay: number }

/** A jump read off a scanned page, ready for the review screen's form. */
export type ReadPageDraft = { values: JumpFormValues; dropZoneWritten: string | null }

/** What reading a photographed page comes back with (ADR 0005). */
export type PageReadResult =
  | { outcome: 'read'; pageId: string; drafts: ReadPageDraft[] }
  | { outcome: 'nothing-read' | 'not-a-photo' | 'not-connected' | 'busy' | 'failed' }
