// The report's pages (DL-110): text wrapped right to left, page breaks, tables whose header repeats, charts, numbers.
import { describe, expect, it } from 'vitest';
import type { Measurement } from '../../domain/body/measurement';
import { A4 } from './jpegPdf';
import { layout, paint, wrap, type Block, type Op, type Painter } from './layout';

// Every character is 5 points wide, whatever the font.
const measure = (text: string) => text.length * 5;
const footer = (page: number, of: number) => `${page}/${of}`;
const texts = (ops: readonly Op[]) => ops.flatMap((o) => (o.kind === 'text' ? [o.text] : []));

describe('page layout (DL-110)', () => {
  it('wraps at spaces, keeps line breaks, and gives a long word its own line', () => {
    expect(wrap('אחת שתיים שלוש ארבע', 50, 'f', measure)).toEqual(['אחת שתיים', 'שלוש ארבע']);
    expect(wrap('שורה\nשנייה', 500, 'f', measure)).toEqual(['שורה', 'שנייה']);
    expect(wrap('קצר ארוךארוךארוךארוך', 40, 'f', measure)).toEqual(['קצר', 'ארוךארוךארוךארוך']);
  });

  it('text starts at the right margin; a page that fills up continues on the next, each numbered', () => {
    const blocks: Block[] = [
      { kind: 'title', text: 'כותרת' },
      ...Array.from({ length: 80 }, (_, i): Block => ({ kind: 'text', text: `שורה ${i}` })),
    ];
    const pages = layout(blocks, measure, footer);
    expect(pages.length).toBe(2);
    const first = pages[0] ?? [];
    expect(first[0]).toMatchObject({ kind: 'text', text: 'כותרת', x: A4.width - 40, align: 'right' });
    expect(texts(pages[1] ?? [])).toContain('שורה 79');
    expect(texts(first).at(-1)).toBe('1/2');
    expect(texts(pages[1] ?? []).at(-1)).toBe('2/2');
    for (const p of pages) for (const o of p) if (o.kind === 'text') expect(o.y).toBeLessThanOrEqual(A4.height - 30);
  });

  it('a table: columns from the right, a cell note under its text, the header again on a new page', () => {
    const rows = Array.from({ length: 70 }, (_, i) => ({
      kind: 'row' as const,
      cells: [{ text: `אוכל ${i}`, sub: 'החלפה' }, { text: '100 גרם' }],
    }));
    const pages = layout(
      [
        {
          kind: 'table',
          columns: [
            { header: 'מה נאכל', share: 0.6 },
            { header: 'כמות', share: 0.4 },
          ],
          rows: [{ kind: 'group', text: 'ארוחת בוקר' }, ...rows],
        },
      ],
      measure,
      footer,
    );
    expect(pages.length).toBeGreaterThan(1);
    const first = pages[0] ?? [];
    const header = first.filter((o) => o.kind === 'text' && (o.text === 'מה נאכל' || o.text === 'כמות'));
    expect(header.map((o) => (o.kind === 'text' ? o.x : 0))).toEqual([
      A4.width - 44,
      A4.width - 40 - 0.6 * (A4.width - 80) - 4,
    ]);
    expect(first.some((o) => o.kind === 'rect')).toBe(true); // the meal's band
    const food = first.find((o) => o.kind === 'text' && o.text === 'אוכל 0');
    const note = first.find((o) => o.kind === 'text' && o.text === 'החלפה');
    expect(note && food && note.kind === 'text' && food.kind === 'text' && note.y > food.y).toBe(true);
    expect(texts(pages[1] ?? []).slice(0, 2)).toEqual(['מה נאכל', 'כמות']);
  });

  it('a chart with two devices gets a legend; a chart with no points is left out; paint draws it all', () => {
    const point = (n: number, day: string, value: number) =>
      ({ id: `m${n}`, diaryDay: day, value, kind: 'weight', device: 'homeScale' }) as unknown as Measurement;
    const pages = layout(
      [
        {
          kind: 'chart',
          series: [
            {
              label: 'משקל ביתי',
              points: [point(1, '2027-01-01', 80), point(2, '2027-01-08', 79.5), point(4, '2027-01-15', 79.1)],
            },
            { label: 'seca', points: [point(3, '2027-01-04', 80.2)] },
          ],
          format: (v) => `${v}`,
          date: (d) => d,
        },
        { kind: 'chart', series: [], format: String, date: String },
      ],
      measure,
      footer,
    );
    const ops = pages[0] ?? [];
    expect(ops.filter((o) => o.kind === 'chart')).toHaveLength(1);
    expect(texts(ops)).toEqual(['● משקל ביתי', '■ seca', '1/1']);

    const calls: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get:
        (_, key: string) =>
        (...args: unknown[]) =>
          calls.push(`${key}(${args.length})`),
      set: () => true,
    }) as unknown as Painter;
    paint(ctx, ops, 2);
    expect(calls[0]).toBe('setTransform(6)');
    expect(calls.filter((c) => c.startsWith('fillText'))).toHaveLength(3 + 4); // legend, number, axis labels
    expect(calls.filter((c) => c.startsWith('arc'))).toHaveLength(3); // the home scale's marks
    expect(calls.filter((c) => c.startsWith('setLineDash'))).toHaveLength(2); // its dashed trend, then solid again
  });
});
