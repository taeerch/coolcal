// Plan parser (IMP-3, IMP-4, IMP-11, IMP-12) and PDF image extraction (IMP-1, IMP-8).
// The plan below is SYNTHETIC: it copies the layout of a dietitian's plan (docs/research/plan-pdf-analysis.md),
// not its content.
/* eslint-disable @typescript-eslint/no-non-null-assertion -- fixtures are defined in this file */
import { describe, expect, it } from 'vitest';
import { finalizeProblems, type PlanOption } from '../plan/plan';
import { extractJpegs, pdfPageImages } from './pdfImages';
import {
  mealHeading,
  normalizeLine,
  parseComponentLine,
  parsePlan,
  parseQuantity,
  quantityFromText,
  weekdaysInHeading,
} from './parsePlan';

let k = 0;
const newKey = () => `k${k++}`;

const page1 = [
  'מרפאה סינתטית לתזונה', // page header, repeated on page 2
  'Synthetic Nutrition Clinic', // logo text (Latin only)
  'מומלץ לשתות 2 ליטר מים ביום',
  'שינה של 7 שעות לפחות',
  'ארוחת בוקר:.',
  '2 פרוסות לחם מלא / 1 פיתה (עד 100 קלוריות)',
  "150 גרם קוטג' 5% / גבינה לבנה / יוגורט",
  'לפחות 5 פירות',
  'ארוחת ביניים: אם יש רעב',
  '1 פרי',
  'ארוחת צהריים:',
  '180 גרם עוף מבושל / הודו** / טופו',
  '2-3 כפות אורז מבושל',
  'ירקות כמה שרוצים',
  "½ כוס קוטג' + ירקות",
  'מיונז 1 כף פעם בשבוע',
  'ארוחת ערב:',
  '4 קרקרים',
  'סלט',
  '** נתחים רזים בלבד',
  'טלפון 050-1234567 synthetic@example.com',
];
const page2 = ['מרפאה סינתטית לתזונה', 'יום שישי:', 'ארוחת בוקר:', '2 פרוסות לחם', 'ארוחה חגיגית:', 'מנת דג'];

const plan = parsePlan([{ lines: page1 }, { lines: page2 }], newKey);
const regular = plan.dayTemplates[0]!;
const friday = plan.dayTemplates[1]!;
const meal = (name: string) => regular.meals.find((m) => m.name === name)!;
const options = (mealName: string, component: number) => meal(mealName).components[component]!.options;
const summary = (o: PlanOption) => ({
  food: o.parts.map((p) => p.foodText),
  quantity: o.parts.map((p) => p.quantity),
  confidence: o.importInfo?.confidence,
});

describe('parsePlan: structure', () => {
  it('general instructions come before the first meal (PLN-7); contact lines are left out but listed (IMP-11)', () => {
    expect(plan.instructions).toEqual(['מומלץ לשתות 2 ליטר מים ביום', 'שינה של 7 שעות לפחות']);
    expect(plan.ignored.map((i) => i.reason)).toEqual(['pageHeader', 'notHebrew', 'contact', 'pageHeader']);
  });

  it('meal headings, "if needed" meals and lunch with "eaten out" (PLN-11, CHK-14)', () => {
    expect(regular.meals.map((m) => [m.name, m.optional, m.allowEatenOut])).toEqual([
      ['ארוחת בוקר', false, false],
      ['ארוחת ביניים', true, false],
      ['ארוחת צהריים', false, true],
      ['ארוחת ערב', false, false],
    ]);
  });

  it('a weekday section becomes its own day template; the rest of the week stays regular (PLN-10)', () => {
    expect(regular.weekdays).toEqual([0, 1, 2, 3, 4, 6]);
    expect(friday).toMatchObject({ name: 'יום שישי', weekdays: [5] });
    expect(friday.meals.map((m) => m.name)).toEqual(['ארוחת בוקר', 'ארוחה חגיגית']);
  });

  it('one line = one component; "/" separates alternatives', () => {
    expect(meal('ארוחת בוקר').components.map((c) => c.options.length)).toEqual([2, 3, 1]);
  });
});

