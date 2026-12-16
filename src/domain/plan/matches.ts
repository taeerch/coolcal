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
