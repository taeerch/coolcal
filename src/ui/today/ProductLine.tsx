/**
 * The product and amount eaten for a part with no amount ("a portion of fish") or a calorie cap ("up to 100 kcal")
 * (CHK-13, DL-95). Shown under the logged row: what was chosen, or a question, and opened right after the first
 * tap. The food comes from the search (the user's foods first, then the national database); the amount starts at
 * the most that keeps within the cap, or the food's unit. The next tap on the option starts from what was saved.
 */
import { useCallback, useState } from 'react';
import { chosenProduct, kcalCap, type DiaryEntry } from '../../domain/diary/diary';
import { sameAmount } from '../../domain/food/alternative';
import { foodName, nutrientsOf } from '../../domain/food/food';
import { quantityFromText } from '../../domain/import/parsePlan';
import type { OptionPart, PlanOption } from '../../domain/plan/plan';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import { useQuery, useServices } from '../app/services';
import { FoodSearch } from '../food/FoodSearch';
import { useI18n } from '../i18n/I18nProvider';
import { formatQuantity } from '../plan/format';
import { AmountField, defaultAmount, typed } from './OutsidePlan';

export function ProductLine(props: {
  day: DiaryDay;
  entry: DiaryEntry;
  option: PlanOption;
  part: OptionPart;
  /** Open at once: the option was just ticked and has no product yet */
  autoOpen: boolean;
}) {
  const { t, num } = useI18n();
  const { entry, part } = props;
  const chosen = chosenProduct(entry, part);
  const [open, setOpen] = useState(props.autoOpen && !chosen);
  const what = part.foodText;

  if (open) return <ProductStep {...props} chosen={chosen} onClose={() => setOpen(false)} />;
  return (
    <div className="product-line">
      {chosen ? (
        <span>
          {entry.foodName} · {formatQuantity(entry.actual.quantity, t, num)}
        </span>
      ) : (
        <span className="muted">{t('today.product.ask')}</span>
      )}
      <button
        type="button"
        className="link-button"
        aria-label={t('today.product.chooseNamed', { food: what })}
        onClick={() => setOpen(true)}
      >
        {chosen ? t('today.product.change') : t('today.product.choose')}
      </button>
    </div>
  );
}

function ProductStep(props: {
  day: DiaryDay;
  entry: DiaryEntry;
  option: PlanOption;
  part: OptionPart;
  chosen: boolean;
  onClose: () => void;
}) {
  const { t, num } = useI18n();
  const { diary, foods } = useServices();
  const { entry, part } = props;
  const cap = kcalCap(props.option);
  const all = useQuery(
    ['food'],
    useCallback(() => foods.list(), [foods]),
  );
  const [foodId, setFoodId] = useState<Id | undefined>(props.chosen ? entry.foodId : undefined);
  const view = all.status === 'ready' ? all.data.find((v) => v.food.id === foodId) : undefined;
  const [typedText, setTyped] = useState<string>();
  const [error, setError] = useState<string>();
  const what = part.foodText;

  const suggested = () => {
    if (!view) return '';
    if (props.chosen && foodId === entry.foodId) return formatQuantity(entry.actual.quantity, t, typed);
    const within = cap !== undefined ? sameAmount(view.profile, 'energyKcal', cap, true) : undefined;
    return within ? formatQuantity(within, t, typed) : (defaultAmount(view.profile) ?? t('today.add.defaultGrams'));
  };
  const text = typedText ?? suggested();
  const quantity = quantityFromText(text);
  const values = view && quantity ? nutrientsOf(view.profile, quantity) : null;
  const kcal = values?.ok && typeof values.value['energyKcal'] === 'number' ? values.value['energyKcal'] : undefined;

  const save = async () => {
    if (!foodId || !quantity) return setError(t('qty.quickInvalid'));
    const r = await diary.setProduct(props.day, entry.id, foodId, quantity);
    if (r.ok) props.onClose();
    else setError(t('qty.quickInvalid'));
  };

  return (
    <div className="add-food" role="group" aria-label={t('today.product.heading', { food: what })}>
      <p className="list-heading">{t('today.product.heading', { food: what })}</p>
      {cap !== undefined && <p className="muted">{t('today.product.cap', { kcal: num(cap) })}</p>}
      {!foodId ? (
        <FoodSearch
          initial={part.foodText}
          label={t('today.product.search')}
          onChoose={(id) => {
            setFoodId(id);
            setTyped(undefined);
          }}
        />
      ) : !view ? (
        <p className="muted">{t('loading')}</p>
      ) : (
        <div className="form">
          <p>
            <strong>{foodName(view.food)}</strong>
          </p>
          <AmountField
            profile={view.profile}
            text={text}
            onChange={(v) => {
              setTyped(v);
              setError(undefined);
            }}
            error={error}
          />
          <p className="muted" role="status">
            {kcal !== undefined ? t('today.add.comesTo', { kcal: num(Math.round(kcal)) }) : t('today.add.unknown')}
          </p>
          {cap !== undefined && kcal !== undefined && kcal > cap && (
            <p className="warning">{t('today.product.overCap', { kcal: num(cap) })}</p>
          )}
          <p className="hint">{t('today.product.next')}</p>
          <div className="actions">
            <button type="button" className="primary small" onClick={() => void save()}>
              {t('today.product.save')}
            </button>
            <button
              type="button"
              className="secondary small"
              onClick={() => {
                setFoodId(undefined);
                setTyped(undefined);
              }}
            >
              {t('today.add.otherFood')}
            </button>
          </div>
        </div>
      )}
      <div className="actions">
        <button type="button" className="link-button" onClick={props.onClose}>
          {t('today.product.later')}
        </button>
      </div>
    </div>
  );
}
