/**
 * Remembered food matches (IMP-7, DL-97): a food the user linked to a part of a plan is linked again to a part with
 * the same words in the next import. The memory is read from the plan versions themselves, so it needs no store of
 * its own and is in every backup; the latest link of the same words wins. Links only: a new import keeps exactly
 * its own menu (owner, DL-99).
 */
import { searchWords } from '../food/reference';
import type { Id } from '../shared/id';
import type { DayTemplate, PlanVersion } from './plan';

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

// ---- The same food in several meals (owner, DL-105) ----

const partsOf = (templates: readonly DayTemplate[]) =>
  templates.flatMap((t) => t.meals.flatMap((m) => m.components.flatMap((c) => c.options.flatMap((o) => o.parts))));

/**
 * A product linked to (or unlinked from) one part goes to every part of the menu with the same food words that had
 * what this one had before: no product, or the same product. A part linked to another product keeps it. Each part
 * keeps its own amount ("a can" at dinner, "2 cans" at lunch): the values per can are the product's.
 */
export function linkSameFood(
  templates: readonly DayTemplate[],
  foodText: string,
  before: Id | undefined,
  after: Id | undefined,
): { readonly templates: DayTemplate[]; readonly count: number } {
  const key = matchKey(foodText);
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
            if (key === '' || before === after || part.foodId !== before || matchKey(part.foodText) !== key) {
              return part;
            }
            count++;
            if (after) return { ...part, foodId: after };
            const rest: { -readonly [K in keyof typeof part]: (typeof part)[K] } = { ...part };
            delete rest.foodId;
            return rest;
          }),
        })),
      })),
    })),
  }));
  return { templates: out, count };
}

/** How many parts of the menu with these food words are linked to this product (the part itself included). */
export function sameFoodCount(templates: readonly DayTemplate[], foodText: string, foodId: Id): number {
  const key = matchKey(foodText);
  return partsOf(templates).filter((p) => p.foodId === foodId && key !== '' && matchKey(p.foodText) === key).length;
}

/** A product already linked to these food words elsewhere in the menu, to offer for a part that has none. */
export function sameFoodLinked(templates: readonly DayTemplate[], foodText: string): Id | undefined {
  const key = matchKey(foodText);
  if (key === '') return undefined;
  return partsOf(templates).find((p) => p.foodId && matchKey(p.foodText) === key)?.foodId;
}