describe('parsePlan: quantities as written (PLN-12, IMP-4)', () => {
  it('slices stay slices; a calorie cap is kept as a constraint (PLN-13)', () => {
    const [bread, pita] = options('ארוחת בוקר', 0);
    expect(summary(bread!)).toEqual({
      food: ['לחם מלא'],
      quantity: [{ kind: 'amount', amount: { kind: 'exact', value: 2 }, unit: { kind: 'piece', label: 'פרוסות' } }],
      confidence: { foodText: 'parsed', quantity: 'parsed' },
    });
    expect(pita!.constraints).toEqual([{ kind: 'maxKcalPerItem', kcal: 100 }]);
    expect(pita!.parts[0]!.foodText).toBe('פיתה');
  });

  it('an amount written once applies to the other alternatives, marked uncertain', () => {
    const [cottage, white, yogurt] = options('ארוחת בוקר', 1);
    expect(cottage!.parts[0]).toMatchObject({ foodText: "קוטג' 5%", attributes: { fatPercent: 5 } });
    expect(cottage!.importInfo?.confidence.quantity).toBe('parsed');
    for (const o of [white!, yogurt!]) {
      expect(o.parts[0]!.quantity).toEqual(cottage!.parts[0]!.quantity);
      expect(o.importInfo?.confidence.quantity).toBe('uncertain');
    }
  });

  it('an alternative without an amount takes the nearest amount before it, not the first (DL-72)', () => {
    const [nuts, honey, silan] = parseComponentLine('20 גרם שקדים / 2 כפות דבש / סילאן', 1, newKey, new Map());
    expect(nuts!.parts[0]!.quantity).toEqual({
      kind: 'amount',
      amount: { kind: 'exact', value: 20 },
      unit: { kind: 'g' },
    });
    expect(silan!.parts[0]!.foodText).toBe('סילאן');
    expect(silan!.parts[0]!.quantity).toEqual(honey!.parts[0]!.quantity);
    expect(silan!.importInfo?.confidence.quantity).toBe('uncertain');
  });

  it('"at least", ranges, household units, "as much as you like", composites, frequency', () => {
    expect(options('ארוחת בוקר', 2)[0]!.parts[0]!.quantity).toEqual({
      kind: 'amount',
      amount: { kind: 'atLeast', min: 5 },
      unit: { kind: 'piece', label: 'פירות' },
    });
    expect(options('ארוחת צהריים', 1)[0]!.parts[0]).toEqual({
      foodText: 'אורז מבושל',
      quantity: {
        kind: 'amount',
        amount: { kind: 'range', min: 2, max: 3 },
        unit: { kind: 'household', id: 'tbsp', label: 'כפות' },
      },
    });
    expect(options('ארוחת צהריים', 2)[0]!.parts[0]).toEqual({ foodText: 'ירקות', quantity: { kind: 'unlimited' } });
    // "½ כוס קוטג' + ירקות": the vegetables are on top of the portion; the meal already has them as an item (DL-79).
    const cottage = options('ארוחת צהריים', 3)[0]!;
    expect(cottage.parts.map((p) => p.foodText)).toEqual(["קוטג'"]);
    expect(cottage.parts[0]!.quantity).toEqual({
      kind: 'amount',
      amount: { kind: 'exact', value: 0.5 },
      unit: { kind: 'household', id: 'cup', label: 'כוס' },
    });
    expect(cottage.importInfo?.confidence.quantity).toBe('parsed');
    expect(meal('ארוחת צהריים').components).toHaveLength(5);
    expect(options('ארוחת צהריים', 4)[0]!.constraints).toEqual([{ kind: 'frequency', times: 1, per: 'week' }]);
  });

  it('DL-79: a "+ part" with no amount becomes an item of its own, right after, flagged for a look', () => {
    const { dayTemplates } = parsePlan([{ lines: ['ארוחת ערב:', '1 גביע יוגורט + גרנולה', '1 פרי'] }], newKey);
    const [yogurt, extra, fruit] = dayTemplates[0]!.meals[0]!.components;
    expect(yogurt!.options[0]!.parts.map((p) => p.foodText)).toEqual(['יוגורט']);
    expect(yogurt!.options[0]!.importInfo?.confidence).toEqual({ foodText: 'parsed', quantity: 'parsed' });
    expect(extra!.options).toHaveLength(1);
    expect(extra!.options[0]!.parts).toEqual([{ foodText: 'גרנולה', quantity: { kind: 'unquantified' } }]);
    expect(extra!.options[0]!.importInfo?.confidence).toEqual({ foodText: 'parsed', quantity: 'uncertain' });
    expect(fruit!.options[0]!.parts[0]!.foodText).toBe('פרי');
    expect(finalizeProblems({ dayTemplates, targets: {} }).filter((p) => p.code === 'missingField')).toEqual([]);
  });

  it('DL-77: a list footnote ("term = a, b, c") splits the option into one per item, with its amount', () => {
    const lines = [
      'ארוחת צהריים:',
      '100 גרם קטניות מבושלות** / 1 ביצה',
      '** קטניות מבושלות = עדשים, חומוס )3(, שעועית',
    ];
    const { dayTemplates, instructions } = parsePlan([{ lines }], newKey);
    const opts = dayTemplates[0]!.meals[0]!.components[0]!.options;
    expect(opts.map((o) => o.parts[0]!.foodText)).toEqual(['עדשים', 'חומוס', 'שעועית', 'ביצה']);
    for (const o of opts.slice(0, 3)) {
      expect(o.parts[0]!.quantity).toEqual({
        kind: 'amount',
        amount: { kind: 'exact', value: 100 },
        unit: { kind: 'g' },
      });
      expect(o.importInfo?.confidence.foodText).toBe('parsed'); // tied by the asterisks
      expect(o.footnote).toBeUndefined();
    }
    expect(new Set(opts.map((o) => o.key)).size).toBe(4);
    // The rule stays readable with the plan's other instructions.
    expect(instructions).toEqual(['** קטניות מבושלות = עדשים, חומוס )3(, שעועית']);
  });

  it('DL-77: OCR lost the asterisks: tied by shared words, every option it fits alike, and flagged', () => {
    const lines = [
      'ארוחת צהריים:',
      '100 גרם קטניות מבושלות / 1 ביצה',
      'ארוחת ערב:',
      '100 גרם קטניות מבושלות',
      '* קטניות לבחירה = עדשים, חומוס (3',
    ];
    const { dayTemplates } = parsePlan([{ lines }], newKey);
    const [lunch, dinner] = dayTemplates[0]!.meals;
    for (const m of [lunch!, dinner!]) {
      const opts = m.components[0]!.options;
      expect(opts.slice(0, 2).map((o) => [o.parts[0]!.foodText, o.importInfo?.confidence.foodText])).toEqual([
        ['עדשים', 'uncertain'],
        ['חומוס', 'uncertain'],
      ]);
    }
  });

  it('DL-77: a guess that fits different foods equally is not made', () => {
    const lines = ['ארוחת צהריים:', '100 גרם קטניות מבושלות / 50 גרם קטניות קלויות', '* קטניות = עדשים, חומוס'];
    const opts = parsePlan([{ lines }], newKey).dayTemplates[0]!.meals[0]!.components[0]!.options;
    expect(opts.map((o) => o.parts[0]!.foodText)).toEqual(['קטניות מבושלות', 'קטניות קלויות']);
  });

  it('DL-84: an item with its own calorie cap is one unit of itself, not the amount before it', () => {
    const [yogurt, drink, egg] = parseComponentLine(
      'גביע יוגורט / משקה סינתטי (עד 160 קלוריות, רצוי לפחות 20 גרם חלבון) / ביצה',
      1,
      newKey,
      new Map(),
    );
    expect(yogurt!.parts[0]!.quantity).toMatchObject({ unit: { kind: 'piece', label: 'גביע' } });
    expect(drink!.parts[0]).toEqual({
      foodText: 'משקה סינתטי',
      quantity: { kind: 'amount', amount: { kind: 'exact', value: 1 }, unit: { kind: 'piece', label: 'יחידה' } },
    });
    expect(drink!.importInfo?.confidence.quantity).toBe('uncertain');
    expect(drink!.constraints).toEqual([
      { kind: 'maxKcalPerItem', kcal: 160 },
      { kind: 'minProteinPerItem', grams: 20, preferred: true },
    ]);
    // The unit does not carry on to the next alternative: the yogurt's cup does.
    expect(egg!.parts[0]!.quantity).toEqual(yogurt!.parts[0]!.quantity);
    expect(parseComponentLine('מעדן (לפחות 10 גרם חלבון)', 1, newKey, new Map())[0]!.constraints).toEqual([
      { kind: 'minProteinPerItem', grams: 10, preferred: false },
    ]);
  });

  it('DL-84: containers are units ("1 בקבוק", "בקבוק משקה", "2 שקיות")', () => {
    expect(parseQuantity('1 בקבוק משקה')?.quantity).toMatchObject({ unit: { kind: 'piece', label: 'בקבוק' } });
    expect(parseQuantity('בקבוק משקה')?.quantity).toMatchObject({
      amount: { kind: 'exact', value: 1 },
      unit: { kind: 'piece', label: 'בקבוק' },
    });
    expect(parseQuantity('2 שקיות תה')?.rest).toBe('תה');
  });

  it('DL-84: an amount typed by hand, in the plan’s own words', () => {
    const piece = (label: string, value = 1) => ({
      kind: 'amount',
      amount: { kind: 'exact', value },
      unit: { kind: 'piece', label },
    });
    expect(quantityFromText('1 בקבוק')).toEqual(piece('בקבוק'));
    expect(quantityFromText(' 2 גביעים ')).toEqual(piece('גביעים', 2));
    expect(quantityFromText('3 פרוסות')).toEqual(piece('פרוסות', 3));
    expect(quantityFromText('\u20681\u2069 יחידה')).toEqual(piece('יחידה'));
    expect(quantityFromText('150 גרם')).toEqual({
      kind: 'amount',
      amount: { kind: 'exact', value: 150 },
      unit: { kind: 'g' },
    });
    expect(quantityFromText('250 מ״ל')).toMatchObject({ unit: { kind: 'ml' } });
    expect(quantityFromText('2-3 כפות')).toMatchObject({ amount: { kind: 'range', min: 2, max: 3 } });
    expect(quantityFromText('עד 2 כפיות')).toMatchObject({ amount: { kind: 'upTo', max: 2 } });
    expect(quantityFromText('חופשי')).toEqual({ kind: 'unlimited' });
    // Not only an amount, or no amount at all
    for (const text of ['', '1 בקבוק משקה', 'משקה', '0 גרם', '150']) expect(quantityFromText(text), text).toBeNull();
  });

  it('IMP-11: a "**" footnote is attached to the option that refers to it', () => {
    const [, turkey] = options('ארוחת צהריים', 0);
    expect(turkey!.footnote).toBe('נתחים רזים בלבד');
    expect(turkey!.parts[0]!.foodText).toBe('הודו');
  });

  it('IMP-4/IMP-6: a missing quantity is never invented, and blocks activation until filled in', () => {
    const salad = options('ארוחת ערב', 1)[0]!;
    expect(summary(salad)).toEqual({
      food: ['סלט'],
      quantity: [{ kind: 'unquantified' }],
      confidence: { foodText: 'parsed', quantity: 'missing' },
    });
    const problems = finalizeProblems({ dayTemplates: plan.dayTemplates, targets: {} });
    expect(problems.filter((p) => p.code === 'missingField').length).toBeGreaterThan(0);
    expect(problems.filter((p) => p.code !== 'missingField')).toEqual([]);
  });

  it('every option keeps its source line and page for the review screen (IMP-5)', () => {
    const fish = friday.meals[1]!.components[0]!.options[0]!;
    expect(fish.importInfo).toMatchObject({ sourceLine: 'מנת דג', page: 2 });
    expect(fish.parts[0]).toEqual({ foodText: 'דג', quantity: { kind: 'unquantified', text: 'מנה' } });
  });
});

