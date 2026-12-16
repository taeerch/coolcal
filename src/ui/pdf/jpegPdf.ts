/**
 * A PDF made of page pictures (DL-110): each page is one JPEG drawn over the whole A4 page. The report is drawn on a
 * canvas on the device, so Hebrew is laid out by the browser, and the PDF needs no fonts and no library.
 */

/** A4 in PDF points (1/72 inch) */
export const A4 = { width: 595.28, height: 841.89 } as const;

export interface JpegPage {
  readonly bytes: Uint8Array;
  /** The picture's size in pixels */
  readonly width: number;
  readonly height: number;
}

const ascii = (s: string) => new TextEncoder().encode(s);

export function pdfFromJpegs(pages: readonly JpegPage[], size: { width: number; height: number } = A4): Uint8Array {
  if (pages.length === 0) throw new Error('a PDF needs at least one page');
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const write = (part: Uint8Array | string) => {
    const bytes = typeof part === 'string' ? ascii(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (n: number, ...parts: (Uint8Array | string)[]) => {
    offsets[n] = length;
    write(`${n} 0 obj\n`);
    for (const p of parts) write(p);
    write('\nendobj\n');
  };
  const w = size.width.toFixed(2);
  const h = size.height.toFixed(2);
  // Objects: 1 catalog, 2 page tree, then per page: the page, its content and its picture.
  const pageObject = (i: number) => 3 + i * 3;

  write('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(
    2,
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${pageObject(i)} 0 R`).join(' ')}] /Count ${pages.length} >>`,
  );
  pages.forEach((page, i) => {
    const n = pageObject(i);
    object(
      n,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /P0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`,
    );
    const draw = `q ${w} 0 0 ${h} 0 0 cm /P0 Do Q`;
    object(n + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    object(
      n + 2,
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`,
      page.bytes,
      '\nendstream',
    );
  });
  const count = 3 + pages.length * 3;
  const xref = length;
  write(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) write(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  write(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
