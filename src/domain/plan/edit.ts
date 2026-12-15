/**
 * Pure edits on a draft's day templates, for the plan screen that is also its editor (PLN-1, IMP-5, IMP-6, DL-74).
 * Every function returns a new tree; nothing is changed in place. Positions are array indexes.
 */
import type { Quantity } from '../units/quantity';
import type {
  Component,
  ComponentCategory,
  Confidence,
  DayTemplate,
  Meal,
  OptionPart,
  PlanOption,
  PlanProblem,
  PlanProblemCode,
} from './plan';

export interface OptionAt {
  readonly t: number;
  readonly m: number;
  readonly c: number;
  readonly o: number;
}

export const replaceAt = <T>(list: readonly T[], i: number, fn: (item: T) => T): T[] =>
  list.map((item, j) => (j === i ? fn(item) : item));
export const removeAt = <T>(list: readonly T[], i: number): T[] => list.filter((_, j) => j !== i);

export const editTemplate = (ts: readonly DayTemplate[], t: number, fn: (x: DayTemplate) => DayTemplate) =>
  replaceAt(ts, t, fn);
export const editMeal = (ts: readonly DayTemplate[], t: number, m: number, fn: (x: Meal) => Meal) =>
  editTemplate(ts, t, (x) => ({ ...x, meals: replaceAt(x.meals, m, fn) }));
export const editComponent = (
  ts: readonly DayTemplate[],
  t: number,
  m: number,
  c: number,
  fn: (x: Component) => Component,
) => editMeal(ts, t, m, (x) => ({ ...x, components: replaceAt(x.components, c, fn) }));
export const editOption = (ts: readonly DayTemplate[], at: OptionAt, fn: (x: PlanOption) => PlanOption) =>
  editComponent(ts, at.t, at.m, at.c, (x) => ({ ...x, options: replaceAt(x.options, at.o, fn) }));

/** Marks fields of an option as checked by the user; with no fields given, all of them (IMP-6). */
export function confirmFields(option: PlanOption, fields?: readonly string[]): PlanOption {
  if (!option.importInfo) return option;
  const confidence: Record<string, Confidence> = { ...option.importInfo.confidence };
  for (const f of fields ?? Object.keys(confidence)) confidence[f] = 'parsed';
  return { ...option, importInfo: { ...option.importInfo, confidence } };
}

/** The worst confidence left on an option: what the review screen flags. */
export function optionConfidence(option: PlanOption): Confidence {
  const values = Object.values(option.importInfo?.confidence ?? {});
  return values.includes('missing') ? 'missing' : values.includes('uncertain') ? 'uncertain' : 'parsed';
}

export function setPart(option: PlanOption, p: number, part: OptionPart, field: 'foodText' | 'quantity'): PlanOption {
  return confirmFields({ ...option, parts: replaceAt(option.parts, p, () => part) }, [field]);
}

const NO_AMOUNT: Quantity = { kind: 'unquantified' };

export const newOption = (key: string): PlanOption => ({
  key,
  parts: [{ foodText: '', quantity: NO_AMOUNT }],
  constraints: [],
});
export const newComponent = (key: string, optionKey: string): Component => ({
  key,
  selection: { kind: 'chooseOne' },
  options: [newOption(optionKey)],
});
export const newMeal = (key: string, name: string, componentKey: string, optionKey: string): Meal => ({
  key,
  name,
  optional: false,
  allowEatenOut: false,
  components: [newComponent(componentKey, optionKey)],
});

/** Gives weekday `day` to template `t` and takes it from any other template, so a day is never covered twice (PLN-10). */
export function toggleWeekday(ts: readonly DayTemplate[], t: number, day: number): DayTemplate[] {
  const has = ts[t]?.weekdays.includes(day) ?? false;
  return ts.map((x, i) => {
    if (i === t) {
      const weekdays = has ? x.weekdays.filter((d) => d !== day) : [...x.weekdays, day].sort((a, b) => a - b);
      return { ...x, weekdays };
    }
    return has ? x : { ...x, weekdays: x.weekdays.filter((d) => d !== day) };
  });
}

/** How many options still need a look, for the summary at the top of a draft (IMP-6). */
export function reviewCounts(ts: readonly DayTemplate[]): { uncertain: number; missing: number } {
  let uncertain = 0;
  let missing = 0;
  for (const t of ts)
    for (const m of t.meals)
      for (const c of m.components)
        for (const o of c.options) {
          const level = optionConfidence(o);
          if (level === 'missing') missing++;
          else if (level === 'uncertain') uncertain++;
        }
  return { uncertain, missing };
}

