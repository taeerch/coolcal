/**
 * The body tab (BOD-1…BOD-5, BOD-7, BOD-8, US-11): reminders that are due, a session from the home scale or the
 * seca device, each series (one kind from one device, never merged, BOD-7) with its latest value, the change
 * since the one before and since the start, and a straight-line trend over the last measurements once there are
 * three (BOD-4); then every measurement, to correct or remove (BOD-5), and how often each reminder comes (BOD-2).
 */
import { useCallback, useState } from 'react';
import { Link } from 'wouter';
import type { BodyOverview, Series, SessionField, SessionInput } from '../../application/usecases/body';
import {
  CHART_RANGES,
  inRange,
  MIN_FOR_TREND,
  rangeStart,
  type ChartRange,
  type Due,
  type Measurement,
  type MeasurementDevice,
  type MeasurementKind,
} from '../../domain/body/measurement';
import { isDiaryDay, type DiaryDay } from '../../domain/shared/diaryDay';
import { displayUnitSymbol, fromDisplayUnit, toDisplayUnit, type UnitSystem } from '../../domain/units/display';
import { useQuery, useServices } from '../app/services';
import { TextField, parseNumberInput } from '../components/fields';
import { useI18n } from '../i18n/I18nProvider';
import { TrendChart } from './TrendChart';
import type { MessageKey } from '../i18n/messages';

type Device = SessionInput['device'];

/** How a kind is shown: in the user's units for mass and length, as a percentage for body fat. */
export function shown(kind: MeasurementKind, units: UnitSystem) {
  if (kind === 'bodyFatPct') return { symbol: '%' as const, to: (v: number) => v, from: (v: number) => v };
  const quantity = kind === 'waist' ? 'length' : 'bodyMass';
  return {
    symbol: displayUnitSymbol(quantity, units),
    to: (v: number) => toDisplayUnit(v, quantity, units),
    from: (v: number) => fromDisplayUnit(v, quantity, units),
  };
}

type Symbol = ReturnType<typeof shown>['symbol'];
const UNIT_KEY: Record<Symbol, MessageKey> = {
  kg: 'body.unit.kg',
  lb: 'body.unit.lb',
  cm: 'body.unit.cm',
  in: 'body.unit.in',
  '%': 'body.unit.pct',
};
const SYMBOL_KEY: Record<Symbol, MessageKey> = {
  kg: 'body.symbol.kg',
  lb: 'body.symbol.lb',
  cm: 'body.symbol.cm',
  in: 'body.symbol.in',
  '%': 'body.symbol.pct',
};

/** "78.4 ק״ג" in the user's units */
export function useValue(units: UnitSystem) {
  const { t, num } = useI18n();
  return (kind: MeasurementKind, canonical: number, signed = false) => {
    const s = shown(kind, units);
    const v = s.to(canonical);
    const rounded = Math.round(v * 10) / 10;
    const sign = signed ? (rounded > 0 ? '+' : rounded < 0 ? '−' : '') : '';
    return t(UNIT_KEY[s.symbol], { n: `${sign}${num(signed ? Math.abs(rounded) : rounded, 1)}` });
  };
}

export function Body() {
  const { t } = useI18n();
  const { body } = useServices();
  const data = useQuery(
    ['body', 'settings'],
    useCallback(() => body.overview(), [body]),
  );
  const [form, setForm] = useState<Device | null>(null);

  return (
    <section className="screen body">
      <header className="screen-header">
        <h1>{t('nav.body')}</h1>
      </header>
      {data.status === 'loading' && <p className="muted">{t('loading')}</p>}
      {data.status === 'error' && <p role="alert">{t('error.generic')}</p>}
      {data.status === 'ready' && (
        <>
          {data.data.due.map((d) => (
            <DueNote
              key={d.schedule}
              due={d}
              onStart={() => setForm(d.schedule === 'weighIn' ? 'homeScale' : 'seca')}
            />
          ))}
          {form ? (
            <SessionForm key={form} device={form} overview={data.data} onDone={() => setForm(null)} />
          ) : (
            <div className="actions">
              <button type="button" className="primary" onClick={() => setForm('homeScale')}>
                {t('body.add.homeScale')}
              </button>
              <button type="button" className="secondary" onClick={() => setForm('seca')}>
                {t('body.add.seca')}
              </button>
            </div>
          )}
          {data.data.series.length === 0 && <p className="muted">{t('body.empty')}</p>}
          {data.data.series.length > 0 && <Charts overview={data.data} />}
          {data.data.series.map((s) => (
            <SeriesCard key={`${s.key.kind}-${s.key.device}`} series={s} units={data.data.units} />
          ))}
          {data.data.measurements.length > 0 && <AllMeasurements overview={data.data} />}
          <Reminders overview={data.data} />
        </>
      )}
    </section>
  );
}

