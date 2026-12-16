/**
 * The dietitian report (DAT-7, DAT-3, US-14): a range of days, oldest first, as a readable Hebrew page: the
 * period's summary, then each day with its meals, what was eaten in each (the plan's amount beside a changed one,
 * substitutions, additions, meals skipped or eaten out), the day's totals and, if chosen, the water. "Print or save
 * as PDF" prints this page (the browser makes the PDF, so Hebrew stays right to left, DL-12); "CSV for Excel" shares
 * the same rows as a file with a BOM. Only the chosen range and sections are in either.
 */
import { useCallback, useState } from 'react';
import { Link, useSearch } from 'wouter';
import type { ReportDay, ReportLine } from '../../domain/diary/report';
import { SUMMARY_NUTRIENTS } from '../../domain/diary/summary';
import { hasTarget } from '../../domain/nutrition/progress';
import { roundNutrient } from '../../domain/nutrition/nutrients';
import { addDays, isDiaryDay, type DiaryDay } from '../../domain/shared/diaryDay';
import { useQuery, useServices } from '../app/services';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
import { formatQuantity } from '../plan/format';
import { targetText } from '../today/MacroCard';
import { Summary } from './History';
import { reportCsv } from './reportCsv';

/** The default range: the last two weeks (US-14). */
const DEFAULT_DAYS = 14;
/** The longest range read at once */
export const MAX_DAYS = 400;

export function Report() {
  const { t } = useI18n();
  const { diary } = useServices();
  const calendar = useQuery(
    ['diary', 'settings'],
    useCallback(() => diary.calendar(), [diary]),
  );
  return (
    <section className="screen report">
      <header className="screen-header no-print">
        <h1>{t('report.title')}</h1>
      </header>
      {calendar.status === 'ready' ? (
        <ReportFor today={calendar.data.today} />
      ) : (
        <p className="muted">{t('loading')}</p>
      )}
    </section>
  );
}

