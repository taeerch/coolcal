// Foods from a product label, portions and the plan's per-portion limits (NUT-4, NUT-6, NUT-7, DL-82, DL-83).
// Synthetic products only.
import { describe, expect, it } from 'vitest';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import type { Quantity } from '../units/quantity';
import type { PlanOption } from '../plan/plan';
import type { DiaryDay } from '../shared/diaryDay';
import {
  amountInBasis,
  calorieReference,
  checkConstraint,
  labelInputOf,
  labelProblems,
  nutrientsOf,
  optionNutrients,
  sameCalories,
  sameUnitWord,
  servingFor,
  tokensOf,
  type Food,
  type LabelInput,
  type NutritionProfile,
} from './food';

const at = '2027-01-05T07:00:00.000Z' as Instant;
const meta = (n: number) => ({ id: `id${n}` as Id, userId: 'u' as Id, createdAt: at, updatedAt: at });
const drink: NutritionProfile = {
  ...meta(1),
  foodId: 'f1' as Id,
  version: 1,
  basis: { quantity: 100, unit: 'ml' },
  state: 'asSold',
  ediblePortion: true,
  nutrients: { energyKcal: 56, protein: 10, carbohydrate: 2, fat: null },
  servings: [{ label: 'בקבוק', amount: 250 }],
  capturedAt: at,
};
const powder: NutritionProfile = {
  ...drink,
  ...meta(2),
  foodId: 'f2' as Id,
  basis: { quantity: 100, unit: 'g' },
  nutrients: { energyKcal: 380, protein: 80 },
  servings: [{ label: 'סקופ', amount: 30 }],
};
const amount = (value: number, unit: Extract<Quantity, { kind: 'amount' }>['unit']): Quantity => ({
  kind: 'amount',
  amount: { kind: 'exact', value },
  unit,
});
const piece = (label: string) => ({ kind: 'piece', label }) as const;

describe('label input (NUT-7)', () => {
  const input: LabelInput = {
    name: 'synthetic drink',
    basisUnit: 'ml',
    energyKcal: 56,
    protein: 10,
    carbohydrate: null,
    fat: 0,
    servings: [{ label: 'בקבוק', amount: 250 }],
  };

  it('needs a name, calories and a unit with a size; other values may stay unknown', () => {
    expect(labelProblems(input)).toEqual([]);
    expect(
      labelProblems({
        ...input,
        name: ' ',
        energyKcal: Number.NaN,
        protein: -1,
        carbohydrate: 2000,
        fat: Number.POSITIVE_INFINITY,
        servings: [{ label: 'בקבוק', amount: 0 }],
      }),
    ).toEqual(['name', 'energyKcal', 'protein', 'carbohydrate', 'fat', 'serving']);
    expect(labelProblems({ ...input, servings: [{ label: '', amount: 250 }] })).toEqual(['serving']);
  });

  it('reads back per 100 from a profile kept on another basis', () => {
    const food: Food = {
      ...meta(3),
      names: { en: 'synthetic' },
      kind: 'custom',
      origin: { source: 'label' },
      currentProfileId: drink.id,
      searchTokens: [],
    };
    expect(labelInputOf(food, { ...drink, basis: { quantity: 50, unit: 'ml' } })).toEqual({
      name: 'synthetic',
      basisUnit: 'ml',
      energyKcal: 112,
      protein: 20,
      carbohydrate: 4,
      fat: null,
      servings: drink.servings,
    });
    expect(labelInputOf({ ...food, names: {} }, { ...drink, nutrients: {} }).energyKcal).toBe(0);
  });

  it('search words are lower case and unique', () => {
    expect(tokensOf('Shake 2% shake, ZERO')).toEqual(['shake', '2%', 'zero']);
  });
});

