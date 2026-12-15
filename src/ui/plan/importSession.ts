/**
 * Lines the import left out (IMP-5), handed from the import to the review screen for this session only.
 * They are not stored: after a reload the page images still show everything that was in the file.
 */
import type { IgnoredLine } from '../../domain/import/parsePlan';

const ignored = new Map<string, readonly IgnoredLine[]>();

export const rememberIgnoredLines = (versionId: string, lines: readonly IgnoredLine[]) => ignored.set(versionId, lines);
export const ignoredLinesOf = (versionId: string): readonly IgnoredLine[] | undefined => ignored.get(versionId);
