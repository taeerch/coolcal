/**
 * A draft plan, shown as the menu it will be and edited in place (PLN-1, IMP-5, IMP-6, owner DL-74).
 * After a PDF import, flagged items are marked and "next to check" jumps to them; tapping any item opens its
 * editor under it. A draft of the plan in force is an edit: "save changes" puts it in force (PLN-15).
 * Edits save by themselves; activation is refused, with the reasons, until nothing is missing.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import {
  confirmFields,
  editComponent,
  editLinked,
  editMeal,
  editOption,
  editTemplate,
  firstFlagged,
  locateOption,
  newComponent,
  newMeal,
  newOption,
  optionConfidence,
  problemPlaces,
  removeAt,
  replaceAt,
  replaceOption,
  reviewCounts,
  separatePart,
  setPart,
  toggleWeekday,
  twinsOf,
  type OptionAt,
} from '../../domain/plan/edit';
import { expandOption, notesFor } from '../../domain/plan/footnote';
import {
  finalizeProblems,
  type DayTemplate,
  type Meal,
  type Plan,
  type PlanOption,
  type PlanVersion,
} from '../../domain/plan/plan';
import { isId, type Id } from '../../domain/shared/id';
import { TextField } from '../components/fields';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
import { useQuery, useServices } from '../app/services';
import { formatConstraint } from './format';
import { ignoredLinesOf } from './importSession';
import { PlanMenu, weekdayShortKey } from './PlanMenu';
import { QuantityEditor } from './QuantityEditor';
import { linkSameFood, sameFoodCount, sameFoodLinked } from '../../domain/plan/matches';
import { LimitsEditor, PartProduct, PortionCheck, profilesOf } from './ProductPanel';
import type { FoodView } from '../../application/usecases/foods';
import type { OptionPart } from '../../domain/plan/plan';

/** A part with this food linked, or with none. */
function withFood(part: OptionPart, foodId: Id | undefined): OptionPart {
  if (foodId) return { ...part, foodId };
  const rest: { -readonly [K in keyof OptionPart]: OptionPart[K] } = { ...part };
  delete rest.foodId;
  return rest;
}

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
const weekdayKey = (d: number) => `weekday.${d}` as MessageKey;
const editorId = (key: string) => `edit-${key}`;
const TEMPLATE_EDITOR = 'edit-template';
const NAME_EDITOR = 'edit-name';

export function PlanDraft({ versionId }: { versionId: string }) {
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
  else
    return <Editor key={versionId} plan={state.data.plan} version={state.data.version} inForce={state.data.inForce} />;

  return (
    <section className="screen plan">
      <Link href="/plan" className="back">
        {t('review.back')}
      </Link>
      {body}
    </section>
  );
}

type SaveState = 'idle' | 'saving' | 'saved' | 'failed';
type Open =
  | { readonly kind: 'option'; readonly key: string }
  | { readonly kind: 'meal'; readonly key: string }
  | { readonly kind: 'template' }
  | { readonly kind: 'name' }
  | null;
type Change = (fn: (ts: DayTemplate[]) => DayTemplate[]) => void;

