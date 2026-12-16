/**
 * A measurement chart (BOD-3, BOD-4, BOD-7, DL-107): one or more series on a time axis that runs left → right in both
 * languages (owner, DL-39), each with its points joined and, from three measurements, a dashed straight-line trend
 * over its last ones. Series from different devices share the chart but never a line. Plain SVG: no chart library.
 */
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { chartGeometry, SERIES_STYLES, type ChartSeries } from './chartGeometry';

export type { ChartSeries } from './chartGeometry';

const BOX = { width: 340, height: 170, pad: { left: 58, right: 10, top: 10, bottom: 24 } };

export function TrendChart(props: {
  series: readonly ChartSeries[];
  /** "78.4 kg": a value in the user's units, for the axis */
  format: (v: number) => string;
  date: (d: DiaryDay) => string;
  /** What the chart shows, for a screen reader */
  label: string;
}) {
  const g = chartGeometry(props.series, BOX, props.format, props.date);
  if (!g) return null;
  return (
    <figure className="trend-chart">
      <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} role="img" aria-label={props.label} style={{ direction: 'ltr' }}>
        <line className="axis" x1={g.axis.x1} x2={g.axis.x2} y1={g.axis.y} y2={g.axis.y} />
        {g.labels.map((l) => (
          <text key={`${l.x},${l.y}`} className="tick" x={l.x} y={l.y} textAnchor={l.anchor}>
            {l.text}
          </text>
        ))}
        {g.series.map((s) => (
          <g key={s.label} className="series" style={{ color: s.color }}>
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              points={s.points.map((p) => `${p.x},${p.y}`).join(' ')}
            />
            {s.trend && (
              <line
                className="trend"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeDasharray="5 4"
                x1={s.trend.x1}
                y1={s.trend.y1}
                x2={s.trend.x2}
                y2={s.trend.y2}
              />
            )}
            {s.points.map((p) =>
              s.mark === 'circle' ? (
                <circle key={p.id} cx={p.x} cy={p.y} r={3.5} fill="currentColor" />
              ) : (
                <rect key={p.id} x={p.x - 3.5} y={p.y - 3.5} width={7} height={7} fill="currentColor" />
              ),
            )}
          </g>
        ))}
      </svg>
      {g.series.length > 1 && (
        <figcaption className="legend">
          {g.series.map((s, i) => (
            <span key={s.label} style={{ color: s.color }}>
              {SERIES_STYLES[i % SERIES_STYLES.length]?.mark === 'circle' ? '●' : '■'}{' '}
              <span className="legend-label">{s.label}</span>
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
