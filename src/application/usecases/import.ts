/**
 * PDF import (IMP-1…IMP-12, ADR 0004): page images → on-device OCR → parser → a draft plan for review.
 * Nothing leaves the device. The draft is never activated here: the user reviews it first (IMP-5, IMP-6).
 */
import { parsePlan, type IgnoredLine } from '../../domain/import/parsePlan';
import { pdfPageImages, type PdfProblem } from '../../domain/import/pdfImages';
import type { Id } from '../../domain/shared/id';
import { err, ok, type Result } from '../../domain/shared/result';
import type { IdGenerator, OcrEngine } from '../ports';
import type { PlanUseCases } from './plan';

export interface ImportDeps {
  readonly ocr: OcrEngine;
  readonly plans: PlanUseCases;
  readonly ids: IdGenerator;
}

export type ImportProblem = PdfProblem | 'ocrFailed' | 'nothingFound';

export type ImportProgress =
  | { readonly step: 'reading' }
  /** Loading the OCR engine: the first time, its language data is downloaded (about 7 MB) */
  | { readonly step: 'preparing' }
  | { readonly step: 'ocr'; readonly page: number; readonly pages: number }
  | { readonly step: 'saving' };

export interface ImportResult {
  readonly versionId: Id;
  readonly ignored: readonly IgnoredLine[];
}

export function importUseCases({ ocr, plans, ids }: ImportDeps) {
  return {
    async importPdf(
      bytes: Uint8Array,
      fileName: string,
      onProgress?: (p: ImportProgress) => void,
    ): Promise<Result<ImportResult, ImportProblem>> {
      onProgress?.({ step: 'reading' });
      const pdf = pdfPageImages(bytes);
      if (!pdf.ok) return err(pdf.problem);

      let pages: { lines: string[] }[];
      onProgress?.({ step: 'preparing' });
      try {
        pages = await ocr.readPages(pdf.images, (p) => onProgress?.({ step: 'ocr', ...p }));
      } catch {
        return err('ocrFailed');
      }

      const parsed = parsePlan(pages, () => ids.next());
      if (parsed.dayTemplates.length === 0) return err('nothingFound');

      onProgress?.({ step: 'saving' });
      const versionId = await plans.createDraft({
        name: fileName.replace(/\.pdf$/i, '').trim() || 'תפריט',
        source: { kind: 'import', ocrEngineVersion: ocr.version },
        instructions: parsed.instructions,
        dayTemplates: parsed.dayTemplates,
        pageImages: pdf.images,
      });
      return ok({ versionId, ignored: parsed.ignored });
    },
  };
}

export type ImportUseCases = ReturnType<typeof importUseCases>;
