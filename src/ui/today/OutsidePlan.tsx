/**
 * Foods outside the plan on Today (CHK-4, CHK-5, DL-90): a new alternative of an item (kept in the menu, or eaten
 * just this once, DL-91), a food added to a meal, a snack outside meals. The food comes from the search (the
 * user's foods and the national database); the amount is typed the way the plan writes amounts ("150 גרם",
 * "1 כוס"). An alternative starts at the amount with the item's calories.
 */
import { useCallback, useState } from 'react';
import type { FoodTarget } from '../../application/usecases/diary';
import type { FoodView } from '../../application/usecases/foods';
import { snacks, type DiaryEntry } from '../../domain/diary/diary';
import { foodName, nutrientsOf, sameCalories, servingFor, type NutritionProfile } from '../../domain/food/food';
import { quantityFromText } from '../../domain/import/parsePlan';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import type { Quantity } from '../../domain/units/quantity';
import { useQuery, useServices } from '../app/services';
import { TextField } from '../components/fields';
import { FoodSearch } from '../food/FoodSearch';
import { useI18n } from '../i18n/I18nProvider';
import { formatOption, formatQuantity } from '../plan/format';

/** What an alternative is measured against: an option's calories, or the item's "up to N kcal" (DL-91). */
interface Reference {
  readonly text: string;
  readonly kcal: number;
  readonly capped: boolean;
}