export function DueNote({ due, onStart }: { due: Due; onStart?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="reminder" role="status">
      <span>{t(`body.due.${due.schedule}`, { days: due.daysSince })}</span>
      {onStart && (
        <button type="button" className="link-button" onClick={onStart}>
          {t('body.due.start')}
        </button>
      )}
    </div>
  );
}

function SessionForm({ device, overview, onDone }: { device: Device; overview: BodyOverview; onDone: () => void }) {
  const { t } = useI18n();
  const { body } = useServices();
  const [day, setDay] = useState<DiaryDay>(overview.today);
  const [text, setText] = useState<Record<SessionField, string>>({
    weightKg: '',
    waistCm: '',
    bodyFatPct: '',
    muscleMassKg: '',
  });
  const [note, setNote] = useState('');
  const [problems, setProblems] = useState<readonly SessionField[]>([]);
  const [empty, setEmpty] = useState(false);
  const kindOf: Record<SessionField, MeasurementKind> = {
    weightKg: 'weight',
    waistCm: 'waist',
    bodyFatPct: 'bodyFatPct',
    muscleMassKg: 'muscleMass',
  };
  const fields: readonly SessionField[] =
    device === 'seca' ? ['weightKg', 'waistCm', 'bodyFatPct', 'muscleMassKg'] : ['weightKg', 'waistCm'];

  const save = async () => {
    const values: Partial<Record<SessionField, number>> = {};
    const typed: SessionField[] = [];
    for (const f of fields) {
      const n = parseNumberInput(text[f]);
      if (n === 'invalid') typed.push(f);
      else if (n !== undefined) values[f] = shown(kindOf[f], overview.units).from(n);
    }
    if (typed.length > 0) {
      setProblems(typed);
      return;
    }
    const result = await body.addSession({ day, device, ...values, ...(note.trim() && { note }) });
    if (result.ok) {
      onDone();
      return;
    }
    setEmpty(result.error === 'empty');
    setProblems(typeof result.error === 'string' ? [] : result.error);
  };

  const label = (f: SessionField) =>
    t(`body.field.${f}`, { unit: t(SYMBOL_KEY[shown(kindOf[f], overview.units).symbol]) });

  return (
    <section className="panel" aria-labelledby="session-heading">
      <h2 id="session-heading">{t(`body.add.${device}`)}</h2>
      <div className="field">
        <label htmlFor="session-day">{t('body.date')}</label>
        <input
          id="session-day"
          type="date"
          value={day}
          max={overview.today}
          onChange={(e) => isDiaryDay(e.target.value) && setDay(e.target.value)}
        />
      </div>
      {fields.map((f) => (
        <TextField
          key={f}
          label={label(f)}
          inputMode="decimal"
          value={text[f]}
          onChange={(v) => setText((x) => ({ ...x, [f]: v }))}
          {...(f !== 'weightKg' && { optionalLabel: t('optional') })}
          error={problems.includes(f) ? t('body.invalid') : undefined}
        />
      ))}
      {device === 'seca' && <p className="hint">{t('body.secaHint')}</p>}
      <TextField label={t('body.note')} optionalLabel={t('optional')} value={note} onChange={setNote} />
      {empty && (
        <p role="alert" className="field-error">
          {t('body.emptySession')}
        </p>
      )}
      <div className="actions">
        <button type="button" className="primary" onClick={() => void save()}>
          {t('body.save')}
        </button>
        <button type="button" className="secondary" onClick={onDone}>
          {t('review.cancel')}
        </button>
      </div>
    </section>
  );
}

