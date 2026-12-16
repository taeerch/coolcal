/**
 * The dietitian report as a document for its PDF (DAT-7, US-14, BOD-6, DL-110): the period, the targets, the
 * summary, the measurements and each day with its meals, what was eaten in each (the plan's amount beside a changed
 * one, substitutions, additions, meals skipped or eaten out), the totals, the water and the workout. Only the chosen
 * dates and sections. Pure: the screen passes the words and the number formats.
 */
import type { Measurement, MeasurementDevice, MeasurementKind, SeriesKey } from '../../domain/body/measurement';
import type { MealState } from '../../domain/diary/diary';
import type { ReportDay, ReportLine } from '../../domain/diary/report';
import { SUMMARY_NUTRIENTS, summarizePeriod, type SummaryNutrient } from '../../domain/diary/summary';
import { roundNutrient } from '../../domain/nutrition/nutrients';
import { hasTarget } from '../../domain/nutrition/progress';
import { addDays, type DiaryDay } from '../../domain/shared/diaryDay';
import type { Quantity } from '../../domain/units/quantity';
import type { MessageKey } from '../i18n/messages';
import type { Block, TableRow } from '../pdf/layout';
import { targetText } from '../today/MacroCard';

type T = (key: MessageKey, vars?: Readonly<Record<string, string | number>>) => string;

export interface ReportFormat {
  readonly t: T;
  readonly num: (n: number, digits?: number) => string;
  /** "Sunday, 3.1.2027" */
  readonly longDay: (d: DiaryDay) => string;
  /** "3.1.2027" */
  readonly shortDay: (d: DiaryDay) => string;
  /** "3.1", on a chart */
  readonly chartDay: (d: DiaryDay) => string;
  /** "78.4 kg" in the user's units */
  readonly value: (kind: MeasurementKind, v: number, signed?: boolean) => string;
  readonly quantity: (q: Quantity) => string;
}

export interface ReportContent {
  readonly from: DiaryDay;
  readonly to: DiaryDay;
  readonly today: DiaryDay;
  readonly days: readonly ReportDay[];
  readonly measured: readonly { readonly key: SeriesKey; readonly points: readonly Measurement[] }[];
  readonly options: { readonly details: boolean; readonly water: boolean; readonly measurements: boolean };
}

const UNIT = {
  energyKcal: 'history.unit.energyKcal',
  protein: 'history.unit.grams',
  carbohydrate: 'history.unit.grams',
  fat: 'history.unit.grams',
} as const satisfies Record<SummaryNutrient, MessageKey>;

const MEAL_ORDER = [
  'complete',
  'partial',
  'skipped',
  'skippedAuto',
  'eatenOut',
  'moved',
] as const satisfies readonly MealState[];
const KINDS: readonly MeasurementKind[] = ['weight', 'waist', 'bodyFatPct', 'muscleMass'];

/** What kind of line it is, when it is not simply the plan's item (CHK-4, CHK-5, CHK-14). */
export function lineMark(line: ReportLine, inMeal: boolean): MessageKey | null {
  if (line.kind === 'substitution') return 'report.kind.substitution';
  if (line.kind === 'eatenOut') return 'report.kind.eatenOut';
  if (line.kind === 'unplanned' && inMeal) return 'report.kind.added';
  return null;
}

export function seriesName(kind: MeasurementKind, device: MeasurementDevice, t: T) {
  return kind === 'waist' ? t('body.kind.waist') : `${t(`body.kind.${kind}`)} · ${t(`body.device.${device}`)}`;
}

