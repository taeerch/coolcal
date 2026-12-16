/**
 * Food search (NUT-8), shared by the item editor and Today: the user's foods first, then the national nutrition
 * database. Nothing is chosen until the user taps a food (IMP-7). A database food is copied into the user's data
 * when chosen (DL-28).
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { FoodSearch as FoodSearchResult } from '../../application/usecases/foods';
import { foodName } from '../../domain/food/food';
import { scaleNutrients } from '../../domain/nutrition/nutrients';
import type { Id } from '../../domain/shared/id';
import { useServices } from '../app/services';
import { TextField } from '../components/fields';
import { useI18n } from '../i18n/I18nProvider';

/** How many foods each list shows. */
const RESULTS = 30;

/**
 * Search the user's foods and the national nutrition database (NUT-8). It starts from the item's own words as a
 * suggestion; nothing is linked until the user taps a food (IMP-7: the user confirms every match).
 */
export function FoodSearch(props: {
  initial: string;
  current?: Id;
  onChoose: (id: Id) => void;
  /** The field's label, when not the usual "search a food" */
  label?: string;
  /** Shown before the results, e.g. the item's own options that match (owner, DL-94) */
  before?: (query: string) => ReactNode;
  /** Search only once something is typed */
  onlyTyped?: boolean;
}) {
  const { t, num, locale } = useI18n();
  const { foods } = useServices();
  const [query, setQuery] = useState(props.initial);
  const [found, setResult] = useState<FoodSearchResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    if (props.onlyTyped && query.trim() === '') return;
    const timer = setTimeout(() => {
      // Alphabetical (owner, DL-100), so the list is longer than a guess at the best few.
      void foods.search(query, RESULTS).then((r) => {
        if (live) setResult(r);
      });
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [foods, query, props.onlyTyped]);

  const result = props.onlyTyped && query.trim() === '' ? null : found;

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
      <TextField
        label={props.label ?? t('food.search')}
        placeholder={t('food.searchExample')}
        value={query}
        onChange={setQuery}
      />
      {props.before?.(query)}
      {mine.length > 0 && (
        <>
          <p className="list-heading">{t('food.mine')}</p>
          <ul className="food-results scroll-box">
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
          <ul className="food-results scroll-box">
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
      {searched && result.more && <p className="hint">{t('food.more')}</p>}
      {result && result.attribution === null && <p className="muted">{t('food.referenceUnavailable')}</p>}
      {result?.attribution && reference.length > 0 && (
        <p className="muted small-print">{result.attribution[locale === 'en' ? 'en' : 'he']}</p>
      )}
    </div>
  );
}
