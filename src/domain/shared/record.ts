import type { Id } from './id';
import type { Instant } from './instant';

/**
 * Fields on every user-owned record (DATA_MODEL §1, NFR-13, CON-8).
 * `userId` is the single local user in v1; it is there so a future server can hold many users.
 */
export interface RecordMeta {
  readonly id: Id;
  readonly userId: Id;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
  /** Soft delete: the record stays until "delete all data" (CHK-10, DAT-4). */
  readonly deletedAt?: Instant;
}
