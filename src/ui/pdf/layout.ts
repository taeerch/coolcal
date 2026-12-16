/**
 * Lays a document out on A4 pages for the report's PDF (DL-110): titles, text, tables and charts, right to left,
 * broken into pages, with page numbers. The result is a list of drawing steps per page, in PDF points; `paint`
 * draws one page on a canvas. Laying out is kept apart from drawing so it can be tested without a canvas.
 */
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { chartGeometry, type ChartGeometry, type ChartSeries } from '../body/chartGeometry';
import { A4 } from './jpegPdf';

export interface Cell {
  readonly text: string;
  /** Smaller and grey, under the text: "(in the plan: 500 g)" */
  readonly sub?: string;
}

export type TableRow =
  { readonly kind: 'group'; readonly text: string } | { readonly kind: 'row'; readonly cells: readonly Cell[] };

export type Block =
  | { readonly kind: 'title'; readonly text: string }
  | { readonly kind: 'heading'; readonly text: string }
  | { readonly kind: 'subheading'; readonly text: string }
  | { readonly kind: 'text'; readonly text: string; readonly muted?: boolean; readonly small?: boolean }
  | {
      readonly kind: 'table';
      /** Right to left; `share` of the width */
      readonly columns: readonly { readonly header: string; readonly share: number }[];
      readonly rows: readonly TableRow[];
    }
  | {
      readonly kind: 'chart';
      readonly series: readonly ChartSeries[];
      readonly format: (v: number) => string;
      readonly date: (d: DiaryDay) => string;
    };

export type Op =
  | {
      readonly kind: 'text';
      readonly text: string;
      readonly x: number;
      readonly y: number;
      readonly font: string;
      readonly color: string;
      readonly align: 'right' | 'left' | 'center';
    }
  | {
      readonly kind: 'line';
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
      readonly color: string;
    }
  | {
      readonly kind: 'rect';
      readonly x: number;
      readonly y: number;
      readonly w: number;
      readonly h: number;
      readonly color: string;
    }
  | {
      readonly kind: 'chart';
      readonly chart: ChartGeometry;
      readonly x: number;
      readonly y: number;
      readonly scale: number;
    };

/** Measures a line of text in points with a canvas font */
export type Measure = (text: string, font: string) => number;

const FAMILY = "-apple-system, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const font = (size: number, bold = false) => `${bold ? 'bold ' : ''}${size}px ${FAMILY}`;
const INK = '#1d2422';
const MUTED = '#5e6b67';
const LINE = '#c9d1ce';
const BAND = '#eef3f1';
const MARGIN = 40;
const RIGHT = A4.width - MARGIN;
const WIDTH = A4.width - 2 * MARGIN;
const BOTTOM = A4.height - MARGIN - 16; // room for the page number
const CELL_PAD = 4;
export const CHART_BOX = { width: 340, height: 170, pad: { left: 58, right: 10, top: 10, bottom: 24 } };
const CHART_SCALE = 1.25;

/** Breaks text into lines no wider than `width`, at spaces. A single word wider than that keeps its own line. */
export function wrap(text: string, width: number, f: string, measure: Measure): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next, f) > width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

