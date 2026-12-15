/**
 * Pure edits on a draft's day templates, for the review screen that is also the plan editor (PLN-1, IMP-5, IMP-6).
 * Every function returns a new tree; nothing is changed in place. Positions are array indexes.
 */
import type { Quantity } from '../units/quantity';
import type { Component, Confidence, DayTemplate, Meal, OptionPart, PlanOption } from './plan';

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

/** How many options still need a look, for the summary at the top of the review screen (IMP-6). */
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
