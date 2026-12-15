// Test fixture: synthetic image-only PDFs for the import tests (IMP-1). Not used by the app.
/** A minimal image-only PDF: one page per JPEG, each drawn by a /DCTDecode image XObject. */
export function syntheticPdf(jpegs: Uint8Array[]): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [enc.encode('%PDF-1.4\n')];
  let obj = 1;
  for (const jpeg of jpegs) {
    chunks.push(
      enc.encode(
        `${obj++} 0 obj\n<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      ),
    );
    chunks.push(jpeg);
    chunks.push(enc.encode('\nendstream\nendobj\n'));
    chunks.push(enc.encode(`${obj++} 0 obj\n<< /Type /Page >>\nendobj\n`));
  }
  chunks.push(enc.encode('%%EOF\n'));
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** Not a real picture: only the JPEG start and end markers, with one byte that tells pages apart. */
export const syntheticJpeg = (marker: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, marker, 0xff, 0xd9]);
