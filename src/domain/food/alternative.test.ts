// Alternatives of a plan item matched by the kind of part it is (owner, DL-91, DL-92). Synthetic foods only.
import { describe, expect, it } from 'vitest';
import type { PlanOption } from '../plan/plan';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import type { Quantity } from '../units/quantity';
import {
  foodKind,
  itemKind,
  itemReference,
  kindOfText,
  measureFor,
  measureOf,
  menuName,
  sameAmount,
} from './alternative';
import type { NutritionProfile } from './food';

const at = '2027-01-05T07:00:00.000Z' as Instant;
const profile = (id: string, nutrients: NutritionProfile['nutrients'], unit: 'g' | 'ml' = 'g'): NutritionProfile => ({
  id: `p-${id}` as Id,
  userId: 'u' as Id,
  createdAt: at,
  updatedAt: at,
  foodId: id as Id,
  version: 1,
  basis: { quantity: 100, unit },
  state: 'cooked',
  ediblePortion: true,
  nutrients,
  servings: [],
  capturedAt: at,
});
// Per 100 g: a grain (mostly carbohydrate), a lean meat, a seed paste, a leaf, a drink of mixed values.
const grain = profile('grain', { energyKcal: 130, carbohydrate: 28, protein: 2.7, fat: 0.3 });
const meat = profile('meat', { energyKcal: 160, carbohydrate: 0, protein: 30, fat: 4 });
const paste = profile('paste', { energyKcal: 600, carbohydrate: 21, protein: 17, fat: 54 });
const leaf = profile('leaf', { energyKcal: 20, carbohydrate: 3, protein: 2, fat: 0.2 });
const drink = profile('drink', { energyKcal: 60, carbohydrate: 5, protein: 3.3, fat: 3 }, 'ml');
const profiles = new Map([grain, meat, paste, leaf, drink].map((p) => [p.foodId, p]));
const grams = (value: number): Quantity => ({ kind: 'amount', amount: { kind: 'exact', value }, unit: { kind: 'g' } });
const option = (key: string, foodText: string, foodId?: string, quantity: Quantity = grams(100)): PlanOption => ({
  key,
  parts: [{ foodText, quantity, ...(foodId ? { foodId: foodId as Id } : {}) }],
  constraints: [],
});

describe('the kind of a food and of an item', () => {
  it('a food is mainly a carb, a protein, a fat or a vegetable, by its values; or not clearly any', () => {
    expect([grain, meat, paste, leaf].map(foodKind)).toEqual(['carb', 'protein', 'fat', 'vegetable']);
    expect(foodKind(drink)).toBeUndefined();
    expect(foodKind(profile('x', { energyKcal: null }))).toBeUndefined();
  });

  it('a plan line names its kind by common words, with Hebrew prefixes and final letters', () => {
    expect(kindOfText('2 פרוסות לחם מלא')).toBe('carb');
    expect(kindOfText('150 גרם חזה עוף')).toBe('protein');
    expect(kindOfText('כף טחינה')).toBe('fat');
    expect(kindOfText('והירקות')).toBe('vegetable');
    expect(kindOfText('משהו אחר')).toBeUndefined();
  });

  it('an item is the kind set on it, else what most of its options are; a tie tells nothing', () => {
    const carbs = { options: [option('a', 'אורז'), option('b', 'פסטה'), option('c', 'x', 'meat')] };
    expect(itemKind(carbs, profiles)).toBe('carb');
    expect(itemKind({ ...carbs, category: 'protein' }, profiles)).toBe('protein');
    expect(itemKind({ options: [option('a', 'אורז'), option('b', 'x', 'meat')] }, profiles)).toBeUndefined();
    expect(itemKind({ options: [option('a', 'משהו')] }, profiles)).toBeUndefined();
  });
});

describe('what an alternative is compared with, and its amount', () => {
  it('the first plan option with known values; else its "up to N kcal"; the user\'s own come last', () => {
    const unlinked = option('plain', 'אורז');
    const linked = option('grain', 'אורז', 'grain', grams(150));
    expect(itemReference([unlinked, linked], profiles)).toEqual({
      optionKey: 'grain',
      values: { energyKcal: 195, carbohydrate: 42, protein: 4.050000000000001, fat: 0.44999999999999996 },
      capped: false,
    });
    const capped: PlanOption = { ...unlinked, key: 'capped', constraints: [{ kind: 'maxKcalPerItem', kcal: 120 }] };
    expect(itemReference([unlinked, capped], profiles)).toEqual({
      optionKey: 'capped',
      values: { energyKcal: 120 },
      capped: true,
    });
    const mine = { ...linked, key: 'mine', addedOn: '2027-01-05' as DiaryDay };
    expect(itemReference([capped, mine], profiles)?.optionKey).toBe('capped');
    expect(itemReference([unlinked, mine], profiles)?.optionKey).toBe('mine');
    expect(itemReference([unlinked], profiles)).toBeUndefined();
    // A nutrient one part does not know is left out; calories unknown means no reference.
    const halfKnown = profile('half', { energyKcal: 100, carbohydrate: null, protein: 5 });
    const withHalf = new Map([...profiles, [halfKnown.foodId, halfKnown]]);
    expect(itemReference([option('h', 'x', 'half')], withHalf)?.values).toEqual({ energyKcal: 100, protein: 5 });
    expect(itemReference([option('n', 'x', 'none')], profiles)).toBeUndefined();
  });

  it('a carb is matched by carbohydrate, a protein by protein, a fat by fat, others by calories', () => {
    expect(measureOf('carb')).toBe('carbohydrate');
    expect(measureOf('protein')).toBe('protein');
    expect(measureOf('fat')).toBe('fat');
    expect(measureOf('vegetable')).toBe('energyKcal');
    expect(measureOf(undefined)).toBe('energyKcal');
    const ref = { optionKey: 'o', values: { energyKcal: 200, carbohydrate: 40, protein: 0 }, capped: false };
    expect(measureFor('carb', ref)).toBe('carbohydrate');
    expect(measureFor('protein', ref)).toBe('energyKcal'); // the reference has no protein to match
    expect(measureFor('fat', ref)).toBe('energyKcal'); // not known
    expect(measureFor('carb', undefined)).toBe('energyKcal');
  });

  it('gives the amount with the same value, in steps of 5 (of 1 under 20); under a cap, rounded down', () => {
    expect(sameAmount(grain, 'carbohydrate', 42)).toEqual(grams(150));
    expect(sameAmount(meat, 'protein', 30)).toEqual(grams(100));
    expect(sameAmount(paste, 'energyKcal', 30)).toEqual(grams(5));
    expect(sameAmount(paste, 'fat', 5)).toEqual(grams(9));
    expect(sameAmount(grain, 'energyKcal', 120, true)).toEqual(grams(90)); // 92.3 g → 90, not 95
    expect(sameAmount(drink, 'energyKcal', 150)).toEqual({
      kind: 'amount',
      amount: { kind: 'exact', value: 250 },
      unit: { kind: 'ml' },
    });
    expect(sameAmount(meat, 'carbohydrate', 30)).toBeUndefined(); // it has none
    expect(sameAmount(grain, 'energyKcal', 0)).toBeUndefined();
  });

  it('names it in the menu as the plan would: a database name up to its first comma', () => {
    expect(menuName('אורז לבן, מבושל, ללא תוספת שומן')).toBe('אורז לבן');
    expect(menuName(' טחינה ')).toBe('טחינה');
    expect(menuName(', x')).toBe(', x');
  });
});
