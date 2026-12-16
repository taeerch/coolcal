/**
 * Coffee types in Settings (COF-1, COF-2, COF-4, DL-111): each type has a name, the cup's size and what goes in it
 * (a food from the user's foods or the national database, with an amount), with the calories that come to. Changes
 * reach the next cups only; cups already logged keep what they were. A checkbox says whether coffee counts as
 * drinking water.
 */
import { useCallback, useState } from 'react';
import type { AdditionView, CoffeeTypeView } from '../../application/usecases/coffee';
import type { CoffeeAddition, CoffeeType } from '../../domain/coffee/coffee';
import { nutrientsOf } from '../../domain/food/food';
import type { Id } from '../../domain/shared/id';
import { quantityFromText } from '../../domain/import/parsePlan';
import { useQuery, useServices } from '../app/services';
import { TextField, parseNumberInput } from '../components/fields';
import { FoodSearch } from '../food/FoodSearch';
import { useI18n } from '../i18n/I18nProvider';
import { formatQuantity } from '../plan/format';
import { AmountField, defaultAmount } from '../today/OutsidePlan';
import type { FoodView } from '../../application/usecases/foods';

export function CoffeeSettings() {
  const { t } = useI18n();
  const { coffee } = useServices();
  const view = useQuery(
    ['coffee', 'settings', 'food'],
    useCallback(() => coffee.day(), [coffee]),
  );
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  if (view.status !== 'ready') return null;
  const { types, countsAsWater } = view.data;
  const all = types.map((v) => v.type);

  const save = async (next: readonly CoffeeType[]) => {
    const r = await coffee.saveTypes(next);
    if (r.ok) setEditing(null);
    return r.ok;
  };

  return (
    <section className="panel" id="coffee" aria-labelledby="coffee-settings-heading">
      <h2 id="coffee-settings-heading">{t('coffee.settings')}</h2>
      <p className="hint">{t('coffee.settingsHint')}</p>
      <ul className="plain-list coffee-types">
        {types.map((v) =>
          editing === v.type.id ? (
            <li key={v.type.id}>
              <TypeEditor
                initial={v}
                onSave={(type) => save(all.map((x) => (x.id === type.id ? type : x)))}
                onCancel={() => setEditing(null)}
                onDelete={() => void save(all.filter((x) => x.id !== v.type.id))}
              />
            </li>
          ) : (
            <li key={v.type.id} className="coffee-type-row">
              <TypeSummary view={v} />
              <button type="button" className="secondary small" onClick={() => setEditing(v.type.id)}>
                {t('coffee.edit')}
              </button>
            </li>
          ),
        )}
      </ul>
      {editing === 'new' ? (
        <TypeEditor onSave={(type) => save([...all, type])} onCancel={() => setEditing(null)} />
      ) : (
        <button type="button" className="secondary" onClick={() => setEditing('new')}>
          {t('coffee.newType')}
        </button>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={countsAsWater}
          onChange={(e) => void coffee.setCountsAsWater(e.target.checked)}
        />
        {t('coffee.countsAsWater')}
      </label>
    </section>
  );
}

function TypeSummary({ view }: { view: CoffeeTypeView }) {
  const { t, num } = useI18n();
  const { type, additions, kcal } = view;
  const added = additions.map((a) => `${a.name} ${formatQuantity(a.quantity, t, num)}`).join(', ');
  return (
    <span>
      <strong>{type.name}</strong> · {t('coffee.sizeShort', { ml: num(type.sizeMl) })}
      {added && <span className="muted"> · {added}</span>}
      <span className="muted">
        {' · '}
        {kcal === null ? t('coffee.kcalUnknown') : t('coffee.kcal', { n: num(Math.round(kcal)) })}
      </span>
    </span>
  );
}

function TypeEditor(props: {
  initial?: CoffeeTypeView;
  onSave: (type: CoffeeType) => Promise<boolean>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const { t, num } = useI18n();
  const [name, setName] = useState(props.initial?.type.name ?? '');
  const [size, setSize] = useState(String(props.initial?.type.sizeMl ?? 200));
  const [additions, setAdditions] = useState<readonly AdditionView[]>(props.initial?.additions ?? []);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string>();

  const save = async () => {
    const ml = parseNumberInput(size);
    if (name.trim() === '') return setError(t('coffee.problem.name'));
    if (typeof ml !== 'number' || ml < 10 || ml > 1000) return setError(t('coffee.problem.size'));
    const type: CoffeeType = {
      id: props.initial?.type.id ?? `type-${Date.now().toString(36)}`,
      name: name.trim(),
      sizeMl: ml,
      additions: additions.map((a): CoffeeAddition => ({ foodId: a.foodId, quantity: a.quantity })),
    };
    if (!(await props.onSave(type))) setError(t('coffee.problem.save'));
  };

  return (
    <div className="form coffee-editor" role="group" aria-label={t('coffee.editor')}>
      <TextField label={t('coffee.name')} value={name} onChange={setName} />
      <TextField label={t('coffee.size')} inputMode="numeric" value={size} onChange={setSize} />
      <p className="list-heading">{t('coffee.additions')}</p>
      {additions.length === 0 && <p className="muted">{t('coffee.noAdditions')}</p>}
      <ul className="plain-list">
        {additions.map((a, i) => (
          <li key={`${a.foodId}-${i}`} className="drink-row">
            <span>
              {a.name} · {formatQuantity(a.quantity, t, num)}
              <span className="muted">
                {' · '}
                {typeof a.nutrients?.['energyKcal'] === 'number'
                  ? t('coffee.kcal', { n: num(Math.round(a.nutrients['energyKcal'])) })
                  : t('coffee.kcalUnknown')}
              </span>
            </span>
            <button
              type="button"
              className="link-button"
              aria-label={t('coffee.removeAddition', { name: a.name })}
              onClick={() => setAdditions(additions.filter((_, j) => j !== i))}
            >
              {t('coffee.removeShort')}
            </button>
          </li>
        ))}
      </ul>
      {adding ? (
        <AddAddition
          onAdd={(a) => {
            setAdditions([...additions, a]);
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        additions.length < 5 && (
          <button type="button" className="secondary small" onClick={() => setAdding(true)}>
            {t('coffee.addAddition')}
          </button>
        )
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" className="primary small" onClick={() => void save()}>
          {t('action.save')}
        </button>
        <button type="button" className="secondary small" onClick={props.onCancel}>
          {t('review.cancel')}
        </button>
        {props.onDelete && (
          <button type="button" className="link-button" onClick={props.onDelete}>
            {t('coffee.deleteType')}
          </button>
        )}
      </div>
    </div>
  );
}

/** An addition: a food from the search, then its amount, typed as on Today ("100 מ״ל", "1 כפית"). */
function AddAddition(props: { onAdd: (a: AdditionView) => void; onCancel: () => void }) {
  const { t, num } = useI18n();
  const { foods, coffee } = useServices();
  const [chosen, setChosen] = useState<FoodView | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();

  const choose = async (id: Id) => {
    const view = (await foods.list()).find((v) => v.food.id === id);
    if (!view) return;
    setChosen(view);
    setText(defaultAmount(view.profile) ?? t('coffee.defaultAmount'));
  };

  if (!chosen)
    return (
      <div className="add-food">
        <FoodSearch initial="" label={t('coffee.searchAddition')} onChoose={(id) => void choose(id)} />
        <button type="button" className="secondary small" onClick={props.onCancel}>
          {t('review.cancel')}
        </button>
      </div>
    );
  const quantity = quantityFromText(text);
  const values = quantity ? nutrientsOf(chosen.profile, quantity) : null;
  const kcal = values?.ok ? values.value['energyKcal'] : undefined;
  return (
    <div className="add-food">
      <AmountField
        profile={chosen.profile}
        text={text}
        onChange={(v) => {
          setText(v);
          setError(undefined);
        }}
        error={error}
      />
      <p className="muted" role="status">
        {typeof kcal === 'number' ? t('coffee.kcal', { n: num(Math.round(kcal)) }) : t('coffee.kcalUnknown')}
      </p>
      <div className="actions">
        <button
          type="button"
          className="primary small"
          onClick={async () => {
            if (!quantity || quantity.kind !== 'amount') return setError(t('qty.quickInvalid'));
            props.onAdd(await coffee.addition(chosen.food.id, quantity));
          }}
        >
          {t('coffee.addThis')}
        </button>
        <button type="button" className="secondary small" onClick={props.onCancel}>
          {t('review.cancel')}
        </button>
      </div>
    </div>
  );
}
