import type { Jump, NewJump, NewJumpWithoutLinks } from '~/domain/jump'

export interface JumpRepository {
  /**
   * Creates a jump for `userId`. Throws DuplicateJumpNumberError if the user
   * already has a jump with the same jumpNumber, archived or not.
   * Any `tagIds` & `equipmentIds` are saved in the same step, so the jump & its links are stored together or not at all.
   */
  create(userId: string, newJump: NewJump): Promise<Jump>

  /**
   * Creates every one of these jumps for `userId`, or none of them, & returns them in jump number order.
   * Throws DuplicateJumpNumberError, naming the 1st clash in the list, if a jumpNumber is already taken
   * (by an archived jump too) or comes up twice in the list. An empty list saves nothing.
   */
  createMany(userId: string, newJumps: readonly NewJumpWithoutLinks[]): Promise<Jump[]>

  /** Returns null when the jump does not exist or is archived. */
  findById(userId: string, id: string): Promise<Jump | null>

  /** Lists the user's active (non-archived) jumps. */
  listByUser(userId: string): Promise<Jump[]>

  /**
   * Replaces a jump's details. Returns the updated jump, or null when no active jump belongs to
   * `userId` under `id`. Throws DuplicateJumpNumberError if the new jumpNumber is already taken.
   * `ocrSourceId` is provenance, so an update never changes it.
   * Any `tagIds` & `equipmentIds` are saved in the same step, so the jump & its links are stored together or not at all.
   */
  update(userId: string, id: string, changes: NewJump): Promise<Jump | null>

  /**
   * Soft-deletes a jump. Returns the archived jump, or null when no jump
   * belongs to `userId` under `id`.
   */
  archive(userId: string, id: string): Promise<Jump | null>

  /** The user's archived jumps, most recently archived 1st. */
  listArchivedByUser(userId: string): Promise<Jump[]>

  /**
   * Brings an archived jump back as it was: same id, number, tags & gear, since archiving never
   * touched them. Its number can't clash, because an archived jump keeps holding it.
   * Restoring a jump that isn't archived returns it unchanged. Returns null when no jump belongs to
   * `userId` under `id`.
   */
  restore(userId: string, id: string): Promise<Jump | null>

  /**
   * Deletes a jump for good, archived or not, along with its tag, gear & photo links, then closes the
   * gap: every later jump of the user's, archived ones included, moves down by 1, so deleting jump 36
   * makes 37 the new 36. Awards & sign-offs recorded on it stay, without the link.
   * Returns the deleted jump, or null when no jump belongs to `userId` under `id`.
   * Once photos live in object storage, their objects need deleting before this runs.
   */
  deletePermanently(userId: string, id: string): Promise<Jump | null>

  /**
   * Returns one more than the user's highest jumpNumber, counting archived
   * jumps because the uniqueness constraint still covers them. Returns 1 when
   * the user has no jumps.
   */
  nextJumpNumber(userId: string): Promise<number>
}
