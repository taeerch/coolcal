/**
 * The dietitian report (DAT-7, DAT-3, US-14, BOD-6): a range of days and what goes in. The screen shows only the
 * choice and the period's summary; the report itself is a file (owner, DL-110): a PDF made on the device (two taps:
 * "make", then "share", so the share sheet opens inside a tap, DL-61) and a CSV of the same rows with a BOM.
 */
import { useCallback, useState } from 'react';
import { Link, useSearch } from 'wouter';
import { inRange } from '../../domain/body/measurement';
import { addDays, isDiaryDay, type DiaryDay } from '../../domain/shared/diaryDay';
import { useQuery, useServices } from '../app/services';
import { useI18n } from '../i18n/I18nProvider';
import { formatQuantity } from '../plan/format';
import { renderPdf } from '../pdf/render';
import { useValue } from '../body/Body';
import { Summary } from './History';
import { reportCsv } from './reportCsv';
import { reportBlocks, seriesName } from './reportDocument';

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
      <header className="screen-header">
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

type Pdf =
  | { status: 'idle' }
  | { status: 'making' }
  | { status: 'ready'; bytes: Uint8Array; pages: number }
  | { status: 'failed' };

function ReportFor({ today }: { today: DiaryDay }) {
  const { t, num, locale } = useI18n();
  const { diary, files, body } = useServices();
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
  const [measures, setMeasures] = useState(true);
  const [pdf, setPdf] = useState<Pdf>({ status: 'idle' });
  const [shared, setShared] = useState<'shared' | 'downloaded' | null>(null);
  // A change of dates or sections makes a PDF already made out of date.
  const change =
    <V,>(set: (v: V) => void) =>
    (v: V) => {
      set(v);
      setPdf({ status: 'idle' });
      setShared(null);
    };

  const bodyData = useQuery(
    ['body', 'settings'],
    useCallback(() => body.overview(), [body]),
  );
  // Only the measurements in the range (DAT-7), each series on its own (BOD-7).
  const measured =
    bodyData.status === 'ready'
      ? bodyData.data.series
          .map((s) => ({ key: s.key, points: inRange(s.points, from, to) }))
          .filter((s) => s.points.length > 0)
      : [];
  const units = bodyData.status === 'ready' ? bodyData.data.units : 'metric';
  const value = useValue(units);

  const problem = from > to ? 'report.problem.order' : addDays(from, MAX_DAYS) <= to ? 'report.problem.long' : null;
  const data = useQuery(
    ['diary', 'plan', 'water', 'workout'],
    useCallback(async () => (problem ? null : diary.report(from, to)), [diary, from, to, problem]),
  );
  const date = (d: DiaryDay, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));
  const days = data.status === 'ready' && data.data ? data.data.days : null;

  const makePdf = async () => {
    if (!days) return;
    setPdf({ status: 'making' });
    setShared(null);
    try {
      const blocks = reportBlocks(
        { from, to, today, days, measured, options: { details, water, measurements: measures } },
        {
          t,
          num,
          longDay: (d) => date(d, { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' }),
          shortDay: (d) => date(d, { day: 'numeric', month: 'numeric', year: 'numeric' }),
          chartDay: (d) => date(d, { day: 'numeric', month: 'numeric' }),
          value,
          quantity: (q) => formatQuantity(q, t, num),
        },
      );
      const made = await renderPdf(blocks, (page, of) => t('report.pdf.page', { page, of }));
      setPdf({ status: 'ready', ...made });
    } catch {
      setPdf({ status: 'failed' });
    }
  };

  const save = async (file: Parameters<typeof files.save>[0]) => {
    const outcome = await files.save(file);
    setShared(outcome === 'cancelled' ? null : outcome);
  };

  const sharePdf = () => {
    if (pdf.status !== 'ready') return;
    void save({ name: `coolcal-report-${from}-${to}.pdf`, bytes: pdf.bytes, type: 'application/pdf' });
  };

  const shareCsv = () => {
    if (!days) return;
    // Built before any await, so the share sheet opens inside the tap (DL-61).
    const rows = measures
      ? measured.flatMap((s) =>
          s.points.map((m) => ({
            day: m.diaryDay,
            what: seriesName(m.kind, m.device, t),
            value: value(m.kind, m.value),
          })),
        )
      : [];
    void save({
      name: `coolcal-report-${from}-${to}.csv`,
      text: reportCsv(days, { water, measurements: rows }, t),
      type: 'text/csv',
    });
  };

  return (
    <>
      <div className="panel report-controls">
        <div className="row">
          <label>
            {t('report.from')}
            <input
              type="date"
              value={from}
              max={today}
              onChange={(e) => isDiaryDay(e.target.value) && change(setFrom)(e.target.value)}
            />
          </label>
          <label>
            {t('report.to')}
            <input
              type="date"
              value={to}
              max={today}
              onChange={(e) => isDiaryDay(e.target.value) && change(setTo)(e.target.value)}
            />
          </label>
        </div>
        <fieldset>
          <legend>{t('report.sections')}</legend>
          <label className="check">
            <input type="checkbox" checked={details} onChange={(e) => change(setDetails)(e.target.checked)} />
            {t('report.details')}
          </label>
          <label className="check">
            <input type="checkbox" checked={water} onChange={(e) => change(setWater)(e.target.checked)} />
            {t('report.water')}
          </label>
          <label className="check">
            <input type="checkbox" checked={measures} onChange={(e) => change(setMeasures)(e.target.checked)} />
            {t('report.measurements')}
          </label>
        </fieldset>
        {problem && (
          <p role="alert" className="field-error">
            {t(problem, { n: MAX_DAYS })}
          </p>
        )}
        <div className="actions">
          {pdf.status === 'ready' ? (
            <button type="button" className="primary" onClick={sharePdf}>
              {t('report.pdf.share')}
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              disabled={!days || pdf.status === 'making'}
              onClick={() => void makePdf()}
            >
              {t(pdf.status === 'making' ? 'report.pdf.making' : 'report.pdf.make')}
            </button>
          )}
          <button type="button" className="secondary" disabled={!days} onClick={shareCsv}>
            {t('report.csv')}
          </button>
        </div>
        <p className="muted" role="status">
          {pdf.status === 'ready' && t('report.pdf.ready', { n: pdf.pages })}
          {pdf.status === 'failed' && t('report.pdf.failed')}
          {shared && ` ${t(shared === 'shared' ? 'report.shared' : 'report.downloaded')}`}
        </p>
        <p className="hint">{t('report.pdf.hint')}</p>
        <Link href="/history">{t('report.back')}</Link>
      </div>
      {days && (
        <>
          <p className="muted">
            {t('report.heading', {
              from: date(from, { day: 'numeric', month: 'numeric', year: 'numeric' }),
              to: date(days.at(-1)?.summary.day ?? to, { day: 'numeric', month: 'numeric', year: 'numeric' }),
            })}
          </p>
          <Summary days={days.map((d) => d.summary)} />
        </>
      )}
      {data.status === 'error' && <p role="alert">{t('error.generic')}</p>}
    </>
  );
}
