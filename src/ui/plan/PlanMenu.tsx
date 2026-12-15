/**
 * A plan shown as a menu: day types, meals, and each item's options (PLN-4). The same view is the editor
 * (owner, DL-74): every option is a button, and the screen that uses it decides what a tap does and what opens
 * under the item.
 */
import { Fragment, type ReactNode } from 'react';
import { optionConfidence, type OptionAt } from '../../domain/plan/edit';
import type { DayTemplate, Meal, PlanOption } from '../../domain/plan/plan';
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
}

export function PlanMenu(props: PlanMenuProps) {
  const { t, num } = useI18n();
  const { templates, shown, onShow, flags = false, onOption, openKey, editor } = props;
  const template = templates[shown];
  const days = template?.weekdays.map((d) => t(weekdayShortKey(d))).join(' ') ?? '';

  return (
    <div className="plan-menu">
      {templates.length > 1 && (
        <div className="chips" role="group" aria-label={t('plan.dayTypes')}>
          {templates.map((x, i) => (
            <button key={x.key} type="button" className="chip" aria-pressed={i === shown} onClick={() => onShow(i)}>
              {x.name || t('review.template')}
            </button>
          ))}
        </div>
      )}
      <div className="template-line">
        <span className="muted">{days ? t('plan.days', { days }) : t('plan.noDays')}</span>
        {props.templateTools}
      </div>

      {template?.meals.map((meal, mi) => (
        <section key={meal.key} className="meal-view" aria-label={meal.name || t('review.mealName')}>
          <div className="meal-head">
            <h3>
              {meal.name || t('review.mealName')}
              {meal.optional && <span className="muted"> · {t('plan.optionalMeal')}</span>}
            </h3>
            {props.mealTools?.(mi, meal)}
          </div>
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
                      const text = formatOption(option, t, num);
                      const at = { t: shown, m: mi, c: ci, o: oi };
                      return (
                        <Fragment key={option.key}>
                          {oi > 0 && <span className="or"> {t('plan.or')} </span>}
                          {onOption ? (
                            <button
                              type="button"
                              id={optionDomId(option.key)}
                              className={`option-chip ${level}`}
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
                            </button>
                          ) : (
                            <span>{text}</span>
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