describe('pieces of the parser', () => {
  it.each([
    ['150 גרם עוף', { kind: 'amount', amount: { kind: 'exact', value: 150 }, unit: { kind: 'g' } }, 'עוף', 'parsed'],
    ['200 מ"ל חלב', { kind: 'amount', amount: { kind: 'exact', value: 200 }, unit: { kind: 'ml' } }, 'חלב', 'parsed'],
    [
      '1/2 כוס אורז'.replace('/', '⁄'),
      { kind: 'amount', amount: { kind: 'exact', value: 0.5 }, unit: { kind: 'household', id: 'cup', label: 'כוס' } },
      'אורז',
      'parsed',
    ],
    [
      'חצי פיתה',
      { kind: 'amount', amount: { kind: 'exact', value: 0.5 }, unit: { kind: 'piece', label: 'פיתה' } },
      'פיתה',
      'parsed',
    ],
    [
      'עד 2 כפיות דבש',
      { kind: 'amount', amount: { kind: 'upTo', max: 2 }, unit: { kind: 'household', id: 'tsp', label: 'כפיות' } },
      'דבש',
      'parsed',
    ],
    ['0 גרם עוף', { kind: 'amount', amount: { kind: 'exact', value: 0 }, unit: { kind: 'g' } }, 'עוף', 'uncertain'], // the Phase 2 OCR failure
    [
      '8000 גרם עוף',
      { kind: 'amount', amount: { kind: 'exact', value: 8000 }, unit: { kind: 'g' } },
      'עוף',
      'uncertain',
    ],
  ])('parseQuantity(%j)', (text, quantity, rest, confidence) => {
    expect(parseQuantity(text)).toEqual({ quantity, rest, confidence });
  });

  it.each([
    [
      'פרוסת לחם מלא',
      { kind: 'amount', amount: { kind: 'exact', value: 1 }, unit: { kind: 'piece', label: 'פרוסה' } },
      'לחם מלא',
    ],
    [
      'כוס חלב',
      { kind: 'amount', amount: { kind: 'exact', value: 1 }, unit: { kind: 'household', id: 'cup', label: 'כוס' } },
      'חלב',
    ],
    [
      'גביע יוגורט 3%',
      { kind: 'amount', amount: { kind: 'exact', value: 1 }, unit: { kind: 'piece', label: 'גביע' } },
      'יוגורט 3%',
    ],
    [
      'אורז 2-3 כפות מבושל',
      {
        kind: 'amount',
        amount: { kind: 'range', min: 2, max: 3 },
        unit: { kind: 'household', id: 'tbsp', label: 'כפות' },
      },
      'אורז מבושל',
    ],
  ])('a quantity written as a word or after the food: %j', (text, quantity, rest) => {
    expect(parseQuantity(text)).toEqual({ quantity, rest, confidence: 'parsed' });
  });

  it('a percentage is not an amount, and a bare food has no quantity', () => {
    expect(parseQuantity('יוגורט 3%')).toBeNull();
    expect(parseQuantity('פיתה')).toBeNull();
  });

  it('a labelled line inside a meal; a footnote nobody refers to becomes an instruction', () => {
    const p = parsePlan([{ lines: ['ארוחת ערב:', 'מנה עיקרית: עוף / דג', '* שמן זית בלבד'] }], newKey);
    const component = p.dayTemplates[0]!.meals[0]!.components[0]!;
    expect(component.label).toBe('מנה עיקרית');
    expect(component.options.map((o) => o.parts[0]!.foodText)).toEqual(['עוף', 'דג']);
    expect(p.instructions).toEqual(['* שמן זית בלבד']);
  });

  it('weekday headings, but not every "second"', () => {
    expect(weekdaysInHeading('יום שישי:')).toEqual([5]);
    expect(weekdaysInHeading('תפריט ליום שישי ושבת')).toEqual([5, 6]);
    expect(weekdaysInHeading('שבת:')).toEqual([6]);
    expect(weekdaysInHeading('ירק שני')).toEqual([]);
    // OCR text is untrusted: inherited object keys are not weekdays or numbers.
    expect(weekdaysInHeading('יום constructor')).toEqual([]);
    expect(parseQuantity('constructor גרם')).toBeNull();
    expect(weekdaysInHeading('2 פרוסות לחם ביום שישי בבוקר וגם בשבת בערב עם ירקות')).toEqual([]);
  });

  it('meal headings: text after the colon is food only if it has an amount', () => {
    expect(mealHeading('ארוחת בוקר: 4 קרקרים')).toEqual({ name: 'ארוחת בוקר', optional: false, rest: '4 קרקרים' });
    expect(mealHeading('ארוחת ביניים: אם צריך')).toEqual({ name: 'ארוחת ביניים', optional: true });
    expect(mealHeading('ארוחת ביניים: אם מתחשק משהו')).toEqual({ name: 'ארוחת ביניים', optional: true });
    expect(mealHeading('הערה חשובה: לשתות מים')).toBeNull();
    expect(mealHeading('150 גרם: עוף')).toBeNull();
  });

  it('normalizes OCR punctuation', () => {
    expect(normalizeLine('  ארוחת  בוקר:. ')).toBe('ארוחת בוקר:');
    expect(normalizeLine('2–3 כפות')).toBe('2-3 כפות');
    expect(normalizeLine('קוטג׳ 5%')).toBe("קוטג' 5%");
  });
});

