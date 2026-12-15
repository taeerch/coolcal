// List footnotes (owner, DL-77). Synthetic content only.
/* eslint-disable @typescript-eslint/no-non-null-assertion -- fixtures are defined in this file */
import { describe, expect, it } from 'vitest';
import { expandOption, notesFor, parseListNote, sharedWords } from './footnote';
import type { PlanOption } from './plan';

const grams = (value: number) => ({ kind: 'amount', amount: { kind: 'exact', value }, unit: { kind: 'g' } }) as const;

describe('list footnotes (DL-77)', () => {
  it('reads "term = a, b, c" and "term: a, b"; drops bare numbers in brackets and balances brackets (DL-84)', () => {
    expect(
      parseListNote('** synthetic beans = red beans (4), peas )3(, lentils (2., broad beans (no skin, soy beans) x'),
    ).toEqual({
      term: 'synthetic beans',
      items: [
        { text: 'red beans', sure: true },
        { text: 'peas', sure: true },
        { text: 'lentils', sure: true },
        { text: 'broad beans (no skin)', sure: true },
        { text: 'soy beans x', sure: true },
      ],
    });
    expect(parseListNote('beans = (12%) peas, mung (dried')?.items.map((i) => i.text)).toEqual([
      'peas',
      'mung (dried)',
    ]);
    expect(parseListNote('קטניות: עדשים, חומוס')?.items.map((i) => i.text)).toEqual(['עדשים', 'חומוס']);
  });

  it('is not a list without "=" or ":", or with fewer than two items', () => {
    expect(parseListNote('** lean cuts only')).toBeNull();
    expect(parseListNote('beans = peas')).toBeNull();
    expect(parseListNote('beans = 3, peas')?.items).toEqual([
      { text: '3', sure: false },
      { text: 'peas', sure: true },
    ]);
  });

  it('matches words, ignoring short words and Hebrew prefixes', () => {
    expect(sharedWords('100 גרם קטניות', 'הקטניות לבחירה')).toBe(1);
    expect(sharedWords('cooked beans', 'beans or peas')).toBe(1);
    expect(sharedWords('an egg', 'an oat')).toBe(0);
  });

  it('finds the instructions that may explain a food, best first', () => {
    const notes = notesFor('cooked red beans', [
      'beans = a, b',
      'red beans cooked = c, d',
      'drink water',
      'eggs = e, f',
    ]);
    expect(notes.map((n) => n.text)).toEqual(['red beans cooked = c, d', 'beans = a, b']);
  });

  it('one option per item, with the amount and limits; the first keeps the key; composites stay as they are', () => {
    const option: PlanOption = {
      key: 'o',
      parts: [{ foodText: 'beans', quantity: grams(100) }],
      constraints: [{ kind: 'maxKcalPerItem', kcal: 150 }],
      footnote: 'beans = peas, lentils',
    };
    let n = 0;
    const note = parseListNote('beans = peas, x')!;
    const split = expandOption(option, note, () => `new${n++}`, true);
    expect(split.map((o) => [o.key, o.parts[0]!.foodText, o.importInfo?.confidence.foodText])).toEqual([
      ['o', 'peas', 'parsed'],
      ['new0', 'x', 'uncertain'],
    ]);
    expect(split[1]!.constraints).toEqual(option.constraints);
    expect(split[1]!.parts[0]!.quantity).toEqual(grams(100));
    expect(split[0]!.footnote).toBeUndefined();
    expect(split[0]!.importInfo?.sourceLine).toBe('beans');

    const composite = { ...option, parts: [...option.parts, { foodText: 'x', quantity: grams(1) }] };
    expect(expandOption(composite, note, () => 'k', true)).toEqual([composite]);
    expect(expandOption({ ...option, parts: [] }, note, () => 'k', true)).toEqual([{ ...option, parts: [] }]);
  });
});
