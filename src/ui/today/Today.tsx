/**
 * Today: the day's meals from the plan in force, as a checklist (CHK-1, CHK-2, CHK-6, CHK-7, CHK-14, CHK-15).
 * One tap on an option logs it at the plan's amount; tapping again removes it. Options with an amount have
 * − / + beside them; ranges and bounds show only − / +. Earlier days can be filled in.
 */
import { useCallback, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import type { DayView, OptionRef } from '../../application/usecases/diary';
import {
  asksProduct,
  chosenProduct,
  componentUse,
  kcalCap,
  mealEntries,
  dayMealState,
  optionEntries,
  otherEntries,
  outsidePlan,
  type MealState,
  additions,
  substitutions,
} from '../../domain/diary/diary';
import { arrangeMeals, placementOf, type ArrangedMeal, type Placement } from '../../domain/diary/arrange';
import { roundNutrient } from '../../domain/nutrition/nutrients';
import type { Component, Meal, PlanOption } from '../../domain/plan/plan';
import { addDays, type DiaryDay } from '../../domain/shared/diaryDay';
import { hasStepper, replacesCheckbox } from '../../domain/units/stepper';
import { useQuery, useServices } from '../app/services';
import { PendingChanges } from '../plan/PendingChanges';
import { MeasurementReminders } from '../body/Body';
import { MacroCard } from './MacroCard';
import { ProductLine } from './ProductLine';
import { WaterCard } from './WaterCard';
import { WorkoutCard } from './WorkoutCard';
import { CoffeeCard } from './CoffeeCard';
import { MovableItem } from './MoveItem';
import { AddFoodButton, AlternativeStep, OutsideRow, SnacksCard } from './OutsidePlan';
import type { FoodView } from '../../application/usecases/foods';
import { searchWords } from '../../domain/food/reference';
import type { Id } from '../../domain/shared/id';
import { FoodSearch } from '../food/FoodSearch';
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

/** `initialDay`: a day opened from History (DIA-1); without it, the current diary day. */
export function Today({ initialDay }: { initialDay?: DiaryDay } = {}) {
  const { t, locale } = useI18n();
  const { diary } = useServices();
  // undefined = the current diary day, which moves at the day-start hour by itself
  const [day, setDay] = useState<DiaryDay | undefined>(initialDay);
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
      <MeasurementReminders />
      <PendingChanges />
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
      {data && <MacroCard view={data} />}
      {data && <WaterCard day={data.day} />}
      {data && <CoffeeCard day={data.day} />}
      {data && <WorkoutCard day={data.day} />}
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
  moved: 'today.state.moved',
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
  // Items eaten with another meal today are shown and counted there (DL-113).
  const arranged = arrangeMeals(meals, view.moves);
  const placement = placementOf(meals, view.moves);
  const states = arranged.map((a) =>
    dayMealState(a, view.entries, view.skippedMeals.includes(a.meal.key), dayInfo, placement),
  );
  const done = states.filter((s) => s === 'complete' || s === 'eatenOut' || s === 'skipped' || s === 'moved').length;
  const others = otherEntries(view.entries, meals);

  return (
    <>
      {!view.plan.template ? (
        <p className="panel">{t('today.noTemplate')}</p>
      ) : (
        <div className="day-summary" role="status">
          <strong>{t('today.progress', { done, total: meals.length })}</strong>
        </div>
      )}
      {arranged.map((a, i) => (
        <MealCard
          key={a.meal.key}
          arranged={a}
          meals={meals}
          placement={placement}
          state={states[i] ?? 'notStarted'}
          view={view}
        />
      ))}
      {others.length > 0 && <OtherEntries view={view} entries={others} />}
    </>
  );
}

function MealCard(props: {
  arranged: ArrangedMeal;
  meals: readonly Meal[];
  placement: Placement;
  state: MealState;
  view: DayView;
}) {
  const { arranged, state, view } = props;
  const meal = arranged.meal;
  const { t, num } = useI18n();
  const { diary } = useServices();
  const mine = mealEntries(view.entries, meal.key, props.placement);
  const label = STATE_LABEL[state];
  const nothingLogged = mine.length === 0;
  const hidden = state === 'skipped' || state === 'eatenOut';

  return (
    <section className={`panel meal-card ${state}`} aria-labelledby={`meal-${meal.key}`} data-meal-key={meal.key}>
      <div className="meal-card-head">
        <h2 id={`meal-${meal.key}`}>
          {meal.name}
          {meal.optional && <span className="muted"> · {t('plan.optionalMeal')}</span>}
          {meal.byPortion && <span className="muted"> · {t('plan.byPortionMeal')}</span>}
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
        arranged.items.map((item) => (
          <MovableItem
            key={`${item.home.key}/${item.component.key}`}
            day={view.day}
            item={item}
            placedIn={meal}
            meals={props.meals}
            name={itemName(item.component, t, num)}
          >
            <ComponentRows meal={item.home} component={item.component} view={view} />
          </MovableItem>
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
 * Every item is one row (owner, DL-91, DL-92, DL-94): the option chosen last, or what is logged. An item with more
 * than one option has "options (n)", which opens its list, the same for every item: the options alike, and a
 * search that shows the item's matching options first, then the user's foods, then the national database; a new
 * food there becomes a new alternative. In the list, a tap chooses (or swaps what is logged); "+ also" logs one
 * more option (an extra past the portion, DL-81). An item with one option has no list, only "+ new alternative".
 */
function ComponentRows({ meal, component, view }: { meal: Meal; component: Component; view: DayView }) {
  const { t } = useI18n();
  const { diary } = useServices();
  // Once the item's portion is logged, its other options are greyed: still there for an extra (owner, DL-81).
  const use = componentUse(component, mealEntries(view.entries, meal.key));
  const instead = substitutions(view.entries, meal.key, component.key);
  const [open, setOpen] = useState(false);
  const remembered = view.lastChoices.get(`${meal.key}/${component.key}`);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const several = component.options.length > 1;
  const logged = component.options.filter((o) => optionEntries(view.entries, component.key, o.key).length > 0);
  const selected =
    component.options.find((o) => o.key === picked) ??
    component.options.find((o) => o.key === remembered) ??
    component.options.find((o) => o.key === component.defaultOptionKey) ??
    component.options[0];
  const shown = logged.length > 0 ? logged : instead.length > 0 || !selected ? [] : [selected];
  const refOf = (o: PlanOption): OptionRef => ({ mealKey: meal.key, componentKey: component.key, optionKey: o.key });

  const choose = async (o: PlanOption, also: boolean) => {
    if (also) await diary.toggleOption(view.day, refOf(o));
    else if (logged[0]) await diary.swapOption(view.day, logged[0].key, refOf(o));
    else setPicked(o.key);
    setOpen(false);
  };

  return (
    <div className="check-item">
      {component.label && <p className="item-label">{component.label}</p>}
      {shown.map((option, i) => (
        <div key={option.key}>
          <OptionRow
            option={option}
            view={view}
            byPortion={meal.byPortion === true}
            done={use.full}
            extra={use.extra.has(option.key)}
            refTo={refOf(option)}
            {...(i === 0 &&
              several && {
                picker: (
                  <button type="button" className="option-picker" aria-expanded={open} onClick={() => setOpen(!open)}>
                    {t('today.pick.chip', { n: component.options.length })}
                  </button>
                ),
              })}
          />
        </div>
      ))}
      {open && (
        <ItemList
          view={view}
          meal={meal}
          component={component}
          current={shown[0]?.key}
          logged={logged.map((o) => o.key)}
          allowOnce={!use.full}
          onChoose={(o, also) => void choose(o, also)}
          onAlternative={setPicked}
          onClose={() => setOpen(false)}
        />
      )}
      {instead.length > 0 && (
        <ul className="plain-list">
          {instead.map((e) => (
            <OutsideRow key={e.id} day={view.day} entry={e} prefix={t('today.insteadPrefix')} />
          ))}
        </ul>
      )}
      {!several && !use.full && (
        <AddFoodButton
          day={view.day}
          target={{ kind: 'instead', mealKey: meal.key, componentKey: component.key }}
          label={t('today.add.insteadButton')}
          className="link-button small-print"
          onAlternative={setPicked}
        />
      )}
    </div>
  );
}

/** An item's name for moving it (DL-113): its label, or its first option up to the first comma. */
function itemName(component: Component, t: ReturnType<typeof useI18n>['t'], num: ReturnType<typeof useI18n>['num']) {
  const first = component.options[0];
  const text = component.label ?? (first ? formatOption(first, t, num) : '');
  return text.split(',')[0]?.trim() ?? text;
}

/** Whether every word typed starts a word of the text, as the food search matches (DL-86). */
const matches = (text: string, query: string) => {
  const words = searchWords(text);
  return searchWords(query).every((q) => words.some((w) => w.startsWith(q)));
};

/** An item's list (DL-94): its options alike, then a search for a new alternative. */
function ItemList(props: {
  view: DayView;
  meal: Meal;
  component: Component;
  current: string | undefined;
  logged: readonly string[];
  allowOnce: boolean;
  onChoose: (option: PlanOption, also: boolean) => void;
  onAlternative: (optionKey: string) => void;
  onClose: () => void;
}) {
  const { t, num } = useI18n();
  const { foods } = useServices();
  const { meal, component } = props;
  const [chosen, setChosen] = useState<FoodView | null>(null);
  const label =
    component.label ?? formatOption(component.options[0] ?? { key: '', parts: [], constraints: [] }, t, num);

  const choose = async (id: Id) => {
    const view = (await foods.list()).find((v) => v.food.id === id);
    if (view) setChosen(view);
  };

  return (
    <div className="item-list" role="group" aria-label={t('today.pick.label', { item: label })}>
      {chosen ? (
        <>
          <p className="list-heading">{t('today.add.instead')}</p>
          <AlternativeStep
            day={props.view.day}
            target={{ kind: 'instead', mealKey: meal.key, componentKey: component.key }}
            chosen={chosen}
            allowOnce={props.allowOnce}
            onAlternative={props.onAlternative}
            onBack={() => setChosen(null)}
            onDone={props.onClose}
          />
        </>
      ) : (
        <>
          <FoodSearch
            initial=""
            onlyTyped
            label={t('today.pick.search')}
            onChoose={(id) => void choose(id)}
            before={(query) => {
              const list = component.options.filter((o) => matches(formatOption(o, t, num), query));
              return (
                <>
                  {query.trim() !== '' && <p className="list-heading">{t('today.pick.inItem')}</p>}
                  <ul className="pick-list scroll-box">
                    {list.map((o) => {
                      const text = formatOption(o, t, num);
                      const isLogged = props.logged.includes(o.key);
                      return (
                        <li key={o.key}>
                          <button
                            type="button"
                            aria-pressed={o.key === props.current}
                            onClick={() => props.onChoose(o, false)}
                          >
                            <span aria-hidden="true">{o.key === props.current ? '✓' : ''}</span>
                            <span>{text}</span>
                          </button>
                          {props.logged.length > 0 && !isLogged && (
                            <button
                              type="button"
                              className="link-button small-print"
                              aria-label={t('today.pick.alsoNamed', { food: text })}
                              onClick={() => props.onChoose(o, true)}
                            >
                              {t('today.pick.also')}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {list.length === 0 && <p className="muted">{t('today.pick.noneInItem')}</p>}
                  {query.trim() !== '' && <p className="hint">{t('today.pick.newHint')}</p>}
                </>
              );
            }}
          />
          <div className="actions">
            <button type="button" className="secondary small" onClick={props.onClose}>
              {t('today.pick.close')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function OptionRow(props: {
  option: PlanOption;
  view: DayView;
  refTo: OptionRef;
  done: boolean;
  extra: boolean;
  /** The meal is eaten by portion, with no calorie counting (owner, DL-96) */
  byPortion: boolean;
  /** The item's picker, next to the option's text (DL-91) */
  picker?: ReactNode;
}) {
  const { option, view, refTo } = props;
  const { t, num } = useI18n();
  const { diary } = useServices();
  const logged = optionEntries(view.entries, refTo.componentKey, refTo.optionKey);
  const checked = logged.length > 0;
  const part = option.parts.length === 1 ? option.parts[0] : undefined;
  // Ticked just now: a part that asks for its product opens the question at once (CHK-13).
  const [asked, setAsked] = useState(false);
  const asks = !props.byPortion && option.parts.some((p) => asksProduct(option, p));
  // A product chosen in its own unit is changed from its line below, not by − / + (CHK-13).
  const chosen = part !== undefined && logged[0] !== undefined && chosenProduct(logged[0], part);
  const stepper = part !== undefined && hasStepper(part.quantity) && !chosen;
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
    checked && !props.byPortion && rowKcal.every((v) => typeof v === 'number')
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

  const label = <span className="check-text">{text}</span>;
  const cap = kcalCap(option);
  const productParts = logged.flatMap((e) => {
    const index = e.plan && 'partIndex' in e.plan ? e.plan.partIndex : 0;
    const p = option.parts[index];
    return p && asks && asksProduct(option, p) ? [{ entry: e, part: p }] : [];
  });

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
          onClick={() => {
            setAsked(!checked && asks);
            void diary.toggleOption(view.day, refTo);
          }}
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
      {cap !== undefined && kcal !== undefined && kcal > cap && (
        <span className="deviation planned">{t('today.product.overCap', { kcal: num(cap) })}</span>
      )}
      {props.extra && <span className="extra-note planned">{t('today.extra')}</span>}
      {productParts.map(({ entry, part: p }) => (
        <ProductLine key={entry.id} day={view.day} entry={entry} option={option} part={p} autoOpen={asked} />
      ))}
    </div>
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
