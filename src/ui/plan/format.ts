/** How plan quantities and constraints read on screen (PLN-12): as written, never converted. */
import type { Constraint, OptionPart, PlanOption } from '../../domain/plan/plan';
import type { Amount, Quantity } from '../../domain/units/quantity';
import type { MessageKey } from '../i18n/messages';

type T = (key: MessageKey, vars?: Readonly<Record<string, string | number>>) => string;
type Num = (n: number, maxFractionDigits?: number) => string;

export function formatAmount(a: Amount, t: T, num: Num): string {
  switch (a.kind) {
    case 'exact':
      return num(a.value, 2);
    case 'range':
      return `${num(a.min, 2)}–${num(a.max, 2)}`;
    case 'atLeast':
      return t('qty.show.atLeast', { n: num(a.min, 2) });
    case 'upTo':
      return t('qty.show.upTo', { n: num(a.max, 2) });
  }
}

/** Common Hebrew unit words, singular and plural: "1 פרוסה" but "3 פרוסות" after + (CHK-15). */
const HEBREW_UNIT_FORMS: readonly (readonly [string, string])[] = [
  ['פרוסה', 'פרוסות'],
  ['יחידה', 'יחידות'],
  ['חתיכה', 'חתיכות'],
  ['כף', 'כפות'],
  ['כפית', 'כפיות'],
  ['כוס', 'כוסות'],
  ['קופסה', 'קופסאות'],
  ['גביע', 'גביעים'],
  ['ביצה', 'ביצים'],
];

/** The unit word in the number the amount needs; unknown words stay as the plan wrote them. */
export function unitLabel(label: string, amount: Amount): string {
  const one = amount.kind === 'exact' && amount.value === 1;
  for (const [singular, plural] of HEBREW_UNIT_FORMS) {
    if (label === singular || label === plural) return one ? singular : plural;
  }
  return label;
}

export function formatQuantity(q: Quantity, t: T, num: Num): string {
  if (q.kind === 'unlimited') return t('qty.show.unlimited');
  if (q.kind === 'unquantified') return q.text?.trim() || t('qty.show.none');
  const unit =
    q.unit.kind === 'g' ? t('qty.show.g') : q.unit.kind === 'ml' ? t('qty.show.ml') : unitLabel(q.unit.label, q.amount);
  return `${formatAmount(q.amount, t, num)} ${unit}`;
}

/** One part as a line of the plan: "2 slices bread", "portion chicken", "vegetables (free)". */
export function formatPart(part: OptionPart, t: T, num: Num): string {
  const q = part.quantity;
  if (q.kind === 'unlimited') return `${part.foodText} (${t('qty.show.unlimited')})`;
  if (q.kind === 'unquantified') return q.text?.trim() ? `${q.text.trim()} ${part.foodText}` : part.foodText;
  // "3 eggs": when the counted word is the food itself, say it once.
  if (q.unit.kind === 'piece' && part.foodText.startsWith(q.unit.label))
    return `${formatAmount(q.amount, t, num)} ${part.foodText}`;
  return `${formatQuantity(q, t, num)} ${part.foodText}`;
}

export function formatConstraint(c: Constraint, t: T): string {
  if (c.kind === 'maxKcalPerItem') return t('constraint.maxKcal', { kcal: c.kcal });
  if (c.kind === 'minProteinPerItem')
    return t(c.preferred ? 'constraint.minProteinPreferred' : 'constraint.minProtein', { grams: c.grams });
  if (c.kind === 'frequency')
    return t(c.per === 'week' ? 'constraint.perWeek' : 'constraint.perDay', { times: c.times });
  return c.text;
}

/** One option as a line of the plan: its parts joined with "+", then its limits; "(empty)" for a new one. */
export function formatOption(option: PlanOption, t: T, num: Num): string {
  const parts = option.parts
    .map((p) => formatPart(p, t, num).trim())
    .filter((s) => s !== '')
    .join(' + ');
  if (!parts) return t('plan.emptyOption');
  return [parts, ...option.constraints.map((c) => `(${formatConstraint(c, t)})`)].join(' ');
}