describe('amounts of a product (NUT-4)', () => {
  it('a unit word matches the product unit, singular or plural', () => {
    expect(sameUnitWord('בקבוקים', 'בקבוק')).toBe(true);
    expect(sameUnitWord('כפות', 'כף')).toBe(true);
    expect(sameUnitWord('כף', 'כפות')).toBe(true);
    expect(sameUnitWord('פרוסות', 'פרוסה')).toBe(true);
    expect(sameUnitWord('גביע', 'בקבוק')).toBe(false);
    expect(servingFor(drink, piece('בקבוקים'))?.amount).toBe(250);
    // "1 unit" means the product's one unit; with two units it is not clear which.
    expect(servingFor(drink, piece('יחידה'))?.amount).toBe(250);
    expect(servingFor({ servings: [...drink.servings, { label: 'פחית', amount: 330 }] }, piece('יחידה'))).toBe(
      undefined,
    );
    expect(servingFor(drink, { kind: 'g' })).toBeUndefined();
  });

  it('a unit without a size means the medium size, or the only size (DL-88)', () => {
    const slices = {
      servings: [
        { label: 'פרוסה דקה', amount: 20 },
        { label: 'פרוסה בינונית', amount: 30 },
        { label: 'פרוסה עבה', amount: 45 },
      ],
    };
    expect(servingFor(slices, piece('פרוסות'))?.label).toBe('פרוסה בינונית');
    expect(servingFor({ servings: [{ label: 'פרוסה עבה', amount: 45 }] }, piece('פרוסה'))?.amount).toBe(45);
    expect(
      servingFor(
        {
          servings: [
            { label: 'פרוסה דקה', amount: 20 },
            { label: 'פרוסה עבה', amount: 45 },
          ],
        },
        piece('פרוסה'),
      ),
    ).toBeUndefined();
    // The plain word wins over its sizes; a written size is matched only exactly.
    expect(servingFor({ servings: [...slices.servings, { label: 'פרוסה', amount: 25 }] }, piece('פרוסה'))?.amount).toBe(
      25,
    );
    expect(servingFor(slices, piece('פרוסה גדולה'))).toBeUndefined();
  });

  it('converts to the basis without guessing', () => {
    expect(amountInBasis(drink, 2, piece('בקבוק'))).toEqual({ ok: true, value: 500 });
    expect(amountInBasis(drink, 300, { kind: 'ml' })).toEqual({ ok: true, value: 300 });
    expect(amountInBasis(drink, 300, { kind: 'g' })).toEqual({ ok: false, error: 'needsDensity' });
    expect(amountInBasis(drink, 1, piece('גביע'))).toEqual({ ok: false, error: 'unknownUnit' });
  });

  it('nutrients for an amount; a range counts at its lower number; no amount, no values', () => {
    expect(nutrientsOf(drink, amount(1, piece('בקבוק')))).toEqual({
      ok: true,
      value: { energyKcal: 140, protein: 25, carbohydrate: 5, fat: null },
    });
    const range: Quantity = { kind: 'amount', amount: { kind: 'range', min: 1, max: 2 }, unit: piece('סקופ') };
    expect(nutrientsOf(powder, range)).toEqual({ ok: true, value: { energyKcal: 114, protein: 24 } });
    expect(nutrientsOf(drink, { kind: 'unlimited' })).toEqual({ ok: false, error: 'noAmount' });
    expect(nutrientsOf(drink, amount(1, piece('גביע')))).toEqual({ ok: false, error: 'unknownUnit' });
  });
});