function Editor({ plan, version, inForce }: { plan: Plan; version: PlanVersion; inForce: boolean }) {
  const { t } = useI18n();
  const { plans, foods } = useServices();
  const foodList = useQuery(
    ['food'],
    useCallback(() => foods.list(), [foods]),
  );
  const [, navigate] = useLocation();
  const search = useSearch();
  // "?open=<option key>": the item tapped on the plan in force (keys stay the same in the copy, DL-31).
  const [start] = useState(() => {
    const key = new URLSearchParams(search).get('open');
    const at = key ? locateOption(version.dayTemplates, key) : undefined;
    return key && at ? { shown: at.t, open: { kind: 'option', key } as const, focus: editorId(key) } : undefined;
  });
  const [name, setName] = useState(plan.name);
  const [instructions, setInstructions] = useState<string[]>(() => [...version.instructions]);
  const [templates, setTemplates] = useState<DayTemplate[]>(() => [...version.dayTemplates]);
  const [shown, setShown] = useState(start?.shown ?? 0);
  const [open, setOpen] = useState<Open>(start?.open ?? null);
  // The editor to bring into view after the next render; every opening also changes state, so a render follows.
  const focus = useRef<string | null>(start?.focus ?? null);
  const setFocus = (id: string) => {
    focus.current = id;
  };
  const [edits, setEdits] = useState(0);
  const [save, setSave] = useState<SaveState>('idle');
  // After a refused activation, what still stops it is marked in red until fixed (owner, DL-80).
  const [tried, setTried] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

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

  // Bring an editor that was just opened into view, and put the cursor in it.
  useEffect(() => {
    const id = focus.current;
    if (!id) return;
    focus.current = null;
    const el = document.getElementById(id);
    el?.scrollIntoView?.({ block: 'center' });
    el?.querySelector<HTMLElement>('input, select, textarea, button')?.focus({ preventScroll: true });
  });

  const change: Change = (fn) => {
    setTemplates((ts) => fn(ts));
    setEdits((n) => n + 1);
  };
  const changeInstructions = (fn: (list: string[]) => string[]) => {
    setInstructions((list) => fn(list));
    setEdits((n) => n + 1);
  };

  const openOption = (key: string, ts: readonly DayTemplate[] = templates) => {
    const at = locateOption(ts, key);
    if (at) setShown(at.t);
    setOpen({ kind: 'option', key });
    setFocus(editorId(key));
  };
  const openMeal = (key: string) => {
    setOpen({ kind: 'meal', key });
    setFocus(editorId(key));
  };
  const openTemplate = () => {
    setOpen({ kind: 'template' });
    setFocus(TEMPLATE_EDITOR);
  };
  const close = () => setOpen(null);

  const activate = async () => {
    if (!(await persist())) return;
    const result = await plans.activate(version.id);
    if (result.ok) {
      navigate('/plan');
      return;
    }
    // 'notFound' / 'notDraft': the draft was activated or deleted elsewhere (another tab).
    if (typeof result.error === 'string') navigate('/plan');
    else setTried(true);
  };

  const leave = async () => {
    await plans.discardDraft(version.id);
    navigate('/plan');
  };

  const counts = reviewCounts(templates);
  // An import links foods linked before to the same words (IMP-7, DL-97): said, so it is not a surprise.
  const linked = templates
    .flatMap((x) => x.meals.flatMap((m) => m.components.flatMap((c) => c.options.flatMap((o) => o.parts))))
    .filter((p) => p.foodId).length;
  const next = firstFlagged(templates);
  const ignored = ignoredLinesOf(version.id);
  const template = templates[shown];
  const blocking = tried
    ? problemPlaces(templates, finalizeProblems({ dayTemplates: templates, targets: version.targets }))
    : undefined;
  const goToProblem = () => {
    const first = blocking?.first;
    if (!first) return;
    if (first.kind === 'option') openOption(first.key);
    else if (first.kind === 'meal') {
      const t = templates.findIndex((x) => x.meals.some((m) => m.key === first.key));
      if (t >= 0) setShown(t);
      openMeal(first.key);
    } else {
      setShown(first.t);
      openTemplate();
    }
  };

  const addMeal = () => {
    const meal = newMeal(plans.newKey(), '', plans.newKey(), plans.newKey());
    change((ts) => editTemplate(ts, shown, (x) => ({ ...x, meals: [...x.meals, meal] })));
    openMeal(meal.key);
  };
  const addTemplate = () => {
    const added: DayTemplate = {
      key: plans.newKey(),
      name: '',
      weekdays: [],
      meals: [newMeal(plans.newKey(), '', plans.newKey(), plans.newKey())],
    };
    change((ts) => [...ts, added]);
    setShown(templates.length);
    openTemplate();
  };

  return (
    <section className="screen plan draft">
      <Link href="/plan" className="back">
        {t('review.back')}
      </Link>

      <div className="title-line">
        <h1>{name || t('plan.newName')}</h1>
        <button
          type="button"
          className="edit-button"
          aria-label={t('plan.rename')}
          aria-expanded={open?.kind === 'name'}
          onClick={() => {
            if (open?.kind === 'name') close();
            else {
              setOpen({ kind: 'name' });
              setFocus(NAME_EDITOR);
            }
          }}
        >
          ✎
        </button>
      </div>
      {open?.kind === 'name' && (
        <div className="form inline-editor" id={NAME_EDITOR}>
          <TextField
            label={t('review.name')}
            value={name}
            onChange={(v) => {
              setName(v);
              setEdits((n) => n + 1);
            }}
          />
          <button type="button" className="secondary small" onClick={close}>
            {t('plan.close')}
          </button>
        </div>
      )}
      <p className="muted">{inForce ? t('plan.editingActive') : t('plan.draftStatus')}</p>
      <p className="save-state" aria-live="polite">
        {save === 'saving'
          ? t('review.saving')
          : save === 'saved'
            ? t('review.saved')
            : save === 'failed'
              ? t('review.saveFailed')
              : ''}
      </p>

      {next ? (
        <div className="reminder" role="status">
          <span>{t('review.needsLook', counts)}</span>
          <button type="button" className="link-button" onClick={() => openOption(next)}>
            {t('plan.nextToCheck')}
          </button>
        </div>
      ) : (
        <p className="muted" role="status">
          {t('review.allClear')}
        </p>
      )}
      {version.source.kind === 'import' && linked > 0 && <p className="muted">{t('review.linked', { n: linked })}</p>}
      <p className="hint">{t('plan.tapToEdit')}</p>

      <section className="panel" aria-label={t('plan.menu')}>
        <PlanMenu
          templates={templates}
          shown={shown}
          onShow={(i) => {
            setShown(i);
            close();
          }}
          flags
          openKey={open?.kind === 'option' ? open.key : undefined}
          blocking={blocking}
          onOption={(_, option) =>
            open?.kind === 'option' && open.key === option.key ? close() : openOption(option.key)
          }
          editor={(at, option) => (
            <OptionEditor
              option={option}
              at={at}
              templates={templates}
              instructions={instructions}
              foods={foodList.status === 'ready' ? foodList.data : []}
              change={change}
              newKey={plans.newKey}
              onOpen={(key) => openOption(key)}
              onClose={close}
            />
          )}
          templateTools={
            <>
              <button
                type="button"
                className="link-button"
                aria-expanded={open?.kind === 'template'}
                onClick={() => (open?.kind === 'template' ? close() : openTemplate())}
              >
                {t('plan.editDayType')}
              </button>
              {open?.kind === 'template' && template && (
                <TemplateEditor
                  template={template}
                  ti={shown}
                  canRemove={templates.length > 1}
                  change={change}
                  onRemoved={() => {
                    setShown(0);
                    close();
                  }}
                  onClose={close}
                />
              )}
            </>
          }
          mealTools={(mi, meal) => (
            <MealTools
              meal={meal}
              ti={shown}
              mi={mi}
              open={open?.kind === 'meal' && open.key === meal.key}
              change={change}
              newKey={plans.newKey}
              onToggle={() => (open?.kind === 'meal' && open.key === meal.key ? close() : openMeal(meal.key))}
              onOpenOption={(key) => openOption(key)}
              onClose={close}
            />
          )}
          footer={
            <div className="actions">
              <button type="button" className="link-button" onClick={addMeal}>
                {t('review.addMeal')}
              </button>
              <button type="button" className="link-button" onClick={addTemplate}>
                {t('review.addTemplate')}
              </button>
            </div>
          }
        />
      </section>

      <details className="panel">
        <summary>{t('plan.instructionsCount', { count: instructions.length })}</summary>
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
              aria-label={t('plan.removeInstruction')}
              onClick={() => changeInstructions((list) => removeAt(list, i))}
            >
              ×
            </button>
          </div>
        ))}
        <button type="button" className="link-button" onClick={() => changeInstructions((list) => [...list, ''])}>
          {t('review.addInstruction')}
        </button>
      </details>

      <PageImages versionId={version.id} />
      {ignored && ignored.length > 0 && (
        <details className="panel">
          <summary>{t('review.ignored', { count: ignored.length })}</summary>
          <ul className="plain-list scroll-box">
            {ignored.map((l) => (
              <li key={`${l.page}-${l.line}`}>
                <span className="muted">{t(`review.ignored.${l.reason}` as MessageKey)}: </span>
                <bdi>{l.text}</bdi>
              </li>
            ))}
          </ul>
        </details>
      )}

      {blocking?.first && (
        <div className="warning" role="alert">
          <p>{t('plan.fixRed')}</p>
          <button type="button" className="link-button" onClick={goToProblem}>
            {t('plan.nextToFix')}
          </button>
        </div>
      )}
      {/* At hand wherever she is in a long menu: until this is pressed nothing reaches Today (DL-103). */}
      <div className="actions save-bar">
        {inForce && <span className="muted">{t('plan.notInForce')}</span>}
        <button type="button" className="primary" onClick={() => void activate()}>
          {inForce ? t('plan.saveChanges') : t('review.activate')}
        </button>
      </div>
      {confirmLeave ? (
        <div className="confirm warning">
          <p>{inForce ? t('plan.dropChangesConfirm') : t('review.discardConfirm')}</p>
          <div className="actions">
            <button type="button" className="danger" onClick={() => void leave()}>
              {inForce ? t('plan.dropChangesYes') : t('review.discardYes')}
            </button>
            <button type="button" className="secondary" onClick={() => setConfirmLeave(false)}>
              {t('review.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="link-button danger-text" onClick={() => setConfirmLeave(true)}>
          {inForce ? t('plan.dropChanges') : t('review.discard')}
        </button>
      )}
    </section>
  );
}

