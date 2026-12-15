// Synthetic quantities only.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Quantity } from './quantity';
import { compareWithPlan, defaultLoggedValue, hasStepper, replacesCheckbox, step, stepSize } from './stepper';

type AmountQuantity = Quantity & { kind: 'amount' };
const chicken: AmountQuantity = { kind: 'amount', amount: { kind: 'exact', value: 180 }, unit: { kind: 'g' } };
const slices: AmountQuantity = {
  kind: 'amount',
  amount: { kind: 'range', min: 3, max: 4 },
  unit: { kind: 'piece', label: 'slice' },
};
const atLeastTwo: AmountQuantity = {
  kind: 'amount',
  amount: { kind: 'atLeast', min: 2 },
  unit: { kind: 'household', id: 'tbsp', label: 'tbsp' },
};
const upToTwo: AmountQuantity = {
  kind: 'amount',
  amount: { kind: 'upTo', max: 2 },
  unit: { kind: 'piece', label: 'egg' },
};

describe('default number for one tap (DL-52, Q-26)', () => {
  it('exact → the number; range and "at least" → the lower; "up to" → the upper', () => {
    expect(defaultLoggedValue(chicken.amount)).toBe(180);
    expect(defaultLoggedValue(slices.amount)).toBe(3);
    expect(defaultLoggedValue(atLeastTwo.amount)).toBe(2);
    expect(defaultLoggedValue(upToTwo.amount)).toBe(2);
  });
});

describe('which rows get − / + (CHK-2, CHK-15)', () => {
  it('ranges and bounds replace the checkbox; exact amounts keep it', () => {
    expect(replacesCheckbox(slices)).toBe(true);
    expect(replacesCheckbox(atLeastTwo)).toBe(true);
    expect(replacesCheckbox(upToTwo)).toBe(true);
    expect(replacesCheckbox(chicken)).toBe(false);
  });

  it('"as much as you like" and "a portion" have no number, so no − / +', () => {
    expect(hasStepper({ kind: 'unlimited' })).toBe(false);
    expect(hasStepper({ kind: 'unquantified', text: 'a portion' })).toBe(false);
    expect(replacesCheckbox({ kind: 'unlimited' })).toBe(false);
    expect(hasStepper(chicken)).toBe(true);
  });

  it('step: 10 g / 10 ml, 1 piece or household unit', () => {
    expect(stepSize({ kind: 'g' })).toBe(10);
    expect(stepSize({ kind: 'ml' })).toBe(10);
    expect(stepSize({ kind: 'piece', label: 'slice' })).toBe(1);
    expect(stepSize({ kind: 'household', id: 'tbsp', label: 'tbsp' })).toBe(1);
  });
});

describe('pressing − / +', () => {
  it('US-4: "180 g chicken" checked, + → 190 g, 10 g above the plan', () => {
    const next = step(180, 1, chicken);
    expect(next).toBe(190);
    expect(compareWithPlan(190, chicken.amount)).toEqual({ status: 'above', by: 10 });
  });

  it('US-4: "3–4 slices": + logs 3, then 4, then 5 (above the plan); − back to 0 removes it', () => {
    let v = step(null, 1, slices);
    expect(v).toBe(3);
    expect(compareWithPlan(3, slices.amount)).toEqual({ status: 'asPlanned' });
    v = step(v, 1, slices);
    expect(v).toBe(4);
    v = step(v, 1, slices);
    expect(v).toBe(5);
    expect(compareWithPlan(5, slices.amount)).toEqual({ status: 'above', by: 1 });
    v = step(v, -1, slices); // 4
    v = step(v, -1, slices); // 3
    v = step(v, -1, slices); // 2, below the plan
    expect(v).toBe(2);
    expect(compareWithPlan(2, slices.amount)).toEqual({ status: 'below', by: 1 });
    v = step(v, -1, slices); // 1
    expect(step(v, -1, slices)).toBeNull(); // 0 → removed
  });

  it('− on an unlogged range row does nothing', () => {
    expect(step(null, -1, slices)).toBeNull();
  });

  it('− / + on an unlogged exact row logs the plan amount ± one step', () => {
    expect(step(null, 1, chicken)).toBe(190);
    expect(step(null, -1, chicken)).toBe(170);
    const oneSlice: AmountQuantity = {
      kind: 'amount',
      amount: { kind: 'exact', value: 1 },
      unit: { kind: 'piece', label: 'slice' },
    };
    expect(step(null, -1, oneSlice)).toBeNull();
  });

  it('keeps an odd amount odd: 175 g + 10 → 185 g, no float noise', () => {
    expect(step(175, 1, chicken)).toBe(185);
    const halfCup: AmountQuantity = {
      kind: 'amount',
      amount: { kind: 'exact', value: 1.1 },
      unit: { kind: 'household', id: 'cup', label: 'cup' },
    };
    expect(step(1.1, 1, halfCup)).toBe(2.1);
  });

  it('"up to 2" allows 0–2; "at least 2" has no upper limit', () => {
    expect(compareWithPlan(1, upToTwo.amount)).toEqual({ status: 'asPlanned' });
    expect(compareWithPlan(3, upToTwo.amount)).toEqual({ status: 'above', by: 1 });
    expect(compareWithPlan(9, atLeastTwo.amount)).toEqual({ status: 'asPlanned' });
  });

  it('property: + then − returns to the same amount, and amounts never go negative', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 2000 }), (grams) => {
        const up = step(grams, 1, chicken);
        expect(up).not.toBeNull();
        expect(step(up, -1, chicken)).toBe(grams);
        const down = step(grams, -1, chicken);
        expect(down === null || down > 0).toBe(true);
      }),
    );
  });
});