describe('one portion and the plan limits (DL-83)', () => {
  const profiles = new Map([
    [drink.foodId, drink],
    [powder.foodId, powder],
  ]);
  const part = (foodText: string, quantity: Quantity, foodId?: Id) => ({
    foodText,
    quantity,
    ...(foodId ? { foodId } : {}),
  });

  it('sums the parts; a part without values makes it "at least"', () => {
    const shake = [
      part('powder', amount(1, piece('סקופ')), powder.foodId),
      part('drink', amount(100, { kind: 'ml' }), drink.foodId),
    ];
    expect(optionNutrients(shake, profiles)).toEqual({ kcal: 170, protein: 34, complete: true, linked: true });
    expect(optionNutrients([...shake, part('water', amount(150, { kind: 'ml' }))], profiles)).toMatchObject({
      kcal: 170,
      complete: false,
    });
    expect(optionNutrients([part('x', amount(1, piece('בקבוק')), 'gone' as Id)], profiles)).toMatchObject({
      linked: false,
      complete: false,
    });
  });

  it('up to N kcal and at least N g protein: kept, over, under, or not known yet', () => {
    const cap = { kind: 'maxKcalPerItem', kcal: 160 } as const;
    const protein = { kind: 'minProteinPerItem', grams: 20, preferred: true } as const;
    expect(checkConstraint(cap, { kcal: 140, protein: 25, complete: true })).toBe('ok');
    expect(checkConstraint(cap, { kcal: 170, protein: 25, complete: false })).toBe('over');
    expect(checkConstraint(cap, { kcal: 140, protein: 25, complete: false })).toBe('unknown');
    expect(checkConstraint(protein, { kcal: 140, protein: 25, complete: false })).toBe('ok');
    expect(checkConstraint(protein, { kcal: 140, protein: 15, complete: true })).toBe('under');
    expect(checkConstraint(protein, { kcal: 140, protein: 15, complete: false })).toBe('unknown');
    expect(checkConstraint({ kind: 'text', text: 'x' }, { kcal: 0, protein: 0, complete: true })).toBeNull();
  });
});

describe('an alternative of the same calories (owner, DL-91)', () => {
  const profiles = new Map([
    [drink.foodId, drink],
    [powder.foodId, powder],
  ]);
  const option = (key: string, foodId: Id | undefined, quantity: Quantity, cap?: number): PlanOption => ({
    key,
    parts: [{ foodText: key, quantity, ...(foodId ? { foodId } : {}) }],
    constraints: cap ? [{ kind: 'maxKcalPerItem', kcal: cap }] : [],
  });
  const grams = (n: number): Quantity => ({ kind: 'amount', amount: { kind: 'exact', value: n }, unit: { kind: 'g' } });

  it('measures against the first option with known calories, else the item\'s "up to N kcal"', () => {
    const unlinked = option('plain', undefined, grams(100));
    const bottle = option('bottle', drink.foodId, amount(1, piece('בקבוק')));
    expect(calorieReference([unlinked, bottle], profiles)).toEqual({ optionKey: 'bottle', kcal: 140, capped: false });
    const capped = option('capped', undefined, grams(50), 100);
    expect(calorieReference([unlinked, capped], profiles)).toEqual({ optionKey: 'capped', kcal: 100, capped: true });
    expect(calorieReference([unlinked], profiles)).toBeUndefined();
    // The user's own alternatives come after the plan's options, cap included.
    const mine = { ...bottle, key: 'mine', addedOn: '2027-01-05' as DiaryDay };
    expect(calorieReference([capped, mine], profiles)).toMatchObject({ optionKey: 'capped' });
    expect(calorieReference([unlinked, mine], profiles)).toMatchObject({ optionKey: 'mine', kcal: 140 });
  });

  it('gives the amount with those calories, in grams or ml, in steps of 5 (of 1 under 20)', () => {
    expect(sameCalories(powder, 190)).toEqual(grams(50));
    expect(sameCalories(powder, 180)).toEqual(grams(45)); // 47.4 g
    expect(sameCalories(powder, 30)).toEqual(grams(8)); // 7.9 g
    expect(sameCalories(powder, 209, true)).toEqual(grams(55)); // 55.0 g: within "up to 209 kcal"
    expect(sameCalories(powder, 208, true)).toEqual(grams(50)); // 54.7 g rounds down, not up to 55
    expect(sameCalories(powder, 30, true)).toEqual(grams(7));
    expect(sameCalories(drink, 140)).toEqual({
      kind: 'amount',
      amount: { kind: 'exact', value: 250 },
      unit: { kind: 'ml' },
    });
    expect(sameCalories({ ...powder, nutrients: { energyKcal: null } }, 100)).toBeUndefined();
    expect(sameCalories(powder, 0)).toBeUndefined();
  });
});