export function layout(
  blocks: readonly Block[],
  measure: Measure,
  footer: (page: number, of: number) => string,
): Op[][] {
  const pages: Op[][] = [[]];
  let y = MARGIN;
  let page = pages[0] as Op[];
  const newPage = () => {
    page = [];
    pages.push(page);
    y = MARGIN;
  };
  const room = (h: number) => {
    if (y + h > BOTTOM && y > MARGIN) newPage();
  };
  const lines = (text: string, size: number, bold: boolean, color: string, width = WIDTH, right = RIGHT) => {
    const f = font(size, bold);
    const lh = size * 1.4;
    for (const l of wrap(text, width, f, measure)) {
      room(lh);
      page.push({ kind: 'text', text: l, x: right, y: y + size, font: f, color, align: 'right' });
      y += lh;
    }
  };

  for (const block of blocks) {
    switch (block.kind) {
      case 'title':
        lines(block.text, 18, true, INK);
        y += 6;
        break;
      case 'heading':
        room(14 * 1.4 + 40); // not alone at the foot of a page
        y += 10;
        lines(block.text, 14, true, INK);
        y += 2;
        break;
      case 'subheading':
        room(12 * 1.4 + 30);
        y += 8;
        lines(block.text, 12, true, INK);
        page.push({ kind: 'line', x1: MARGIN, y1: y, x2: RIGHT, y2: y, color: LINE });
        y += 4;
        break;
      case 'text':
        lines(block.text, block.small ? 9 : 10, false, block.muted ? MUTED : INK);
        y += 2;
        break;
      case 'table':
        table(block);
        y += 4;
        break;
      case 'chart': {
        const chart = chartGeometry(block.series, CHART_BOX, block.format, block.date);
        if (!chart) break;
        const h = CHART_BOX.height * CHART_SCALE;
        room(h + 16);
        const x = RIGHT - CHART_BOX.width * CHART_SCALE;
        page.push({ kind: 'chart', chart, x, y, scale: CHART_SCALE });
        y += h + 2;
        if (chart.series.length > 1) {
          // The legend, from the right: "● home scale   ■ seca"
          let right = RIGHT;
          const f = font(9);
          for (const s of chart.series) {
            const text = `${s.mark === 'circle' ? '●' : '■'} ${s.label}`;
            page.push({ kind: 'text', text, x: right, y: y + 9, font: f, color: s.color, align: 'right' });
            right -= measure(text, f) + 16;
          }
          y += 14;
        }
        y += 4;
        break;
      }
    }
  }

  function table(block: Extract<Block, { kind: 'table' }>) {
    const size = 9;
    const lh = size * 1.35;
    const rights = block.columns.map((_, i) => block.columns.slice(0, i).reduce((x, c) => x - c.share * WIDTH, RIGHT));
    const widths = block.columns.map((c) => c.share * WIDTH - 2 * CELL_PAD);
    const row = (cells: readonly Cell[], bold: boolean) => {
      const f = font(size, bold);
      const sub = font(size - 1);
      const wrapped = cells.map((c, i) => ({
        main: wrap(c.text, widths[i] ?? WIDTH, f, measure),
        sub: c.sub ? wrap(c.sub, widths[i] ?? WIDTH, sub, measure) : [],
      }));
      const h = Math.max(...wrapped.map((w) => (w.main.length + w.sub.length) * lh)) + 2 * CELL_PAD;
      return {
        h,
        draw: () => {
          wrapped.forEach((w, i) => {
            let ty = y + CELL_PAD + size;
            const x = (rights[i] ?? RIGHT) - CELL_PAD;
            for (const l of w.main) {
              page.push({ kind: 'text', text: l, x, y: ty, font: f, color: INK, align: 'right' });
              ty += lh;
            }
            for (const l of w.sub) {
              page.push({ kind: 'text', text: l, x, y: ty, font: sub, color: MUTED, align: 'right' });
              ty += lh;
            }
          });
          y += h;
          page.push({ kind: 'line', x1: MARGIN, y1: y, x2: RIGHT, y2: y, color: LINE });
        },
      };
    };
    const header = () => {
      const r = row(
        block.columns.map((c) => ({ text: c.header })),
        true,
      );
      r.draw();
    };
    room(lh * 3);
    header();
    for (const r of block.rows) {
      if (r.kind === 'group') {
        const h = lh + 2 * CELL_PAD;
        if (y + h + lh * 2 > BOTTOM) {
          newPage();
          header();
        }
        page.push({ kind: 'rect', x: MARGIN, y, w: WIDTH, h, color: BAND });
        page.push({
          kind: 'text',
          text: r.text,
          x: RIGHT - CELL_PAD,
          y: y + CELL_PAD + size,
          font: font(size, true),
          color: INK,
          align: 'right',
        });
        y += h;
      } else {
        const laid = row(r.cells, false);
        if (y + laid.h > BOTTOM) {
          newPage();
          header();
        }
        laid.draw();
      }
    }
  }

  pages.forEach((p, i) =>
    p.push({
      kind: 'text',
      text: footer(i + 1, pages.length),
      x: A4.width / 2,
      y: A4.height - MARGIN + 4,
      font: font(8),
      color: MUTED,
      align: 'center',
    }),
  );
  return pages;
}

/** The part of a canvas context that `paint` uses */
export type Painter = Pick<
  CanvasRenderingContext2D,
  | 'setTransform'
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'font'
  | 'textAlign'
  | 'direction'
  | 'fillRect'
  | 'fillText'
  | 'beginPath'
  | 'moveTo'
  | 'lineTo'
  | 'stroke'
  | 'arc'
  | 'fill'
  | 'setLineDash'
  | 'save'
  | 'restore'
  | 'translate'
  | 'scale'
>;

/** Draws one page; `pixelsPerPoint` sets the picture's sharpness. */
export function paint(ctx: Painter, ops: readonly Op[], pixelsPerPoint: number) {
  ctx.setTransform(pixelsPerPoint, 0, 0, pixelsPerPoint, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, A4.width, A4.height);
  for (const op of ops) {
    if (op.kind === 'text') {
      ctx.font = op.font;
      ctx.fillStyle = op.color;
      ctx.direction = 'rtl';
      ctx.textAlign = op.align;
      ctx.fillText(op.text, op.x, op.y);
    } else if (op.kind === 'line') {
      ctx.strokeStyle = op.color;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(op.x1, op.y1);
      ctx.lineTo(op.x2, op.y2);
      ctx.stroke();
    } else if (op.kind === 'rect') {
      ctx.fillStyle = op.color;
      ctx.fillRect(op.x, op.y, op.w, op.h);
    } else {
      paintChart(ctx, op);
    }
  }
}

function paintChart(ctx: Painter, op: Extract<Op, { kind: 'chart' }>) {
  const g = op.chart;
  ctx.save();
  ctx.translate(op.x, op.y);
  ctx.scale(op.scale, op.scale);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(g.axis.x1, g.axis.y);
  ctx.lineTo(g.axis.x2, g.axis.y);
  ctx.stroke();
  // Values and dates read left to right, like the axis (DL-39).
  ctx.font = font(9);
  ctx.fillStyle = MUTED;
  ctx.direction = 'ltr';
  for (const l of g.labels) {
    ctx.textAlign = l.anchor === 'end' ? 'right' : 'left';
    ctx.fillText(l.text, l.x, l.y);
  }
  for (const s of g.series) {
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    s.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    if (s.trend) {
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(s.trend.x1, s.trend.y1);
      ctx.lineTo(s.trend.x2, s.trend.y2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const p of s.points) {
      if (s.mark === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
    }
  }
  ctx.restore();
}
