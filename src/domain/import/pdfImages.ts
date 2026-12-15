/**
 * Page images from an image-only PDF without a PDF library (ADR 0004, DL-21).
 * The dietitian's plan embeds one JPEG (DCTDecode) per page; this finds those streams and returns the JPEG bytes.
 * A PDF without JPEG images returns [] and the app offers manual entry instead.
 */

/** Largest PDF accepted (IMP-1). */
export const MAX_PDF_BYTES = 20 * 1024 * 1024;
export const MAX_PAGES = 30;

export type PdfProblem = 'tooLarge' | 'notPdf' | 'noImages' | 'tooManyPages';

export function extractJpegs(bytes: Uint8Array): Uint8Array<ArrayBuffer>[] {
  // latin1 maps every byte to one character, so string offsets equal byte offsets.
  const text = new TextDecoder('latin1').decode(bytes);
  const out: Uint8Array<ArrayBuffer>[] = [];
  const image = /\/Subtype\s*\/Image/g;
  let match: RegExpExecArray | null;
  while ((match = image.exec(text))) {
    const dictStart = text.lastIndexOf('<<', match.index);
    const streamPos = text.indexOf('stream', match.index);
    if (dictStart < 0 || streamPos < 0) continue;
    if (!/\/DCTDecode/.test(text.slice(dictStart, streamPos))) continue;
    const start = text.indexOf('\xff\xd8', streamPos);
    const end = text.indexOf('endstream', start);
    if (start < 0 || end < 0) continue;
    const stop = text.lastIndexOf('\xff\xd9', end) + 2;
    if (stop > start) out.push(bytes.slice(start, stop));
    image.lastIndex = end;
  }
  return out;
}

/** Checks the file, then extracts its page images (IMP-1, IMP-8). */
export function pdfPageImages(
  bytes: Uint8Array,
): { ok: true; images: Uint8Array<ArrayBuffer>[] } | { ok: false; problem: PdfProblem } {
  if (bytes.length > MAX_PDF_BYTES) return { ok: false, problem: 'tooLarge' };
  if (new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).indexOf('%PDF-') < 0)
    return { ok: false, problem: 'notPdf' };
  const images = extractJpegs(bytes);
  if (images.length === 0) return { ok: false, problem: 'noImages' };
  if (images.length > MAX_PAGES) return { ok: false, problem: 'tooManyPages' };
  return { ok: true, images };
}
