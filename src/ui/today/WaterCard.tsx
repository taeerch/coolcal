/**
 * Water on Today (HYD-1…HYD-3): a glass icon adds a glass in one tap; "−" removes the last glass after a
 * confirmation (owner, 2026-12-14); the day's total in litres, against a target when one is set; the day's
 * drinks can be changed or removed, and another amount added.
 */
import { useCallback, useState } from 'react';
import type { WaterDay } from '../../application/usecases/water';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import { useQuery, useServices } from '../app/services';
import { parseNumberInput, TextField } from '../components/fields';
import { useI18n } from '../i18n/I18nProvider';

export function WaterCard({ day }: { day: DiaryDay }) {
  const { t, num } = useI18n();
  const { water } = useServices();
  const view = useQuery(
    ['water', 'settings'],
    useCallback(() => water.day(day), [water, day]),
  );
  const [confirming, setConfirming] = useState(false);
  if (view.status !== 'ready') return null;
  const data = view.data;
  const litres = (ml: number) => num(Math.round(ml / 10) / 100, 2);
  const progress = data.targetMl ? Math.min(1, data.totalMl / data.targetMl) : null;

  return (
    <section className="panel water-card" aria-labelledby="water-heading">
      <div className="water-row">
        <h2 id="water-heading">{t('water.title')}</h2>
        <p className="water-total" role="status">
          {data.targetMl
            ? t('water.totalOf', { total: litres(data.totalMl), target: litres(data.targetMl) })
            : t('water.total', { total: litres(data.totalMl) })}
        </p>
        <div className="water-buttons">
          <button
            type="button"
            className="secondary round"
            aria-label={t('water.removeGlass')}
            disabled={data.drinks.length === 0}
            onClick={() => setConfirming(true)}
          >
            −
          </button>
          <button
            type="button"
            className="glass-button"
            aria-label={t('water.addGlass', { ml: num(data.glassMl) })}
            onClick={() => void water.addGlass(day)}
          >
            <GlassIcon />
          </button>
        </div>
      </div>
      {data.coffeeMl > 0 && (
        <p className="muted small-print">{t('water.withCoffee', { total: litres(data.coffeeMl) })}</p>
      )}
      {progress !== null && (
        <div className="water-progress" aria-hidden="true">
          <span style={{ inlineSize: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      {confirming && (
        <div className="confirm warning">
          <p>{t('water.removeConfirm')}</p>
          <div className="actions">
            <button
              type="button"
              className="primary small"
              onClick={() => {
                setConfirming(false);
                void water.removeGlass(day);
              }}
            >
              {t('water.removeYes')}
            </button>
            <button type="button" className="secondary small" onClick={() => setConfirming(false)}>
              {t('review.cancel')}
            </button>
          </div>
        </div>
      )}
      <details className="water-details">
        <summary>{t('water.details', { count: data.drinks.length })}</summary>
        <DrinkList data={data} />
        <AddAmount day={day} />
      </details>
    </section>
  );
}

function DrinkList({ data }: { data: WaterDay }) {
  const { t, num, locale } = useI18n();
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
  if (data.drinks.length === 0) return <p className="muted">{t('water.none')}</p>;
  return (
    <ul className="drink-list scroll-box">
      {data.drinks.map((d) => (
        <DrinkRow
          key={d.id}
          id={d.id}
          label={t('water.drink', { time: time.format(new Date(d.at)), ml: num(d.ml) })}
          ml={d.ml}
        />
      ))}
    </ul>
  );
}

function DrinkRow({ id, label, ml }: { id: Id; label: string; ml: number }) {
  const { t } = useI18n();
  const { water } = useServices();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(ml));
  const [error, setError] = useState<string>();

  if (editing)
    return (
      <li className="drink-row">
        <TextField label={t('water.amountMl')} inputMode="numeric" value={value} onChange={setValue} error={error}>
          <div className="actions">
            <button
              type="button"
              className="primary small"
              onClick={async () => {
                const v = parseNumberInput(value);
                const r = typeof v === 'number' ? await water.update(id, v) : { ok: false as const };
                if (r.ok) setEditing(false);
                else setError(t('water.invalid'));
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
    <li className="drink-row">
      <span>{label}</span>
      <span className="actions">
        <button type="button" className="link-button" onClick={() => setEditing(true)}>
          {t('water.edit')}
        </button>
        <button type="button" className="link-button danger-text" onClick={() => void water.remove(id)}>
          {t('water.delete')}
        </button>
      </span>
    </li>
  );
}

function AddAmount({ day }: { day: DiaryDay }) {
  const { t } = useI18n();
  const { water } = useServices();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string>();
  return (
    <div className="form">
      <TextField
        label={t('water.otherAmount')}
        inputMode="numeric"
        placeholder={t('water.otherExample')}
        value={value}
        onChange={(v) => {
          setValue(v);
          setError(undefined);
        }}
        error={error}
      >
        <button
          type="button"
          className="secondary small"
          onClick={async () => {
            const v = parseNumberInput(value);
            const r = typeof v === 'number' ? await water.add(v, day) : { ok: false as const };
            if (r.ok) setValue('');
            else setError(t('water.invalid'));
          }}
        >
          {t('water.add')}
        </button>
      </TextField>
    </div>
  );
}

/** A glass, drawn: no text on the button (HYD-1); its name is in aria-label. */
function GlassIcon() {
  return (
    <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false">
      <path
        d="M7 4h18l-2.4 23a2 2 0 0 1-2 1.8h-9.2a2 2 0 0 1-2-1.8z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M9.2 14h13.6l-1.4 13h-10.8z" fill="currentColor" opacity="0.35" />
    </svg>
  );
}
