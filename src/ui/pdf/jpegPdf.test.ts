// The PDF made of page pictures (DL-110): a valid file whose cross-reference table points at every object.
import { describe, expect, it } from 'vitest';
import { A4, pdfFromJpegs } from './jpegPdf';

const latin1 = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');
// Synthetic stand-ins for JPEG data: the writer copies the bytes as they are.
const page = (fill: number, length: number) => ({
  bytes: new Uint8Array(length).fill(fill),
  width: 1191,
  height: 1684,
});

describe('pdfFromJpegs (DL-110)', () => {
  it('one A4 page per picture, each picture drawn over its whole page', () => {
    const text = latin1(pdfFromJpegs([page(0xaa, 40), page(0xbb, 25)]));
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>');
    expect(text.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g)).toHaveLength(2);
    expect(text).toContain(
      '/Width 1191 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length 40',
    );
    expect(text).toContain('q 595.28 0 0 841.89 0 0 cm /P0 Do Q');
    // The pictures' bytes, unchanged.
    expect(text).toContain(`stream\n${'\xaa'.repeat(40)}\nendstream`);
    expect(text).toContain(`stream\n${'\xbb'.repeat(25)}\nendstream`);
  });

  it('the cross-reference table gives each object its exact byte offset', () => {
    const bytes = pdfFromJpegs([page(0x01, 10), page(0x02, 300), page(0x03, 7)]);
    const text = latin1(bytes);
    const start = Number(/startxref\n(\d+)\n/.exec(text)?.[1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const entries = text
      .slice(start)
      .split('\n')
      .slice(3, 3 + 11);
    expect(entries).toHaveLength(11); // catalog, page tree, 3 × (page, content, picture)
    entries.forEach((e, i) => {
      const offset = Number(e.slice(0, 10));
      expect(text.slice(offset, offset + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`);
    });
    expect(text).toContain('trailer\n<< /Size 12 /Root 1 0 R >>');
  });

  it('a content stream says its true length; a PDF needs a page', () => {
    const text = latin1(pdfFromJpegs([page(0, 1)], A4));
    const draw = 'q 595.28 0 0 841.89 0 0 cm /P0 Do Q';
    expect(text).toContain(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    expect(() => pdfFromJpegs([])).toThrow();
  });
});
