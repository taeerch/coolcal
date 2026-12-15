// PDF import use case with a fake OCR engine (IMP-1, IMP-5, IMP-6, ADR 0004). Synthetic content only.
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { formatUuidV7 } from '../../domain/shared/id';
import { ChangeBus } from '../changes';
import type { Clock, OcrEngine } from '../ports';
import { importUseCases, type ImportProgress } from './import';
import { planUseCases } from './plan';
import { syntheticJpeg as jpeg, syntheticPdf } from '../../domain/import/syntheticPdf.fixture';
import { profileUseCases } from './profile';

const PAGE_1 = [
  'מרפאה סינתטית לתזונה',
  'לשתות מים לאורך היום',
  'ארוחת בוקר:',
  '2 פרוסות לחם מלא',
  'ארוחת צהריים:',
  '150 גרם חזה עוף / 150 גרם טופו',
];
const PAGE_2 = ['מרפאה סינתטית לתזונה', 'ארוחת ערב:', 'גביע יוגורט 3%'];

async function setup(ocr: OcrEngine) {
  const clock: Clock = { now: () => new Date('2027-01-05T08:00:00Z'), utcOffsetMinutes: () => 120 };
  let n = 0;
  const ids = { next: () => formatUuidV7(1_700_000_000_000 + n++, new Uint8Array(10)) };
  const { uow } = memoryStorage();
  const bus = new ChangeBus();
  const storage = { status: async () => ({ persisted: true }), request: async () => true };
  await profileUseCases({ uow, clock, ids, storage, bus }).completeOnboarding({
    units: 'metric',
    locale: 'he',
    weightDevice: 'homeScale',
    goal: 'cut',
  });
  const plans = planUseCases({ uow, clock, ids, bus });
  return { plans, imports: importUseCases({ ocr, plans, ids }) };
}

const fakeOcr = (pages: string[][]): OcrEngine & { seen: number[] } => {
  const seen: number[] = [];
  return {
    version: 'fake-ocr 1',
    seen,
    async readPages(images, onProgress) {
      images.forEach((img, i) => {
        seen.push(img[4] ?? -1);
        onProgress?.({ page: i + 1, pages: images.length });
      });
      return pages.map((lines) => ({ lines }));
    },
  };
};

describe('importPdf (IMP-1, IMP-5, IMP-6)', () => {
  it('turns an image-only PDF into a draft plan with its page images, never activated', async () => {
    const ocr = fakeOcr([PAGE_1, PAGE_2]);
    const { plans, imports } = await setup(ocr);
    const progress: ImportProgress[] = [];
    const result = await imports.importPdf(syntheticPdf([jpeg(1), jpeg(2)]), 'My plan.pdf', (p) => progress.push(p));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(ocr.seen).toEqual([1, 2]);
    expect(progress.map((p) => p.step)).toEqual(['reading', 'preparing', 'ocr', 'ocr', 'saving']);

    const version = (await plans.getVersion(result.value.versionId))?.version;
    expect(version?.status).toBe('draft');
    expect(version?.source).toEqual({ kind: 'import', ocrEngineVersion: 'fake-ocr 1' });
    expect(version?.instructions).toContain('לשתות מים לאורך היום');
    expect(version?.dayTemplates[0]?.meals.map((m) => m.name)).toEqual(['ארוחת בוקר', 'ארוחת צהריים', 'ארוחת ערב']);
    expect(result.value.ignored.map((l) => l.reason)).toContain('pageHeader');

    const images = await plans.pageImages(result.value.versionId);
    expect(images.map((b) => b[4])).toEqual([1, 2]);
    expect((await plans.drafts()).map((d) => d.plan.name)).toEqual(['My plan']);
    expect(await plans.forDay()).toBeNull();
  });

  it('discarding the draft removes its page images too', async () => {
    const { plans, imports } = await setup(fakeOcr([PAGE_1]));
    const result = await imports.importPdf(syntheticPdf([jpeg(1)]), 'x.pdf');
    if (!result.ok) throw new Error('import failed');
    await plans.discardDraft(result.value.versionId);
    expect(await plans.pageImages(result.value.versionId)).toEqual([]);
  });

  it('reports a file that is not a PDF, and a PDF without page images', async () => {
    const { imports } = await setup(fakeOcr([]));
    expect(await imports.importPdf(new TextEncoder().encode('hello'), 'a.pdf')).toEqual({ ok: false, error: 'notPdf' });
    expect(await imports.importPdf(syntheticPdf([]), 'a.pdf')).toEqual({ ok: false, error: 'noImages' });
  });

  it('reports an OCR failure and a page with no meals, and saves nothing', async () => {
    const failing: OcrEngine = {
      version: 'fake',
      readPages: () => Promise.reject(new Error('worker died')),
    };
    const a = await setup(failing);
    expect(await a.imports.importPdf(syntheticPdf([jpeg(1)]), 'a.pdf')).toEqual({ ok: false, error: 'ocrFailed' });
    expect(await a.plans.drafts()).toEqual([]);

    const b = await setup(fakeOcr([['טקסט סינתטי בלי ארוחות']]));
    expect(await b.imports.importPdf(syntheticPdf([jpeg(1)]), 'a.pdf')).toEqual({ ok: false, error: 'nothingFound' });
    expect(await b.plans.drafts()).toEqual([]);
  });
});
