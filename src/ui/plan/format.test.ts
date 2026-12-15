// Plan lines read as written (PLN-12). Synthetic foods only.
import { describe, expect, it } from 'vitest';
import { catalogues, format, type MessageKey } from '../i18n/messages';
import { formatConstraint, formatOption, formatPart, formatQuantity, unitLabel } from './format';

const t = (key: MessageKey, vars?: Readonly<Record<string, string | number>>) => format(catalogues.en[key], vars);
const num = (n: number) => String(Math.round(n * 100) / 100);
const piece = (label: string, value: number) =>
  ({ kind: 'amount', amount: { kind: 'exact', value }, unit: { kind: 'piece', label } }) as const;

describe('plan lines (PLN-12)', () => {
  it('says a counted word once, and keeps a different unit', () => {
    expect(formatPart({ foodText: 'eggs', quantity: piece('eggs', 3) }, t, num)).toBe('3 eggs');
    expect(formatPart({ foodText: 'bread', quantity: piece('slices', 2) }, t, num)).toBe('2 slices bread');
  });

  it('amounts as written: range, at least, free, no amount', () => {
    const g = { kind: 'g' } as const;
    expect(
      formatPart(
        { foodText: 'rice', quantity: { kind: 'amount', amount: { kind: 'range', min: 3, max: 4 }, unit: g } },
        t,
        num,
      ),
    ).toBe('3–4 g rice');
    expect(
      formatPart(
        { foodText: 'veg', quantity: { kind: 'amount', amount: { kind: 'atLeast', min: 3 }, unit: g } },
        t,
        num,
      ),
    ).toBe('at least ⁨3⁩ g veg');
    expect(formatPart({ foodText: 'salad', quantity: { kind: 'unlimited' } }, t, num)).toBe('salad (free)');
    expect(formatPart({ foodText: 'fish', quantity: { kind: 'unquantified', text: 'portion' } }, t, num)).toBe(
      'portion fish',
    );
    expect(formatPart({ foodText: 'fish', quantity: { kind: 'unquantified' } }, t, num)).toBe('fish');
  });

  it('constraints', () => {
    expect(formatConstraint({ kind: 'maxKcalPerItem', kcal: 120 }, t)).toBe('up to ⁨120⁩ kcal');
    expect(formatConstraint({ kind: 'frequency', times: 2, per: 'week' }, t)).toBe('⁨2⁩ times a week');
    expect(formatConstraint({ kind: 'text', text: 'synthetic' }, t)).toBe('synthetic');
  });

  it('an option: parts with "+", then limits; a new empty one says so', () => {
    const g = { kind: 'amount', amount: { kind: 'exact', value: 30 }, unit: { kind: 'g' } } as const;
    expect(
      formatOption(
        {
          key: 'o',
          parts: [
            { foodText: 'bread', quantity: piece('slices', 2) },
            { foodText: 'cheese', quantity: g },
          ],
          constraints: [{ kind: 'frequency', times: 2, per: 'week' }],
        },
        t,
        num,
      ),
    ).toBe('2 slices bread + 30 g cheese (⁨2⁩ times a week)');
    expect(
      formatOption(
        { key: 'o', parts: [{ foodText: '', quantity: { kind: 'unquantified' } }], constraints: [] },
        t,
        num,
      ),
    ).toBe('(empty)');
  });

  it('CHK-15: a Hebrew unit word agrees with the number after − / +; other words stay as written', () => {
    const exact = (value: number) => ({ kind: 'exact', value }) as const;
    expect(formatQuantity({ kind: 'amount', amount: exact(3), unit: { kind: 'piece', label: 'פרוסה' } }, t, num)).toBe(
      '3 פרוסות',
    );
    expect(unitLabel('כפות', exact(1))).toBe('כף');
    expect(unitLabel('כף', { kind: 'range', min: 1, max: 2 })).toBe('כפות');
    expect(unitLabel('slices', exact(1))).toBe('slices');
  });
});
