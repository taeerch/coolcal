/**
 * OCR lines → a draft plan (IMP-3, IMP-4, IMP-11, IMP-12). Built from the layout described in
 * docs/research/plan-pdf-analysis.md: general instructions, then meal headings ending in ':',
 * one line per component, alternatives separated by '/', a section for a specific weekday, '**' footnotes.
 *
 * Rules: never guess. A quantity that is not written stays missing (and blocks activation until the user
 * fills it in, IMP-6). A quantity carried over from the first alternative is marked uncertain.
 * Every option keeps its source line so the review screen can show it next to the page image (IMP-5).
 */
import { replaceOption, separatePart } from '../plan/edit';
import { expandOption, parseListNote, sharedWords, type ListNote } from '../plan/footnote';
import type { Confidence, Constraint, DayTemplate, Meal, OptionPart, PlanOption } from '../plan/plan';
import { quantityProblems, type Quantity, type Unit } from '../units/quantity';

export interface OcrPageText {
  readonly lines: readonly string[];
}

export interface IgnoredLine {
  readonly page: number;
  /** Line number on the page, from 1 */
  readonly line: number;
  readonly text: string;
  readonly reason: 'contact' | 'notHebrew' | 'pageHeader' | 'tooShort';
}

export interface ParsedPlan {
  readonly instructions: string[];
  readonly dayTemplates: DayTemplate[];
  /** Lines left out, listed on the review screen so nothing disappears silently */
  readonly ignored: IgnoredLine[];
}

// ---- Text normalisation ----

const HEBREW = /[֐-׿]/;

export function normalizeLine(raw: string): string {
  return raw
    .replace(/[֑-ׇ]/g, '') // niqqud and cantillation marks
    .replace(/[‐-―־]/g, '-') // dashes and maqaf
    .replace(/[״“”]/g, '"') // gershayim, curly quotes
    .replace(/[׳‘’]/g, "'") // geresh
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/:\s*\.+$/, ':'); // a stray dot after an underlined heading (Phase 2)
}

function isContactLine(line: string): boolean {
  return /@|https?:|www\.|\.co\b|\.com\b/i.test(line) || /\d{2,3}-?\d{3}-?\d{4}/.test(line);
}

// ---- Headings ----

/** A lookup that ignores inherited keys such as "constructor" (OCR text is untrusted input). */
const own = (record: Readonly<Record<string, number>>, key: string): number | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;

const WEEKDAYS: Readonly<Record<string, number>> = { ראשון: 0, שני: 1, שלישי: 2, רביעי: 3, חמישי: 4, שישי: 5, שבת: 6 };
const MEAL_WORDS = /(ארוח|בוקר|ביניים|צהר|ערב|לילה|אימון|נשנוש|קינוח|מנה\s+(?:ראשונה|אחרונה))/;
const OPTIONAL_WORDS =
  /(אם\s+(?:יש\s+)?(?:צריך|צורך|רעב|רעבים|רעבה|רוצים|רוצה)|לפי\s+ה?צורך|לפי\s+ה?רעב|במידת\s+ה?צורך|במידה\s+ו|במקרה\s+של\s+רעב|לא\s+חובה|אופציונלי|רשות)/;

/** Weekdays named by a section heading such as "יום שישי:" or "תפריט ליום שישי ושבת". */
export function weekdaysInHeading(line: string): number[] {
  if (line.split(' ').length > 6 || /\d/.test(line)) return [];
  const days = new Set<number>();
  const afterYom = /(?:^|\s)[לב]?(?:יום|ימי)\s+([^\s:]+(?:\s+ו[^\s:]+)*)/.exec(line);
  const words = afterYom?.[1] ? afterYom[1].split(/\s+/).map((w) => w.replace(/^ו/, '')) : [];
  // "שישי:" or "שבת:" alone is also a section heading; "שני" alone is not (it also means "second").
  const bare = /^(שישי|שבת)\s*:?$/.exec(line);
  if (bare?.[1]) words.push(bare[1]);
  for (const w of words) {
    const d = own(WEEKDAYS, w);
    if (d !== undefined) days.add(d);
  }
  return [...days].sort();
}

interface MealHeading {
  readonly name: string;
  readonly optional: boolean;
  /** Text after the colon that is food, e.g. "ארוחת בוקר: 4 קרקרים" */
  readonly rest?: string;
}

