// Synthetic quantities only.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { amountBounds, amountProblems, quantityProblems, unitProblems, type Unit } from './quantity';
import { convertToBasis, knownGrams } from './convert';
import { displayUnitSymbol, fromDisplayUnit, toDisplayUnit } from './display';

const g: Unit = { kind: 'g' };
const ml: Unit = { kind: 'ml' };
const slice = (gramsPerPiece?: number): Unit =>
  gramsPerPiece === undefined ? { kind: 'piece', label: 'slice' } : { kind: 'piece', label: 'slice', gramsPerPiece };
const tbsp = (grams?: number): Unit =>
  grams === undefined
    ? { kind: 'household', id: 'tbsp', label: 'tbsp' }
    : { kind: 'household', id: 'tbsp', label: 'tbsp', grams };

describe('quantities as written (PLN-12)', () => {
  it('keeps the kind of amount: exact, range, at least, up to', () => {
    expect(amountBounds({ kind: 'exact', value: 180 })).toEqual({ min: 180, max: 180 });
    expect(amountBounds({ kind: 'range', min: 3, max: 4 })).toEqual({ min: 3, max: 4 });
    expect(amountBounds({ kind: 'atLeast', min: 2 })).toEqual({ min: 2, max: null });
    expect(amountBounds({ kind: 'upTo', max: 2 })).toEqual({ min: 0, max: 2 });
  });

  it('flags invalid amounts (finalising a draft)', () => {
    expect(amountProblems({ kind: 'exact', value: 0 })).toEqual(['notPositive']);
    expect(amountProblems({ kind: 'exact', value: Number.NaN })).toEqual(['notFinite']);
    expect(amountProblems({ kind: 'range', min: 4, max: 3 })).toEqual(['minAboveMax']);
    expect(amountProblems({ kind: 'range', min: -1, max: -2 })).toEqual(['notPositive']);
    expect(amountProblems({ kind: 'atLeast', min: 2 })).toEqual([]);
    expect(amountProblems({ kind: 'upTo', max: 0 })).toEqual(['notPositive']);
  });

  it('flags units without a label or with a bad weight', () => {
    expect(unitProblems({ kind: 'piece', label: ' ' })).toEqual(['emptyLabel']);
    expect(unitProblems(tbsp(0))).toEqual(['badConversionWeight']);
    expect(unitProblems(slice(30))).toEqual([]);
    expect(unitProblems(g)).toEqual([]);
  });

  it('"unlimited" and "a portion" are valid without numbers', () => {
    expect(quantityProblems({ kind: 'unlimited' })).toEqual([]);
    expect(quantityProblems({ kind: 'unquantified', text: 'a portion' })).toEqual([]);
    expect(quantityProblems({ kind: 'amount', amount: { kind: 'exact', value: -1 }, unit: tbsp(-5) })).toEqual([
      'notPositive',
      'badConversionWeight',
    ]);
  });
});