function ReportFor({ today }: { today: DiaryDay }) {
  const { t, locale } = useI18n();
  const { diary, files } = useServices();
  // History opens the report for the period it shows: /report?from=…&to=…
  const params = new URLSearchParams(useSearch());
  const given = (k: string) => {
    const v = params.get(k);
    return v && isDiaryDay(v) && v <= today ? v : undefined;
  };
  const [from, setFrom] = useState<DiaryDay>(given('from') ?? addDays(today, -(DEFAULT_DAYS - 1)));
  const [to, setTo] = useState<DiaryDay>(given('to') ?? today);
  const [details, setDetails] = useState(true);
  const [water, setWater] = useState(true);
  const [shared, setShared] = useState<'shared' | 'downloaded' | null>(null);

  const problem = from > to ? 'report.problem.order' : addDays(from, MAX_DAYS) <= to ? 'report.problem.long' : null;
  const data = useQuery(
    ['diary', 'plan', 'water'],
    useCallback(async () => (problem ? null : diary.report(from, to)), [diary, from, to, problem]),
  );
  const date = (d: DiaryDay, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));
  const short = (d: DiaryDay) => date(d, { day: 'numeric', month: 'numeric', year: 'numeric' });
  const days = data.status === 'ready' && data.data ? data.data.days : null;

  const shareCsv = async () => {
    if (!days) return;
    // Built from what is on the screen, before any await, so the share sheet opens inside the tap (DL-61).
    const text = reportCsv(days, { water }, t);
    const outcome = await files.save({ name: `coolcal-report-${from}-${to}.csv`, text, type: 'text/csv' });
    setShared(outcome === 'cancelled' ? null : outcome);
  };

  return (
    <>
      <div className="panel no-print report-controls">
        <div className="row">
          <label>
            {t('report.from')}
            <input
              type="date"
              value={from}
              max={today}
              onChange={(e) => isDiaryDay(e.target.value) && setFrom(e.target.value)}
            />
          </label>
          <label>
            {t('report.to')}
            <input
              type="date"
              value={to}
              max={today}
              onChange={(e) => isDiaryDay(e.target.value) && setTo(e.target.value)}
            />
          </label>
        </div>
        <fieldset>
          <legend>{t('report.sections')}</legend>
          <label className="check">
            <input type="checkbox" checked={details} onChange={(e) => setDetails(e.target.checked)} />
            {t('report.details')}
          </label>
          <label className="check">
            <input type="checkbox" checked={water} onChange={(e) => setWater(e.target.checked)} />
            {t('report.water')}
          </label>
        </fieldset>
        {problem && (
          <p role="alert" className="field-error">
            {t(problem, { n: MAX_DAYS })}
          </p>
        )}
        <div className="actions">
          <button type="button" className="primary" disabled={!days} onClick={() => window.print()}>
            {t('report.print')}
          </button>
          <button type="button" className="secondary" disabled={!days} onClick={() => void shareCsv()}>
            {t('report.csv')}
          </button>
        </div>
        <p className="hint">{t('report.printHint')}</p>
        {shared && (
          <p className="muted" role="status">
            {t(shared === 'shared' ? 'report.shared' : 'report.downloaded')}
          </p>
        )}
        <Link href="/history">{t('report.back')}</Link>
      </div>

      {days && (
        <article className="report-body" aria-labelledby="report-heading">
          <h2 id="report-heading">
            {t('report.heading', { from: short(from), to: short(days.at(-1)?.summary.day ?? to) })}
          </h2>
          <p className="muted small-print">{t('report.made', { when: short(today) })}</p>
          <Targets days={days} />
          <Summary days={days.map((d) => d.summary)} />
          {days.map((d) => (
            <Day
              key={d.summary.day}
              day={d}
              label={date(d.summary.day, { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' })}
              details={details}
              water={water}
            />
          ))}
          {days.length === 0 && <p className="muted">{t('history.noData')}</p>}
        </article>
      )}
      {data.status === 'error' && <p role="alert">{t('error.generic')}</p>}
    </>
  );
}

/** The targets in force on the last day of the range that had any (DL-93). */
function Targets({ days }: { days: readonly ReportDay[] }) {
  const { t, num } = useI18n();
  const targets = [...days].reverse().find((d) => SUMMARY_NUTRIENTS.some((n) => hasTarget(d.summary.targets[n])))
    ?.summary.targets;
  if (!targets) return null;
  const list = SUMMARY_NUTRIENTS.flatMap((n) => {
    const target = targets[n];
    if (!target || !hasTarget(target)) return [];
    const value = (v: number) => t(UNIT[n], { n: num(roundNutrient(n, v)) });
    return [`${t(`macros.${n}`)}: ${targetText(target, value, t)}`];
  });
  return <p>{t('report.targets', { list: list.join(' · ') })}</p>;
}

const UNIT = {
  energyKcal: 'history.unit.energyKcal',
  protein: 'history.unit.grams',
  carbohydrate: 'history.unit.grams',
  fat: 'history.unit.grams',
} as const satisfies Record<string, MessageKey>;

function Day(props: { day: ReportDay; label: string; details: boolean; water: boolean }) {
  const { t, num } = useI18n();
  const { summary, meals, outside, waterMl } = props.day;
  const totals = SUMMARY_NUTRIENTS.map((n) => {
    const total = summary.totals[n];
    const v = t(UNIT[n], { n: num(roundNutrient(n, total.value)) });
    return `${t(`macros.${n}`)} ${total.incomplete ? t('macros.atLeast', { v }) : v}`;
  });
  const states = meals.map((m) => `${m.name}: ${t(`report.state.${m.state}`)}`);

  return (
    <section className="report-day" aria-label={props.label}>
      <h3>{props.label}</h3>
      {!summary.logged ? (
        <p className="muted">{t('history.noData')}</p>
      ) : (
        <>
          <p className="report-totals">{totals.join(' · ')}</p>
          {props.details ? (
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('report.col.food')}</th>
                  <th scope="col">{t('report.col.amount')}</th>
                  <th scope="col">{t('macros.energyKcal')}</th>
                  <th scope="col">{t('macros.protein')}</th>
                </tr>
              </thead>
              {meals.map((m) => (
                <tbody key={m.name}>
                  <tr className="report-meal">
                    <th scope="rowgroup" colSpan={4}>
                      {m.name} · {t(`report.state.${m.state}`)}
                      {m.byPortion && ` · ${t('report.byPortion')}`}
                    </th>
                  </tr>
                  {m.lines.map((l, i) => (
                    <Line key={i} line={l} inMeal />
                  ))}
                </tbody>
              ))}
              {outside.length > 0 && (
                <tbody>
                  <tr className="report-meal">
                    <th scope="rowgroup" colSpan={4}>
                      {t('report.outside')}
                    </th>
                  </tr>
                  {outside.map((l, i) => (
                    <Line key={i} line={l} inMeal={false} />
                  ))}
                </tbody>
              )}
            </table>
          ) : (
            <p className="small-print">{states.join(' · ')}</p>
          )}
        </>
      )}
      {props.water && waterMl > 0 && (
        <p className="small-print">{t('report.waterDrunk', { total: num(waterMl / 1000, 2) })}</p>
      )}
    </section>
  );
}

function Line({ line, inMeal }: { line: ReportLine; inMeal: boolean }) {
  const { t, num } = useI18n();
  const mark = lineMark(line, inMeal);
  const value = (n: 'energyKcal' | 'protein') => {
    const v = line.nutrients[n];
    if (typeof v !== 'number') return '—';
    const text =
      n === 'energyKcal' ? num(roundNutrient(n, v)) : t('history.unit.grams', { n: num(roundNutrient(n, v)) });
    return line.estimate ? t('report.estimate', { v: text }) : text;
  };
  return (
    <tr>
      <td>
        <bdi>{line.foodName}</bdi>
        {mark && <span className="muted"> ({t(mark)})</span>}
        {line.note && <span className="muted"> · {line.note}</span>}
      </td>
      <td>
        {formatQuantity(line.actual, t, num)}
        {line.planned && (
          <span className="deviation"> ({t('report.planned', { q: formatQuantity(line.planned, t, num) })})</span>
        )}
      </td>
      <td>{value('energyKcal')}</td>
      <td>{value('protein')}</td>
    </tr>
  );
}

/** What kind of line it is, when it is not simply the plan's item (CHK-4, CHK-5, CHK-14). */
export function lineMark(line: ReportLine, inMeal: boolean): MessageKey | null {
  if (line.kind === 'substitution') return 'report.kind.substitution';
  if (line.kind === 'eatenOut') return 'report.kind.eatenOut';
  if (line.kind === 'unplanned' && inMeal) return 'report.kind.added';
  return null;
}
