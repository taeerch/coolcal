// The bundled reference foods: reading the file and searching it (NUT-8, DL-86, DL-87). Synthetic foods only.
import { describe, expect, it } from 'vitest';
import {
  buildIndex,
  parseReferenceFile,
  referencePenalty,
  search,
  searchMore,
  searchWords,
  type ReferenceFood,
} from './reference';

const header = {
  format: 1,
  source: 'tzameret',
  datasetVersion: '2020-01-01',
  attribution: { he: 'מקור לדוגמה', en: 'Sample source' },
  states: ['asSold', 'raw', 'dry', 'cooked'],
  units: ['כף', 'כוס'],
};
const row = (overrides: Partial<Record<number, unknown>> = {}) => {
  const r: unknown[] = ['7', 'אורז, מבושל', 'Rice, cooked', 130, 2.7, 28, 0.3, null, 3, [1, 160]];
  for (const [i, v] of Object.entries(overrides)) r[Number(i)] = v;
  return r;
};

describe('parseReferenceFile (ADR 0005)', () => {
  it('reads foods, nutrients per 100 g, the state and household units in grams', () => {
    const parsed = parseReferenceFile({ header, foods: [row()] });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.datasetVersion).toBe('2020-01-01');
    expect(parsed.value.foods[0]).toEqual({
      code: '7',
      he: 'אורז, מבושל',
      en: 'Rice, cooked',
      nutrients: { energyKcal: 130, protein: 2.7, carbohydrate: 28, fat: 0.3, fiber: null },
      state: 'cooked',
      servings: [{ label: 'כוס', amount: 160 }],
    });
  });

  it.each([
    ['an unknown state', row({ 8: 9 })],
    ['an unknown unit', row({ 9: [5, 10] })],
    ['a unit without its grams', row({ 9: [0] })],
    ['a zero-gram unit', row({ 9: [0, 0] })],
    ['negative calories', row({ 3: -1 })],
    ['a missing name', row({ 1: '' })],
  ])('refuses the whole file for %s, rather than show wrong values', (_name, bad) => {
    expect(parseReferenceFile({ header, foods: [row(), bad] }).ok).toBe(false);
  });

  it('refuses another format or source', () => {
    expect(parseReferenceFile({ header: { ...header, format: 2 }, foods: [] }).ok).toBe(false);
    expect(parseReferenceFile(null).ok).toBe(false);
  });
});

describe('searchWords', () => {
  it('ignores niqqud, geresh and final letters, and splits on punctuation', () => {
    expect(searchWords('עוֹף, צ׳יפס "גדול"')).toEqual(['עופ', 'ציפס', 'גדול']);
    expect(searchWords('Rice (WHITE)')).toEqual(['rice', 'white']);
  });
});

describe('search (NUT-8)', () => {
  const food = (code: string, he: string, state: ReferenceFood['state'] = 'asSold'): ReferenceFood => ({
    code,
    he,
    en: '',
    nutrients: { energyKcal: 100 },
    state,
    servings: [],
  });
  const foods = [
    food('1', 'אורז לבן, לא מבושל', 'raw'),
    food('2', 'אורז לבן, מבושל', 'cooked'),
    food('3', 'פודינג אורז, מתוק, עם חלב וקינמון'),
    food('4', 'חלב, 3% שומן'),
    food('5', 'עוף, חזה, צלוי', 'cooked'),
  ];
  const index = buildIndex(foods, (f) => ({ name: f.he, penalty: referencePenalty(f) }));
  const codes = (q: string) => search(index, q).map((f) => f.code);

  it('finds foods whose words start with every word typed, in alphabetical order (owner, DL-100)', () => {
    expect(codes('אורז')).toEqual(['2', '3', '1']); // the weight before cooking last (DL-87)
    expect(codes('אורז מבו')).toEqual(['2', '1']);
    expect(codes('חלב')).toEqual(['4', '3']); // "חלב, 3%" before "פודינג … עם חלב"
  });

  it('ranks weights before cooking after foods as eaten (NUT-5, DL-87)', () => {
    expect(codes('אורז לבן')).toEqual(['2', '1']);
  });

  it('matches a word after a one-letter prefix ("וקינמון")', () => {
    expect(codes('קינמון')).toEqual(['3']);
  });

  it('matches final letters typed either way', () => {
    expect(codes('עופ')).toEqual(['5']);
    expect(codes('עוף חזה')).toEqual(['5']);
  });

  it('returns nothing for an empty query or a word no food has', () => {
    expect(codes('  ')).toEqual([]);
    expect(codes('אורז בשר')).toEqual([]);
  });

  it('keeps to the limit, and says when there were more', () => {
    expect(search(index, 'א', 1)).toHaveLength(1);
    expect(searchMore(index, 'אורז', 2)).toEqual({ items: [foods[1], foods[2]], more: true });
    expect(searchMore(index, 'אורז', 3).more).toBe(false);
  });
});
