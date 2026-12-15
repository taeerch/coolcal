/** An in-memory reference catalog for tests and for running without the bundled file. */
import type { ReferenceCatalog } from '../../application/ports';
import type { ReferenceFood, ReferenceSet } from '../../domain/food/reference';

export function memoryReferenceCatalog(
  foods: readonly ReferenceFood[] = [],
  datasetVersion = 'test',
): ReferenceCatalog {
  const set: ReferenceSet = {
    source: 'tzameret',
    datasetVersion,
    attribution: { he: 'מקור: מאגר לדוגמה', en: 'Source: sample data' },
    foods,
  };
  return { load: async () => set };
}

/** Synthetic reference foods for tests (not taken from any plan). */
export const SAMPLE_REFERENCE_FOODS: readonly ReferenceFood[] = [
  {
    code: '1',
    he: 'אורז לבן, מבושל',
    en: 'Rice, white, cooked',
    nutrients: { energyKcal: 130, protein: 2.7, carbohydrate: 28, fat: 0.3, fiber: 0.4 },
    state: 'cooked',
    servings: [{ label: 'כוס', amount: 160 }],
  },
  {
    code: '2',
    he: 'אורז לבן, לא מבושל',
    en: 'Rice, white, raw',
    nutrients: { energyKcal: 360, protein: 6.6, carbohydrate: 79, fat: 0.6, fiber: 1.3 },
    state: 'raw',
    servings: [],
  },
  {
    code: '3',
    he: 'טחינה גולמית',
    en: 'Tahini, raw paste',
    nutrients: { energyKcal: 600, protein: 17, carbohydrate: 21, fat: 54, fiber: null },
    state: 'asSold',
    servings: [
      { label: 'כף', amount: 15 },
      { label: 'כפית', amount: 5 },
    ],
  },
  {
    code: '4',
    he: 'פרי לדוגמה',
    en: 'Sample fruit',
    nutrients: { energyKcal: 60, protein: 1, carbohydrate: 14, fat: 0.2, fiber: 2 },
    state: 'asSold',
    servings: [
      { label: 'יחידה קטנה', amount: 100 },
      { label: 'יחידה בינונית', amount: 150 },
    ],
  },
];
