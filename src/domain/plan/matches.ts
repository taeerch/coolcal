/**
 * Remembered food matches (IMP-7, DL-97): a food the user linked to a part of a plan is linked again to a part with
 * the same words in the next import. The memory is read from the plan versions themselves, so it needs no store of
 * its own and is in every backup; the latest link of the same words wins. What the user added to the plan in force
 * on Today (alternatives, DL-91; a meal by portion, DL-96) is carried to the same places of a new import (DL-98).
 */
import { searchWords } from '../food/reference';
import type { Id } from '../shared/id';
import type { Component, DayTemplate, PlanOption, PlanVersion } from './plan';

/** The words of a part's food, as matched: case, points, quotes and final letters do not count. */
export const matchKey = (foodText: string): string => searchWords(foodText).join(' ');

/** Words → the food linked to them last, from every version given (drafts, final and deleted alike). */
export function rememberedMatches(
  versions: readonly Pick<PlanVersion, 'updatedAt' | 'dayTemplates'>[],
): ReadonlyMap<string, Id> {
  const matches = new Map<string, Id>();
  const byTime = [...versions].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  for (const version of byTime)
    for (const template of version.dayTemplates)
      for (const meal of template.meals)
        for (const component of meal.components)
          for (const option of component.options)
            for (const part of option.parts) {
              const key = matchKey(part.foodText);
              if (part.foodId && key !== '') matches.set(key, part.foodId);
            }
  return matches;
}

/** Links every part with no food to the food remembered for its words; `count` is how many were linked. */
export function applyMatches(
  templates: readonly DayTemplate[],
  matches: ReadonlyMap<string, Id>,
): { readonly templates: DayTemplate[]; readonly count: number } {
  let count = 0;
  const out = templates.map((template) => ({
    ...template,
    meals: template.meals.map((meal) => ({
      ...meal,
      components: meal.components.map((component) => ({
        ...component,
        options: component.options.map((option) => ({
          ...option,
          parts: option.parts.map((part) => {
            const foodId = part.foodId ? undefined : matches.get(matchKey(part.foodText));
            if (!foodId) return part;
            count++;
            return { ...part, foodId };
          }),
        })),
      })),
    })),
  }));
  return { templates: out, count };
}

/** An option as matched: the words of its parts, in order. */
const optionWords = (o: Pick<PlanOption, 'parts'>) => o.parts.map((p) => matchKey(p.foodText)).join(' + ');

/** The plan's own options of an item, by words (not the ones the user added). */
const planWords = (c: Component) => new Set(c.options.filter((o) => !o.addedOn).map(optionWords));

/**
 * Carries what the user added to the previous plan into a new import (owner, DL-98): a meal marked "by portion"
 * (DL-96), and the alternatives added on Today with their kind (DL-91, DL-92). A new day template takes from the old
 * one that shares a weekday; a meal from the meal of the same name; an item from the item that shares one of the
 * plan's own options. An alternative already in the item is not added twice; nothing else is changed.
 */
export function carryOver(
  templates: readonly DayTemplate[],
  previous: readonly DayTemplate[],
  newKey: () => string,
): { readonly templates: DayTemplate[]; readonly alternatives: number; readonly byPortion: number } {
  let alternatives = 0;
  let byPortion = 0;
  const out = templates.map((template) => {
    const old = previous.find((p) => p.weekdays.some((d) => template.weekdays.includes(d)));
    if (!old) return template;
    return {
      ...template,
      meals: template.meals.map((meal) => {
        const oldMeal = old.meals.find((m) => matchKey(m.name) === matchKey(meal.name) && matchKey(m.name) !== '');
        if (!oldMeal) return meal;
        const portion = oldMeal.byPortion === true && meal.byPortion !== true;
        if (portion) byPortion++;
        return {
          ...meal,
          ...(portion && { byPortion: true }),
          components: meal.components.map((component) => {
            const words = planWords(component);
            const oldItem = oldMeal.components.find((c) => [...planWords(c)].some((w) => w !== '' && words.has(w)));
            if (!oldItem) return component;
            const have = new Set(component.options.map(optionWords));
            const added = oldItem.options.filter((o) => o.addedOn && !have.has(optionWords(o)));
            if (added.length === 0) return component;
            alternatives += added.length;
            const category = component.category ?? oldItem.category;
            return {
              ...component,
              ...(category && { category }),
              options: [...component.options, ...added.map((o) => ({ ...o, key: newKey() }))],
            };
          }),
        };
      }),
    };
  });
  return { templates: out, alternatives, byPortion };
}