function TemplateEditor(props: {
  template: DayTemplate;
  ti: number;
  canRemove: boolean;
  change: Change;
  onRemoved: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { template, ti, change } = props;
  return (
    <div className="inline-editor" id={TEMPLATE_EDITOR}>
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
      <div className="actions">
        <button type="button" className="secondary small" onClick={props.onClose}>
          {t('plan.close')}
        </button>
        {props.canRemove && (
          <button
            type="button"
            className="link-button danger-text"
            onClick={() => {
              change((ts) => removeAt(ts, ti));
              props.onRemoved();
            }}
          >
            {t('review.removeTemplate')}
          </button>
        )}
      </div>
    </div>
  );
}

function MealTools(props: {
  meal: Meal;
  ti: number;
  mi: number;
  open: boolean;
  change: Change;
  newKey: () => string;
  onToggle: () => void;
  onOpenOption: (key: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { meal, ti, mi, change } = props;
  const label = meal.name || t('review.mealName');
  return (
    <>
      <button
        type="button"
        className="edit-button"
        aria-label={t('plan.editMeal', { name: label })}
        aria-expanded={props.open}
        onClick={props.onToggle}
      >
        ✎
      </button>
      {props.open && (
        <div className="inline-editor" id={editorId(meal.key)}>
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
          <label className="check">
            <input
              type="checkbox"
              checked={meal.byPortion === true}
              onChange={(e) => change((ts) => editMeal(ts, ti, mi, (x) => ({ ...x, byPortion: e.target.checked })))}
            />
            {t('review.mealByPortion')}
          </label>
          <div className="actions">
            <button
              type="button"
              className="secondary small"
              onClick={() => {
                const component = newComponent(props.newKey(), props.newKey());
                change((ts) => editMeal(ts, ti, mi, (x) => ({ ...x, components: [...x.components, component] })));
                const first = component.options[0];
                if (first) props.onOpenOption(first.key);
              }}
            >
              {t('review.addItem')}
            </button>
            <button type="button" className="secondary small" onClick={props.onClose}>
              {t('plan.close')}
            </button>
            <button
              type="button"
              className="link-button danger-text"
              onClick={() => {
                change((ts) => editTemplate(ts, ti, (x) => ({ ...x, meals: removeAt(x.meals, mi) })));
                props.onClose();
              }}
            >
              {t('review.removeMeal')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function OptionEditor(props: {
  option: PlanOption;
  at: OptionAt;
  templates: readonly DayTemplate[];
  instructions: readonly string[];
  foods: readonly FoodView[];
  change: Change;
  newKey: () => string;
  onOpen: (key: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { option, at, change, newKey } = props;
  const level = optionConfidence(option);
  // The same item on another day type (e.g. Friday) gets the same edits, unless unticked (owner, DL-78).
  const twins = twinsOf(props.templates, at);
  const [linked, setLinked] = useState(true);
  const changeHere = (fn: (ts: DayTemplate[], place: OptionAt) => DayTemplate[]) =>
    change((ts) => editLinked(ts, at, linked, fn));
  const update = (fn: (o: PlanOption) => PlanOption) => changeHere((ts, place) => editOption(ts, place, fn));
  const food = option.parts.length === 1 ? (option.parts[0]?.foodText ?? '') : '';
  const notes = food ? notesFor(food, props.instructions) : [];
  return (
    <div className={`inline-editor option-editor ${level}`} id={editorId(option.key)}>
      {level !== 'parsed' && (
        <p className={`badge ${level}`}>{t(level === 'missing' ? 'plan.why.missing' : 'plan.why.uncertain')}</p>
      )}
      {option.importInfo && <p className="source">{t('review.source', { line: option.importInfo.sourceLine })}</p>}
      {option.parts.map((part, pi) => (
        <div className="part" key={pi}>
          <div className="form">
            <TextField
              label={t('review.food')}
              value={part.foodText}
              onChange={(v) => update((o) => setPart(o, pi, { ...part, foodText: v }, 'foodText'))}
            />
          </div>
          <QuantityEditor
            value={part.quantity}
            onChange={(q) => update((o) => setPart(o, pi, { ...part, quantity: q }, 'quantity'))}
          />
          <PartProduct
            part={part}
            foods={props.foods}
            // The same food in other meals gets the same product, each with its own amount (owner, DL-105).
            sameCount={part.foodId ? sameFoodCount(props.templates, part.foodText, part.foodId) - 1 : 0}
            suggested={part.foodId ? undefined : sameFoodLinked(props.templates, part.foodText)}
            onLink={(foodId) =>
              change(
                (ts) =>
                  linkSameFood(
                    editLinked(ts, at, linked, (acc, place) =>
                      editOption(acc, place, (o) => ({
                        ...o,
                        parts: replaceAt(o.parts, pi, (x) => withFood(x, foodId)),
                      })),
                    ),
                    part.foodText,
                    part.foodId,
                    foodId,
                  ).templates,
              )
            }
          />
          {option.parts.length > 1 && (
            <div className="actions">
              <button
                type="button"
                className="link-button"
                onClick={() =>
                  // "cottage + vegetables": vegetables on top of the portion, as an item of their own (DL-79).
                  changeHere((ts, place) => separatePart(ts, place, pi, { component: newKey(), option: newKey() }))
                }
              >
                {t('plan.separatePart')}
              </button>
              <button
                type="button"
                className="link-button danger-text"
                onClick={() => update((o) => ({ ...o, parts: removeAt(o.parts, pi) }))}
              >
                {t('review.removePart')}
              </button>
            </div>
          )}
        </div>
      ))}
      <PortionCheck option={option} profiles={profilesOf(props.foods)} />
      <LimitsEditor option={option} onChange={(constraints) => update((o) => ({ ...o, constraints }))} />
      {option.constraints.some((c) => c.kind === 'frequency' || c.kind === 'text') && (
        <p className="muted">
          {option.constraints
            .filter((c) => c.kind === 'frequency' || c.kind === 'text')
            .map((c) => formatConstraint(c, t))
            .join(' · ')}
        </p>
      )}
      {option.footnote && <p className="muted">{t('review.footnote', { text: option.footnote })}</p>}
      {notes.map(({ text, note }) => (
        // "cooked legumes" with a footnote "cooked legumes = a, b, c": one option per item (owner, DL-77).
        <button
          key={text}
          type="button"
          className="secondary small"
          onClick={() =>
            changeHere((ts, place) => {
              const here = ts[place.t]?.meals[place.m]?.components[place.c]?.options[place.o];
              return here ? replaceOption(ts, place, expandOption(here, note, newKey, true)) : ts;
            })
          }
        >
          {t('plan.splitByNote', { term: note.term, count: note.items.length })}
        </button>
      ))}
      {twins.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={linked} onChange={(e) => setLinked(e.target.checked)} />
          {t('plan.alsoIn', {
            names: twins.map((x) => props.templates[x.t]?.name || t('review.template')).join(', '),
          })}
        </label>
      )}
      <div className="actions">
        {level !== 'parsed' && (
          <button
            type="button"
            className="primary small"
            onClick={() => {
              update((o) => confirmFields(o));
              props.onClose();
            }}
          >
            {t('review.confirm')}
          </button>
        )}
        <button type="button" className="secondary small" onClick={props.onClose}>
          {t('plan.close')}
        </button>
      </div>
      <div className="actions">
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
          className="link-button"
          onClick={() => {
            const added = newOption(props.newKey());
            change((ts) => editComponent(ts, at.t, at.m, at.c, (x) => ({ ...x, options: [...x.options, added] })));
            props.onOpen(added.key);
          }}
        >
          {t('review.addOption')}
        </button>
        <button
          type="button"
          className="link-button danger-text"
          onClick={() => {
            // The last option of an item takes the item with it.
            changeHere((ts, place) =>
              (ts[place.t]?.meals[place.m]?.components[place.c]?.options.length ?? 0) > 1
                ? editComponent(ts, place.t, place.m, place.c, (x) => ({ ...x, options: removeAt(x.options, place.o) }))
                : editMeal(ts, place.t, place.m, (x) => ({ ...x, components: removeAt(x.components, place.c) })),
            );
            props.onClose();
          }}
        >
          {t('review.removeOption')}
        </button>
      </div>
    </div>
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