export function reportBlocks(c: ReportContent, f: ReportFormat): Block[] {
  const { t, num } = f;
  const amount = (n: SummaryNutrient, v: number) => t(UNIT[n], { n: num(roundNutrient(n, v)) });
  const last = c.days.at(-1)?.summary.day ?? c.to;
  const blocks: Block[] = [
    { kind: 'title', text: t('report.heading', { from: f.shortDay(c.from), to: f.shortDay(last) }) },
    { kind: 'text', text: t('report.made', { when: f.shortDay(c.today) }), muted: true, small: true },
  ];

  // The targets in force on the last day of the range that had any (DL-93).
  const targets = [...c.days].reverse().find((d) => SUMMARY_NUTRIENTS.some((n) => hasTarget(d.summary.targets[n])))
    ?.summary.targets;
  if (targets) {
    const list = SUMMARY_NUTRIENTS.flatMap((n) => {
      const target = targets[n];
      return target && hasTarget(target) ? [`${t(`macros.${n}`)}: ${targetText(target, (v) => amount(n, v), t)}`] : [];
    });
    blocks.push({ kind: 'text', text: t('report.targets', { list: list.join(' · ') }) });
  }

  // The summary, as History shows it (DIA-3).
  const period = summarizePeriod(c.days.map((d) => d.summary));
  blocks.push({ kind: 'heading', text: t('history.summary') });
  blocks.push({ kind: 'text', text: t('history.loggedDays', { n: period.logged, of: period.days }) });
  if (period.logged > 0) {
    for (const n of SUMMARY_NUTRIENTS) {
      const avg = amount(n, period.average[n].value);
      const target = period.targets[n];
      const parts = [
        `${t(`macros.${n}`)}: ${t('history.average', { v: period.average[n].incomplete ? t('macros.atLeast', { v: avg }) : avg })}`,
      ];
      if (target) {
        let met = t('history.met', { met: target.met, of: target.of });
        if (target.known < target.of) met += ` ${t('history.unknownDays', { n: target.of - target.known })}`;
        parts.push(met);
      }
      blocks.push({ kind: 'text', text: parts.join(' · ') });
    }
    const meals = MEAL_ORDER.filter((s) => (period.meals[s] ?? 0) > 0).map((s) =>
      t('history.mealCount', { n: period.meals[s] ?? 0, state: t(`today.state.${s}`) }),
    );
    if (meals.length > 0) blocks.push({ kind: 'text', text: t('history.meals', { list: meals.join(' · ') }) });
  }
  const ab =
    period.workoutsA + period.workoutsB > 0
      ? ` (${t('history.workoutsAB', { a: period.workoutsA, b: period.workoutsB })})`
      : '';
  blocks.push({ kind: 'text', text: t('history.workouts', { n: period.workouts, of: period.days }) + ab });

  // BOD-6: the measurements of these dates, each device its own series (BOD-7).
  if (c.options.measurements) {
    blocks.push({ kind: 'heading', text: t('report.measurements') });
    if (c.measured.length === 0) blocks.push({ kind: 'text', text: t('report.noMeasurements'), muted: true });
    for (const kind of KINDS) {
      const series = c.measured.filter((s) => s.key.kind === kind);
      if (series.length === 0) continue;
      blocks.push({ kind: 'subheading', text: t(`body.kind.${kind}`) });
      if (series.reduce((a, s) => a + s.points.length, 0) >= 2)
        blocks.push({
          kind: 'chart',
          series: series.map((s) => ({ label: t(`body.device.${s.key.device}`), points: s.points })),
          format: (v) => f.value(kind, v),
          date: f.chartDay,
        });
      for (const s of series) {
        const first = s.points[0];
        const lastPoint = s.points.at(-1);
        const values = s.points.map((m) => `${f.chartDay(m.diaryDay)} ${f.value(kind, m.value)}`);
        if (first && lastPoint && first !== lastPoint)
          values.push(t('report.measureChange', { v: f.value(kind, lastPoint.value - first.value, true) }));
        blocks.push({ kind: 'text', text: `${seriesName(kind, s.key.device, t)}: ${values.join(' · ')}`, small: true });
      }
    }
  }

  // The days, oldest first.
  blocks.push({ kind: 'heading', text: t('history.days') });
  if (c.days.length === 0) blocks.push({ kind: 'text', text: t('history.noData'), muted: true });
  // Days with nothing to show are put together in one line: "no data: 1.12–15.12" (DL-110).
  let empty: DiaryDay[] = [];
  const flush = () => {
    if (empty.length === 0) return;
    const runs: string[] = [];
    let start = empty[0] as DiaryDay;
    empty.forEach((d, i) => {
      const next = empty[i + 1];
      if (next && next === addDays(d, 1)) return;
      runs.push(start === d ? f.shortDay(d) : `${f.shortDay(start)}–${f.shortDay(d)}`);
      if (next) start = next;
    });
    blocks.push({ kind: 'text', text: t('report.emptyDays', { list: runs.join(', ') }), muted: true });
    empty = [];
  };
  for (const day of c.days) {
    const nothing = !day.summary.logged && !day.summary.workout && !(c.options.water && day.waterMl > 0);
    if (nothing) empty.push(day.summary.day);
    else {
      flush();
      blocks.push(...dayBlocks(day, c, f));
    }
  }
  flush();
  return blocks;
}

