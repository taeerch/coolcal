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
import { foodKind, measureFor, menuName, sameAmount, type Measure } from '../../domain/food/alternative';
import { foodName, nutrientsOf, servingFor, type NutritionProfile } from '../../domain/food/food';
import { roundNutrient } from '../../domain/nutrition/nutrients';
import type { ComponentCategory } from '../../domain/plan/plan';
import { quantityFromText } from '../../domain/import/parsePlan';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import type { Quantity } from '../../domain/units/quantity';
import { useQuery, useServices } from '../app/services';
import { ChoiceGroup, TextField } from '../components/fields';
import { FoodSearch } from '../food/FoodSearch';
import { useI18n } from '../i18n/I18nProvider';
import { formatOption, formatQuantity } from '../plan/format';

/** Numbers as typed in the amount field: no thousands separator, which the field would not read back. */
export const typed = (n: number, digits = 2) => String(Number(n.toFixed(digits)));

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
  const { t } = useI18n();
  const { foods } = useServices();
  const [chosen, setChosen] = useState<FoodView | null>(null);

  const choose = async (id: Id) => {
    const view = (await foods.list()).find((v) => v.food.id === id);
    if (view) setChosen(view);
  };

  return (
    <div className="add-food" role="group" aria-label={t(`today.add.${target.kind}`)}>
      <p className="list-heading">{t(`today.add.${target.kind}`)}</p>
      {chosen && target.kind === 'instead' ? (
        <AlternativeStep
          day={day}
          target={target}
          chosen={chosen}
          {...(onAlternative && { onAlternative })}
          onBack={() => setChosen(null)}
          onDone={onDone}
        />
      ) : chosen ? (
        <AmountStep day={day} target={target} chosen={chosen} onBack={() => setChosen(null)} onDone={onDone} />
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
export function defaultAmount(profile: NutritionProfile): string | undefined {
  for (const s of profile.servings) {
    const word = s.label.split(' ')[0] ?? '';
    const quantity = quantityFromText(`1 ${word}`);
    if (quantity && nutrientsOf(profile, quantity).ok) return `1 ${word}`;
  }
  return undefined;
}

/** The amount field, with the unit the food was counted by when it differs from the word typed (DL-88). */
export function AmountField(props: {
  profile: NutritionProfile;
  text: string;
  onChange: (text: string) => void;
  error: string | undefined;
}) {
  const { t, num } = useI18n();
  const { profile } = props;
  const quantity = quantityFromText(props.text);
  const unit = quantity?.kind === 'amount' ? quantity.unit : undefined;
  const used = unit ? servingFor(profile, unit) : undefined;
  const written = unit && (unit.kind === 'piece' || unit.kind === 'household') ? unit.label.trim() : '';
  return (
    <>
      <TextField label={t('qty.quick')} value={props.text} onChange={props.onChange} error={props.error} />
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
    </>
  );
}

/** The amount for a food added to a meal or outside meals, with what it comes to (NUT-4). */
function AmountStep(props: {
  day: DiaryDay;
  target: FoodTarget;
  chosen: FoodView;
  onBack: () => void;
  onDone: () => void;
}) {
  const { t, num } = useI18n();
  const { diary } = useServices();
  const { food, profile } = props.chosen;
  const [text, setText] = useState(() => defaultAmount(profile) ?? t('today.add.defaultGrams'));
  const [error, setError] = useState<string>();
  const quantity = quantityFromText(text);
  const values = quantity ? nutrientsOf(profile, quantity) : null;
  const kcal = values?.ok ? values.value['energyKcal'] : undefined;

  const add = async () => {
    if (!quantity) return setError(t('qty.quickInvalid'));
    const r = await diary.addFood(props.day, props.target, food.id, quantity);
    if (r.ok) props.onDone();
    else setError(t('qty.quickInvalid'));
  };

  return (
    <div className="form">
      <p>
        <strong>{foodName(food)}</strong>
      </p>
      <AmountField
        profile={profile}
        text={text}
        onChange={(v) => {
          setText(v);
          setError(undefined);
        }}
        error={error}
      />
      <p className="muted" role="status">
        {typeof kcal === 'number' ? t('today.add.comesTo', { kcal: num(Math.round(kcal)) }) : t('today.add.unknown')}
      </p>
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
    </div>
  );
}

const KINDS = ['carb', 'protein', 'fat', 'vegetable', 'other'] as const;
type Kind = (typeof KINDS)[number];
const asKind = (c: ComponentCategory | undefined): Kind =>
  c === 'carb' || c === 'protein' || c === 'fat' || c === 'vegetable' ? c : 'other';

/**
 * A new alternative of an item (owner, DL-91, DL-92): the kind of the item (carb, protein …), the amount that
 * matches the plan's option in what that kind is about (its carbohydrate, protein, fat, or else its calories),
 * the calories next to it, notes when the amount or the food does not match, and the name it gets in the menu.
 * "Add to the menu" keeps it as an option of the item; "just this once" logs it as eaten instead.
 */
export function AlternativeStep(props: {
  day: DiaryDay;
  target: Extract<FoodTarget, { kind: 'instead' }>;
  chosen: FoodView;
  onAlternative?: (optionKey: string) => void;
  /** "Just this once" is offered (not once the item's portion is logged: it would turn that into an extra) */
  allowOnce?: boolean;
  onBack: () => void;
  onDone: () => void;
}) {
  const { t, num } = useI18n();
  const { diary, plans } = useServices();
  const { food, profile } = props.chosen;
  const { day, target } = props;
  const loaded = useQuery(
    ['plan', 'food'],
    useCallback(
      () => diary.alternativeBasis(day, target.mealKey, target.componentKey),
      [diary, day, target.mealKey, target.componentKey],
    ),
  );
  const basis = loaded.status === 'ready' ? loaded.data : undefined;
  const reference = basis?.reference ?? undefined;
  const [kindChosen, setKind] = useState<Kind>();
  const kind = kindChosen ?? asKind(basis?.kind);
  const refValues = reference && {
    optionKey: reference.option.key,
    values: reference.values,
    capped: reference.capped,
  };
  const measure = measureFor(kind, refValues);
  const suggested = reference && sameAmount(profile, measure, reference.values[measure] ?? 0, reference.capped);
  const [typedText, setTyped] = useState<string>();
  const text =
    typedText ??
    (suggested ? formatQuantity(suggested, t, typed) : (defaultAmount(profile) ?? t('today.add.defaultGrams')));
  const [name, setName] = useState(() => menuName(foodName(food)));
  const [alsoLog, setAlsoLog] = useState(true);
  const [error, setError] = useState<string>();
  const quantity = quantityFromText(text);
  const values = quantity ? nutrientsOf(profile, quantity) : null;
  const got = (m: Measure) =>
    values?.ok && typeof values.value[m] === 'number' ? (values.value[m] as number) : undefined;

  const say = (m: Measure, v: number) => t(`today.alt.unit.${m}`, { n: num(roundNutrient(m, v)) });
  const summary = (v: Partial<Record<Measure, number>>) =>
    [
      measure !== 'energyKcal' && v[measure] !== undefined ? say(measure, v[measure]) : null,
      v.energyKcal !== undefined ? say('energyKcal', v.energyKcal) : null,
    ]
      .filter((x) => x !== null)
      .join(' · ');

  const mine = got(measure);
  const theirs = reference?.values[measure];
  // Over 10% away in what the item is matched by, or over its "up to N kcal": said, not refused.
  const notEquivalent =
    mine !== undefined &&
    theirs !== undefined &&
    (reference?.capped ? mine > theirs : Math.abs(mine - theirs) > theirs * 0.1);
  const kcal = got('energyKcal');
  const refKcal = reference?.values.energyKcal;
  const kcalApart =
    measure !== 'energyKcal' && kcal !== undefined && refKcal !== undefined && Math.abs(kcal - refKcal) > refKcal * 0.2;
  const ofFood = foodKind(profile);
  const mismatch = kind !== 'other' && ofFood !== undefined && ofFood !== kind;

  const add = async () => {
    if (!quantity) return setError(t('qty.quickInvalid'));
    const r = await diary.addFood(day, target, food.id, quantity);
    if (r.ok) props.onDone();
    else setError(t('qty.quickInvalid'));
  };

  const addToMenu = async () => {
    if (!quantity) return setError(t('qty.quickInvalid'));
    const where = { mealKey: target.mealKey, componentKey: target.componentKey };
    const r = await plans.addAlternative({
      day,
      ...where,
      foodId: food.id,
      quantity,
      foodText: name,
      category: kind,
    });
    if (!r.ok)
      return setError(
        r.error === 'badAmount'
          ? t('qty.quickInvalid')
          : r.error === 'notCurrent'
            ? t('today.alt.notCurrent')
            : t('error.generic'),
      );
    if (alsoLog) await diary.toggleOption(day, { ...where, optionKey: r.value.optionKey });
    props.onAlternative?.(r.value.optionKey);
    props.onDone();
  };

  return (
    <div className="form">
      <p>
        <strong>{foodName(food)}</strong>
      </p>
      <ChoiceGroup
        legend={t('today.alt.kind')}
        name={`kind-${target.mealKey}-${target.componentKey}`}
        choices={KINDS.map((k) => ({ value: k, label: t(`today.alt.kind.${k}`) }))}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setTyped(undefined); // the amount follows the kind until it is typed
        }}
      />
      <p className="muted">
        {reference
          ? reference.capped
            ? t('today.alt.capped', { kcal: num(Math.round(reference.values.energyKcal)) })
            : t('today.alt.same', { option: formatOption(reference.option, t, num), values: summary(reference.values) })
          : t('today.alt.noReference')}
      </p>
      <AmountField
        profile={profile}
        text={text}
        onChange={(v) => {
          setTyped(v);
          setError(undefined);
        }}
        error={error}
      />
      <p className="muted" role="status">
        {kcal !== undefined
          ? t('today.alt.comes', {
              values: summary({ ...(mine !== undefined && { [measure]: mine }), energyKcal: kcal }),
            })
          : t('today.add.unknown')}
      </p>
      {notEquivalent && mine !== undefined && theirs !== undefined && (
        <p className="warning">{t('today.alt.differs', { value: say(measure, mine), ref: say(measure, theirs) })}</p>
      )}
      {kcalApart && kcal !== undefined && refKcal !== undefined && (
        <p className="muted">
          {t('today.alt.kcalApart', { kcal: num(Math.round(kcal)), ref: num(Math.round(refKcal)) })}
        </p>
      )}
      {mismatch && (
        <p className="warning">
          {t('today.alt.kindMismatch', { food: t(`today.alt.kind.${ofFood}`), item: t(`today.alt.kind.${kind}`) })}
        </p>
      )}
      <TextField label={t('today.alt.name')} value={name} onChange={setName} />
      <label className="check">
        <input type="checkbox" checked={alsoLog} onChange={(e) => setAlsoLog(e.target.checked)} />
        {t('today.alt.alsoLog')}
      </label>
      <div className="actions">
        <button type="button" className="primary small" onClick={() => void addToMenu()}>
          {t('today.alt.save')}
        </button>
        {props.allowOnce !== false && (
          <button type="button" className="secondary small" onClick={() => void add()}>
            {t('today.alt.once')}
          </button>
        )}
      </div>
      <div className="actions">
        <button type="button" className="link-button" onClick={props.onBack}>
          {t('today.add.otherFood')}
        </button>
        <button type="button" className="link-button" onClick={props.onDone}>
          {t('review.cancel')}
        </button>
      </div>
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
  const amountText = formatQuantity(entry.actual.quantity, t, typed);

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
            setText(amountText);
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