/** Where an option is, by its key (DL-31: keys stay the same in a copy), or undefined. */
export function locateOption(ts: readonly DayTemplate[], key: string): OptionAt | undefined {
  for (const [t, template] of ts.entries())
    for (const [m, meal] of template.meals.entries())
      for (const [c, component] of meal.components.entries()) {
        const o = component.options.findIndex((x) => x.key === key);
        if (o >= 0) return { t, m, c, o };
      }
  return undefined;
}

// ---- Twins: the same item on another day type (owner, DL-78) ----

const content = (o: PlanOption) =>
  JSON.stringify([o.parts, o.constraints, o.note ?? null, o.footnote ?? null, o.importInfo?.confidence ?? null]);

/**
 * The same option on the other day types: in a meal of the same name, with the same content. A Friday menu
 * that repeats most of the week's meals then needs each fix once. At most one twin per day type.
 */
export function twinsOf(ts: readonly DayTemplate[], at: OptionAt): OptionAt[] {
  const meal = ts[at.t]?.meals[at.m];
  const option = meal?.components[at.c]?.options[at.o];
  if (!meal || !option) return [];
  const name = meal.name.trim();
  const same = content(option);
  const twins: OptionAt[] = [];
  ts.forEach((template, t) => {
    if (t === at.t) return;
    for (const [m, other] of template.meals.entries()) {
      if (other.name.trim() !== name) continue;
      for (const [c, component] of other.components.entries()) {
        const o = component.options.findIndex((x) => content(x) === same);
        if (o >= 0) {
          twins.push({ t, m, c, o });
          return;
        }
      }
    }
  });
  return twins;
}

/** Applies an edit at an option and, when `linked`, at its twins (found before the edit changes it). */
export function editLinked(
  ts: readonly DayTemplate[],
  at: OptionAt,
  linked: boolean,
  fn: (ts: DayTemplate[], at: OptionAt) => DayTemplate[],
): DayTemplate[] {
  const twins = linked ? twinsOf(ts, at) : [];
  // Twins are on other day types, so an edit at one never moves the others.
  return [at, ...twins].reduce((acc, place) => fn(acc, place), [...ts]);
}

/** Replaces an option by several (e.g. a footnote's list), in its place. */
export const replaceOption = (ts: readonly DayTemplate[], at: OptionAt, options: readonly PlanOption[]) =>
  editComponent(ts, at.t, at.m, at.c, (x) => ({
    ...x,
    options: [...x.options.slice(0, at.o), ...options, ...x.options.slice(at.o + 1)],
  }));

/**
 * Takes part `p` out of a composite option into an item of its own, right after this one: "cottage + vegetables"
 * means vegetables on top of the portion, not as part of it (owner, DL-79). The meal gets that item once.
 */
export function separatePart(
  ts: readonly DayTemplate[],
  at: OptionAt,
  p: number,
  keys: { component: string; option: string },
  confidence?: Readonly<Record<string, Confidence>>,
): DayTemplate[] {
  const option = ts[at.t]?.meals[at.m]?.components[at.c]?.options[at.o];
  const part = option?.parts[p];
  if (!option || !part || option.parts.length < 2) return [...ts];
  const without = editOption(ts, at, (o) => {
    const parts = removeAt(o.parts, p);
    if (!o.importInfo) return { ...o, parts };
    // The part taken out may have been what was flagged; what is left is judged by itself again.
    const rest = { ...o.importInfo.confidence };
    const restHasAmounts = parts.every((x) => x.quantity.kind !== 'unquantified');
    if (rest.quantity === 'missing' && part.quantity.kind === 'unquantified' && restHasAmounts)
      rest.quantity = 'parsed';
    return { ...o, parts, importInfo: { ...o.importInfo, confidence: rest } };
  });
  const food = part.foodText.trim();
  const meal = without[at.t]?.meals[at.m];
  const exists = meal?.components.some(
    (c) =>
      c.options.length === 1 && c.options[0]?.parts.length === 1 && c.options[0].parts[0]?.foodText.trim() === food,
  );
  if (exists) return without;
  const separate: Component = {
    key: keys.component,
    selection: { kind: 'chooseOne' },
    options: [
      {
        key: keys.option,
        parts: [part],
        constraints: [],
        ...(confidence && option.importInfo
          ? { importInfo: { ...option.importInfo, confidence: { ...confidence } } }
          : {}),
      },
    ],
  };
  return editMeal(without, at.t, at.m, (x) => ({
    ...x,
    components: [...x.components.slice(0, at.c + 1), separate, ...x.components.slice(at.c + 1)],
  }));
}

