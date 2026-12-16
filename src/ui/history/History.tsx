/**
 * History (DIA-1, DIA-3, DIA-4, CHK-7): a week or a month at a time. A summary on top (averages over the days with
 * something logged only, how many days that was, on how many days each target was met, and how the meals went),
 * then the days, newest first; a day opens on Today's screen, where it can be changed (DIA-2).
 */
import { useCallback, useState } from 'react';
import { Link } from 'wouter';
import { SUMMARY_NUTRIENTS, summarizePeriod, type DaySummary, type SummaryNutrient } from '../../domain/diary/summary';
import type { MealState } from '../../domain/diary/diary';
import { roundNutrient } from '../../domain/nutrition/nutrients';
import { addDays, monthRange, startOfWeek, type DiaryDay } from '../../domain/shared/diaryDay';
import { useQuery, useServices } from '../app/services';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';

type Span = 'week' | 'month';

/** The days of the week or month that contains `anchor`. */
function rangeOf(span: Span, anchor: DiaryDay, weekStart: number) {
  if (span === 'month') return monthRange(anchor);
  const from = startOfWeek(anchor, weekStart);
  return { from, to: addDays(from, 6) };
}

export function History() {
  const { t } = useI18n();
  const { diary } = useServices();
  const calendar = useQuery(
    ['diary', 'settings'],
    useCallback(() => diary.calendar(), [diary]),
  );
  const [span, setSpan] = useState<Span>('week');
  // undefined: the period that contains today
  const [anchor, setAnchor] = useState<DiaryDay>();

  return (
    <section className="screen history">
      <header className="screen-header">
        <h1>{t('nav.history')}</h1>
      </header>
      <div className="segmented" role="tablist" aria-label={t('history.span')}>
        {(['week', 'month'] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={span === s}
            onClick={() => {
              setSpan(s);
              setAnchor(undefined);
            }}
          >
            {t(`history.${s}`)}
          </button>
        ))}
      </div>
      {calendar.status === 'ready' ? (
        <Period
          span={span}
          today={calendar.data.today}
          anchor={anchor ?? calendar.data.today}
          weekStart={calendar.data.weekStart}
          onMove={setAnchor}
        />
      ) : (
        <p className="muted">{t('loading')}</p>
      )}
    </section>
  );
}

function Period(props: {
  span: Span;
  today: DiaryDay;
  anchor: DiaryDay;
  weekStart: number;
  onMove: (day: DiaryDay) => void;
}) {
  const { t, locale } = useI18n();
  const { diary } = useServices();
  const { from, to } = rangeOf(props.span, props.anchor, props.weekStart);
  const data = useQuery(
    ['diary', 'plan'],
    useCallback(() => diary.period(from, to), [diary, from, to]),
  );
  const date = (d: DiaryDay, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));
  const label =
    props.span === 'month'
      ? date(from, { month: 'long', year: 'numeric' })
      : `${date(from, { day: 'numeric', month: 'numeric' })}–${date(to, { day: 'numeric', month: 'numeric' })}`;
  const isCurrent = from <= props.today && props.today <= to;

  return (
    <>
      <nav className="day-nav" aria-label={t('history.periods')}>
        <button type="button" className="secondary small" onClick={() => props.onMove(addDays(from, -1))}>
          {t(`history.prev.${props.span}`)}
        </button>
        <span className="muted" aria-live="polite">
          {label}
        </span>
        <button
          type="button"
          className="secondary small"
          disabled={isCurrent}
          onClick={() => props.onMove(addDays(to, 1))}
        >
          {t(`history.next.${props.span}`)}
        </button>
      </nav>
      {data.status === 'ready' && (
        <>
          <Summary days={data.data.days} />
          <Link href={`/report?from=${from}&to=${to <= props.today ? to : props.today}`} className="report-link">
            {t('history.report')}
          </Link>
          <DayList days={data.data.days} today={data.data.today} date={date} />
        </>
      )}
      {data.status === 'error' && <p role="alert">{t('error.generic')}</p>}
    </>
  );
}