export function seriesTitle(kind: MeasurementKind, device: MeasurementDevice, t: ReturnType<typeof useI18n>['t']) {
  return kind === 'waist' ? t('body.kind.waist') : `${t(`body.kind.${kind}`)} · ${t(`body.device.${device}`)}`;
}

function SeriesCard({ series, units }: { series: Series; units: UnitSystem }) {
  const { t, locale } = useI18n();
  const value = useValue(units);
  const { kind, device } = series.key;
  const s = series.summary;
  const date = (d: DiaryDay) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(`${d}T12:00:00Z`),
    );
  const title = seriesTitle(kind, device, t);
  return (
    <section className="panel series-card" aria-label={title}>
      <h2>{title}</h2>
      <p className="series-latest">
        <strong>{value(kind, s.latest.value)}</strong>{' '}
        <span className="muted">{t('body.on', { date: date(s.latest.diaryDay) })}</span>
      </p>
      {s.sincePrevious !== undefined && (
        <p className="small-print">{t('body.sincePrevious', { v: value(kind, s.sincePrevious, true) })}</p>
      )}
      {s.sinceStart !== undefined && (
        <p className="small-print">
          {t('body.sinceStart', { v: value(kind, s.sinceStart, true), date: date(s.first.diaryDay) })}
        </p>
      )}
      <p className="small-print muted">
        {s.perWeek !== undefined
          ? t('body.trend', { v: value(kind, s.perWeek, true), n: s.trendPoints ?? 0 })
          : t('body.fewForTrend', { n: MIN_FOR_TREND })}
      </p>
    </section>
  );
}

function AllMeasurements({ overview }: { overview: BodyOverview }) {
  const { t, locale } = useI18n();
  const date = (d: DiaryDay) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(`${d}T12:00:00Z`),
    );
  return (
    <details className="panel">
      <summary>{t('body.all', { n: overview.measurements.length })}</summary>
      <ul className="plain-list measurement-list scroll-box">
        {overview.measurements.map((m) => (
          <MeasurementRow key={m.id} m={m} units={overview.units} date={date(m.diaryDay)} />
        ))}
      </ul>
    </details>
  );
}

function MeasurementRow({ m, units, date }: { m: Measurement; units: UnitSystem; date: string }) {
  const { t } = useI18n();
  const { body } = useServices();
  const value = useValue(units);
  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view');
  const s = shown(m.kind, units);
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const title = seriesTitle(m.kind, m.device, t);

  const save = async () => {
    const n = parseNumberInput(text);
    if (typeof n !== 'number' || !(await body.update(m.id, s.from(n))).ok) {
      setInvalid(true);
      return;
    }
    setMode('view');
  };

  return (
    <li className="measurement-row">
      <span>
        {date} · {title}: <strong>{value(m.kind, m.value)}</strong>
        {m.note && <span className="muted"> · {m.note}</span>}
      </span>
      {mode === 'view' && (
        <span className="actions">
          <button
            type="button"
            className="link-button"
            aria-label={t('body.editOne', { what: title, date })}
            onClick={() => {
              setText(String(Math.round(s.to(m.value) * 10) / 10));
              setInvalid(false);
              setMode('edit');
            }}
          >
            {t('body.edit')}
          </button>
          <button
            type="button"
            className="link-button danger-text"
            aria-label={t('body.deleteOne', { what: title, date })}
            onClick={() => setMode('delete')}
          >
            {t('body.delete')}
          </button>
        </span>
      )}
      {mode === 'edit' && (
        <span className="row">
          <TextField
            label={t('body.newValue')}
            inputMode="decimal"
            value={text}
            onChange={setText}
            error={invalid ? t('body.invalid') : undefined}
          />
          <button type="button" className="primary small" onClick={() => void save()}>
            {t('body.save')}
          </button>
          <button type="button" className="secondary small" onClick={() => setMode('view')}>
            {t('review.cancel')}
          </button>
        </span>
      )}
      {mode === 'delete' && (
        <span className="confirm warning">
          <span>{t('body.deleteConfirm')}</span>
          <span className="actions">
            <button type="button" className="danger small" onClick={() => void body.remove(m.id)}>
              {t('body.delete')}
            </button>
            <button type="button" className="secondary small" onClick={() => setMode('view')}>
              {t('review.cancel')}
            </button>
          </span>
        </span>
      )}
    </li>
  );
}

