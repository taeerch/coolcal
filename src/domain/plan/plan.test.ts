// Plan model rules (PLN-3, PLN-4, PLN-10…PLN-15, IMP-6). All plan content is synthetic.
/* eslint-disable @typescript-eslint/no-non-null-assertion -- the fixtures are built in this file, so their shape is known */
import { describe, expect, it } from 'vitest';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import type { Quantity } from '../units/quantity';
import {
  activeVersionIdOn,
  duplicateVersion,
  sameMenu,
  finalizeProblems,
  templateFor,
  type DayTemplate,
  type PlanActivation,
  type PlanOption,
  type PlanVersion,
} from './plan';
import { planVersionSchema } from './schema';

const at = '2027-01-05T07:00:00.000Z' as Instant;
const id = (n: number) => `0190a000-0000-7000-8000-${String(n).padStart(12, '0')}` as Id;
const grams = (value: number): Quantity => ({ kind: 'amount', amount: { kind: 'exact', value }, unit: { kind: 'g' } });

const option = (key: string, foodText: string, quantity: Quantity = grams(100)): PlanOption => ({
  key,
  parts: [{ foodText, quantity }],
  constraints: [],
});

const template = (key: string, weekdays: number[]): DayTemplate => ({
  key,
  name: key === 'fri' ? 'Friday' : 'Regular day',
  weekdays,
  meals: [
    {
      key: 'breakfast',
      name: 'Breakfast',
      optional: false,
      allowEatenOut: false,
      components: [
        {
          key: 'c1',
          selection: { kind: 'chooseOne' },
          options: [
            option('o1', 'synthetic bread', {
              kind: 'amount',
              amount: { kind: 'exact', value: 2 },
              unit: { kind: 'piece', label: 'slices' },
            }),
            option('o2', 'synthetic pita'),
          ],
        },
      ],
    },
  ],
});

const version = (overrides: Partial<PlanVersion> = {}): PlanVersion => ({
  id: id(1),
  userId: id(0),
  createdAt: at,
  updatedAt: at,
  planId: id(2),
  number: 1,
  status: 'draft',
  source: { kind: 'import', ocrEngineVersion: 'tesseract.js 7.0.0' },
  instructions: ['synthetic: drink water'],
  targets: {},
  dayTemplates: [template('regular', [0, 1, 2, 3, 4, 6]), template('fri', [5])],
  ...overrides,
});

const codes = (v: Partial<PlanVersion>) => finalizeProblems(version(v)).map((p) => `${p.code}@${p.at}`);

