/**
 * Products and limits in the item editor (owner, DL-82, DL-83): link a part of an option to a food found in the
 * national nutrition database or typed in from its label (values per 100 g or 100 ml, and the size of its own
 * unit, e.g. "bottle = 250 ml"), see what one portion comes to, and check it against the item's limits
 * ("up to N kcal", "preferably at least N g protein").
 */
import { useEffect, useState } from 'react';
import type { FoodSearch as FoodSearchResult, FoodView } from '../../application/usecases/foods';
import {
  checkConstraint,
  foodName,
  nutrientsOf,
  optionNutrients,
  servingFor,
  type LabelInput,
  type LabelProblem,
  type ProfilesByFood,
} from '../../domain/food/food';
import { scaleNutrients } from '../../domain/nutrition/nutrients';
import type { Constraint, OptionPart, PlanOption } from '../../domain/plan/plan';
import type { Id } from '../../domain/shared/id';
import { parseNumberInput, TextField } from '../components/fields';
import { useI18n } from '../i18n/I18nProvider';
import { useServices } from '../app/services';
import { formatConstraint } from './format';

const GENERIC = /^(יחידה|יחידות|מנה|מנות)?$/;

export const profilesOf = (foods: readonly FoodView[]): ProfilesByFood =>
  new Map(foods.map((f) => [f.food.id, f.profile]));

/** The product of one part: linked, or a way to link one. */
export function PartProduct(props: {
  part: OptionPart;
  foods: readonly FoodView[];
  onLink: (foodId: Id | undefined) => void;
}) {
  const { t, num } = useI18n();
  const { part, foods } = props;
  const linked = part.foodId ? foods.find((f) => f.food.id === part.foodId) : undefined;
  const [form, setForm] = useState<'new' | 'edit' | null>(null);
  const unitLabel =
    part.quantity.kind === 'amount' && (part.quantity.unit.kind === 'piece' || part.quantity.unit.kind === 'household')
      ? part.quantity.unit.label
      : '';

  if (form) {
    return (
      <LabelForm
        foodId={form === 'edit' ? linked?.food.id : undefined}
        initialName={part.foodText}
        initialUnit={GENERIC.test(unitLabel) ? '' : unitLabel}
        onSaved={(id) => {
          props.onLink(id);
          setForm(null);
        }}
        onCancel={() => setForm(null)}
      />
    );
  }

  if (linked) {
    const reference = linked.food.origin.source === 'tzameret';
    const beforeCooking = linked.profile.state === 'raw' || linked.profile.state === 'dry';
    const per100 = scaleNutrients(linked.profile.nutrients, linked.profile.basis.quantity, 100);
    const value = (k: string) => (typeof per100[k] === 'number' ? num(Math.round(per100[k] * 10) / 10) : '?');
    const basis = t(linked.profile.basis.unit === 'ml' ? 'food.per100ml' : 'food.per100g');
    const amount = nutrientsOf(linked.profile, part.quantity);
    const used =
      amount.ok && part.quantity.kind === 'amount' ? servingFor(linked.profile, part.quantity.unit) : undefined;
    return (
      <div className="product">
        <p>
          <strong>{t('food.product', { name: foodName(linked.food) })}</strong>
        </p>
        <p className="muted">
          {t('food.values', { basis, kcal: value('energyKcal'), protein: value('protein') })}
          {linked.profile.servings.map((s) => (
            <span key={s.label}>
              {' · '}
              {t(linked.profile.basis.unit === 'ml' ? 'food.servingMl' : 'food.servingG', {
                label: s.label,
                amount: num(s.amount),
              })}
            </span>
          ))}
        </p>
        {used && used.label !== unitLabel.trim() && (
          <p className="muted">
            {t(linked.profile.basis.unit === 'ml' ? 'food.servingUsedMl' : 'food.servingUsedG', {
              unit: unitLabel,
              label: used.label,
              amount: num(used.amount),
            })}
          </p>
        )}
        {reference && <p className="muted small-print">{t('food.fromReference')}</p>}
        {beforeCooking && <p className="deviation">{t('food.rawWarning')}</p>}
        {!amount.ok && amount.error === 'unknownUnit' && (
          <p className="field-error">
            {t(reference ? 'food.unknownUnitReference' : 'food.unknownUnit', { unit: unitLabel || '?' })}
          </p>
        )}
        <div className="actions">
          {!reference && (
            <button type="button" className="link-button" onClick={() => setForm('edit')}>
              {t('food.editValues')}
            </button>
          )}
          <button type="button" className="link-button" onClick={() => props.onLink(undefined)}>
            {t('food.unlink')}
          </button>
        </div>
        <details className="food-change">
          <summary>{t('food.change')}</summary>
          <FoodSearch initial={part.foodText} current={linked.food.id} onChoose={props.onLink} />
        </details>
      </div>
    );
  }

  return (
    <div className="product">
      <p className="muted">{t('food.noValues')}</p>
      <FoodSearch initial={part.foodText} onChoose={props.onLink} />
      <div className="actions">
        <button type="button" className="secondary small" onClick={() => setForm('new')}>
          {t('food.fromLabel')}
        </button>
      </div>
    </div>
  );
}

