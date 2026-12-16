/**
 * Where a measurement chart's lines, marks and labels go (BOD-3, BOD-7, DL-107), in the chart's own units. The screen
 * draws it as SVG (TrendChart) and the report's PDF on a canvas (DL-110), so both show the same chart.
 * Time runs left → right in both languages (DL-39).
 */
import { dayIndex, trendLine, type Measurement } from '../../domain/body/measurement';
import type { DiaryDay } from '../../domain/shared/diaryDay';

export interface ChartSeries {
  readonly label: string;
  readonly points: readonly Measurement[];
}

/** Colours that stay apart for most colour vision, with a different mark each */
export const SERIES_STYLES = [
  { color: '#0f5f59', mark: 'circle' },
  { color: '#b0571e', mark: 'square' },
] as const;

export interface ChartBox {
  readonly width: number;
  readonly height: number;
  readonly pad: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
}

export interface ChartLabel {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly anchor: 'start' | 'end';
}

export interface ChartGeometry {
  readonly axis: { readonly x1: number; readonly x2: number; readonly y: number };
  readonly labels: readonly ChartLabel[];
  readonly series: readonly {
    readonly label: string;
    readonly color: string;
    readonly mark: 'circle' | 'square';
    readonly points: readonly { readonly id: string; readonly x: number; readonly y: number }[];
    readonly trend?: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number };
  }[];
}

export function chartGeometry(
  series: readonly ChartSeries[],
  box: ChartBox,
  format: (v: number) => string,
  date: (d: DiaryDay) => string,
): ChartGeometry | undefined {
  const all = series.flatMap((s) => s.points);
  const first = all[0];
  if (!first) return undefined;
  const { width: W, height: H, pad } = box;
  const days = all.map((m) => dayIndex(m.diaryDay));
  const values = all.map((m) => m.value);
  const x0 = Math.min(...days);
  const x1 = Math.max(...days);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  // A flat series still gets some height; a single day sits in the middle.
  const spread = hi - lo || Math.max(Math.abs(hi) * 0.02, 1);
  const y0 = lo - spread * 0.15;
  const y1 = hi + spread * 0.15;
  const x = (d: DiaryDay) =>
    x1 === x0
      ? (pad.left + W - pad.right) / 2
      : pad.left + ((dayIndex(d) - x0) / (x1 - x0)) * (W - pad.left - pad.right);
  const y = (v: number) => pad.top + ((y1 - v) / (y1 - y0)) * (H - pad.top - pad.bottom);
  const firstDay = all.reduce((a, m) => (m.diaryDay < a ? m.diaryDay : a), first.diaryDay);
  const lastDay = all.reduce((a, m) => (m.diaryDay > a ? m.diaryDay : a), first.diaryDay);

  const labels: ChartLabel[] = [{ text: format(hi), x: pad.left - 4, y: y(hi) + 4, anchor: 'end' }];
  if (hi !== lo) labels.push({ text: format(lo), x: pad.left - 4, y: y(lo) + 4, anchor: 'end' });
  labels.push({ text: date(firstDay), x: pad.left, y: H - 6, anchor: 'start' });
  if (lastDay !== firstDay) labels.push({ text: date(lastDay), x: W - pad.right, y: H - 6, anchor: 'end' });

  return {
    axis: { x1: pad.left, x2: W - pad.right, y: H - pad.bottom },
    labels,
    series: series.map((s, i) => {
      const style = SERIES_STYLES[i % SERIES_STYLES.length] ?? SERIES_STYLES[0];
      const trend = trendLine(s.points);
      return {
        label: s.label,
        color: style.color,
        mark: style.mark,
        points: s.points.map((m) => ({ id: m.id, x: x(m.diaryDay), y: y(m.value) })),
        ...(trend && {
          trend: { x1: x(trend.from.day), y1: y(trend.from.value), x2: x(trend.to.day), y2: y(trend.to.value) },
        }),
      };
    }),
  };
}
