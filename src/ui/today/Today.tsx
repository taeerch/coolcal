/**
 * Today: the day's meals from the plan in force, as a checklist (CHK-1, CHK-2, CHK-6, CHK-7, CHK-14, CHK-15).
 * One tap on an option logs it at the plan's amount; tapping again removes it. Options with an amount have
 * − / + beside them; ranges and bounds show only − / +. Earlier days can be filled in.
 */
import { useCallback, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import type { DayView, OptionRef } from '../../application/usecases/diary';
import {
  componentUse,
  mealEntries,
  mealState,
  optionEntries,
  otherEntries,
  outsidePlan,
  type MealState,
  additions,
  substitutions,
} from '../../domain/diary/diary';
import { roundNutrient, sumNutrients } from '../../domain/nutrition/nutrients';
import type { Component, Meal, PlanOption } from '../../domain/plan/plan';
import { addDays, type DiaryDay } from '../../domain/shared/diaryDay';
import { hasStepper, replacesCheckbox } from '../../domain/units/stepper';
import { useQuery, useServices } from '../app/services';
import { WaterCard } from './WaterCard';
import { AddFoodButton, OutsideRow, SnacksCard } from './OutsidePlan';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
import { formatAmount, formatOption, formatPart, formatQuantity } from '../plan/format';

/** DAT-5: shown on Today when the last backup is older than the reminder interval. */
function BackupReminder() {
  const { t } = useI18n();
  const { backup } = useServices();
  const status = useQuery(
    ['settings'],
    useCallback(() => backup.status(), [backup]),
  );
  if (status.status !== 'ready' || !status.data.due) return null;
  return (
    <div className="reminder" role="status">
      <span>{status.data.lastBackupAt ? t('reminder.due') : t('reminder.never')}</span>
      <Link href="/settings/backup">{t('reminder.action')}</Link>
    </div>
  );
}

function SettingsLink() {
  const { t } = useI18n();
  return (
    <Link href="/settings" className="icon-link" aria-label={t('settings.title')}>
      <svg viewBox="-12 -12 24 24" width="26" height="26" aria-hidden="true" focusable="false">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <rect
            key={deg}
            x="-1.7"
            y="-10.5"
            width="3.4"
            height="4.5"
            rx="0.8"
            fill="currentColor"
            transform={`rotate(${deg})`}
          />
        ))}
        <circle r="6.2" fill="none" stroke="currentColor" strokeWidth="3.2" />
      </svg>
    </Link>
  );
}

export function Today() {
  const { t, locale } = useI18n();
  const { diary } = useServices();
  // undefined = the current diary day, which moves at the day-start hour by itself
  const [day, setDay] = useState<DiaryDay | undefined>(undefined);
  const view = useQuery(
    ['diary', 'plan'],
    useCallback(() => diary.day(day), [diary, day]),
  );

  const data = view.status === 'ready' ? view.data : undefined;
  const isToday = !data || data.day === data.today;
  const dateLabel = data
    ? new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(
        new Date(`${data.day}T12:00:00Z`),
      )
    : '';

  return (
    <section className="screen today">
      <header className="screen-header">
        <h1>{isToday ? t('nav.today') : dateLabel}</h1>
        <SettingsLink />
      </header>
      <BackupReminder />
      {data && (
        <nav className="day-nav" aria-label={t('today.days')}>
          <button type="button" className="secondary small" onClick={() => setDay(addDays(data.day, -1))}>
            {t('today.prevDay')}
          </button>
          {isToday ? (
            <span className="muted">{dateLabel}</span>
          ) : (
            <button type="button" className="link-button" onClick={() => setDay(undefined)}>
              {t('today.backToToday')}
            </button>
          )}
          <button
            type="button"
            className="secondary small"
            disabled={isToday}
            onClick={() => {
              const next = addDays(data.day, 1);
              setDay(next >= data.today ? undefined : next);
            }}
          >
            {t('today.nextDay')}
          </button>
        </nav>
      )}
      {view.status === 'loading' && <p className="muted">{t('loading')}</p>}
      {view.status === 'error' && <p role="alert">{t('error.generic')}</p>}
      {data && <WaterCard day={data.day} />}
      {data && <DayBody view={data} />}
      {data && <SnacksCard day={data.day} entries={data.entries} />}
    </section>
  );
}

