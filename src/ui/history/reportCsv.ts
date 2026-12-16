/**
 * The dietitian report as CSV for Excel (DAT-3, DAT-7): one row per food eaten, a row for a meal with nothing
 * listed (skipped, not marked), and a total row per day. UTF-8 with a BOM and CRLF line ends, so Excel opens the
 * Hebrew correctly; numbers are plain (no thousands separators) so Excel can sum them; an unknown value is empty,
 * never 0 (NUT-6).
 */
import type { ReportDay, ReportLine } from '../../domain/diary/report';
import { SUMMARY_NUTRIENTS, type SummaryNutrient } from '../../domain/diary/summary';
import { roundNutrient } from '../../domain/nutrition/nutrients';
import type { MessageKey } from '../i18n/messages';
import { formatQuantity } from '../plan/format';

type T = (key: MessageKey, vars?: Readonly<Record<string, string | number>>) => string;

const BOM = '﻿';
/** Plain digits with a dot, the way Excel reads numbers in a CSV */
const plain = (n: number, digits = 1) => String(Math.round(n * 10 ** digits) / 10 ** digits);

/**
 * A cell: quoted, inner quotes doubled. Text starting with = + - @ is read by Excel as a formula, so it gets a
 * leading apostrophe (food names and notes are typed by the user); numbers never start so.
 */
export function cell(value: string | number | undefined): string {
  if (value === undefined) return '""';
  // The marks that keep a number the right way round on the screen are noise in a spreadsheet.
  const bare = typeof value === 'number' ? String(value) : value.replace(/[\u2068\u2069]/g, '');
  const text = /^[=+\-@\t\r]/.test(bare) ? `'${bare}` : bare;
  return `"${text.replace(/"/g, '""')}"`;
}

const NUTRIENT_HEADER: Record<SummaryNutrient, MessageKey> = {
  energyKcal: 'macros.energyKcal',
  protein: 'report.csv.protein',
  carbohydrate: 'report.csv.carbohydrate',
  fat: 'report.csv.fat',
};

function kindOf(line: ReportLine, inMeal: boolean): MessageKey {
  if (line.kind === 'substitution') return 'report.kind.substitution';
  if (line.kind === 'eatenOut') return 'report.kind.eatenOut';
  if (line.kind === 'unplanned') return inMeal ? 'report.kind.added' : 'report.kind.outside';
  return 'report.kind.planned';
}

/** A measurement row: its day, what it is ("weight · seca") and the value with its unit, as shown (BOD-6). */
export interface MeasurementRow {
  readonly day: string;
  readonly what: string;
  readonly value: string;
}

export function reportCsv(
  days: readonly ReportDay[],
  options: { readonly water: boolean; readonly measurements?: readonly MeasurementRow[] },
  t: T,
): string {
  const quantity = (q: Parameters<typeof formatQuantity>[0]) => formatQuantity(q, t, plain);
  const header = [
    t('report.csv.date'),
    t('report.csv.meal'),
    t('report.csv.mealState'),
    t('report.csv.kind'),
    t('report.col.food'),
    t('report.col.amount'),
    t('report.csv.planned'),
    ...SUMMARY_NUTRIENTS.map((n) => t(NUTRIENT_HEADER[n])),
    t('report.csv.estimate'),
    ...(options.water ? [t('report.csv.water')] : []),
  ];
  const rows: (string | number | undefined)[][] = [header];
  const values = (line: ReportLine) =>
    SUMMARY_NUTRIENTS.map((n) => {
      const v = line.nutrients[n];
      return typeof v === 'number' ? roundNutrient(n, v) : undefined;
    });
  const water = options.water ? [undefined] : [];

  for (const d of days) {
    const day = d.summary.day;
    if (!d.summary.logged) {
      rows.push([day, undefined, undefined, t('history.noData')]);
      continue;
    }
    const lineRow = (meal: string, state: string | undefined, line: ReportLine, inMeal: boolean) => [
      day,
      meal,
      state,
      t(kindOf(line, inMeal)),
      line.note ? `${line.foodName} (${line.note})` : line.foodName,
      quantity(line.actual),
      line.planned && quantity(line.planned),
      ...values(line),
      line.estimate ? t('report.csv.yes') : undefined,
      ...water,
    ];
    for (const m of d.meals) {
      const state = t(`report.state.${m.state}`) + (m.byPortion ? ` · ${t('report.byPortion')}` : '');
      if (m.lines.length === 0) rows.push([day, m.name, state]);
      for (const line of m.lines) rows.push(lineRow(m.name, state, line, true));
    }
    for (const line of d.outside) rows.push(lineRow(t('report.outside'), undefined, line, false));
    const totals = SUMMARY_NUTRIENTS.map((n) => roundNutrient(n, d.summary.totals[n].value));
    const incomplete = SUMMARY_NUTRIENTS.some((n) => d.summary.totals[n].incomplete);
    rows.push([
      day,
      undefined,
      undefined,
      t(incomplete ? 'report.csv.totalAtLeast' : 'report.csv.total'),
      undefined,
      undefined,
      undefined,
      ...totals,
      undefined,
      ...(options.water ? [plain(d.waterMl / 1000, 2)] : []),
    ]);
  }
  // Workout days (WRK-3, DL-108); A or B (DL-114), food logged or not.
  for (const d of days)
    if (d.summary.workout)
      rows.push([
        d.summary.day,
        undefined,
        undefined,
        // "אימון A" without the marks t() puts around a value (DL-114)
        d.summary.workout === 'workout' ? t('report.kind.workout') : `${t('report.kind.workout')} ${d.summary.workout}`,
      ]);
  for (const m of options.measurements ?? []) {
    rows.push([m.day, undefined, undefined, t('report.kind.measurement'), m.what, m.value]);
  }
  return BOM + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
