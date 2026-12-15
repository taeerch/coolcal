/**
 * On-device OCR with tesseract.js, two passes (ADR 0004, measured in docs/research/phase2-ocr.md):
 * 1. heb+eng on the whole page.
 * 2. Every line whose first (rightmost) word is a number is read again at the line start with the eng model,
 *    single-line mode and a digit whitelist: Tesseract drops the leading digits of such right-to-left lines.
 * The engine and models are served from /ocr (tools/ocr-assets.mjs) and loaded on the first import only.
 */
import type { OcrEngine } from '../../application/ports';

export const OCR_ENGINE_VERSION = 'tesseract.js 7.0.0, tessdata 4.0.0_best_int heb+eng, two-pass';

type Bbox = { x0: number; y0: number; x1: number; y1: number };
type Word = { text: string; bbox: Bbox };

export function tesseractOcr(base = '/ocr'): OcrEngine {
  let ready: Promise<{ page: import('tesseract.js').Worker; digits: import('tesseract.js').Worker }> | undefined;

  const start = () =>
    (ready ??= (async () => {
      const T = await import('tesseract.js');
      const options = {
        workerPath: `${base}/worker.min.js`,
        corePath: `${base}/core`,
        langPath: `${base}/lang`,
        workerBlobURL: false,
        // The service worker keeps the files for offline use; no second copy in IndexedDB.
        cacheMethod: 'none',
      };
      const page = await T.createWorker(['heb', 'eng'], T.OEM.LSTM_ONLY, options);
      const digits = await T.createWorker('eng', T.OEM.LSTM_ONLY, options);
      await digits.setParameters({
        tessedit_pageseg_mode: T.PSM.SINGLE_LINE,
        tessedit_char_whitelist: '0123456789-%.',
      });
      return { page, digits };
    })().catch((e: unknown) => {
      ready = undefined; // allow a retry, e.g. after the connection comes back
      throw e;
    }));

  return {
    version: OCR_ENGINE_VERSION,

    async readPages(images, onProgress) {
      const { page, digits } = await start();
      const pages: { lines: string[] }[] = [];
      for (const [i, bytes] of images.entries()) {
        onProgress?.({ page: i + 1, pages: images.length });
        const image = new Blob([bytes], { type: 'image/jpeg' });
        const { data } = await page.recognize(image, {}, { blocks: true });
        const lines: string[] = [];
        for (const block of data.blocks ?? []) {
          for (const paragraph of block.paragraphs) {
            for (const line of paragraph.lines) {
              let text = line.text.replace(/\n$/, '');
              const words: Word[] = line.words;
              const first = words.reduce<Word | undefined>((a, w) => (!a || w.bbox.x1 > a.bbox.x1 ? w : a), undefined);
              if (first && /^\d[\d%-]*$/.test(first.text)) {
                // Crop from the gap after the next word to the right edge of the first word.
                const next = words
                  .filter((w) => w !== first && w.bbox.x1 < first.bbox.x0)
                  .reduce<Word | undefined>((a, w) => (!a || w.bbox.x1 > a.bbox.x1 ? w : a), undefined);
                const left = next ? next.bbox.x1 + 3 : Math.max(0, first.bbox.x1 - 90);
                const rectangle = {
                  left,
                  top: Math.max(0, line.bbox.y0 - 4),
                  width: first.bbox.x1 + 6 - left,
                  height: line.bbox.y1 - line.bbox.y0 + 8,
                };
                const fixed = (await digits.recognize(image, { rectangle })).data.text.trim();
                if (fixed && fixed !== first.text) text = text.replace(first.text, fixed);
              }
              lines.push(text);
            }
          }
        }
        pages.push({ lines });
      }
      return pages;
    },
  };
}