const STATE_LABEL: Partial<Record<MealState, MessageKey>> = {
  partial: 'today.state.partial',
  complete: 'today.state.complete',
  skipped: 'today.state.skipped',
  eatenOut: 'today.state.eatenOut',
  skippedAuto: 'today.state.skippedAuto',
  notNeeded: 'today.state.notNeeded',
};

function DayBody({ view }: { view: DayView }) {
  const { t } = useI18n();
  if (!view.plan)
    return (
      <>
        <div className="panel">
          <p>{t('today.noPlan')}</p>
          <Link href="/plan" className="row-link">
            {t('today.toPlan')}
          </Link>
        </div>
        {/* Logged under a plan that was deleted since (DL-73): still there, and still removable. */}
        {view.entries.length > 0 && <OtherEntries view={view} entries={view.entries} />}
      </>
    );
  const meals = view.plan.template?.meals ?? [];
  const dayInfo = { ended: view.day < view.today, hasEntries: view.entries.length > 0 };
  const states = meals.map((m) => mealState(m, view.entries, view.skippedMeals.includes(m.key), dayInfo));
  const done = states.filter((s) => s === 'complete' || s === 'eatenOut' || s === 'skipped').length;
  const others = otherEntries(view.entries, meals);

  return (
    <>
      {!view.plan.template ? (
        <p className="panel">{t('today.noTemplate')}</p>
      ) : (
        <div className="day-summary" role="status">
          <strong>{t('today.progress', { done, total: meals.length })}</strong>
          <DayTotals entries={view.entries} />
        </div>
      )}
      {meals.map((meal, i) => (
        <MealCard key={meal.key} meal={meal} state={states[i] ?? 'notStarted'} view={view} />
      ))}
      {others.length > 0 && <OtherEntries view={view} entries={others} />}
    </>
  );
}

function MealCard({ meal, state, view }: { meal: Meal; state: MealState; view: DayView }) {
  const { t } = useI18n();
  const { diary } = useServices();
  const mine = mealEntries(view.entries, meal.key);
  const label = STATE_LABEL[state];
  const nothingLogged = mine.length === 0;
  const hidden = state === 'skipped' || state === 'eatenOut';

  return (
    <section className={`panel meal-card ${state}`} aria-labelledby={`meal-${meal.key}`}>
      <div className="meal-card-head">
        <h2 id={`meal-${meal.key}`}>
          {meal.name}
          {meal.optional && <span className="muted"> · {t('plan.optionalMeal')}</span>}
        </h2>
        {label && <span className={`state ${state}`}>{t(label)}</span>}
      </div>
      {meal.allowEatenOut && (nothingLogged || state === 'eatenOut') && (
        <label className="check">
          <input
            type="checkbox"
            checked={state === 'eatenOut'}
            onChange={() => void diary.toggleEatenOut(view.day, meal.key)}
          />
          {t('today.eatenOut')}
        </label>
      )}
      {state === 'eatenOut' && <p className="muted">{t('today.eatenOutNote')}</p>}
      {state === 'skipped' && <p className="muted">{t('today.skippedNote')}</p>}
      {!hidden &&
        meal.components.map((component) => (
          <ComponentRows key={component.key} meal={meal} component={component} view={view} />
        ))}
      {!hidden && (
        <>
          {additions(view.entries, meal.key).length > 0 && (
            <ul className="plain-list">
              {additions(view.entries, meal.key).map((e) => (
                <OutsideRow key={e.id} day={view.day} entry={e} prefix="+" />
              ))}
            </ul>
          )}
          <AddFoodButton
            day={view.day}
            target={{ kind: 'meal', mealKey: meal.key }}
            label={t('today.add.mealButton')}
          />
        </>
      )}
      {(nothingLogged || state === 'skipped') && state !== 'eatenOut' && (
        <button type="button" className="link-button" onClick={() => void diary.toggleSkip(view.day, meal.key)}>
          {state === 'skipped' ? t('today.unskip') : t('today.skip')}
        </button>
      )}
    </section>
  );
}

/**
 * A "choose one" item with several options is one row with a picker (owner, DL-91): the option chosen last
 * comes first, and the list holds the plan's options and the user's alternatives. Once something is logged, the
 * logged rows are shown; "change or add" opens the full list for a swap or an extra (DL-81). Other items list
 * all their options.
 */
