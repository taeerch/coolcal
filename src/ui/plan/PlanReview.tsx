/**
 * The review screen, which is also the plan editor (PLN-1, IMP-5, IMP-6, DL-65).
 * Shows the draft as read from the PDF, marks what the import was unsure about, and lets the user fix anything.
 * Edits save by themselves; "activate" is refused, with the reasons, until nothing is missing.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'wouter';
import {
  confirmFields,
  editComponent,
  editMeal,
  editOption,
  editTemplate,
  newComponent,
  newMeal,
  newOption,
  optionConfidence,
  removeAt,
  replaceAt,
  reviewCounts,
  setPart,
  toggleWeekday,
  type OptionAt,
} from '../../domain/plan/edit';
import type { DayTemplate, Plan, PlanOption, PlanProblem, PlanVersion } from '../../domain/plan/plan';
import type { Id } from '../../domain/shared/id';
import { isId } from '../../domain/shared/id';
import { TextField } from '../components/fields';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
import { useQuery, useServices } from '../app/services';
import { formatConstraint, formatQuantity } from './format';
import { ignoredLinesOf } from './importSession';
import { QuantityEditor } from './QuantityEditor';

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
const weekdayKey = (d: number) => `weekday.${d}` as MessageKey;
const weekdayShortKey = (d: number) => `weekdayShort.${d}` as MessageKey;
const domId = (path: string) => `at-${path.replace(/\./g, '-')}`;

export function PlanReview({ versionId }: { versionId: string }) {
  const { t } = useI18n();
  const { plans } = useServices();
  const state = useQuery(
    ['plan'],
    useCallback(async () => (isId(versionId) ? plans.getVersion(versionId) : undefined), [plans, versionId]),
  );

  let body;
  if (state.status === 'loading') body = <p className="muted">{t('loading')}</p>;
  else if (state.status === 'error') body = <p role="alert">{t('error.generic')}</p>;
  else if (!state.data) body = <p>{t('review.notFound')}</p>;
  else if (state.data.version.status !== 'draft') body = <p>{t('review.notDraft')}</p>;
  else return <Editor key={versionId} plan={state.data.plan} version={state.data.version} />;

  return (
    <section className="screen">
      <Link href="/plan" className="back">
        {t('review.back')}
      </Link>
      <h1>{t('review.title')}</h1>
      {body}
    </section>
  );
}

type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

function Editor({ plan, version }: { plan: Plan; version: PlanVersion }) {
  const { t } = useI18n();
  const { plans } = useServices();
  const [, navigate] = useLocation();
  const [name, setName] = useState(plan.name);
  const [instructions, setInstructions] = useState<string[]>(() => [...version.instructions]);
  const [templates, setTemplates] = useState<DayTemplate[]>(() => [...version.dayTemplates]);
  const [edits, setEdits] = useState(0);
  const [save, setSave] = useState<SaveState>('idle');
  const [problems, setProblems] = useState<readonly PlanProblem[]>([]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const persist = useCallback(async () => {
    setSave('saving');
    const result = await plans.saveDraft(
      {
        id: version.id,
        instructions: instructions.filter((i) => i.trim() !== ''),
        targets: version.targets,
        dayTemplates: templates,
      },
      name,
    );
    setSave(result.ok ? 'saved' : 'failed');
    return result.ok;
  }, [plans, version.id, version.targets, instructions, templates, name]);

  // Autosave half a second after the last change (PLN-2).
  useEffect(() => {
    if (edits === 0) return;
    const timer = setTimeout(() => void persist(), 500);
    return () => clearTimeout(timer);
  }, [edits, persist]);

  const changeTemplates = (fn: (ts: DayTemplate[]) => DayTemplate[]) => {
    setTemplates((ts) => fn(ts));
    setEdits((n) => n + 1);
  };
  const changeInstructions = (fn: (list: string[]) => string[]) => {
    setInstructions((list) => fn(list));
    setEdits((n) => n + 1);
  };

  const activate = async () => {
    if (!(await persist())) return;
    const result = await plans.activate(version.id);
    if (result.ok) {
      navigate('/plan');
      return;
    }
    // 'notFound' / 'notDraft': the draft was activated or deleted elsewhere (another tab).
    if (typeof result.error === 'string') navigate('/plan');
    else setProblems(result.error);
  };

  const discard = async () => {
    await plans.discardDraft(version.id);
    navigate('/plan');
  };

  const counts = reviewCounts(templates);
  const ignored = ignoredLinesOf(version.id);

  return (
    <section className="screen review">
      <Link href="/plan" className="back">
        {t('review.back')}
      </Link>
      <h1>{t('review.title')}</h1>
      <p className="muted">{t('review.intro')}</p>
      <p className="save-state" aria-live="polite">
        {save === 'saving'
          ? t('review.saving')
          : save === 'saved'
            ? t('review.saved')
            : save === 'failed'
              ? t('review.saveFailed')
              : ''}
      </p>
      <div className={counts.missing + counts.uncertain > 0 ? 'reminder' : 'panel'} role="status">
        {counts.missing + counts.uncertain > 0 ? t('review.needsLook', counts) : t('review.allClear')}
      </div>

      <div className="form">
        <TextField
          label={t('review.name')}
          value={name}
          onChange={(v) => {
            setName(v);
            setEdits((n) => n + 1);
          }}
        />
      </div>

      <PageImages versionId={version.id} />
      {ignored && ignored.length > 0 && (
        <details className="panel">
          <summary>{t('review.ignored', { count: ignored.length })}</summary>
          <ul className="plain-list">
            {ignored.map((l) => (
              <li key={`${l.page}-${l.line}`}>
                <span className="muted">{t(`review.ignored.${l.reason}` as MessageKey)}: </span>
                <bdi>{l.text}</bdi>
              </li>
            ))}
          </ul>
        </details>
      )}

      <section className="panel" aria-labelledby="instructions-heading">
        <h2 id="instructions-heading">{t('review.instructions')}</h2>
        {instructions.map((text, i) => (
          <div className="row" key={i}>
            <textarea
              aria-label={t('review.instruction', { n: i + 1 })}
              value={text}
              rows={2}
              onChange={(e) => changeInstructions((list) => replaceAt(list, i, () => e.target.value))}
            />
            <button
              type="button"
              className="icon-button"
              aria-label={t('review.removePart')}
              onClick={() => changeInstructions((list) => removeAt(list, i))}
            >
              ×
            </button>
          </div>
        ))}
        <button type="button" className="link-button" onClick={() => changeInstructions((list) => [...list, ''])}>
          {t('review.addInstruction')}
        </button>
      </section>

      <div id="at-weekdays">
        {templates.map((template, ti) => (
          <TemplateEditor
            key={template.key}
            template={template}
            ti={ti}
            canRemove={templates.length > 1}
            change={changeTemplates}
            newKey={plans.newKey}
          />
        ))}
      </div>
      <button
        type="button"
        className="secondary"
        onClick={() =>
          changeTemplates((ts) => [
            ...ts,
            {
              key: plans.newKey(),
              name: '',
              weekdays: [],
              meals: [newMeal(plans.newKey(), '', plans.newKey(), plans.newKey())],
            },
          ])
        }
      >
        {t('review.addTemplate')}
      </button>

      {problems.length > 0 && (
        <div className="warning" role="alert">
          <p>{t('review.problems')}</p>
          <ul>
            {problems.map((p, i) => (
              <li key={i}>
                <ProblemLink problem={p} templates={templates} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="actions">
        <button type="button" className="primary" onClick={() => void activate()}>
          {t('review.activate')}
        </button>
      </div>
      {confirmDiscard ? (
        <div className="confirm warning">
          <p>{t('review.discardConfirm')}</p>
          <div className="actions">
            <button type="button" className="danger" onClick={() => void discard()}>
              {t('review.discardYes')}
            </button>
            <button type="button" className="secondary" onClick={() => setConfirmDiscard(false)}>
              {t('review.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="link-button danger-text" onClick={() => setConfirmDiscard(true)}>
          {t('review.discard')}
        </button>
      )}
    </section>
  );
}

type Change = (fn: (ts: DayTemplate[]) => DayTemplate[]) => void;

function TemplateEditor(props: {
  template: DayTemplate;
  ti: number;
  canRemove: boolean;
  change: Change;
  newKey: () => string;
}) {
  const { t } = useI18n();
  const { template, ti, change, newKey } = props;
  return (
    <section className="panel template" id={domId(`t${ti}`)} aria-label={template.name || t('review.template')}>
      <div className="form">
        <TextField
          label={t('review.templateName')}
          value={template.name}
          onChange={(v) => change((ts) => editTemplate(ts, ti, (x) => ({ ...x, name: v })))}
        />
      </div>
      <fieldset className="field">
        <legend>{t('review.weekdays')}</legend>
        <div className="chips">
          {WEEKDAYS.map((d) => (
            <button
              key={d}
              type="button"
              className="chip"
              aria-pressed={template.weekdays.includes(d)}
              aria-label={t(weekdayKey(d))}
              onClick={() => change((ts) => toggleWeekday(ts, ti, d))}
            >
              {t(weekdayShortKey(d))}
            </button>
          ))}
        </div>
      </fieldset>
      {template.meals.map((meal, mi) => (
        <details className="meal" key={meal.key} id={domId(`t${ti}.m${mi}`)} open>
          <summary>
            <span className="meal-title">{meal.name || t('review.mealName')}</span>
            <MealBadge options={meal.components.flatMap((c) => c.options)} />
          </summary>
          <div className="form">
            <TextField
              label={t('review.mealName')}
              value={meal.name}
              onChange={(v) => change((ts) => editMeal(ts, ti, mi, (x) => ({ ...x, name: v })))}
            />
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={meal.optional}
              onChange={(e) => change((ts) => editMeal(ts, ti, mi, (x) => ({ ...x, optional: e.target.checked })))}
            />
            {t('review.mealOptional')}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={meal.allowEatenOut}
              onChange={(e) => change((ts) => editMeal(ts, ti, mi, (x) => ({ ...x, allowEatenOut: e.target.checked })))}
            />
            {t('review.mealEatenOut')}
          </label>
          {meal.components.map((component, ci) => (
            <div className="item" key={component.key} id={domId(`t${ti}.m${mi}.c${ci}`)}>
              <div className="item-head">
                <h3>{component.label || t('review.item', { n: ci + 1 })}</h3>
                <button
                  type="button"
                  className="link-button danger-text"
                  onClick={() =>
                    change((ts) => editMeal(ts, ti, mi, (x) => ({ ...x, components: removeAt(x.components, ci) })))
                  }
                >
                  {t('review.removeItem')}
                </button>
              </div>
              {component.options.length > 1 && <p className="muted">{t('plan.oneOf')}</p>}
              {component.options.map((option, oi) => (
                <OptionEditor
                  key={option.key}
                  option={option}
                  at={{ t: ti, m: mi, c: ci, o: oi }}
                  n={oi + 1}
                  change={change}
                />
              ))}
              <button
                type="button"
                className="link-button"
                onClick={() =>
                  change((ts) =>
                    editComponent(ts, ti, mi, ci, (x) => ({ ...x, options: [...x.options, newOption(newKey())] })),
                  )
                }
              >
                {t('review.addOption')}
              </button>
            </div>
          ))}
          <div className="actions">
            <button
              type="button"
              className="link-button"
              onClick={() =>
                change((ts) =>
                  editMeal(ts, ti, mi, (x) => ({
                    ...x,
                    components: [...x.components, newComponent(newKey(), newKey())],
                  })),
                )
              }
            >
              {t('review.addItem')}
            </button>
            <button
              type="button"
              className="link-button danger-text"
              onClick={() => change((ts) => editTemplate(ts, ti, (x) => ({ ...x, meals: removeAt(x.meals, mi) })))}
            >
              {t('review.removeMeal')}
            </button>
          </div>
        </details>
      ))}
      <div className="actions">
        <button
          type="button"
          className="link-button"
          onClick={() =>
            change((ts) =>
              editTemplate(ts, ti, (x) => ({ ...x, meals: [...x.meals, newMeal(newKey(), '', newKey(), newKey())] })),
            )
          }
        >
          {t('review.addMeal')}
        </button>
        {props.canRemove && (
          <button type="button" className="link-button danger-text" onClick={() => change((ts) => removeAt(ts, ti))}>
            {t('review.removeTemplate')}
          </button>
        )}
      </div>
    </section>
  );
}

function MealBadge({ options }: { options: readonly PlanOption[] }) {
  const { t } = useI18n();
  const levels = options.map(optionConfidence);
  if (levels.includes('missing')) return <span className="badge missing">{t('review.badge.missing')}</span>;
  if (levels.includes('uncertain')) return <span className="badge uncertain">{t('review.badge.uncertain')}</span>;
  return null;
}

function OptionEditor({ option, at, n, change }: { option: PlanOption; at: OptionAt; n: number; change: Change }) {
  const { t, num } = useI18n();
  const level = optionConfidence(option);
  const update = (fn: (o: PlanOption) => PlanOption) => change((ts) => editOption(ts, at, fn));
  return (
    <div className={`option ${level}`} id={domId(`t${at.t}.m${at.m}.c${at.c}.o${at.o}`)}>
      <div className="item-head">
        <span className="option-title">{t('review.option', { n })}</span>
        {level !== 'parsed' && (
          <span className={`badge ${level}`}>
            {t(level === 'missing' ? 'review.badge.missing' : 'review.badge.uncertain')}
          </span>
        )}
      </div>
      {option.parts.map((part, pi) => (
        <div className="part" key={pi}>
          <div className="form">
            <TextField
              label={t('review.food')}
              value={part.foodText}
              onChange={(v) => update((o) => setPart(o, pi, { ...part, foodText: v }, 'foodText'))}
            />
          </div>
          <details className="qty">
            <summary>{t('qty.edit', { q: formatQuantity(part.quantity, t, num) })}</summary>
            <QuantityEditor
              value={part.quantity}
              onChange={(q) => update((o) => setPart(o, pi, { ...part, quantity: q }, 'quantity'))}
            />
          </details>
          {option.parts.length > 1 && (
            <button
              type="button"
              className="link-button danger-text"
              onClick={() => update((o) => ({ ...o, parts: removeAt(o.parts, pi) }))}
            >
              {t('review.removePart')}
            </button>
          )}
        </div>
      ))}
      {option.constraints.length > 0 && (
        <p className="muted">{option.constraints.map((c) => formatConstraint(c, t)).join(' · ')}</p>
      )}
      {option.footnote && <p className="muted">{t('review.footnote', { text: option.footnote })}</p>}
      {option.importInfo && <p className="source">{t('review.source', { line: option.importInfo.sourceLine })}</p>}
      <div className="actions">
        {level !== 'parsed' && (
          <button type="button" className="secondary small" onClick={() => update((o) => confirmFields(o))}>
            {t('review.confirm')}
          </button>
        )}
        <button
          type="button"
          className="link-button"
          onClick={() =>
            update((o) => ({ ...o, parts: [...o.parts, { foodText: '', quantity: { kind: 'unquantified' } }] }))
          }
        >
          {t('review.addPart')}
        </button>
        <button
          type="button"
          className="link-button danger-text"
          onClick={() =>
            change((ts) => editComponent(ts, at.t, at.m, at.c, (x) => ({ ...x, options: removeAt(x.options, at.o) })))
          }
        >
          {t('review.removeOption')}
        </button>
      </div>
    </div>
  );
}

const PROBLEM_KEYS = new Set([
  'noTemplates',
  'weekdayNotCovered',
  'weekdayTwice',
  'noMeals',
  'emptyName',
  'noComponents',
  'noOptions',
  'noParts',
  'emptyFoodText',
  'badQuantity',
  'missingField',
]);

/** One problem, said where it is, with a button that scrolls there (IMP-6). */
function ProblemLink({ problem, templates }: { problem: PlanProblem; templates: readonly DayTemplate[] }) {
  const { t } = useI18n();
  const weekday = /^weekday:(\d)$/.exec(problem.at);
  const path = /^t(\d+)(?:\.m(\d+))?(?:\.c(\d+))?(?:\.o(\d+))?/.exec(problem.at);
  const what = PROBLEM_KEYS.has(problem.code)
    ? t(`problem.${problem.code}` as MessageKey, weekday ? { day: t(weekdayKey(Number(weekday[1]))) } : undefined)
    : t('problem.other');

  const where: string[] = [];
  let target = weekday ? 'at-weekdays' : '';
  if (path) {
    const [, ts, ms, cs, os] = path;
    const template = templates[Number(ts)];
    where.push(template?.name || t('review.template'));
    const meal = ms !== undefined ? template?.meals[Number(ms)] : undefined;
    if (ms !== undefined) where.push(meal?.name || t('review.mealName'));
    if (cs !== undefined) where.push(t('review.item', { n: Number(cs) + 1 }));
    if (os !== undefined) where.push(t('review.option', { n: Number(os) + 1 }));
    target = domId(path[0]);
  }
  const go = () => {
    const el = document.getElementById(target);
    el?.closest('details')?.setAttribute('open', '');
    el?.scrollIntoView({ block: 'center' });
    el?.querySelector<HTMLElement>('input, button, textarea')?.focus({ preventScroll: true });
  };
  const text = where.length > 0 ? `${where.join(' › ')}: ${what}` : what;
  return target ? (
    <button type="button" className="link-button" onClick={go}>
      {text}
    </button>
  ) : (
    <span>{text}</span>
  );
}

function PageImages({ versionId }: { versionId: Id }) {
  const { t } = useI18n();
  const { plans } = useServices();
  const [urls, setUrls] = useState<string[]>([]);
  // Loaded once per draft, not on every autosave: the images never change.
  useEffect(() => {
    let live = true;
    let list: string[] = [];
    void plans.pageImages(versionId).then((data) => {
      if (!live) return;
      list = data.map((bytes) => URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })));
      setUrls(list);
    });
    return () => {
      live = false;
      list.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [plans, versionId]);
  if (urls.length === 0) return null;
  return (
    <details className="panel">
      <summary>{t('review.pages')}</summary>
      {urls.map((url, i) => (
        <img key={url} className="page-image" src={url} alt={t('review.page', { n: i + 1 })} loading="lazy" />
      ))}
    </details>
  );
}
