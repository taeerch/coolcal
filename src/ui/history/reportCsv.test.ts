// The report as CSV for Excel (DAT-3). Synthetic content only.
import { describe, expect, it } from 'vitest';
import type { ReportDay } from '../../domain/diary/report';
import type { DaySummary } from '../../domain/diary/summary';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { catalogues, format, type MessageKey } from '../i18n/messages';
import { cell, reportCsv } from './reportCsv';

// As on the screen, with the isolation marks format() puts around variables: the CSV drops them.
const t = (key: MessageKey, vars?: Readonly<Record<string, string | number>>) => format(catalogues.he[key], vars);

const g = (value: number) => ({ kind: 'amount', amount: { kind: 'exact', value }, unit: { kind: 'g' } }) as const;
const total = (value: number, incomplete = false) => ({ value, incomplete });
const summary = (day: string, logged: boolean, incomplete = false): DaySummary => ({
  day: day as DiaryDay,
  logged,
  totals: { energyKcal: total(250.4, incomplete), protein: total(12.34), carbohydrate: total(0), fat: total(3) },
  meals: [],
  targets: {},
  workout: false,
});

const days: ReportDay[] = [
  { summary: summary('2027-01-03', false), meals: [], outside: [], waterMl: 0 },
  {
    summary: summary('2027-01-04', true, true),
    meals: [
      { name: 'בוקר', state: 'skipped', byPortion: false, lines: [] },
      {
        name: 'ערב',
        state: 'eatenOut',
        byPortion: true,
        lines: [
          {
            kind: 'eatenOut',
            foodName: 'מסעדה "בדיקה"',
            actual: { kind: 'unquantified' },
            nutrients: { energyKcal: 250.4 },
            estimate: true,
            note: 'סינתטי',
          },
        ],
      },
    ],
    outside: [{ kind: 'unplanned', foodName: '=1+1', actual: g(30), nutrients: {}, estimate: false }],
    waterMl: 1250,
  },
];

describe('reportCsv (DAT-3)', () => {
  it('starts with a BOM, ends lines with CRLF, quotes every cell and leaves unknown values empty', () => {
    const csv = reportCsv(days, { water: true }, t);
    expect(csv.startsWith('﻿')).toBe(true);
    const rows = csv.slice(1).split('\r\n');
    expect(rows.at(-1)).toBe('');
    expect(rows[0]).toBe(
      '"תאריך","ארוחה","מצב הארוחה","סוג","מה נאכל","כמות","כמות בתפריט","קלוריות","חלבון (גרם)","פחמימה (גרם)","שומן (גרם)","הערכה","מים (ליטר)"',
    );
    expect(rows.slice(1, -1)).toEqual([
      '"2027-01-03","","","אין נתונים"',
      '"2027-01-04","בוקר","דילגתי"',
      '"2027-01-04","ערב","אכלתי בחוץ · לפי מנות, לא נספר","אכלתי בחוץ","מסעדה ""בדיקה"" (סינתטי)","בלי כמות","","250","","","","כן",""',
      '"2027-01-04","מחוץ לארוחות","","מחוץ לארוחות","\'=1+1","30 גרם","","","","","","",""',
      '"2027-01-04","","","סה""כ ליום (לפחות: חסרים ערכים)","","","","250","12.3","0","3","","1.25"',
    ]);
  });

  it('without water, there is no water column', () => {
    const csv = reportCsv(days, { water: false }, t);
    expect(csv).not.toContain('מים');
    expect(csv).toContain('"12.3","0","3",""\r\n');
  });

  it('a cell that Excel would read as a formula starts with an apostrophe', () => {
    expect(['=SUM(A1)', '+1', '-1', '@x', 'ok', 7].map(cell)).toEqual([
      '"\'=SUM(A1)"',
      '"\'+1"',
      '"\'-1"',
      '"\'@x"',
      '"ok"',
      '"7"',
    ]);
  });
});