describe('PDF page images (IMP-1, IMP-8)', () => {
  const latin1 = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  const jpeg = (fill: string) => `\xff\xd8${fill}\xff\xd9`;
  const pdf = (objects: string[]) =>
    latin1(`%PDF-1.7\n${objects.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join('')}%%EOF`);
  const image = (filter: string, data: string) =>
    `<< /Type /XObject /Subtype /Image /Filter /${filter} /Length ${data.length} >>\nstream\n${data}\nendstream`;

  it('finds each JPEG page image and returns its exact bytes', () => {
    const file = pdf([
      '<< /Type /Catalog >>',
      image('DCTDecode', jpeg('page-one')),
      image('DCTDecode', jpeg('page-two')),
    ]);
    const images = extractJpegs(file);
    expect(images.map((b) => new TextDecoder('latin1').decode(b))).toEqual([jpeg('page-one'), jpeg('page-two')]);
  });

  it('skips non-JPEG images and refuses files it cannot use', () => {
    expect(extractJpegs(pdf([image('FlateDecode', 'xx')]))).toEqual([]);
    expect(pdfPageImages(pdf([image('FlateDecode', 'xx')]))).toEqual({ ok: false, problem: 'noImages' });
    expect(pdfPageImages(latin1('not a pdf at all'))).toEqual({ ok: false, problem: 'notPdf' });
    expect(pdfPageImages(pdf([image('DCTDecode', jpeg('p'))]))).toMatchObject({ ok: true });
  });
});