function Reminders({ overview }: { overview: BodyOverview }) {
  const { t } = useI18n();
  const { body } = useServices();
  const [weighIn, setWeighIn] = useState(String(overview.intervals.weighInIntervalDays));
  const [seca, setSeca] = useState(String(overview.intervals.secaIntervalDays));
  const [state, setState] = useState<'idle' | 'saved' | 'invalid'>('idle');
  const save = async () => {
    const result = await body.setIntervals({
      weighInIntervalDays: Number(weighIn.trim()),
      secaIntervalDays: Number(seca.trim()),
    });
    setState(result.ok ? 'saved' : 'invalid');
  };
  return (
    <details className="panel">
      <summary>{t('body.reminders')}</summary>
      <p className="hint">{t('body.remindersHint')}</p>
      <TextField label={t('body.interval.weighIn')} inputMode="numeric" value={weighIn} onChange={setWeighIn} />
      <TextField label={t('body.interval.seca')} inputMode="numeric" value={seca} onChange={setSeca} />
      {state === 'invalid' && (
        <p role="alert" className="field-error">
          {t('body.intervalInvalid')}
        </p>
      )}
      {state === 'saved' && (
        <p role="status" className="muted">
          {t('saved')}
        </p>
      )}
      <button type="button" className="secondary" onClick={() => void save()}>
        {t('body.saveReminders')}
      </button>
    </details>
  );
}

/** The reminders on Today (BOD-2, US-11): a line each, with the way to the body tab. */
export function MeasurementReminders() {
  const { t } = useI18n();
  const { body } = useServices();
  const data = useQuery(
    ['body', 'settings'],
    useCallback(() => body.overview(), [body]),
  );
  if (data.status !== 'ready') return null;
  return (
    <>
      {data.data.due.map((d) => (
        <div key={d.schedule} className="reminder" role="status">
          <span>{t(`body.due.${d.schedule}`, { days: d.daysSince })}</span>
          <Link href="/body">{t('body.due.start')}</Link>
        </div>
      ))}
    </>
  );
}

/** BOD-3: a chart per kind over the chosen period; the weight shows each device as its own series (BOD-7). */
function Charts({ overview }: { overview: BodyOverview }) {
  const { t, locale } = useI18n();
  const value = useValue(overview.units);
  const [range, setRange] = useState<ChartRange>('3m');
  const from = rangeStart(range, overview.today);
  const date = (d: DiaryDay) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(
      new Date(`${d}T12:00:00Z`),
    );
  const kinds: readonly MeasurementKind[] = ['weight', 'waist', 'bodyFatPct', 'muscleMass'];
  return (
    <section className="panel" aria-labelledby="charts-heading">
      <h2 id="charts-heading">{t('body.charts')}</h2>
      <div className="segmented" role="tablist" aria-label={t('body.range')}>
        {CHART_RANGES.map((r) => (
          <button key={r} type="button" role="tab" aria-selected={range === r} onClick={() => setRange(r)}>
            {t(`body.range.${r}`)}
          </button>
        ))}
      </div>
      {kinds.map((kind) => {
        const series = overview.series
          .filter((s) => s.key.kind === kind)
          .map((s) => ({ label: t(`body.device.${s.key.device}`), points: inRange(s.points, from) }))
          .filter((s) => s.points.length > 0);
        if (series.length === 0) return null;
        const count = series.reduce((a, s) => a + s.points.length, 0);
        const title = t(`body.kind.${kind}`);
        return (
          <div key={kind} className="chart-block">
            <h3>{title}</h3>
            {count < 2 ? (
              <p className="muted small-print">{t('body.chartFew')}</p>
            ) : (
              <TrendChart
                series={series}
                format={(v) => value(kind, v)}
                date={date}
                label={t('body.chartLabel', { what: title, range: t(`body.range.${range}`) })}
              />
            )}
          </div>
        );
      })}
    </section>
  );
}