describe('finalizeProblems (DATA_MODEL §4.3 invariants)', () => {
  it('a complete plan is ready to activate', () => {
    expect(finalizeProblems(version())).toEqual([]);
  });

  it('PLN-10: every weekday must be covered exactly once', () => {
    expect(codes({ dayTemplates: [template('regular', [0, 1, 2, 3, 4, 6])] })).toEqual(['weekdayNotCovered@weekday:5']);
    expect(codes({ dayTemplates: [template('regular', [0, 1, 2, 3, 4, 5, 6]), template('fri', [5])] })).toEqual([
      'weekdayTwice@weekday:5',
    ]);
    expect(codes({ dayTemplates: [] })).toEqual(['noTemplates@']);
  });

  it('IMP-6: a field the import could not read blocks activation until it is filled in', () => {
    const t = template('all', [0, 1, 2, 3, 4, 5, 6]);
    const missing: PlanOption = {
      ...option('o3', 'synthetic yogurt'),
      importInfo: { sourceLine: 'synthetic yogurt ?', confidence: { foodText: 'parsed', quantity: 'missing' } },
    };
    const meal = t.meals[0]!;
    const withMissing: DayTemplate = {
      ...t,
      meals: [
        { ...meal, components: [{ ...meal.components[0]!, options: [...meal.components[0]!.options, missing] }] },
      ],
    };
    expect(codes({ dayTemplates: [withMissing] })).toEqual(['missingField@t0.m0.c0.o2']);
    // 'uncertain' is shown during review but does not block.
    const uncertain: PlanOption = {
      ...missing,
      importInfo: { sourceLine: 'x', confidence: { quantity: 'uncertain' } },
    };
    expect(
      codes({
        dayTemplates: [
          { ...withMissing, meals: [{ ...meal, components: [{ ...meal.components[0]!, options: [uncertain] }] }] },
        ],
      }),
    ).toEqual([]);
  });

  it('finds structural problems and points at them', () => {
    const t = template('all', [0, 1, 2, 3, 4, 5, 6]);
    const meal = t.meals[0]!;
    const comp = meal.components[0]!;
    const broken: DayTemplate = {
      ...t,
      meals: [
        {
          ...meal,
          name: ' ',
          components: [
            { ...comp, selection: { kind: 'chooseN', n: 3 }, defaultOptionKey: 'nope' },
            {
              ...comp,
              key: 'c1',
              options: [
                option('o1', ''),
                { ...option('o1', 'x', grams(-5)), constraints: [{ kind: 'maxKcalPerItem', kcal: 0 }] },
              ],
            },
          ],
        },
      ],
    };
    expect(codes({ dayTemplates: [broken], targets: { protein: { min: 140, max: 120, source: 'manual' } } })).toEqual([
      'emptyName@t0.m0',
      'duplicateKey@t0.m0',
      'chooseNTooMany@t0.m0.c0',
      'badDefaultOption@t0.m0.c0',
      'duplicateKey@t0.m0.c1',
      'emptyFoodText@t0.m0.c1.o0.p0',
      'badConstraint@t0.m0.c1.o1',
      'badQuantity@t0.m0.c1.o1.p0',
      'badTarget@protein',
    ]);
  });

  it('accepts every quantity kind as written (PLN-12)', () => {
    const quantities: Quantity[] = [
      { kind: 'amount', amount: { kind: 'range', min: 2, max: 3 }, unit: { kind: 'piece', label: 'vegetables' } },
      { kind: 'amount', amount: { kind: 'atLeast', min: 2 }, unit: { kind: 'piece', label: 'vegetables' } },
      {
        kind: 'amount',
        amount: { kind: 'upTo', max: 1 },
        unit: { kind: 'household', id: 'tbsp', label: 'tablespoon' },
      },
      { kind: 'unlimited' },
      { kind: 'unquantified', text: 'a portion' },
    ];
    const t = template('all', [0, 1, 2, 3, 4, 5, 6]);
    const meal = t.meals[0]!;
    const opts = quantities.map((q, i) => option(`q${i}`, 'synthetic food', q));
    expect(
      codes({
        dayTemplates: [{ ...t, meals: [{ ...meal, components: [{ ...meal.components[0]!, options: opts }] }] }],
      }),
    ).toEqual([]);
  });
});

describe('templateFor (PLN-10)', () => {
  it('picks the template by weekday', () => {
    expect(templateFor(version(), '2027-01-08' as DiaryDay)?.key).toBe('fri'); // a Friday
    expect(templateFor(version(), '2027-01-09' as DiaryDay)?.key).toBe('regular'); // a Saturday
  });
});

describe('activeVersionIdOn (PLN-4)', () => {
  const act = (n: number, versionId: Id | null, effectiveFrom: string, createdAt = at): PlanActivation => ({
    id: id(n),
    userId: id(0),
    createdAt,
    updatedAt: createdAt,
    planVersionId: versionId,
    effectiveFrom: effectiveFrom as DiaryDay,
  });
  const timeline = [act(10, id(1), '2027-01-01'), act(11, id(2), '2027-01-15'), act(12, null, '2027-02-01')];

  it('uses the latest activation that started on or before the day', () => {
    expect(activeVersionIdOn(timeline, '2026-12-31' as DiaryDay)).toBeNull();
    expect(activeVersionIdOn(timeline, '2027-01-01' as DiaryDay)).toBe(id(1));
    expect(activeVersionIdOn(timeline, '2027-01-14' as DiaryDay)).toBe(id(1));
    expect(activeVersionIdOn(timeline, '2027-01-15' as DiaryDay)).toBe(id(2));
    expect(activeVersionIdOn(timeline, '2027-03-01' as DiaryDay)).toBeNull(); // "no plan from this day"
  });

  it('two activations for the same day: the later one wins', () => {
    const later = act(13, id(3), '2027-01-15', '2027-01-15T09:00:00.000Z' as Instant);
    expect(activeVersionIdOn([...timeline, later], '2027-01-20' as DiaryDay)).toBe(id(3));
  });
});

