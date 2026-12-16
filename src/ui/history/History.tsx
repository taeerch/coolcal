/**
 * History (DIA-1, DIA-3, DIA-4, CHK-7): a week or a month at a time. A summary on top (averages over the days with
 * something logged only, how many days that was, on how many days each target was met, how the meals went, and the
 * workouts), then the period as a small calendar, and a date field: a day opens on Today's screen, where it can be
 * seen and changed (DIA-2). No long list of days (owner, DL-109); the details go out as a report (DL-110).
 */
import { useCallback, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { SUMMARY_NUTRIENTS, summarizePeriod, type DaySummary, type SummaryNutrient } from '../../domain/diary/summary';
import type { MealState } from '../../domain/diary/diary';
import { roundNutrient } from '../../domain/nutrition/nutrients';
import { addDays, isDiaryDay, monthRange, startOfWeek, weekdayOf, type DiaryDay } from '../../domain/shared/diaryDay';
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
    ['diary', 'plan', 'workout'],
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
          <DayGrid
            from={from}
            to={to}
            days={data.data.days}
            today={data.data.today}
            weekStart={props.weekStart}
            date={date}
          />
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
    'moved',
  ] as const satisfies readonly MealState[];
  const meals = MEAL_ORDER.filter((s) => (period.meals[s] ?? 0) > 0).map((s) =>
    t('history.mealCount', { n: period.meals[s] ?? 0, state: t(`today.state.${s}`) }),
  );

  return (
    <section className="panel" aria-labelledby="summary-heading">
      <h2 id="summary-heading">{t('history.summary')}</h2>
      <p className="muted">{t('history.loggedDays', { n: period.logged, of: period.days })}</p>
      <p className="muted">
        {t('history.workouts', { n: period.workouts, of: period.days })}
        {period.workoutsA + period.workoutsB > 0 &&
          ` (${t('history.workoutsAB', { a: period.workoutsA, b: period.workoutsB })})`}
      </p>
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

/** The period as a calendar: a tinted day has something logged, a dot is a workout; a day opens on Today (DIA-2). */
function DayGrid(props: {
  from: DiaryDay;
  to: DiaryDay;
  days: readonly DaySummary[];
  today: DiaryDay;
  weekStart: number;
  date: (d: DiaryDay, o: Intl.DateTimeFormatOptions) => string;
}) {
  const { t } = useI18n();
  const [, navigate] = useLocation();
  const byDay = new Map(props.days.map((d) => [d.day, d]));
  const cells: (DiaryDay | null)[] = Array.from(
    { length: (weekdayOf(props.from) - props.weekStart + 7) % 7 },
    () => null,
  );
  for (let d = props.from; d <= props.to; d = addDays(d, 1)) cells.push(d);
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    props.date(addDays(startOfWeek(props.from, props.weekStart), i), { weekday: 'narrow' }),
  );
  const last = props.to < props.today ? props.to : props.today;

  return (
    <section className="panel" aria-labelledby="days-heading">
      <h2 id="days-heading">{t('history.days')}</h2>
      <div className="day-grid">
        {weekdays.map((w, i) => (
          <span key={i} className="day-grid-weekday" aria-hidden="true">
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`blank-${i}`} />;
          const s = byDay.get(d);
          const number = props.date(d, { day: 'numeric' });
          if (d > props.today)
            return (
              <span key={d} className="day-cell future" aria-hidden="true">
                {number}
              </span>
            );
          const notes = [
            s?.logged ? t('history.cell.logged') : t('history.noData'),
            ...(s?.workout
              ? [s.workout === 'workout' ? t('history.cell.workout') : t('workout.kind', { kind: s.workout })]
              : []),
          ];
          return (
            <Link
              key={d}
              href={`/day/${d}`}
              className={`day-cell${s?.logged ? ' logged' : ''}${d === props.today ? ' today' : ''}`}
              aria-label={`${d === props.today ? t('nav.today') : props.date(d, { weekday: 'long', day: 'numeric', month: 'numeric' })}: ${notes.join(', ')}`}
            >
              {number}
              {s?.workout === 'workout' && <span className="workout-dot" aria-hidden="true" />}
              {(s?.workout === 'A' || s?.workout === 'B') && (
                <span className="workout-letter" aria-hidden="true">
                  {s.workout}
                </span>
              )}
            </Link>
          );
        })}
      </div>
      <p className="muted small-print day-grid-legend">
        <span className="legend-logged" aria-hidden="true" /> {t('history.cell.logged')}
        <span className="workout-letter" aria-hidden="true">
          A/B
        </span>{' '}
        {t('history.cell.workout')}
      </p>
      <label className="go-to-day">
        {t('history.goTo')}
        <input
          type="date"
          max={props.today}
          onChange={(e) => {
            const v = e.target.value;
            if (isDiaryDay(v) && v <= props.today) navigate(`/day/${v}`);
          }}
        />
      </label>
      <Link href={`/report?from=${props.from}&to=${last}`} className="report-link">
        {t('history.report')}
      </Link>
    </section>
  );
}