/** A button that opens the search, then the amount, then adds the food. */
export function AddFoodButton(props: {
  day: DiaryDay;
  target: FoodTarget;
  label: string;
  className?: string;
  /** Told the key of an alternative added to the menu (DL-91) */
  onAlternative?: (optionKey: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" className={props.className ?? 'link-button'} onClick={() => setOpen(true)}>
        {props.label}
      </button>
    );
  return (
    <AddFood
      day={props.day}
      target={props.target}
      onDone={() => setOpen(false)}
      {...(props.onAlternative && { onAlternative: props.onAlternative })}
    />
  );
}

function AddFood({
  day,
  target,
  onDone,
  onAlternative,
}: {
  day: DiaryDay;
  target: FoodTarget;
  onDone: () => void;
  onAlternative?: (optionKey: string) => void;
}) {
  const { t, num } = useI18n();
  const { foods, diary } = useServices();
  const [chosen, setChosen] = useState<FoodView | null>(null);
  const mealKey = target.kind === 'snack' ? '' : target.mealKey;
  const componentKey = target.kind === 'instead' ? target.componentKey : '';
  const loaded = useQuery(
    ['plan', 'food'],
    useCallback(
      () => (componentKey ? diary.calorieReference(day, mealKey, componentKey) : Promise.resolve(null)),
      [diary, day, mealKey, componentKey],
    ),
  );
  const found = loaded.status === 'ready' ? loaded.data : null;
  const reference: Reference | undefined = found
    ? { text: formatOption(found.option, t, num), kcal: found.kcal, capped: found.capped }
    : undefined;

  const choose = async (id: Id) => {
    const view = (await foods.list()).find((v) => v.food.id === id);
    if (view) setChosen(view);
  };

  return (
    <div className="add-food" role="group" aria-label={t(`today.add.${target.kind}`)}>
      <p className="list-heading">{t(`today.add.${target.kind}`)}</p>
      {chosen ? (
        <AmountStep
          day={day}
          target={target}
          chosen={chosen}
          reference={reference}
          {...(onAlternative && { onAlternative })}
          onBack={() => setChosen(null)}
          onDone={onDone}
        />
      ) : (
        <>
          <FoodSearch initial="" onChoose={(id) => void choose(id)} />
          <p className="hint">{t('today.add.labelHint')}</p>
          <div className="actions">
            <button type="button" className="secondary small" onClick={onDone}>
              {t('review.cancel')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * "1 <unit>" for the first unit word the food knows, as typed in the amount field: a plain word ("יחידה"), which
 * also stands for its medium size (DL-88). undefined: no unit; grams then.
 */
function defaultAmount(profile: NutritionProfile): string | undefined {
  for (const s of profile.servings) {
    const word = s.label.split(' ')[0] ?? '';
    const quantity = quantityFromText(`1 ${word}`);
    if (quantity && nutrientsOf(profile, quantity).ok) return `1 ${word}`;
  }
  return undefined;
}

/**
 * The amount for the chosen food, with what it comes to (NUT-4). For an alternative of an item: the amount with
 * the item's calories to start with, a note when the typed amount is not equivalent, and "add to the menu" or
 * "just this once" (DL-91).
 */
function AmountStep(props: {
  day: DiaryDay;
  target: FoodTarget;
  chosen: FoodView;
  reference: Reference | undefined;
  onAlternative?: (optionKey: string) => void;
  onBack: () => void;
  onDone: () => void;
}) {
  const { t, num } = useI18n();
  const { diary, plans } = useServices();
  const { food, profile } = props.chosen;
  const { target } = props;
  const reference = target.kind === 'instead' ? props.reference : undefined;
  const [text, setText] = useState(() => {
    const same = reference && sameCalories(profile, reference.kcal, reference.capped);
    return same ? formatQuantity(same, t, num) : (defaultAmount(profile) ?? t('today.add.defaultGrams'));
  });
  const [alsoLog, setAlsoLog] = useState(true);
  const [error, setError] = useState<string>();
  const quantity = quantityFromText(text);
  const values = quantity ? nutrientsOf(profile, quantity) : null;
  const kcal = values?.ok ? values.value['energyKcal'] : undefined;
  const unit = quantity?.kind === 'amount' ? quantity.unit : undefined;
  const used = unit ? servingFor(profile, unit) : undefined;
  const written = unit && (unit.kind === 'piece' || unit.kind === 'household') ? unit.label.trim() : '';
  // More than 10% away from the item's calories, or over its "up to N kcal" (DL-91): said, not refused.
  const notEquivalent =
    reference !== undefined &&
    typeof kcal === 'number' &&
    (reference.capped ? kcal > reference.kcal : Math.abs(kcal - reference.kcal) > reference.kcal * 0.1);

  const add = async () => {
    if (!quantity) return setError(t('qty.quickInvalid'));
    const r = await diary.addFood(props.day, target, food.id, quantity);
    if (r.ok) props.onDone();
    else setError(t('qty.quickInvalid'));
  };

  const addToMenu = async () => {
    if (!quantity || target.kind !== 'instead') return setError(t('qty.quickInvalid'));
    const where = { mealKey: target.mealKey, componentKey: target.componentKey };
    const r = await plans.addAlternative({ day: props.day, ...where, foodId: food.id, quantity });
    if (!r.ok)
      return setError(
        r.error === 'badAmount'
          ? t('qty.quickInvalid')
          : r.error === 'notCurrent'
            ? t('today.alt.notCurrent')
            : t('error.generic'),
      );
    if (alsoLog) await diary.toggleOption(props.day, { ...where, optionKey: r.value.optionKey });
    props.onAlternative?.(r.value.optionKey);
    props.onDone();
  };

  return (
    <div className="form">
      <p>
        <strong>{foodName(food)}</strong>
      </p>
      {target.kind === 'instead' && (
        <p className="muted">
          {reference
            ? reference.capped
              ? t('today.alt.capped', { kcal: num(Math.round(reference.kcal)) })
              : t('today.alt.same', { option: reference.text, kcal: num(Math.round(reference.kcal)) })
            : t('today.alt.noReference')}
        </p>
      )}
      <TextField
        label={t('qty.quick')}
        value={text}
        onChange={(v) => {
          setText(v);
          setError(undefined);
        }}
        error={error}
      />
      {profile.servings.length > 0 && (
        <p className="hint">{t('today.add.units', { units: profile.servings.map((s) => s.label).join(', ') })}</p>
      )}
      {used && written && used.label !== written && (
        <p className="muted">
          {t(profile.basis.unit === 'ml' ? 'food.servingUsedMl' : 'food.servingUsedG', {
            unit: written,
            label: used.label,
            amount: num(used.amount),
          })}
        </p>
      )}
      <p className="muted" role="status">
        {typeof kcal === 'number' ? t('today.add.comesTo', { kcal: num(Math.round(kcal)) }) : t('today.add.unknown')}
      </p>
      {notEquivalent && typeof kcal === 'number' && (
        <p className="warning">
          {t('today.alt.differs', { kcal: num(Math.round(kcal)), ref: num(Math.round(reference.kcal)) })}
        </p>
      )}
      {target.kind === 'instead' ? (
        <>
          <label className="check">
            <input type="checkbox" checked={alsoLog} onChange={(e) => setAlsoLog(e.target.checked)} />
            {t('today.alt.alsoLog')}
          </label>
          <div className="actions">
            <button type="button" className="primary small" onClick={() => void addToMenu()}>
              {t('today.alt.save')}
            </button>
            <button type="button" className="secondary small" onClick={() => void add()}>
              {t('today.alt.once')}
            </button>
          </div>
          <div className="actions">
            <button type="button" className="link-button" onClick={props.onBack}>
              {t('today.add.otherFood')}
            </button>
            <button type="button" className="link-button" onClick={props.onDone}>
              {t('review.cancel')}
            </button>
          </div>
        </>
      ) : (
        <div className="actions">
          <button type="button" className="primary small" onClick={() => void add()}>
            {t('today.add.confirm')}
          </button>
          <button type="button" className="secondary small" onClick={props.onBack}>
            {t('today.add.otherFood')}
          </button>
          <button type="button" className="link-button" onClick={props.onDone}>
            {t('review.cancel')}
          </button>
        </div>
      )}
    </div>
  );
}

/** A food added from the catalogue: its amount and calories, the amount editable, removable (CHK-10). */
export function OutsideRow({ day, entry, prefix }: { day: DiaryDay; entry: DiaryEntry; prefix: string }) {
  const { t, num } = useI18n();
  const { diary } = useServices();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const kcal = entry.nutrients['energyKcal'];
  const amount = formatQuantity(entry.actual.quantity, t, num);

  if (editing)
    return (
      <li className="outside-row">
        <TextField label={t('qty.quick')} value={text} onChange={setText} error={error}>
          <div className="actions">
            <button
              type="button"
              className="primary small"
              onClick={async () => {
                const q: Quantity | null = quantityFromText(text);
                const r = q ? await diary.setAmount(day, entry.id, q) : null;
                if (r?.ok) setEditing(false);
                else setError(t('qty.quickInvalid'));
              }}
            >
              {t('water.save')}
            </button>
            <button type="button" className="secondary small" onClick={() => setEditing(false)}>
              {t('review.cancel')}
            </button>
          </div>
        </TextField>
      </li>
    );
  return (
    <li className="outside-row">
      <span>
        {prefix} {entry.foodName} · {amount}
        {typeof kcal === 'number' && (
          <span className="muted"> · {t('today.rowKcal', { kcal: num(Math.round(kcal)) })}</span>
        )}
      </span>
      <span className="actions">
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setText(amount);
            setEditing(true);
          }}
        >
          {t('today.changeAmount')}
        </button>
        <button
          type="button"
          className="link-button danger-text"
          aria-label={t('today.removeNamed', { food: entry.foodName })}
          onClick={() => void diary.removeEntry(day, entry.id)}
        >
          {t('plan.delete')}
        </button>
      </span>
    </li>
  );
}

/** Foods eaten outside meals (CHK-5): shown with or without a plan. */
export function SnacksCard({ day, entries }: { day: DiaryDay; entries: readonly DiaryEntry[] }) {
  const { t } = useI18n();
  const list = snacks(entries);
  return (
    <section className="panel" aria-labelledby="snacks-heading">
      <h2 id="snacks-heading">{t('today.snacks')}</h2>
      {list.length > 0 && (
        <ul className="plain-list">
          {list.map((e) => (
            <OutsideRow key={e.id} day={day} entry={e} prefix="" />
          ))}
        </ul>
      )}
      <AddFoodButton day={day} target={{ kind: 'snack' }} label={t('today.add.snackButton')} />
    </section>
  );
}