/**
 * Search the user's foods and the national nutrition database (NUT-8). It starts from the item's own words as a
 * suggestion; nothing is linked until the user taps a food (IMP-7: the user confirms every match).
 */
function FoodSearch(props: { initial: string; current?: Id; onChoose: (id: Id) => void }) {
  const { t, num, locale } = useI18n();
  const { foods } = useServices();
  const [query, setQuery] = useState(props.initial);
  const [result, setResult] = useState<FoodSearchResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      void foods.search(query, 6).then((r) => {
        if (live) setResult(r);
      });
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [foods, query]);

  const chooseReference = async (code: string) => {
    setBusy(true);
    const copied = await foods.useReference(code);
    setBusy(false);
    if (copied.ok) props.onChoose(copied.value.food.id);
  };
  const kcalLine = (kcal: number | null | undefined, unit: 'g' | 'ml') =>
    t(unit === 'ml' ? 'food.kcalPer100ml' : 'food.kcalPer100g', {
      kcal: typeof kcal === 'number' ? num(Math.round(kcal)) : '?',
    });
  const mine = result?.mine.filter((v) => v.food.id !== props.current) ?? [];
  const reference = result?.reference ?? [];
  const searched = result !== null && query.trim() !== '';

  return (
    <div className="food-search">
      <TextField label={t('food.search')} placeholder={t('food.searchExample')} value={query} onChange={setQuery} />
      {mine.length > 0 && (
        <>
          <p className="list-heading">{t('food.mine')}</p>
          <ul className="food-results">
            {mine.map((v) => (
              <li key={v.food.id}>
                <button type="button" onClick={() => props.onChoose(v.food.id)}>
                  <span>{foodName(v.food)}</span>
                  <span className="muted">
                    {kcalLine(
                      scaleNutrients(v.profile.nutrients, v.profile.basis.quantity, 100)['energyKcal'],
                      v.profile.basis.unit,
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {reference.length > 0 && (
        <>
          <p className="list-heading">{t('food.reference')}</p>
          <ul className="food-results">
            {reference.map((f) => (
              <li key={f.code}>
                <button type="button" disabled={busy} onClick={() => void chooseReference(f.code)}>
                  <span>{f.he}</span>
                  <span className="muted">
                    {kcalLine(f.nutrients['energyKcal'], 'g')}
                    {(f.state === 'raw' || f.state === 'dry') && (
                      <span className="badge uncertain">{t('food.beforeCooking')}</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {searched && mine.length === 0 && reference.length === 0 && <p className="muted">{t('food.noResults')}</p>}
      {result && result.attribution === null && <p className="muted">{t('food.referenceUnavailable')}</p>}
      {result?.attribution && reference.length > 0 && (
        <p className="muted small-print">{result.attribution[locale === 'en' ? 'en' : 'he']}</p>
      )}
    </div>
  );
}

type FieldKey = 'name' | 'energyKcal' | 'protein' | 'carbohydrate' | 'fat' | 'servingLabel' | 'servingAmount';

/** Values from a product label, per 100 g or 100 ml, and the size of the product's own unit (NUT-7). */
function LabelForm(props: {
  foodId: Id | undefined;
  initialName: string;
  initialUnit: string;
  onSaved: (foodId: Id) => void;
  onCancel: () => void;
}) {
  const { t, num } = useI18n();
  const { foods } = useServices();
  const [basisUnit, setBasisUnit] = useState<'g' | 'ml'>('g');
  const [fields, setFields] = useState<Record<FieldKey, string>>({
    name: props.initialName,
    energyKcal: '',
    protein: '',
    carbohydrate: '',
    fat: '',
    servingLabel: props.initialUnit,
    servingAmount: '',
  });
  const [problems, setProblems] = useState<readonly LabelProblem[]>([]);

  // Editing: start from the saved values.
  useEffect(() => {
    if (!props.foodId) return;
    let live = true;
    void foods.label(props.foodId).then((input) => {
      if (!live || !input) return;
      const text = (v: number | null) => (v === null ? '' : String(Math.round(v * 100) / 100));
      const serving = input.servings[0];
      setBasisUnit(input.basisUnit);
      setFields({
        name: input.name,
        energyKcal: text(input.energyKcal),
        protein: text(input.protein),
        carbohydrate: text(input.carbohydrate),
        fat: text(input.fat),
        servingLabel: serving?.label ?? '',
        servingAmount: serving ? String(serving.amount) : '',
      });
    });
    return () => {
      live = false;
    };
  }, [foods, props.foodId]);

  const set = (k: FieldKey) => (v: string) => setFields((f) => ({ ...f, [k]: v }));
  const number = (k: FieldKey): number | null => {
    const v = parseNumberInput(fields[k]);
    return typeof v === 'number' ? v : v === undefined ? null : Number.NaN;
  };

  const save = async () => {
    const amount = number('servingAmount');
    const label = fields.servingLabel.trim();
    const input: LabelInput = {
      name: fields.name,
      basisUnit,
      energyKcal: number('energyKcal') ?? Number.NaN,
      protein: number('protein'),
      carbohydrate: number('carbohydrate'),
      fat: number('fat'),
      servings: label || amount !== null ? [{ label, amount: amount ?? Number.NaN }] : [],
    };
    const result = await foods.saveLabel(input, props.foodId);
    if (result.ok) props.onSaved(result.value.food.id);
    else setProblems(typeof result.error === 'string' ? ['name'] : result.error);
  };
  const error = (p: LabelProblem) => (problems.includes(p) ? t(`food.problem.${p}`) : undefined);
  const per = t(basisUnit === 'ml' ? 'food.per100ml' : 'food.per100g');
  const kcal = number('energyKcal');
  const size = number('servingAmount');
  const perServing =
    kcal !== null && size !== null && Number.isFinite(kcal) && Number.isFinite(size) && size > 0
      ? Math.round((kcal * size) / 100)
      : undefined;

  return (
    <div className="label-form form">
      <p>
        <strong>{t('food.labelTitle')}</strong>
      </p>
      <TextField label={t('food.name')} value={fields.name} onChange={set('name')} error={error('name')} />
      <fieldset className="field">
        <legend>{t('food.basis')}</legend>
        <div className="chips">
          {(['g', 'ml'] as const).map((u) => (
            <button
              key={u}
              type="button"
              className="chip"
              aria-pressed={basisUnit === u}
              onClick={() => setBasisUnit(u)}
            >
              {t(u === 'ml' ? 'food.per100ml' : 'food.per100g')}
            </button>
          ))}
        </div>
      </fieldset>
      <TextField
        label={t('food.kcal', { per })}
        inputMode="decimal"
        value={fields.energyKcal}
        onChange={set('energyKcal')}
        error={error('energyKcal')}
      />
      {(['protein', 'carbohydrate', 'fat'] as const).map((k) => (
        <TextField
          key={k}
          label={t(`food.${k}`, { per })}
          optionalLabel={t('optional')}
          inputMode="decimal"
          value={fields[k]}
          onChange={set(k)}
          error={error(k)}
        />
      ))}
      <p className="hint">{t('food.servingHint')}</p>
      <div className="qty-numbers">
        <TextField
          label={t('food.servingLabel')}
          value={fields.servingLabel}
          onChange={set('servingLabel')}
          error={error('serving')}
        />
        <TextField
          label={t(basisUnit === 'ml' ? 'food.servingAmountMl' : 'food.servingAmountG')}
          inputMode="decimal"
          value={fields.servingAmount}
          onChange={set('servingAmount')}
        />
      </div>
      {perServing !== undefined && (
        <p className="muted">
          {t('food.perServingKcal', { label: fields.servingLabel.trim() || t('food.unit'), kcal: num(perServing) })}
        </p>
      )}
      <div className="actions">
        <button type="button" className="primary small" onClick={() => void save()}>
          {t('food.save')}
        </button>
        <button type="button" className="secondary small" onClick={props.onCancel}>
          {t('review.cancel')}
        </button>
      </div>
    </div>
  );
}

/** What one portion of the option comes to, and whether it keeps the item's limits. */
export function PortionCheck({ option, profiles }: { option: PlanOption; profiles: ProfilesByFood }) {
  const { t, num } = useI18n();
  const portion = optionNutrients(option.parts, profiles);
  if (!portion.linked) return null;
  const amount = (v: number, digits: number) => num(Math.round(v * 10 ** digits) / 10 ** digits);
  const checks = option.constraints
    .map((c) => ({ c, result: checkConstraint(c, portion) }))
    .filter((x) => x.result !== null);
  return (
    <div className="portion">
      <p>
        {portion.complete
          ? t('food.portion', { kcal: amount(portion.kcal, 0), protein: amount(portion.protein, 1) })
          : portion.kcal > 0
            ? t('food.portionAtLeast', { kcal: amount(portion.kcal, 0), protein: amount(portion.protein, 1) })
            : t('food.portionUnknown')}
      </p>
      {checks.map(({ c, result }, i) => (
        <p key={i} className={result === 'ok' ? 'check-ok' : result === 'unknown' ? 'muted' : 'deviation'}>
          {formatConstraint(c, t)}: {t(`food.check.${result ?? 'unknown'}`)}
        </p>
      ))}
    </div>
  );
}

/** The item's per-portion limits, editable (owner, DL-83). */
export function LimitsEditor({ option, onChange }: { option: PlanOption; onChange: (c: Constraint[]) => void }) {
  const { t } = useI18n();
  const kcal = option.constraints.find((c) => c.kind === 'maxKcalPerItem');
  const protein = option.constraints.find((c) => c.kind === 'minProteinPerItem');
  const [kcalText, setKcalText] = useState(kcal ? String(kcal.kcal) : '');
  const [proteinText, setProteinText] = useState(protein ? String(protein.grams) : '');
  const others = option.constraints.filter((c) => c.kind !== 'maxKcalPerItem' && c.kind !== 'minProteinPerItem');
  const preferred = protein?.preferred ?? true;

  const apply = (kcalValue: string, proteinValue: string, isPreferred: boolean) => {
    const k = parseNumberInput(kcalValue);
    const p = parseNumberInput(proteinValue);
    if (k === 'invalid' || p === 'invalid' || k === 0 || p === 0) return;
    onChange([
      ...(k !== undefined ? [{ kind: 'maxKcalPerItem' as const, kcal: k }] : []),
      ...(p !== undefined ? [{ kind: 'minProteinPerItem' as const, grams: p, preferred: isPreferred }] : []),
      ...others,
    ]);
  };

  return (
    <details className="limits" open={kcal !== undefined || protein !== undefined}>
      <summary>{t('food.limits')}</summary>
      <div className="qty-numbers">
        <TextField
          label={t('food.maxKcal')}
          optionalLabel={t('optional')}
          inputMode="decimal"
          value={kcalText}
          onChange={(v) => {
            setKcalText(v);
            apply(v, proteinText, preferred);
          }}
        />
        <TextField
          label={t('food.minProtein')}
          optionalLabel={t('optional')}
          inputMode="decimal"
          value={proteinText}
          onChange={(v) => {
            setProteinText(v);
            apply(kcalText, v, preferred);
          }}
        />
      </div>
      {proteinText.trim() !== '' && (
        <label className="check">
          <input type="checkbox" checked={preferred} onChange={(e) => apply(kcalText, proteinText, e.target.checked)} />
          {t('food.preferred')}
        </label>
      )}
    </details>
  );
}