describe('conversion to a profile basis (NUT-4: no silent conversion)', () => {
  it('same unit passes through', () => {
    expect(convertToBasis(180, g, 'g')).toEqual({ ok: true, value: 180 });
    expect(convertToBasis(200, ml, 'ml')).toEqual({ ok: true, value: 200 });
  });

  it('US-6: ml against a gram profile without density is blocked with a reason', () => {
    expect(convertToBasis(200, ml, 'g')).toEqual({ ok: false, error: { kind: 'needsDensity', from: 'ml', to: 'g' } });
    expect(convertToBasis(100, g, 'ml')).toEqual({ ok: false, error: { kind: 'needsDensity', from: 'g', to: 'ml' } });
  });

  it('uses an explicit density in both directions', () => {
    expect(convertToBasis(200, ml, 'g', 1.03)).toEqual({ ok: true, value: 206 });
    expect(convertToBasis(103, g, 'ml', 1.03)).toEqual({ ok: true, value: 100 });
  });

  it('pieces and household units need explicit grams', () => {
    expect(convertToBasis(2, slice(), 'g')).toEqual({
      ok: false,
      error: { kind: 'needsGramWeight', unitLabel: 'slice' },
    });
    expect(convertToBasis(2, slice(30), 'g')).toEqual({ ok: true, value: 60 });
    expect(convertToBasis(3, tbsp(), 'g')).toEqual({
      ok: false,
      error: { kind: 'needsGramWeight', unitLabel: 'tbsp' },
    });
    expect(convertToBasis(3, tbsp(15), 'g')).toEqual({ ok: true, value: 45 });
  });

  it('a piece against a millilitre profile needs both grams and density', () => {
    expect(convertToBasis(2, slice(30), 'ml')).toEqual({
      ok: false,
      error: { kind: 'needsDensity', from: 'g', to: 'ml' },
    });
    expect(convertToBasis(2, slice(30), 'ml', 0.5)).toEqual({ ok: true, value: 120 });
  });

  it('rejects negative or non-finite values and ignores a zero density', () => {
    expect(convertToBasis(-1, g, 'g')).toEqual({ ok: false, error: { kind: 'invalidValue' } });
    expect(convertToBasis(Number.POSITIVE_INFINITY, g, 'g')).toEqual({ ok: false, error: { kind: 'invalidValue' } });
    expect(convertToBasis(10, ml, 'g', 0).ok).toBe(false);
  });

  it('property: g → ml → g with the same density returns the original amount', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 10_000, noNaN: true }),
        fc.double({ min: 0.1, max: 3, noNaN: true }),
        (grams, density) => {
          const asMl = convertToBasis(grams, g, 'ml', density);
          if (!asMl.ok) throw new Error('expected ok');
          const back = convertToBasis(asMl.value, ml, 'g', density);
          if (!back.ok) throw new Error('expected ok');
          expect(back.value).toBeCloseTo(grams, 6);
        },
      ),
    );
  });
});

describe('grams in parentheses (CHK-8, DL-51)', () => {
  it('"2 slices" shows grams only when the slice weight is known', () => {
    expect(knownGrams(2, slice(30))).toBe(60);
    expect(knownGrams(2, slice())).toBeNull();
    expect(knownGrams(3, tbsp(15))).toBe(45);
    expect(knownGrams(3, tbsp())).toBeNull();
  });

  it('grams are grams; millilitres and bad values get no parentheses', () => {
    expect(knownGrams(180, g)).toBe(180);
    expect(knownGrams(200, ml)).toBeNull();
    expect(knownGrams(-1, slice(30))).toBeNull();
  });
});

describe('display units (PRO-4: stored metric, shown as preferred)', () => {
  it('metric is unchanged', () => {
    expect(toDisplayUnit(70, 'bodyMass', 'metric')).toBe(70);
    expect(fromDisplayUnit(80, 'length', 'metric')).toBe(80);
  });

  it('imperial uses exact definitions', () => {
    expect(toDisplayUnit(0.45359237, 'bodyMass', 'imperial')).toBeCloseTo(1, 12);
    expect(toDisplayUnit(2.54, 'length', 'imperial')).toBeCloseTo(1, 12);
    expect(fromDisplayUnit(1, 'bodyMass', 'imperial')).toBeCloseTo(0.45359237, 12);
    expect(fromDisplayUnit(1, 'length', 'imperial')).toBeCloseTo(2.54, 12);
  });

  it('property: display then input returns the stored value', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 500, noNaN: true }),
        fc.constantFrom('bodyMass' as const, 'length' as const),
        fc.constantFrom('metric' as const, 'imperial' as const),
        (v, q, s) => {
          expect(fromDisplayUnit(toDisplayUnit(v, q, s), q, s)).toBeCloseTo(v, 9);
        },
      ),
    );
  });

  it('symbols', () => {
    expect(displayUnitSymbol('bodyMass', 'metric')).toBe('kg');
    expect(displayUnitSymbol('bodyMass', 'imperial')).toBe('lb');
    expect(displayUnitSymbol('length', 'metric')).toBe('cm');
    expect(displayUnitSymbol('length', 'imperial')).toBe('in');
  });
});
