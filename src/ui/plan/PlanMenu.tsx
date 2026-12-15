/**
 * A plan shown as a menu: day types, meals, and each item's options (PLN-4). The same view is the editor
 * (owner, DL-74): every option is a button, and the screen that uses it decides what a tap does and what opens
 * under the item.
 */
import { Fragment, type ReactNode } from 'react';
import { optionConfidence, type OptionAt, type ProblemPlaces } from '../../domain/plan/edit';
import type { DayTemplate, Meal, PlanOption, PlanProblemCode } from '../../domain/plan/plan';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
import { formatOption } from './format';

export const optionDomId = (key: string) => `opt-${key}`;
export const weekdayShortKey = (d: number) => `weekdayShort.${d}` as MessageKey;

export interface PlanMenuProps {
  readonly templates: readonly DayTemplate[];
  readonly shown: number;
  readonly onShow: (index: number) => void;
  /** Mark the options the import was unsure about (drafts only) */
  readonly flags?: boolean;
  readonly onOption?: (at: OptionAt, option: PlanOption) => void;
  /** The option whose editor is open, under its item */
  readonly openKey?: string | undefined;
  readonly editor?: (at: OptionAt, option: PlanOption) => ReactNode;
  /** Shown next to the day type's weekdays, e.g. its edit button */
  readonly templateTools?: ReactNode;
  /** Shown next to a meal's name, e.g. its edit button and editor */
  readonly mealTools?: (mealIndex: number, meal: Meal) => ReactNode;
  /** Shown after the meals, e.g. "add a meal" */
  readonly footer?: ReactNode;
  /** What stops activation, marked in red (owner, DL-80) */
  readonly blocking?: ProblemPlaces | undefined;
}

const red = (on: boolean | undefined) => (on ? ' blocking' : '');

const PROBLEM_KEYS = new Set<PlanProblemCode>([
  'noTemplates',
  'weekdayNotCovered',
  'weekdayTwice',
  'noMeals',
  'emptyName',
  'noComponents',
  'noOptions',
  'noParts',
  'emptyFoodText',
  'badQuantity',
  'missingField',
]);

/** A problem in a few words, next to the red mark: colour is never the only sign. */
function Reason({ code, day }: { code: PlanProblemCode | undefined; day?: number }) {
  const { t } = useI18n();
  if (code === undefined) return null;
  const text = PROBLEM_KEYS.has(code)
    ? t(`problem.${code}` as MessageKey, day !== undefined ? { day: t(`weekday.${day}` as MessageKey) } : undefined)
    : t('problem.other');
  return <span className="reason">{text}</span>;
}

/** Whether a day type holds anything that stops activation, to mark its chip. */
function templateBlocked(template: DayTemplate, i: number, b: ProblemPlaces): boolean {
  return (
    b.templates.has(i) ||
    template.meals.some(
      (m) => b.meals.has(m.key) || m.components.some((c) => c.options.some((o) => b.options.has(o.key))),
    )
  );
}

export function PlanMenu(props: PlanMenuProps) {
  const { t, num } = useI18n();
  const { templates, shown, onShow, flags = false, onOption, openKey, editor, blocking } = props;
  const template = templates[shown];
  const days = template?.weekdays.map((d) => t(weekdayShortKey(d))).join(' ') ?? '';

  return (
    <div className="plan-menu">
      {templates.length > 1 && (
        <div className="chips" role="group" aria-label={t('plan.dayTypes')}>
          {templates.map((x, i) => (
            <button
              key={x.key}
              type="button"
              className={`chip${red(blocking && templateBlocked(x, i, blocking))}`}
              aria-pressed={i === shown}
              onClick={() => onShow(i)}
            >
              {x.name || t('review.template')}
            </button>
          ))}
        </div>
      )}
      <div
        className={`template-line${red(blocking && (blocking.weekdays.length > 0 || blocking.templates.has(shown)))}`}
      >
        <span className="muted">{days ? t('plan.days', { days }) : t('plan.noDays')}</span>
        <Reason code={blocking?.templates.get(shown)} />
        {blocking?.weekdays.map((w) => (
          <Reason key={`${w.code}-${w.day}`} code={w.code} day={w.day} />
        ))}
        {props.templateTools}
      </div>

      {template?.meals.map((meal, mi) => (
        <section
          key={meal.key}
          className={`meal-view${red(blocking?.meals.has(meal.key))}`}
          aria-label={meal.name || t('review.mealName')}
        >
          <div className="meal-head">
            <h3>
              {meal.name || t('review.mealName')}
              {meal.optional && <span className="muted"> · {t('plan.optionalMeal')}</span>}
              {meal.byPortion && <span className="muted"> · {t('plan.byPortionMeal')}</span>}
            </h3>
            {props.mealTools?.(mi, meal)}
          </div>
          <Reason code={blocking?.meals.get(meal.key)} />
          <ul className="items">
            {meal.components.map((component, ci) => {
              const open = component.options.findIndex((o) => o.key === openKey);
              const openOption = component.options[open];
              return (
                <li key={component.key}>
                  <p className="item-line">
                    {component.label && <strong>{component.label}: </strong>}
                    {component.options.map((option, oi) => {
                      const level = flags ? optionConfidence(option) : 'parsed';
                      const problem = blocking?.options.get(option.key);
                      const text = formatOption(option, t, num);
                      const at = { t: shown, m: mi, c: ci, o: oi };
                      return (
                        <Fragment key={option.key}>
                          {oi > 0 && <span className="or"> {t('plan.or')} </span>}
                          {onOption ? (
                            <button
                              type="button"
                              id={optionDomId(option.key)}
                              className={`option-chip ${level}${red(problem !== undefined)}`}
                              aria-expanded={option.key === openKey}
                              onClick={() => onOption(at, option)}
                            >
                              {text}
                              {level !== 'parsed' && ' '}
                              {level !== 'parsed' && (
                                <span className={`badge ${level}`}>
                                  {t(level === 'missing' ? 'review.badge.missing' : 'review.badge.uncertain')}
                                </span>
                              )}
                              {/* "missing" already has its badge */}
                              {problem !== undefined && problem !== 'missingField' && ' '}
                              {problem !== 'missingField' && <Reason code={problem} />}
                              {option.addedOn && <span className="muted"> · {t('today.addedByYou')}</span>}
                            </button>
                          ) : (
                            <span>
                              {text}
                              {option.addedOn && <span className="muted"> · {t('today.addedByYou')}</span>}
                            </span>
                          )}
                        </Fragment>
                      );
                    })}
                  </p>
                  {openOption && editor?.({ t: shown, m: mi, c: ci, o: open }, openOption)}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {props.footer}
    </div>
  );
}