/** Where the problems that stop activation are, with the first reason at each place, to mark them (owner, DL-80). */
export interface ProblemPlaces {
  readonly options: ReadonlyMap<string, PlanProblemCode>;
  readonly meals: ReadonlyMap<string, PlanProblemCode>;
  /** Problems of a day type itself (name, no meals), by its index */
  readonly templates: ReadonlyMap<number, PlanProblemCode>;
  /** Weekdays covered by no day type, or by two */
  readonly weekdays: readonly { readonly code: PlanProblemCode; readonly day: number }[];
  /** The first place, to jump to */
  readonly first?:
    | { readonly kind: 'option'; readonly key: string }
    | { readonly kind: 'meal'; readonly key: string }
    | { readonly kind: 'template'; readonly t: number };
}

export function problemPlaces(ts: readonly DayTemplate[], problems: readonly PlanProblem[]): ProblemPlaces {
  const options = new Map<string, PlanProblemCode>();
  const meals = new Map<string, PlanProblemCode>();
  const templates = new Map<number, PlanProblemCode>();
  const weekdays: { code: PlanProblemCode; day: number }[] = [];
  let first: ProblemPlaces['first'];
  const note = <K>(map: Map<K, PlanProblemCode>, key: K, code: PlanProblemCode) => {
    if (!map.has(key)) map.set(key, code);
  };
  for (const problem of problems) {
    const weekday = /^weekday:(\d)$/.exec(problem.at);
    if (weekday) {
      weekdays.push({ code: problem.code, day: Number(weekday[1]) });
      first ??= { kind: 'template', t: 0 };
      continue;
    }
    const path = /^t(\d+)(?:\.m(\d+))?(?:\.c(\d+))?(?:\.o(\d+))?/.exec(problem.at);
    if (!path) continue;
    const t = Number(path[1]);
    const meal = path[2] !== undefined ? ts[t]?.meals[Number(path[2])] : undefined;
    const component = path[3] !== undefined ? meal?.components[Number(path[3])] : undefined;
    // A problem with an item as a whole is shown on its first option; with no options, on the meal.
    const option = component?.options[path[4] !== undefined ? Number(path[4]) : 0];
    if (option) {
      note(options, option.key, problem.code);
      first ??= { kind: 'option', key: option.key };
    } else if (meal) {
      note(meals, meal.key, problem.code);
      first ??= { kind: 'meal', key: meal.key };
    } else {
      note(templates, t, problem.code);
      first ??= { kind: 'template', t };
    }
  }
  return { options, meals, templates, weekdays, ...(first ? { first } : {}) };
}

/** The next option to look at: the first "missing" one, else the first "uncertain" one (IMP-6). */
export function firstFlagged(ts: readonly DayTemplate[]): string | undefined {
  const options = ts.flatMap((t) => t.meals.flatMap((m) => m.components.flatMap((c) => c.options)));
  return (
    options.find((o) => optionConfidence(o) === 'missing') ?? options.find((o) => optionConfidence(o) === 'uncertain')
  )?.key;
}

// ---- Alternatives added on Today (owner, DL-91) ----

const optionsContent = (c: Component) => JSON.stringify(c.options.map(content));

/**
 * Adds an option at the end of an item (by keys) and of the same item on the other day types: in a meal of the
 * same name, with the same options. `category`: the kind of part the item is, set on it too (DL-92).
 * undefined: the item is not there.
 */
export function addAlternative(
  ts: readonly DayTemplate[],
  where: { readonly templateKey: string; readonly mealKey: string; readonly componentKey: string },
  option: PlanOption,
  category?: ComponentCategory,
): DayTemplate[] | undefined {
  const template = ts.find((x) => x.key === where.templateKey);
  const meal = template?.meals.find((m) => m.key === where.mealKey);
  const component = meal?.components.find((c) => c.key === where.componentKey);
  if (!meal || !component) return undefined;
  const name = meal.name.trim();
  const same = optionsContent(component);
  return ts.map((x) => ({
    ...x,
    meals: x.meals.map((m) => {
      const here = x.key === where.templateKey && m.key === where.mealKey;
      if (!here && (x.key === where.templateKey || m.name.trim() !== name)) return m;
      let added = false;
      return {
        ...m,
        components: m.components.map((c) => {
          const match = here ? c.key === where.componentKey : optionsContent(c) === same;
          if (!match || added || c.options.some((o) => o.key === option.key)) return c;
          added = true;
          return { ...c, options: [...c.options, option], ...(category && { category }) };
        }),
      };
    }),
  }));
}
