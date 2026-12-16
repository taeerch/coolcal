/**
 * Coffee on Today (COF-1, COF-2, DL-111): a button per coffee type logs a cup in one tap; the day's cups, with the
 * calories of what was added, can be removed (with their diary entry, US-9). The types are set in Settings.
 */
import { useCallback } from 'react';
import { Link } from 'wouter';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { useQuery, useServices } from '../app/services';
import { useI18n } from '../i18n/I18nProvider';

export function CoffeeCard({ day }: { day: DiaryDay }) {
  const { t, num, locale } = useI18n();
  const { coffee } = useServices();
  const view = useQuery(
    ['coffee', 'settings', 'food'],
    useCallback(() => coffee.day(day), [coffee, day]),
  );
  if (view.status !== 'ready') return null;
  const { cups, types, kcal } = view.data;
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
  const calories = (v: number | null | undefined) =>
    v === null || v === undefined ? t('coffee.kcalUnknown') : t('coffee.kcal', { n: num(Math.round(v)) });

  return (
    <section className="panel coffee-card" aria-labelledby="coffee-heading">
      <div className="water-row">
        <h2 id="coffee-heading">{t('coffee.title')}</h2>
        <p className="water-total" role="status">
          {t('coffee.count', { n: cups.length })}
        </p>
      </div>
      <div className="coffee-buttons">
        {types.map(({ type }) => (
          <button
            key={type.id}
            type="button"
            className="secondary small"
            aria-label={t('coffee.add', { name: type.name })}
            onClick={() => void coffee.add(type.id, day)}
          >
            <span aria-hidden="true">☕ </span>
            {type.name}
          </button>
        ))}
      </div>
      {cups.length > 0 && (
        <details className="water-details">
          <summary>{t('coffee.cups', { n: cups.length })}</summary>
          <ul className="drink-list scroll-box">
            {cups.map((c) => (
              <li key={c.id} className="drink-row">
                <span>
                  {time.format(new Date(c.at))} · {c.name}
                  {c.additions.length > 0 && <span className="muted"> · {calories(kcal[c.id])}</span>}
                </span>
                <button
                  type="button"
                  className="link-button"
                  aria-label={t('coffee.remove', { name: c.name })}
                  onClick={() => void coffee.remove(c.id)}
                >
                  {t('coffee.removeShort')}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <Link href="/settings" className="small-print">
        {t('coffee.editTypes')}
      </Link>
    </section>
  );
}
