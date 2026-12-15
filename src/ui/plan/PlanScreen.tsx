/**
 * The plan tab: import a PDF and get a ready plan to review (IMP-1, DL-65), continue a draft, or see the plan
 * in force (PLN-4). Building by hand is the fallback when a file cannot be read.
 */
import { useCallback, useState, type ChangeEvent } from 'react';
import { Link, useLocation } from 'wouter';
import type { ImportProblem, ImportProgress } from '../../application/usecases/import';
import { newMeal } from '../../domain/plan/edit';
import type { DayTemplate } from '../../domain/plan/plan';
import { weekdayOf } from '../../domain/shared/diaryDay';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
import { useQuery, useServices } from '../app/services';
import { formatConstraint, formatPart } from './format';
import { rememberIgnoredLines } from './importSession';

type ImportState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'busy'; readonly progress: ImportProgress }
  | { readonly kind: 'problem'; readonly problem: ImportProblem };

export function PlanScreen() {
  const { t } = useI18n();
  const { plans, imports } = useServices();
  const [, navigate] = useLocation();
  const [state, setState] = useState<ImportState>({ kind: 'idle' });

  const active = useQuery(
    ['plan'],
    useCallback(() => plans.forDay(), [plans]),
  );
  const drafts = useQuery(
    ['plan'],
    useCallback(() => plans.drafts(), [plans]),
  );

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // the same file can be chosen again after a problem
    if (!file) return;
    setState({ kind: 'busy', progress: { step: 'reading' } });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await imports.importPdf(bytes, file.name, (progress) => setState({ kind: 'busy', progress }));
    if (!result.ok) {
      setState({ kind: 'problem', problem: result.error });
      return;
    }
    rememberIgnoredLines(result.value.versionId, result.value.ignored);
    navigate(`/plan/review/${result.value.versionId}`);
  };

  const buildByHand = async () => {
    const template: DayTemplate = {
      key: plans.newKey(),
      name: t('plan.defaultDay'),
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      meals: [newMeal(plans.newKey(), t('plan.defaultMeal'), plans.newKey(), plans.newKey())],
    };
    const id = await plans.createDraft({
      name: t('plan.newName'),
      source: { kind: 'manual' },
      instructions: [],
      dayTemplates: [template],
    });
    navigate(`/plan/review/${id}`);
  };

  const editActive = async (versionId: Parameters<typeof plans.editCopy>[0]) => {
    const id = await plans.editCopy(versionId);
    if (id) navigate(`/plan/review/${id}`);
  };

  const busy = state.kind === 'busy';
  const hasActive = active.status === 'ready' && active.data !== null;

  return (
    <section className="screen plan">
      <h1>{t('nav.plan')}</h1>

      {drafts.status === 'ready' && drafts.data.length > 0 && (
        <section className="panel" aria-labelledby="drafts-heading">
          <h2 id="drafts-heading">{t('plan.drafts')}</h2>
          {drafts.data.map(({ plan, version }) => (
            <Link key={version.id} href={`/plan/review/${version.id}`} className="row-link">
              {t('plan.draftContinue', { name: plan.name })}
            </Link>
          ))}
        </section>
      )}

      <section className="panel">
        {!hasActive && active.status === 'ready' && <p>{t('plan.empty')}</p>}
        <label className={`file-button primary${busy ? ' disabled' : ''}`}>
          <input type="file" accept="application/pdf,.pdf" onChange={(e) => void onFile(e)} disabled={busy} />
          {hasActive ? t('plan.importAgain') : t('plan.import')}
        </label>
        <p className="hint">{t('plan.importHint')}</p>
        {state.kind === 'busy' && (
          <p role="status" aria-live="polite" className="progress">
            {state.progress.step === 'ocr'
              ? t('import.step.ocr', { page: state.progress.page, pages: state.progress.pages })
              : t(`import.step.${state.progress.step}` as MessageKey)}
          </p>
        )}
        {state.kind === 'problem' && (
          <p role="alert" className="field-error">
            {t(`import.problem.${state.problem}` as MessageKey)}
          </p>
        )}
        {!hasActive && (
          <button type="button" className="link-button" onClick={() => void buildByHand()} disabled={busy}>
            {t('plan.manual')}
          </button>
        )}
      </section>

      {active.status === 'ready' && active.data && <ActivePlan data={active.data} onEdit={editActive} />}
    </section>
  );
}

type ForDay = NonNullable<Awaited<ReturnType<ReturnType<typeof useServices>['plans']['forDay']>>>;

function ActivePlan({ data, onEdit }: { data: ForDay; onEdit: (versionId: ForDay['version']['id']) => Promise<void> }) {
  const { t, num } = useI18n();
  const templates = data.version.dayTemplates;
  const todayIndex = Math.max(
    0,
    templates.findIndex((x) => x.weekdays.includes(weekdayOf(data.day))),
  );
  const [shown, setShown] = useState(todayIndex);
  const template = templates[shown];

  return (
    <section className="panel" aria-labelledby="active-heading">
      <h2 id="active-heading">
        {t('plan.active')}: <bdi>{data.plan.name}</bdi>
      </h2>
      {templates.length > 1 && (
        <div className="chips">
          {templates.map((x, i) => (
            <button key={x.key} type="button" className="chip" aria-pressed={i === shown} onClick={() => setShown(i)}>
              {x.name}
            </button>
          ))}
        </div>
      )}
      {!data.template && <p className="muted">{t('plan.noTemplateToday')}</p>}
      {template?.meals.map((meal) => (
        <div key={meal.key} className="meal-view">
          <h3>
            {meal.name}
            {meal.optional && <span className="muted"> · {t('plan.optionalMeal')}</span>}
          </h3>
          <ul className="plain-list">
            {meal.components.map((c) => (
              <li key={c.key}>
                {c.label && <strong>{c.label}: </strong>}
                {c.options
                  .map((o) =>
                    o.parts
                      .map((p) => formatPart(p, t, num))
                      .concat(o.constraints.map((k) => `(${formatConstraint(k, t)})`))
                      .join(' + '),
                  )
                  .join(` ${t('plan.or')} `)}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {data.version.instructions.length > 0 && (
        <details>
          <summary>{t('plan.instructions')}</summary>
          <ul className="plain-list">
            {data.version.instructions.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </details>
      )}
      <button type="button" className="secondary" onClick={() => void onEdit(data.version.id)}>
        {t('plan.edit')}
      </button>
    </section>
  );
}