function ComponentRows({ meal, component, view }: { meal: Meal; component: Component; view: DayView }) {
  const { t } = useI18n();
  // Once the item's portion is logged, its other options are greyed: still there for an extra (owner, DL-81).
  const use = componentUse(component, mealEntries(view.entries, meal.key));
  const instead = substitutions(view.entries, meal.key, component.key);
  const [expanded, setExpanded] = useState(false);
  const remembered = view.lastChoices.get(`${meal.key}/${component.key}`);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const picker = component.selection.kind === 'chooseOne' && component.options.length > 1;
  const logged = component.options.filter((o) => optionEntries(view.entries, component.key, o.key).length > 0);
  const nothing = logged.length === 0 && instead.length === 0;
  const selected =
    component.options.find((o) => o.key === picked) ??
    component.options.find((o) => o.key === remembered) ??
    component.options.find((o) => o.key === component.defaultOptionKey) ??
    component.options[0];

  const row = (option: PlanOption, pick?: ReactNode) => (
    <OptionRow
      option={option}
      view={view}
      done={use.full}
      extra={use.extra.has(option.key)}
      refTo={{ mealKey: meal.key, componentKey: component.key, optionKey: option.key }}
      {...(pick !== undefined && { picker: pick })}
    />
  );

  let rows: ReactNode;
  if (!picker || expanded) {
    rows = component.options.map((option, i) => (
      <div key={option.key}>
        {i > 0 && <p className="or-line">{t('plan.or')}</p>}
        {row(option)}
      </div>
    ));
  } else if (nothing && selected) {
    rows = row(
      selected,
      <OptionPicker
        label={component.label ?? meal.name}
        options={component.options}
        value={selected.key}
        onChange={setPicked}
      />,
    );
  } else {
    rows = logged.map((option) => <div key={option.key}>{row(option)}</div>);
  }

  return (
    <div className="check-item">
      {component.label && <p className="item-label">{component.label}</p>}
      {rows}
      {instead.length > 0 && (
        <ul className="plain-list">
          {instead.map((e) => (
            <OutsideRow key={e.id} day={view.day} entry={e} prefix={t('today.insteadPrefix')} />
          ))}
        </ul>
      )}
      <div className="item-links">
        {picker && (expanded || !nothing) && (
          <button type="button" className="link-button small-print" onClick={() => setExpanded(!expanded)}>
            {expanded ? t('today.pick.collapse') : t('today.pick.expand')}
          </button>
        )}
        {!use.full && (
          <AddFoodButton
            day={view.day}
            target={{ kind: 'instead', mealKey: meal.key, componentKey: component.key }}
            label={t('today.add.insteadButton')}
            className="link-button small-print"
            onAlternative={setPicked}
          />
        )}
      </div>
    </div>
  );
}

/** The list of an item's options: the plan's, then the user's own, marked (DL-91). */
function OptionPicker(props: {
  label: string;
  options: readonly PlanOption[];
  value: string;
  onChange: (key: string) => void;
}) {
  const { t, num } = useI18n();
  return (
    // The option's text stays whole in the row; this chip opens the phone's own list over it.
    <span className="option-picker">
      <span aria-hidden="true">{t('today.pick.chip', { n: props.options.length })}</span>
      <select
        aria-label={t('today.pick.label', { item: props.label })}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      >
        {props.options.map((o) => (
          <option key={o.key} value={o.key}>
            {formatOption(o, t, num)}
            {o.addedOn ? ` · ${t('today.addedByYou')}` : ''}
          </option>
        ))}
      </select>
    </span>
  );
}

