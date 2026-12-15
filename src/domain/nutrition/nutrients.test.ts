// Synthetic foods and values only.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  nutrientsForAmount,
  roundNutrient,
  scaleNutrients,
  sumNutrients,
  type NutrientValues,
  type ScalableProfile,
} from './nutrients';

/** A synthetic cooked grain, per 100 g; fibre unknown. */
const grain: ScalableProfile = {
  basis: { quantity: 100, unit: 'g' },
  nutrients: { energyKcal: 130, protein: 2.5, carbohydrate: 28, fat: 0.3, fiber: null },
};
/** A synthetic drink, per 100 ml, with a known density. */
const drink: ScalableProfile = {
  basis: { quantity: 100, unit: 'ml' },
  nutrients: { energyKcal: 50, protein: 3, carbohydrate: 5, fat: 2, fiber: 0 },
  densityGPerMl: 1.03,
};

describe('scaling (NUT-4)', () => {
  it('value_per_basis × amount / basis_quantity', () => {
    expect(scaleNutrients(grain.nutrients, 100, 180)).toEqual({
      energyKcal: 234,
      protein: 4.5,
      carbohydrate: 50.4,
      fat: 0.54,
      fiber: null,
    });
  });

  it('unknown stays unknown, never 0 (NUT-6)', () => {
    expect(scaleNutrients({ fiber: null }, 100, 50).fiber).toBeNull();
  });

  it('keeps nutrients beyond the core five (NUT-2)', () => {
    expect(scaleNutrients({ sodium: 400 }, 100, 50)).toEqual({ sodium: 200 });
  });

  it('rejects a zero basis and a negative amount', () => {
    expect(() => scaleNutrients(grain.nutrients, 0, 10)).toThrow(RangeError);
    expect(() => scaleNutrients(grain.nutrients, 100, -1)).toThrow(RangeError);
  });

  it('property: scaling is linear', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1000, noNaN: true }),
        fc.double({ min: 0, max: 1000, noNaN: true }),
        (a, b) => {
          const sum = scaleNutrients({ x: 37 }, 100, a + b).x ?? 0;
          const parts = (scaleNutrients({ x: 37 }, 100, a).x ?? 0) + (scaleNutrients({ x: 37 }, 100, b).x ?? 0);
          expect(sum).toBeCloseTo(parts, 6);
        },
      ),
    );
  });
});

describe('nutrients for an amount in any unit (US-6)', () => {
  it('grams against a per-100 g profile', () => {
    const r = nutrientsForAmount(grain, 180, { kind: 'g' });
    expect(r.ok && r.value.energyKcal).toBe(234);
  });

  it('household unit with explicit grams', () => {
    const r = nutrientsForAmount(grain, 2, { kind: 'household', id: 'tbsp', label: 'tbsp', grams: 15 });
    expect(r.ok && r.value.energyKcal).toBeCloseTo(39, 10);
  });

  it('grams against a per-100 ml profile uses the density', () => {
    const r = nutrientsForAmount(drink, 206, { kind: 'g' });
    expect(r.ok && r.value.energyKcal).toBeCloseTo(100, 10);
  });

  it('US-6: ml against a gram profile with no density is blocked with an explanation', () => {
    expect(nutrientsForAmount(grain, 200, { kind: 'ml' })).toEqual({
      ok: false,
      error: { kind: 'needsDensity', from: 'ml', to: 'g' },
    });
  });

  it('a corrupt profile basis is reported, not thrown', () => {
    const broken: ScalableProfile = { ...grain, basis: { quantity: 0, unit: 'g' } };
    expect(nutrientsForAmount(broken, 10, { kind: 'g' })).toEqual({ ok: false, error: { kind: 'invalidValue' } });
  });
});

describe('totals (NUT-6: "≥ X (incomplete)")', () => {
  const a: NutrientValues = { energyKcal: 234, protein: 4.5, carbohydrate: 50.4, fat: 0.54, fiber: null };
  const b: NutrientValues = { energyKcal: 100, protein: 6, carbohydrate: 10, fat: 4, fiber: 0 };

  it('US-6: an unknown fibre value makes the fibre total incomplete, others stay complete', () => {
    const t = sumNutrients([a, b]);
    expect(t.fiber).toEqual({ value: 0, incomplete: true });
    expect(t.energyKcal).toEqual({ value: 334, incomplete: false });
  });

  it('a nutrient missing from one entry counts as unknown there', () => {
    const t = sumNutrients([{ ...b, sodium: 100 }, b]);
    expect(t.sodium).toEqual({ value: 100, incomplete: true });
  });

  it('nothing logged = zero and complete for the core five (whether the day counts is decided elsewhere, CHK-7)', () => {
    const t = sumNutrients([]);
    expect(Object.keys(t).sort()).toEqual(['carbohydrate', 'energyKcal', 'fat', 'fiber', 'protein']);
    expect(t.protein).toEqual({ value: 0, incomplete: false });
  });

  it('property: the order of entries does not change the totals', () => {
    const entry = fc.record({ energyKcal: fc.option(fc.integer({ min: 0, max: 2000 }), { nil: null }) });
    fc.assert(
      fc.property(fc.array(entry, { maxLength: 30 }), (entries) => {
        expect(sumNutrients([...entries].reverse())).toEqual(sumNutrients(entries));
      }),
    );
  });
});

describe('display rounding (NUT-11)', () => {
  it('kcal to whole numbers, macros to 0.1 g', () => {
    expect(roundNutrient('energyKcal', 233.6)).toBe(234);
    expect(roundNutrient('protein', 4.549)).toBe(4.5);
    expect(roundNutrient('fat', 0.55)).toBe(0.6);
  });
});
