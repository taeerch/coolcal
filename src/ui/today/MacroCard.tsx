/**
 * Calories and macros at the top of Today (owner, 2026-12-16, DSH-1…DSH-5, PLN-8, DL-93): what the day's entries
 * add up to, against the targets in force that day: one number ("1,800 kcal"), a range ("90–110 g protein"),
 * both, or one bound. Targets are kept with the plan (DL-32) and edited here; a change applies from today.
 */
import { useState } from 'react';
import type { DayView } from '../../application/usecases/diary';
import { countedEntries } from '../../domain/diary/diary';
import { roundNutrient, sumNutrients } from '../../domain/nutrition/nutrients';
import { hasTarget, targetProgress, type Progress } from '../../domain/nutrition/progress';
import { badTargets, type NutrientTarget, type TargetNutrient, type TargetSet } from '../../domain/plan/plan';
import { useServices } from '../app/services';
import { TextField } from '../components/fields';
import { useI18n } from '../i18n/I18nProvider';

const ROWS = ['energyKcal', 'protein', 'carbohydrate', 'fat', 'fiber'] as const satisfies readonly TargetNutrient[];

export function MacroCard({ view }: { view: DayView }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const meals = view.plan?.template?.meals ?? [];
  const eaten = countedEntries(view.entries, meals);
  const notCounted = meals.filter((m) => m.byPortion).map((m) => m.name);
  const totals = sumNutrients(eaten.map((e) => e.nutrients));
  const targets: TargetSet = view.plan?.version.targets ?? {};
  const anyTarget = ROWS.some((n) => hasTarget(targets[n]));
  const incomplete = eaten.length > 0 && ROWS.slice(0, 4).some((n) => totals[n].incomplete);
  const sources = new Set(ROWS.flatMap((n) => (hasTarget(targets[n]) ? [targets[n]?.source] : [])));
  const isToday = view.day === view.today;

  return (
    <section className="panel macro-card" aria-labelledby="macro-heading">
      <div className="meal-card-head">
        <h2 id="macro-heading">{t('macros.title')}</h2>
        {anyTarget && (
          <span className="muted small-print">
            {t(sources.has('dietitian') ? 'macros.source.dietitian' : 'macros.source.manual')}
          </span>
        )}
      </div>
      {ROWS.map((n) =>
        n === 'fiber' && !hasTarget(targets.fiber) ? null : (
          <MacroRow key={n} nutrient={n} eaten={totals[n].value} atLeast={totals[n].incomplete} target={targets[n]} />
        ),
      )}
      {incomplete && <p className="muted small-print">{t('today.totalsIncomplete')}</p>}
      {notCounted.length > 0 && (
        <p className="muted small-print">{t('macros.notCounted', { meals: notCounted.join(', ') })}</p>
      )}
      {editing && view.plan ? (
        <TargetEditor targets={targets} onDone={() => setEditing(false)} />
      ) : view.plan && isToday ? (
        <button type="button" className="link-button" onClick={() => setEditing(true)}>
          {t(anyTarget ? 'macros.edit' : 'macros.set')}
        </button>
      ) : !view.plan ? (
        <p className="muted small-print">{t('macros.needPlan')}</p>
      ) : null}
    </section>
  );
}

function MacroRow(props: {
  nutrient: TargetNutrient;
  eaten: number;
  atLeast: boolean;
  target: NutrientTarget | undefined;
}) {
  const { t, num } = useI18n();
  const { nutrient, eaten } = props;
  const value = (v: number) => num(roundNutrient(nutrient, v));
  const amount = nutrient === 'energyKcal' ? value(eaten) : t('macros.grams', { n: value(eaten) });
  const progress = targetProgress(props.target, eaten);
  const pct = (v: number) => `${Math.min(100, (v / (progress?.scale ?? 1)) * 100)}%`;
  return (
    <div className={`macro-row ${progress?.status ?? ''}`} data-nutrient={nutrient}>
      <div className="macro-head">
        <span className="macro-name">
          <span className="macro-swatch" aria-hidden="true" />
          {t(`macros.${nutrient}`)}
        </span>
        <span className="macro-value">{props.atLeast ? t('macros.atLeast', { v: amount }) : amount}</span>
      </div>
      {progress && props.target && (
        <>
          <div className="macro-bar" aria-hidden="true">
            {progress.low !== undefined && progress.high !== undefined && progress.low !== progress.high && (
              <span
                className="band"
                style={{
                  insetInlineStart: pct(progress.low),
                  inlineSize: `calc(${pct(progress.high)} - ${pct(progress.low)})`,
                }}
              />
            )}
            <span className="fill" style={{ inlineSize: pct(eaten) }} />
            {props.target.ideal !== undefined && props.target.ideal < progress.scale && (
              <span className="mark" style={{ insetInlineStart: pct(props.target.ideal) }} />
            )}
          </div>
          <p className="macro-foot muted small-print">
            {targetText(props.target, value, t)} · {statusText(props.target, progress, eaten, value, t)}
          </p>
        </>
      )}
    </div>
  );
}

