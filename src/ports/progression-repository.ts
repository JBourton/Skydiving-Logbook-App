import type { NewQualification, NewSignOff, Qualification, SignOff } from '~/domain/qualification'

// licences, grades & sign-offs (ADR 0003). Awards are only ever recorded or removed, so a correction
// is a remove followed by a record & there's no update.
export interface ProgressionRepository {
  /** The user's licences & grades, licences 1st (see compareQualifications). */
  listQualifications(userId: string): Promise<Qualification[]>

  /**
   * Records a licence or grade, working its kind out from the code. Throws DuplicateQualificationError
   * when the user already holds it. `jumpId` is only kept when it's one of the user's own active jumps,
   * the same rule the jump repository applies to tags & gear.
   */
  recordQualification(userId: string, newQualification: NewQualification): Promise<Qualification>

  /** Returns false when the qualification isn't the user's. */
  removeQualification(userId: string, qualificationId: string): Promise<boolean>

  /** Checklist items signed so far, in grade then checklist order (see compareSignOffs). */
  listSignOffs(userId: string): Promise<SignOff[]>

  /** Throws DuplicateSignOffError when the item is already signed. `jumpId` follows the same rule as above. */
  recordSignOff(userId: string, newSignOff: NewSignOff): Promise<SignOff>

  /** Returns false when the sign-off isn't the user's. */
  removeSignOff(userId: string, signOffId: string): Promise<boolean>
}
