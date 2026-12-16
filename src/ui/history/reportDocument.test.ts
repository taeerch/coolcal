// The report's PDF content (DL-110): days with nothing to show are put together in one line.
import { describe, expect, it } from 'vitest';
import type { ReportDay } from '../../domain/diary/report';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { catalogues, format, type MessageKey } from '../i18n/messages';
import { reportBlocks } from './reportDocument';

const t = (key: MessageKey, vars?: Readonly<Record<string, string | number>>) => format(catalogues.he[key], vars);
const total = (value: number) => ({ value, incomplete: false });
const day = (d: string, logged: boolean, extra: Partial<ReportDay['summary']> = {}, waterMl = 0): ReportDay => ({
  summary: {
    day: d as DiaryDay,
    logged,
    totals: { energyKcal: total(logged ? 500 : 0), protein: total(0), carbohydrate: total(0), fat: total(0) },
    meals: [],
    targets: {},
    workout: false,
    ...extra,
  },
  meals: [],
  outside: [],
  waterMl,
});

const lines = (days: ReportDay[], water = true) =>
  reportBlocks(
    {
      from: '2027-01-01' as DiaryDay,
      to: '2027-01-07' as DiaryDay,
      today: '2027-01-07' as DiaryDay,
      days,
      measured: [],
      options: { details: false, water, measurements: false },
    },
    {
      t,
      num: (n) => String(n),
      longDay: (d) => `יום ${d}`,
      shortDay: (d) => d.slice(5),
      chartDay: (d) => d,
      value: (_, v) => String(v),
      quantity: () => '',
    },
  ).flatMap((b) => ('text' in b ? [b.text.replace(/[⁨⁩]/g, '')] : []));

describe('the report document (DL-110)', () => {
  it('runs of days with no data become one line; a day with a workout or water is shown on its own', () => {
    const doc = lines([
      day('2027-01-01', false),
      day('2027-01-02', false),
      day('2027-01-03', true),
      day('2027-01-04', false),
      day('2027-01-05', false, { workout: true }),
      day('2027-01-06', false, {}, 500),
      day('2027-01-07', false),
    ]);
    expect(doc.slice(doc.indexOf('ימים') + 1)).toEqual([
      'בלי נתונים: 01-01–01-02',
      'יום 2027-01-03',
      'קלוריות 500 קלוריות · חלבון 0 גרם · פחמימה 0 גרם · שומן 0 גרם',
      'בלי נתונים: 01-04',
      'יום 2027-01-05',
      'אין נתונים',
      'היה אימון',
      'יום 2027-01-06',
      'אין נתונים',
      'מים: 0.5 ליטר',
      'בלי נתונים: 01-07',
    ]);
    // Without water in the report, a day with only water has nothing to show.
    const dry = lines([day('2027-01-06', false, {}, 500), day('2027-01-07', false)], false);
    expect(dry.slice(dry.indexOf('ימים') + 1)).toEqual(['בלי נתונים: 01-06–01-07']);
  });
});
