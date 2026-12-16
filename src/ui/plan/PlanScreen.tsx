/**
 * The plan tab: import a PDF and get a ready plan (IMP-1, DL-65), continue or delete a draft, see the plan in
 * force (PLN-4), tap an item to edit it, or delete the plan (owner, DL-73, DL-74). Building by hand is the
 * fallback when a file cannot be read.
 */
import { useCallback, useState, type ChangeEvent } from 'react';
import { Link, useLocation } from 'wouter';
import type { ImportProblem, ImportProgress } from '../../application/usecases/import';
import { newMeal } from '../../domain/plan/edit';
import type { DayTemplate } from '../../domain/plan/plan';
import type { Id } from '../../domain/shared/id';
import { weekdayOf } from '../../domain/shared/diaryDay';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
import { useQuery, useServices } from '../app/services';
import { rememberIgnoredLines } from './importSession';
import { PendingChanges } from './PendingChanges';
import { PlanMenu } from './PlanMenu';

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
    navigate(`/plan/draft/${result.value.versionId}`);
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
    navigate(`/plan/draft/${id}`);
  };

  /** Editing the plan in force works on a copy (PLN-15); `optionKey` opens that item's editor in it. */
  const editActive = async (versionId: Id, optionKey?: string) => {
    const id = await plans.editCopy(versionId);
    if (id) navigate(`/plan/draft/${id}${optionKey ? `?open=${encodeURIComponent(optionKey)}` : ''}`);
  };

  const busy = state.kind === 'busy';
  const hasActive = active.status === 'ready' && active.data !== null;
  // An edit copy of the plan in force is not a draft to continue: the note above the menu speaks for it (DL-103).
  const activePlanId = active.status === 'ready' ? active.data?.plan.id : undefined;
  const listed = drafts.status === 'ready' ? drafts.data.filter(({ plan }) => plan.id !== activePlanId) : [];

  return (
    <section className="screen plan">
      <h1>{t('nav.plan')}</h1>

      {listed.length > 0 && (
        <section className="panel" aria-labelledby="drafts-heading">
          <h2 id="drafts-heading">{t('plan.drafts')}</h2>
          {listed.map(({ plan, version }) => (
            <DraftRow key={version.id} name={plan.name} versionId={version.id} createdAt={version.createdAt} />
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

function DraftRow({ name, versionId, createdAt }: { name: string; versionId: Id; createdAt: string }) {
  const { t, locale } = useI18n();
  const { plans } = useServices();
  const [confirm, setConfirm] = useState(false);
  // Two imports of the same file have the same name: the time tells them apart.
  const when = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(createdAt));
  return (
    <div className="draft-row">
      <Link href={`/plan/draft/${versionId}`} className="row-link">
        {t('plan.draftContinue', { name })}
      </Link>
      <span className="muted">{t('plan.createdAt', { when })}</span>
      {confirm ? (
        <div className="confirm warning">
          <p>{t('plan.deleteDraftConfirm', { name })}</p>
          <div className="actions">
            <button type="button" className="danger" onClick={() => void plans.discardDraft(versionId)}>
              {t('review.discardYes')}
            </button>
            <button type="button" className="secondary" onClick={() => setConfirm(false)}>
              {t('review.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="link-button danger-text"
          aria-label={t('plan.deleteDraftNamed', { name, when })}
          onClick={() => setConfirm(true)}
        >
          {t('plan.delete')}
        </button>
      )}
    </div>
  );
}

type ForDay = NonNullable<Awaited<ReturnType<ReturnType<typeof useServices>['plans']['forDay']>>>;

function ActivePlan({ data, onEdit }: { data: ForDay; onEdit: (versionId: Id, optionKey?: string) => Promise<void> }) {
  const { t } = useI18n();
  const { plans } = useServices();
  const templates = data.version.dayTemplates;
  const todayIndex = Math.max(
    0,
    templates.findIndex((x) => x.weekdays.includes(weekdayOf(data.day))),
  );
  const [shown, setShown] = useState(todayIndex);
  const [confirm, setConfirm] = useState(false);

  return (
    <section className="panel" aria-labelledby="active-heading">
      <h2 id="active-heading">
        {t('plan.active')}: <bdi>{data.plan.name}</bdi>
      </h2>
      <PendingChanges />
      {!data.template && <p className="muted">{t('plan.noTemplateToday')}</p>}
      <p className="hint">{t('plan.tapToEdit')}</p>
      <PlanMenu
        templates={templates}
        shown={shown}
        onShow={setShown}
        onOption={(_, option) => void onEdit(data.version.id, option.key)}
      />
      {data.version.instructions.length > 0 && (
        <details>
          <summary>{t('plan.instructions')}</summary>
          <ul className="plain-list scroll-box">
            {data.version.instructions.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </details>
      )}
      <button type="button" className="secondary" onClick={() => void onEdit(data.version.id)}>
        {t('plan.edit')}
      </button>
      {confirm ? (
        <div className="confirm warning">
          <p>{t('plan.deletePlanConfirm', { name: data.plan.name })}</p>
          <div className="actions">
            <button type="button" className="danger" onClick={() => void plans.deletePlan(data.plan.id)}>
              {t('review.discardYes')}
            </button>
            <button type="button" className="secondary" onClick={() => setConfirm(false)}>
              {t('review.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="link-button danger-text" onClick={() => setConfirm(true)}>
          {t('plan.deletePlan')}
        </button>
      )}
    </section>
  );
}