function OptionRow(props: {
  option: PlanOption;
  view: DayView;
  refTo: OptionRef;
  done: boolean;
  extra: boolean;
  /** The item's picker, next to the option's text (DL-91) */
  picker?: ReactNode;
}) {
  const { option, view, refTo } = props;
  const { t, num } = useI18n();
  const { diary } = useServices();
  const logged = optionEntries(view.entries, refTo.componentKey, refTo.optionKey);
  const checked = logged.length > 0;
  const part = option.parts.length === 1 ? option.parts[0] : undefined;
  const stepper = part !== undefined && hasStepper(part.quantity);
  const checkbox = !(part && replacesCheckbox(part.quantity));
  const actual = logged[0]?.actual.quantity;
  const loggedText =
    checked && part && actual && stepper ? formatPart({ ...part, quantity: actual }, t, num) : undefined;
  const planned = part ? formatQuantity(part.quantity, t, num) : '';
  // An amount outside the plan is shown in red, with the plan's amount next to it (owner, DL-76).
  const deviates = loggedText !== undefined && actual !== undefined && outsidePlan(part?.quantity, actual);
  const food = part?.foodText ?? formatOption(option, t, num);
  const rowKcal = logged.map((e) => e.nutrients.energyKcal);
  const kcal =
    checked && rowKcal.every((v) => typeof v === 'number')
      ? roundNutrient(
          'energyKcal',
          rowKcal.reduce<number>((a, v) => a + (v ?? 0), 0),
        )
      : undefined;
  let text: ReactNode = loggedText ?? formatOption(option, t, num);
  if (deviates && loggedText && actual?.kind === 'amount') {
    // "150 גרם חזה עוף": the amount is the start of the line ("3 ביצים": only the number is).
    const whole = formatQuantity(actual, t, num);
    const lead = loggedText.startsWith(whole) ? whole : formatAmount(actual.amount, t, num);
    text = (
      <>
        <span className="deviation">{lead}</span>
        {loggedText.slice(lead.length)}
      </>
    );
  }

  const label = (
    <span className="check-text">
      {text}
      {option.addedOn && (
        <>
          {' '}
          <span className="muted">· {t('today.addedByYou')}</span>
        </>
      )}
    </span>
  );

  return (
    <div
      className={`check-row${checked ? ' checked' : props.done ? ' used-up' : ''}${props.picker ? ' with-picker' : ''}`}
    >
      {checkbox ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          className="check-main"
          onClick={() => void diary.toggleOption(view.day, refTo)}
        >
          <span className="box" aria-hidden="true">
            {checked ? '✓' : ''}
          </span>
          {label}
        </button>
      ) : (
        <span className="check-main static">
          <span className="box" aria-hidden="true">
            {checked ? '✓' : ''}
          </span>
          {label}
        </span>
      )}
      {props.picker}
      {stepper && (
        <span className="stepper">
          <button
            type="button"
            className="step"
            aria-label={t('today.less', { food })}
            disabled={!checked && !checkbox}
            onClick={() => void diary.stepOption(view.day, refTo, -1)}
          >
            −
          </button>
          <button
            type="button"
            className="step"
            aria-label={t('today.more', { food })}
            onClick={() => void diary.stepOption(view.day, refTo, 1)}
          >
            +
          </button>
        </span>
      )}
      {deviates && <span className="muted planned">{t('today.planned', { q: planned })}</span>}
      {kcal !== undefined && <span className="muted planned">{t('today.rowKcal', { kcal: num(kcal) })}</span>}
      {props.extra && <span className="extra-note planned">{t('today.extra')}</span>}
    </div>
  );
}

/** The day's calories and protein from the logged items that have values (owner, DL-82); "at least" if some lack them (NUT-6). */
function DayTotals({ entries }: { entries: DayView['entries'] }) {
  const { t, num } = useI18n();
  const eaten = entries.filter((e) => e.kind !== 'eatenOut');
  const totals = sumNutrients(eaten.map((e) => e.nutrients));
  const known = eaten.some((e) => typeof e.nutrients.energyKcal === 'number');
  if (!known) return <span className="muted">{t('today.nutrientsLater')}</span>;
  const values = {
    kcal: num(roundNutrient('energyKcal', totals.energyKcal.value)),
    protein: num(roundNutrient('protein', totals.protein.value)),
  };
  return (
    <span>
      {t(totals.energyKcal.incomplete ? 'today.totalsAtLeast' : 'today.totals', values)}
      {totals.energyKcal.incomplete && <span className="muted"> {t('today.totalsIncomplete')}</span>}
    </span>
  );
}

function OtherEntries({ view, entries }: { view: DayView; entries: DayView['entries'] }) {
  const { t, num } = useI18n();
  const { diary } = useServices();
  return (
    <section className="panel" aria-labelledby="other-heading">
      <h2 id="other-heading">{t('today.other')}</h2>
      <p className="muted">{t('today.otherHint')}</p>
      <ul className="plain-list">
        {entries.map((e) => (
          <li key={e.id} className="other-row">
            <span>
              {e.kind === 'eatenOut'
                ? `${e.foodName}: ${t('today.state.eatenOut')}`
                : formatPart({ foodText: e.foodName, quantity: e.actual.quantity }, t, num)}
            </span>
            <button
              type="button"
              className="link-button danger-text"
              aria-label={t('today.removeNamed', { food: e.foodName })}
              onClick={() => void diary.removeEntry(view.day, e.id)}
            >
              {t('plan.delete')}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