export function mealHeading(line: string): MealHeading | null {
  const colon = line.indexOf(':');
  if (colon <= 0) return null;
  const name = line.slice(0, colon).trim();
  const rest = line.slice(colon + 1).trim();
  if (name.split(' ').length > 4 || /\d/.test(name)) return null;
  if (!MEAL_WORDS.test(name) && rest !== '') return null;
  // "ארוחת ביניים: אם ..." — a meal that starts with "if" is conditional, whatever follows (PLN-11).
  const conditional = /^\(?אם\s/.test(rest) && !/\d/.test(rest);
  const optional = conditional || OPTIONAL_WORDS.test(rest) || OPTIONAL_WORDS.test(name);
  const food = conditional ? '' : rest.replace(OPTIONAL_WORDS, '').replace(/^[\s,.-]+|[\s,.-]+$/g, '');
  return { name, optional, ...(food && /[\d/]/.test(food) ? { rest: food } : {}) };
}

// ---- Quantities ----

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  חצי: 0.5,
  רבע: 0.25,
  אחד: 1,
  אחת: 1,
  שתי: 2,
  שני: 2,
  שתיים: 2,
  שניים: 2,
  שלוש: 3,
  שלושה: 3,
  ארבע: 4,
  ארבעה: 4,
};
const FRACTIONS: Readonly<Record<string, number>> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