type T = ReturnType<typeof useI18n>['t'];

/** "יעד 1,800", "טווח 90–110", "לפחות 25", "עד 60", or a number with a range. */
export function targetText(target: NutrientTarget, value: (v: number) => string, t: T): string {
  const parts: string[] = [];
  if (target.ideal !== undefined) parts.push(t('macros.target.ideal', { n: value(target.ideal) }));
  if (target.min !== undefined && target.max !== undefined)
    parts.push(t('macros.target.range', { min: value(target.min), max: value(target.max) }));
  else if (target.min !== undefined) parts.push(t('macros.target.min', { n: value(target.min) }));
  else if (target.max !== undefined) parts.push(t('macros.target.max', { n: value(target.max) }));
  return parts.join(' · ');
}

/** What is left, reached or over: by the range when there is one, else by the number. */
function statusText(target: NutrientTarget, p: Progress, eaten: number, value: (v: number) => string, t: T): string {
  const range = target.min !== undefined || target.max !== undefined;
  if (p.status === 'above') return t(range ? 'macros.overRange' : 'macros.overIdeal', { n: value(p.over) });
  if (p.status === 'below') return t(range ? 'macros.missing' : 'macros.left', { n: value(p.missing) });
  if (p.toIdeal !== undefined && value(p.toIdeal) !== value(0) && p.toIdeal > 0)
    return t(range ? 'macros.inRangeToIdeal' : 'macros.left', { n: value(p.toIdeal) });
  if (target.max !== undefined && target.min === undefined && target.ideal === undefined)
    return t('macros.upToLeft', { n: value(target.max - eaten) });
  if (target.min !== undefined && target.max === undefined) return t('macros.minReached');
  return t(range ? 'macros.inRange' : 'macros.reached');
}

/** Numbers as typed: commas are thousands; empty is none. NaN for anything else. */
const parse = (text: string): number | undefined => {
  const s = text.replace(/,/g, '').trim();
  return s === '' ? undefined : Number(s);
};

/** The targets, each as a number, a range, or both; saved from today (DL-93). */
function TargetEditor({ targets, onDone }: { targets: TargetSet; onDone: () => void }) {
  const { t } = useI18n();
  const { plans } = useServices();
  const start = (n: TargetNutrient, k: 'ideal' | 'min' | 'max') => {
    const v = targets[n]?.[k];
    return v === undefined ? '' : String(v);
  };
  const [text, setText] = useState(() =>
    Object.fromEntries(ROWS.flatMap((n) => (['ideal', 'min', 'max'] as const).map((k) => [`${n}.${k}`, start(n, k)]))),
  );
  const [bad, setBad] = useState<readonly string[]>([]);
  const [error, setError] = useState<string>();

  const build = (): TargetSet => {
    const out: Partial<Record<TargetNutrient, NutrientTarget>> = {};
    for (const n of ROWS) {
      const [ideal, min, max] = (['ideal', 'min', 'max'] as const).map((k) => parse(text[`${n}.${k}`] ?? ''));
      if (ideal === undefined && min === undefined && max === undefined) continue;
      out[n] = {
        ...(ideal !== undefined && { ideal }),
        ...(min !== undefined && { min }),
        ...(max !== undefined && { max }),
        source: targets[n]?.source === 'dietitian' ? 'dietitian' : 'manual',
      };
    }
    return out;
  };

  const save = async () => {
    const next = build();
    const wrong = badTargets(next);
    setBad(wrong);
    if (wrong.length > 0) return;
    const r = await plans.setTargets(next);
    if (r.ok) onDone();
    else setError(t('error.generic'));
  };

  return (
    <div className="form target-editor">
      <p className="hint">{t('macros.editHint')}</p>
      {ROWS.map((n) => (
        <fieldset key={n} className="field target-row">
          <legend>{t(`macros.legend.${n}`)}</legend>
          <div className="target-inputs">
            {(['ideal', 'min', 'max'] as const).map((k) => (
              <TextField
                key={k}
                label={t(`macros.field.${k}`)}
                inputMode="decimal"
                value={text[`${n}.${k}`] ?? ''}
                onChange={(v) => {
                  setText({ ...text, [`${n}.${k}`]: v });
                  setBad([]);
                }}
              />
            ))}
          </div>
          {bad.includes(n) && <p className="field-error">{t('macros.bad')}</p>}
        </fieldset>
      ))}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="primary small" onClick={() => void save()}>
          {t('macros.save')}
        </button>
        <button type="button" className="secondary small" onClick={onDone}>
          {t('review.cancel')}
        </button>
      </div>
    </div>
  );
}