const UNIT: Record<SummaryNutrient, MessageKey> = {
  energyKcal: 'history.unit.energyKcal',
  protein: 'history.unit.grams',
  carbohydrate: 'history.unit.grams',
  fat: 'history.unit.grams',
};

export function Summary({ days }: { days: readonly DaySummary[] }) {
  const { t, num } = useI18n();
  const period = summarizePeriod(days);
  const amount = (n: SummaryNutrient, v: number) => t(UNIT[n], { n: num(roundNutrient(n, v)) });
  const MEAL_ORDER = [
    'complete',
    'partial',
    'skipped',
    'skippedAuto',
    'eatenOut',
  ] as const satisfies readonly MealState[];
  const meals = MEAL_ORDER.filter((s) => (period.meals[s] ?? 0) > 0).map((s) =>
    t('history.mealCount', { n: period.meals[s] ?? 0, state: t(`today.state.${s}`) }),
  );

  return (
    <section className="panel" aria-labelledby="summary-heading">
      <h2 id="summary-heading">{t('history.summary')}</h2>
      <p className="muted">{t('history.loggedDays', { n: period.logged, of: period.days })}</p>
      {period.logged > 0 && (
        <>
          <dl className="summary-rows">
            {SUMMARY_NUTRIENTS.map((n) => {
              const target = period.targets[n];
              const avg = amount(n, period.average[n].value);
              return (
                <div key={n} className="summary-row">
                  <dt>{t(`macros.${n}`)}</dt>
                  <dd>
                    <span>
                      {t('history.average', {
                        v: period.average[n].incomplete ? t('macros.atLeast', { v: avg }) : avg,
                      })}
                    </span>
                    {target && (
                      <span className="muted small-print">
                        {t('history.met', { met: target.met, of: target.of })}
                        {target.known < target.of && ` ${t('history.unknownDays', { n: target.of - target.known })}`}
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          {meals.length > 0 && <p className="muted small-print">{t('history.meals', { list: meals.join(' · ') })}</p>}
        </>
      )}
    </section>
  );
}

function DayList(props: {
  days: readonly DaySummary[];
  today: DiaryDay;
  date: (d: DiaryDay, o: Intl.DateTimeFormatOptions) => string;
}) {
  const { t, num } = useI18n();
  return (
    <section className="panel" aria-labelledby="days-heading">
      <h2 id="days-heading">{t('history.days')}</h2>
      <ul className="plain-list day-list">
        {[...props.days].reverse().map((d) => {
          const done = d.meals.filter((m) => m.state === 'complete' || m.state === 'eatenOut').length;
          const tags = d.logged
            ? [
                t('history.mealsDone', { done, of: d.meals.length }),
                ...(['skipped', 'skippedAuto', 'eatenOut'] as const)
                  .filter((s) => d.meals.some((m) => m.state === s))
                  .map((s) => t(`today.state.${s}`)),
              ]
            : [t('history.noData')];
          const kcal = d.totals.energyKcal;
          const protein = d.totals.protein;
          const kcalText = t('history.unit.energyKcal', { n: num(roundNutrient('energyKcal', kcal.value)) });
          const proteinText = t('history.unit.grams', { n: num(roundNutrient('protein', protein.value)) });
          return (
            <li key={d.day}>
              <Link href={`/day/${d.day}`} className="day-row">
                <span className="day-date">
                  {d.day === props.today
                    ? t('nav.today')
                    : props.date(d.day, { weekday: 'short', day: 'numeric', month: 'numeric' })}
                </span>
                {d.logged && (
                  <span>
                    {kcal.incomplete ? t('macros.atLeast', { v: kcalText }) : kcalText} ·{' '}
                    {t('history.protein', {
                      v: protein.incomplete ? t('macros.atLeast', { v: proteinText }) : proteinText,
                    })}
                  </span>
                )}
                <span className="day-tags">
                  {tags.map((tag) => (
                    <span key={tag} className="tag">
                      {tag}
                    </span>
                  ))}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