const UNIT_WORDS: readonly [RegExp, (label: string) => Unit][] = [
  [/^(גרם|גר'?|ג'|gr?)$/, () => ({ kind: 'g' })],
  [/^(מ"ל|מל|ml)$/, () => ({ kind: 'ml' })],
  [/^(כפות|כף)$/, (l) => ({ kind: 'household', id: 'tbsp', label: l })],
  [/^(כפיות|כפית)$/, (l) => ({ kind: 'household', id: 'tsp', label: l })],
  [/^(כוסות|כוס)$/, (l) => ({ kind: 'household', id: 'cup', label: l })],
  [
    /^(פרוסות|פרוסה|יחידות|יחידה|חתיכות|חתיכה|קופסאות|קופסה|קופסת|גביע|גביעים|בקבוק|בקבוקים|פחית|פחיות|שקית|שקיות|חבילה|חבילות|מנה|מנות|סקופ|סקופים)$/,
    (l) => ({ kind: 'piece', label: l }),
  ],
];
/** "פרוסת לחם", "כוס חלב": a singular unit in construct form means one of it. */
const CONSTRUCT_UNITS: readonly [RegExp, Unit][] = [
  [/^פרוסת$/, { kind: 'piece', label: 'פרוסה' }],
  [/^(כוס|כוסית)$/, { kind: 'household', id: 'cup', label: 'כוס' }],
  [/^כף$/, { kind: 'household', id: 'tbsp', label: 'כף' }],
  [/^כפית$/, { kind: 'household', id: 'tsp', label: 'כפית' }],
  [/^(גביע|יחידת|קופסת|חתיכת|חופן|צנצנת|בקבוק|פחית|שקית|חבילת|סקופ)$/, { kind: 'piece', label: '' }],
];
const UNLIMITED = /(כמה שרוצים|כמה שרוצה|כמה שאפשר|חופשי|ללא הגבלה|לפי התיאבון|לפי הרצון)/;

type QuantityResult = { quantity: Quantity; rest: string; confidence: Confidence };

const numberToken = String.raw`(\d+(?:\.\d+)?(?:⁄\d+)?|[½¼¾⅓⅔]|חצי|רבע|אחד|אחת|שתי|שתיים|שניים|שני|שלוש|שלושה|ארבע|ארבעה)`;
const QUANTITY_AT_START = new RegExp(String.raw`^(לפחות|עד)?\s*${numberToken}(?:\s*-\s*${numberToken})?\s*(\S+)?`);

function toNumber(token: string): number {
  const known = own(FRACTIONS, token) ?? own(NUMBER_WORDS, token);
  if (known !== undefined) return known;
  if (token.includes('⁄')) {
    const [a, b] = token.split('⁄').map(Number);
    return a !== undefined && b ? a / b : NaN;
  }
  return Number(token);
}

/**
 * Reads a quantity: at the start ("150 גרם ...", "לפחות 5 פירות", "2-3 כפות ...", "פרוסת לחם", "כמה שרוצים"),
 * or after the food name when it has a known unit ("אורז 2-3 כפות").
 */
export function parseQuantity(text: string): QuantityResult | null {
  if (UNLIMITED.test(text))
    return {
      quantity: { kind: 'unlimited' },
      rest: text.replace(UNLIMITED, '').replace(/\s+/g, ' ').trim(),
      confidence: 'parsed',
    };
  const atStart = quantityAtStart(text);
  if (atStart) return atStart;
  const firstWord = text.split(' ')[0] ?? '';
  const construct = CONSTRUCT_UNITS.find(([re]) => re.test(firstWord));
  if (construct) {
    const rest = text.slice(firstWord.length).trim();
    const unit: Unit =
      construct[1].kind === 'piece' && construct[1].label === '' ? { kind: 'piece', label: firstWord } : construct[1];
    if (rest)
      return { quantity: { kind: 'amount', amount: { kind: 'exact', value: 1 }, unit }, rest, confidence: 'parsed' };
  }
  const portion = /^(מנה|מנת)\s+/.exec(text);
  if (portion)
    return {
      quantity: { kind: 'unquantified', text: 'מנה' },
      rest: text.slice(portion[0].length),
      confidence: 'parsed',
    };
  // After the food: only with a known unit word, so "יוגורט 3%" is not read as an amount.
  const words = text.split(' ');
  for (let i = 1; i < words.length; i++) {
    const tail = words.slice(i).join(' ');
    const found = quantityAtStart(tail, true);
    if (found) return { ...found, rest: `${words.slice(0, i).join(' ')} ${found.rest}`.trim() };
  }
  return null;
}

function quantityAtStart(text: string, knownUnitOnly = false): QuantityResult | null {
  const m = QUANTITY_AT_START.exec(text);
  if (!m) return null;
  const [whole, prefix, a, b, word] = m;
  if (a === undefined) return null;
  const first = toNumber(a);
  const second = b !== undefined ? toNumber(b) : undefined;
  const amount =
    second !== undefined
      ? ({ kind: 'range', min: first, max: second } as const)
      : prefix === 'לפחות'
        ? ({ kind: 'atLeast', min: first } as const)
        : prefix === 'עד'
          ? ({ kind: 'upTo', max: first } as const)
          : ({ kind: 'exact', value: first } as const);

  let unit: Unit | undefined;
  let rest = text.slice(whole.length).trim();
  if (word !== undefined) {
    const found = UNIT_WORDS.find(([re]) => re.test(word));
    if (found) unit = found[1](word);
    else if (knownUnitOnly) return null;
    else {
      // "4 קרקרים": the counted word is both the unit label and the food.
      unit = { kind: 'piece', label: word };
      rest = `${word} ${rest}`.trim();
    }
  }
  if (!unit) return null;
  const quantity: Quantity = { kind: 'amount', amount, unit };
  const values = [first, second].filter((v): v is number => v !== undefined);
  // IMP-12: plausible ranges; anything else is shown as uncertain next to the page image.
  const max = unit.kind === 'g' || unit.kind === 'ml' ? 1500 : 12;
  const min = unit.kind === 'g' || unit.kind === 'ml' ? 1 : 0.1;
  const plausible =
    values.every((v) => Number.isFinite(v) && v >= min && v <= max) && (second === undefined || first <= second);
  return { quantity, rest, confidence: plausible ? 'parsed' : 'uncertain' };
}

// ---- Constraints (PLN-13) ----

const KCAL_CAP = /\(?\s*עד\s*(\d+)\s*(?:קלוריות|קל'?|קק"ל)\s*\)?/;
const MIN_PROTEIN = /\(?\s*(רצוי\s*)?לפחות\s*(\d+)\s*(?:גרם|גר'?|ג')\s*חלבון\s*\)?/;
const FREQUENCY = /\(?\s*(פעם|פעמיים|\d+\s*פעמים)\s*(?:ב|ל)(שבוע|יום)\s*\)?/;

function takeConstraints(text: string): { text: string; constraints: Constraint[] } {
  const constraints: Constraint[] = [];
  let t = text;
  const kcal = KCAL_CAP.exec(t);
  if (kcal) {
    constraints.push({ kind: 'maxKcalPerItem', kcal: Number(kcal[1]) });
    t = t.replace(kcal[0], ' ');
  }
  const protein = MIN_PROTEIN.exec(t);
  if (protein) {
    constraints.push({ kind: 'minProteinPerItem', grams: Number(protein[2]), preferred: protein[1] !== undefined });
    t = t.replace(protein[0], ' ');
  }
  const freq = FREQUENCY.exec(t);
  if (freq) {
    const times = freq[1] === 'פעם' ? 1 : freq[1] === 'פעמיים' ? 2 : parseInt(freq[1] ?? '', 10);
    constraints.push({ kind: 'frequency', times, per: freq[2] === 'שבוע' ? 'week' : 'day' });
    t = t.replace(freq[0], ' ');
  }
  return {
    text: t
      .replace(/\(\s*\)/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
    constraints,
  };
}

// ---- Components ----

function parsePart(
  raw: string,
  inherited: Quantity | undefined,
): { part: OptionPart; confidence: Record<string, Confidence> } {
  const q = parseQuantity(raw);
  const foodText = (q ? q.rest : raw).replace(/^[\s,.-]+|[\s,.-]+$/g, '');
  const fat = /(\d+(?:\.\d+)?)\s*%/.exec(foodText);
  const attributes = fat ? { attributes: { fatPercent: Number(fat[1]) } } : {};
  const confidence: Record<string, Confidence> = { foodText: foodText ? 'parsed' : 'missing' };
  if (q) {
    confidence.quantity = q.confidence;
    return { part: { foodText, quantity: q.quantity, ...attributes }, confidence };
  }
  if (inherited) {
    // "150 גרם עוף / הודו": the amount most likely applies to the following alternatives, but that is a guess (research §2).
    confidence.quantity = 'uncertain';
    return { part: { foodText, quantity: inherited, ...attributes }, confidence };
  }
  confidence.quantity = 'missing';
  return { part: { foodText, quantity: { kind: 'unquantified' }, ...attributes }, confidence };
}

const FOOTNOTE_MARK = /(\*+)/;
const ONE_UNIT: Quantity = {
  kind: 'amount',
  amount: { kind: 'exact', value: 1 },
  unit: { kind: 'piece', label: 'יחידה' },
};

/**
 * An amount typed by hand, in the plan's own words: "1 בקבוק", "150 גרם", "2-3 כפות", "חופשי" (owner, DL-84).
 * Null when it is not only an amount.
 */
export function quantityFromText(raw: string): Quantity | null {
  const text = normalizeLine(raw.replace(/[\u2066-\u2069]/g, ''));
  if (!text) return null;
  const found = parseQuantity(text);
  if (!found) return null;
  const unit = found.quantity.kind === 'amount' ? found.quantity.unit : undefined;
  const label = unit && (unit.kind === 'piece' || unit.kind === 'household') ? unit.label : '';
  const rest = found.rest.trim();
  if (rest !== '' && rest !== label) return null;
  return quantityProblems(found.quantity).length === 0 ? found.quantity : null;
}

/** One plan line → the options of one component. */
export function parseComponentLine(
  line: string,
  page: number,
  newKey: () => string,
  footnotes: ReadonlyMap<string, string>,
): PlanOption[] {
  // Protect fractions such as 1/2 before splitting alternatives on '/'.
  const protectedLine = line.replace(/(\d)\s*\/\s*(\d)/g, '$1⁄$2');
  const chunks = protectedLine.split(/\s*\/\s*|\s+או\s+/).filter((c) => c.trim() !== '');
  let inherited: Quantity | undefined;
  return chunks.map((chunk, i) => {
    const mark = FOOTNOTE_MARK.exec(chunk)?.[1];
    const { text, constraints } = takeConstraints(chunk.replace(/\*+/g, ' '));
    const pieces = text.split(/\s*\+\s*/).filter((p) => p !== '');
    // "משקה (עד 160 קלוריות)": an item defined by a calorie cap is one unit of itself, not the amount of the
    // alternative before it ("1 גביע יוגורט / משקה" is not "1 גביע משקה", owner DL-84).
    const capped = constraints.some((c) => c.kind === 'maxKcalPerItem');
    const fallback = capped ? ONE_UNIT : i > 0 ? inherited : undefined;
    const parsed = pieces.map((p) => parsePart(p, pieces.length === 1 ? fallback : undefined));
    const only = parsed.length === 1 ? parsed[0] : undefined;
    // "20 גרם א / 2 כפות ב / ג": ג takes the nearest amount before it (2 כפות), not the first one (DL-72).
    if (only && only.confidence.quantity !== 'missing' && only.part.quantity !== ONE_UNIT)
      inherited = only.part.quantity;
    const confidence: Record<string, Confidence> = {};
    for (const { confidence: c } of parsed) {
      for (const [field, value] of Object.entries(c)) {
        const rank = { parsed: 0, uncertain: 1, missing: 2 } as const;
        const current = confidence[field];
        if (current === undefined || rank[value] > rank[current]) confidence[field] = value;
      }
    }
    const footnote = mark ? footnotes.get(mark) : undefined;
    return {
      key: newKey(),
      parts: parsed.map((p) => p.part),
      constraints,
      ...(footnote ? { footnote } : {}),
      importInfo: { sourceLine: line, page, confidence },
    };
  });
}

// ---- Whole plan ----

const DEFAULT_TEMPLATE_NAME = 'יום רגיל';

export function parsePlan(pages: readonly OcrPageText[], newKey: () => string): ParsedPlan {
  const ignored: IgnoredLine[] = [];
  const lines: { page: number; line: number; text: string }[] = [];
  pages.forEach((p, i) => {
    p.lines.forEach((raw, li) => {
      const text = normalizeLine(raw);
      const at = { page: i + 1, line: li + 1, text };
      if (text === '') return;
      if (isContactLine(text)) ignored.push({ ...at, reason: 'contact' });
      else if (!HEBREW.test(text)) ignored.push({ ...at, reason: 'notHebrew' });
      else if ([...text].length < 3) ignored.push({ ...at, reason: 'tooShort' });
      else lines.push(at);
    });
  });

  // The same first line on several pages is the page header (clinic name), not plan content (IMP-11).
  if (pages.length > 1) {
    const tops = new Map<string, Set<number>>();
    for (const page of new Set(lines.map((l) => l.page))) {
      const first = lines.find((x) => x.page === page);
      if (first && !mealHeading(first.text) && weekdaysInHeading(first.text).length === 0) {
        tops.set(first.text, (tops.get(first.text) ?? new Set()).add(page));
      }
    }
    const headers = new Set([...tops].filter(([, onPages]) => onPages.size > 1).map(([text]) => text));
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i];
      if (l && headers.has(l.text)) {
        ignored.push({ ...l, reason: 'pageHeader' });
        lines.splice(i, 1);
      }
    }
    ignored.sort((a, b) => a.page - b.page || a.line - b.line);
  }

  // Footnotes ("** text") can come after the lines that refer to them, so collect them first (IMP-11).
  const footnotes = new Map<string, string>();
  const body = lines.filter((l) => {
    const m = /^(\*+)\s*(.+)$/.exec(l.text);
    if (!m?.[1] || !m[2]) return true;
    footnotes.set(m[1], m[2].trim());
    return false;
  });

  const instructions: string[] = [];
  type Section = {
    name: string;
    weekdays: number[] | null;
    meals: { heading: MealHeading; lines: { page: number; text: string }[] }[];
  };
  const sections: Section[] = [{ name: DEFAULT_TEMPLATE_NAME, weekdays: null, meals: [] }];

  for (const l of body) {
    const days = weekdaysInHeading(l.text);
    if (days.length > 0) {
      sections.push({ name: l.text.replace(/:$/, '').trim(), weekdays: days, meals: [] });
      continue;
    }
    const heading = mealHeading(l.text);
    const section = sections[sections.length - 1] ?? sections[0];
    if (!section) continue;
    if (heading) {
      section.meals.push({ heading, lines: heading.rest ? [{ page: l.page, text: heading.rest }] : [] });
      continue;
    }
    const meal = section.meals[section.meals.length - 1];
    if (meal) meal.lines.push(l);
    else instructions.push(l.text); // before the first meal: general instructions (PLN-7)
  }

  const claimed = new Set(sections.flatMap((s) => s.weekdays ?? []));
  const templates: DayTemplate[] = sections
    .filter((s) => s.meals.length > 0)
    .map((s) => ({
      key: newKey(),
      name: s.name,
      weekdays: s.weekdays ?? [0, 1, 2, 3, 4, 5, 6].filter((d) => !claimed.has(d)),
      meals: s.meals.map((m): Meal => ({
        key: newKey(),
        name: m.heading.name,
        optional: m.heading.optional,
        allowEatenOut: /צהר/.test(m.heading.name), // CHK-14: lunch only by default
        components: m.lines.map((l) => {
          // "מנה עיקרית: עוף / דג": a label for the component, then its alternatives.
          const labelled = /^([^:\d/]{2,30}):\s*(.+)$/.exec(l.text);
          const head = labelled?.[1]?.trim();
          const label = head && head.split(' ').length <= 3 ? head : undefined;
          return {
            key: newKey(),
            ...(label ? { label } : {}),
            selection: { kind: 'chooseOne' as const },
            options: parseComponentLine(label && labelled?.[2] ? labelled[2] : l.text, l.page, newKey, footnotes),
          };
        }),
      })),
    }));

  let result = separateUnquantifiedParts(templates, newKey);
  result = expandListFootnotes(result, [...footnotes.values()], newKey);

  // A footnote no option refers to (OCR often drops the asterisks) is kept as an instruction, never lost.
  // So is a list footnote once its items replaced the option: it stays a rule of the plan.
  const used = new Set(
    result.flatMap((t) => t.meals.flatMap((m) => m.components.flatMap((c) => c.options.map((o) => o.footnote)))),
  );
  for (const [mark, text] of footnotes) if (!used.has(text)) instructions.push(`${mark} ${text}`);

  return { instructions, dayTemplates: result, ignored };
}

const allOptions = (ts: readonly DayTemplate[]) =>
  ts.flatMap((t, ti) =>
    t.meals.flatMap((m, mi) =>
      m.components.flatMap((c, ci) => c.options.map((option, oi) => ({ at: { t: ti, m: mi, c: ci, o: oi }, option }))),
    ),
  );

/** "1 cup cottage + vegetables": a part with no amount after the first is an item of its own (owner, DL-79). */
function separateUnquantifiedParts(ts: DayTemplate[], newKey: () => string): DayTemplate[] {
  let result = ts;
  for (;;) {
    const found = allOptions(result)
      .map(({ at, option }) => ({
        at,
        p: option.parts.findIndex((x, i) => i > 0 && x.quantity.kind === 'unquantified' && x.foodText !== ''),
      }))
      .find((x) => x.p > 0);
    if (!found) return result;
    // Unlimited amount is the plan's usual meaning for such a part, but it is a guess: shown for a look.
    result = separatePart(
      result,
      found.at,
      found.p,
      { component: newKey(), option: newKey() },
      { foodText: 'parsed', quantity: 'uncertain' },
    );
  }
}

/**
 * "cooked legumes**" with "** cooked legumes = a, b, c": one option per item (owner, DL-77). Tied by the asterisks, or, when
 * OCR lost them, by shared words: then only if every option it fits has the same food, and flagged for a look.
 */
function expandListFootnotes(ts: DayTemplate[], notes: readonly string[], newKey: () => string): DayTemplate[] {
  let result = ts;
  const made = new Set<string>(); // options that came from a list are never split again
  const expandWhere = (pick: (option: PlanOption) => { note: ListNote; sure: boolean } | null) => {
    for (;;) {
      const found = allOptions(result)
        .map((x) => ({ ...x, hit: x.option.parts.length === 1 && !made.has(x.option.key) ? pick(x.option) : null }))
        .find((x) => x.hit);
      if (!found?.hit) return;
      const options = expandOption(found.option, found.hit.note, newKey, found.hit.sure);
      for (const o of options) made.add(o.key);
      result = replaceOption(result, found.at, options);
    }
  };
  expandWhere((o) => {
    const note = o.footnote ? parseListNote(o.footnote) : null;
    return note ? { note, sure: true } : null;
  });

  for (const text of notes) {
    const note = parseListNote(text);
    if (!note) continue;
    const scored = allOptions(result)
      .filter(({ option }) => option.parts.length === 1 && !option.footnote)
      .filter(({ option }) => option.parts[0]?.quantity.kind === 'amount')
      .map(({ option }) => ({
        food: option.parts[0]?.foodText.trim() ?? '',
        score: sharedWords(option.parts[0]?.foodText ?? '', note.term),
      }))
      .filter((x) => x.score > 0);
    const best = Math.max(0, ...scored.map((x) => x.score));
    const foods = new Set(scored.filter((x) => x.score === best).map((x) => x.food));
    const [food] = foods;
    if (foods.size !== 1 || food === undefined) continue;
    expandWhere((o) =>
      !o.footnote && o.parts[0]?.quantity.kind === 'amount' && o.parts[0].foodText.trim() === food
        ? { note, sure: false }
        : null,
    );
  }
  return result;
}
