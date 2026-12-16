/**
 * Draws a laid-out document on a canvas, page by page, and wraps the pages in a PDF (DL-110). One canvas is reused
 * for every page, so a long report does not hold many pictures at once.
 */
import { A4, pdfFromJpegs, type JpegPage } from './jpegPdf';
import { layout, paint, type Block } from './layout';

/** Pixels per PDF point: about 144 dpi, sharp enough to read and print */
const SHARPNESS = 2;

export async function renderPdf(
  blocks: readonly Block[],
  footer: (page: number, of: number) => string,
): Promise<{ bytes: Uint8Array; pages: number }> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(A4.width * SHARPNESS);
  canvas.height = Math.round(A4.height * SHARPNESS);
  canvas.dir = 'rtl';
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  const measure = (text: string, font: string) => {
    ctx.font = font;
    return ctx.measureText(text).width;
  };
  const pages = layout(blocks, measure, footer);
  const jpegs: JpegPage[] = [];
  for (const ops of pages) {
    paint(ctx, ops, SHARPNESS);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) throw new Error('the page could not be made into a picture');
    jpegs.push({ bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height });
  }
  return { bytes: pdfFromJpegs(jpegs), pages: pages.length };
}
