/**
 * Files kept with a plan version (DATA_MODEL §4.7, IMP-5, IMP-10): the page images shown during review.
 * They stay on the device and are not in backups yet (DL-60).
 */
import type { Id } from '../shared/id';
import type { RecordMeta } from '../shared/record';

export interface StoredFile extends RecordMeta {
  readonly kind: 'planPdf' | 'pageImage';
  readonly mime: string;
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly planVersionId: Id;
  /** Page number, from 1, for page images */
  readonly page?: number;
}