function dayBlocks(day: ReportDay, c: ReportContent, f: ReportFormat): Block[] {
  const { t, num } = f;
  const { summary, meals, outside, waterMl } = day;
  const out: Block[] = [{ kind: 'subheading', text: f.longDay(summary.day) }];
  if (!summary.logged) out.push({ kind: 'text', text: t('history.noData'), muted: true });
  else {
    const totals = SUMMARY_NUTRIENTS.map((n) => {
      const total = summary.totals[n];
      const v = t(UNIT[n], { n: num(roundNutrient(n, total.value)) });
      return `${t(`macros.${n}`)} ${total.incomplete ? t('macros.atLeast', { v }) : v}`;
    });
    out.push({ kind: 'text', text: totals.join(' · ') });
    if (c.options.details) {
      const rows: TableRow[] = [];
      for (const m of meals) {
        const head = [m.name, t(`report.state.${m.state}`), ...(m.byPortion ? [t('report.byPortion')] : [])];
        rows.push({ kind: 'group', text: head.join(' · ') });
        for (const l of m.lines) rows.push(lineRow(l, true, f));
      }
      if (outside.length > 0) {
        rows.push({ kind: 'group', text: t('report.outside') });
        for (const l of outside) rows.push(lineRow(l, false, f));
      }
      out.push({
        kind: 'table',
        columns: [
          { header: t('report.col.food'), share: 0.42 },
          { header: t('report.col.amount'), share: 0.28 },
          { header: t('macros.energyKcal'), share: 0.15 },
          { header: t('macros.protein'), share: 0.15 },
        ],
        rows,
      });
    } else if (meals.length > 0) {
      out.push({
        kind: 'text',
        text: meals.map((m) => `${m.name}: ${t(`report.state.${m.state}`)}`).join(' · '),
        small: true,
      });
    }
  }
  if (c.options.water && waterMl > 0)
    out.push({ kind: 'text', text: t('report.waterDrunk', { total: num(waterMl / 1000, 2) }), small: true });
  if (summary.workout)
    out.push({
      kind: 'text',
      text: summary.workout === 'workout' ? t('report.workout') : t('workout.kind', { kind: summary.workout }),
      small: true,
    });
  return out;
}

function lineRow(line: ReportLine, inMeal: boolean, f: ReportFormat): TableRow {
  const { t, num } = f;
  const mark = lineMark(line, inMeal);
  const value = (n: 'energyKcal' | 'protein') => {
    const v = line.nutrients[n];
    if (typeof v !== 'number') return '—';
    const text =
      n === 'energyKcal' ? num(roundNutrient(n, v)) : t('history.unit.grams', { n: num(roundNutrient(n, v)) });
    return line.estimate ? t('report.estimate', { v: text }) : text;
  };
  const notes = [...(mark ? [t(mark)] : []), ...(line.note ? [line.note] : [])];
  return {
    kind: 'row',
    cells: [
      { text: line.foodName, ...(notes.length > 0 && { sub: notes.join(' · ') }) },
      {
        text: f.quantity(line.actual),
        ...(line.planned && { sub: t('report.planned', { q: f.quantity(line.planned) }) }),
      },
      { text: value('energyKcal') },
      { text: value('protein') },
    ],
  };
}