describe('duplicateVersion (PLN-15, DL-31)', () => {
  it('makes an editable copy that keeps every key and drops import details', () => {
    const original = version({ status: 'final', lockedAt: at });
    const copy = duplicateVersion(original, { id: id(9), createdAt: at, updatedAt: at }, 2);
    expect(copy).toMatchObject({
      id: id(9),
      number: 2,
      status: 'draft',
      basedOnVersionId: id(1),
      source: { kind: 'manual' },
    });
    expect(copy.lockedAt).toBeUndefined();
    const keys = (v: PlanVersion) =>
      v.dayTemplates.flatMap((t) =>
        t.meals.flatMap((m) =>
          m.components.flatMap((c) => c.options.map((o) => `${t.key}/${m.key}/${c.key}/${o.key}`)),
        ),
      );
    expect(keys(copy)).toEqual(keys(original));
    expect(finalizeProblems(copy)).toEqual([]);
  });
});

describe('sameMenu (DL-103)', () => {
  it('a copy says the same whatever the order of its fields; another menu, note or target does not', () => {
    const original = version({ status: 'final', lockedAt: at });
    const copy = duplicateVersion(original, { id: id(9), createdAt: at, updatedAt: at }, 2);
    // The same fields in the opposite order, at every level (a draft read back from storage may differ so).
    const reverse = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(reverse)
        : v && typeof v === 'object'
          ? Object.fromEntries(
              Object.entries(v)
                .reverse()
                .map(([k, x]) => [k, reverse(x)]),
            )
          : v;
    expect(sameMenu(copy, original)).toBe(true);
    expect(sameMenu(reverse(copy) as PlanVersion, original)).toBe(true);
    expect(sameMenu({ ...copy, instructions: [...copy.instructions, 'synthetic'] }, original)).toBe(false);
    expect(sameMenu({ ...copy, targets: { energyKcal: { ideal: 1, source: 'manual' } } }, original)).toBe(false);
  });
});

describe('planVersionSchema (T7: plans in a restored backup)', () => {
  it('accepts a valid version as stored, with import details', () => {
    const v = version();
    const t = v.dayTemplates[0]!;
    const withImport = {
      ...v,
      dayTemplates: [
        {
          ...t,
          meals: [
            {
              ...t.meals[0]!,
              components: [
                {
                  ...t.meals[0]!.components[0]!,
                  options: [
                    {
                      ...option('o9', 'x'),
                      importInfo: { sourceLine: 'x', page: 1, confidence: { quantity: 'uncertain' } },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(planVersionSchema.safeParse(withImport).success).toBe(true);
  });

  it.each([
    ['an extra field', (v: Record<string, unknown>) => ({ ...v, script: 'x' })],
    [
      'an unknown quantity kind',
      (v: Record<string, unknown>) => ({
        ...v,
        dayTemplates: [
          {
            ...(v.dayTemplates as DayTemplate[])[0],
            meals: [
              {
                key: 'm',
                name: 'm',
                optional: false,
                allowEatenOut: false,
                components: [
                  {
                    key: 'c',
                    selection: { kind: 'chooseOne' },
                    options: [{ key: 'o', parts: [{ foodText: 'x', quantity: { kind: 'lots' } }], constraints: [] }],
                  },
                ],
              },
            ],
          },
        ],
      }),
    ],
    [
      'a weekday out of range',
      (v: Record<string, unknown>) => ({
        ...v,
        dayTemplates: [{ ...(v.dayTemplates as DayTemplate[])[0], weekdays: [7] }],
      }),
    ],
  ])('refuses %s', (_what, change) => {
    expect(planVersionSchema.safeParse(change(version() as unknown as Record<string, unknown>)).success).toBe(false);
  });
});
