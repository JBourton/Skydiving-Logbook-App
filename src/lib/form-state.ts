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
