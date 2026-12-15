/**
 * Edits one quantity as written in the plan (PLN-12): exact, range, at least, up to; grams, ml, pieces or a
 * household measure; or "no amount written" / "free". Only valid quantities are passed up.
 * The quick way is to type it as the plan says it, "1 בקבוק" or "2-3 כפות" (owner, DL-84); the fields under
 * "more options" do the same step by step.
 */
import { useId, useState } from 'react';
import { quantityFromText } from '../../domain/import/parsePlan';
import { formatQuantity } from './format';
import { quantityProblems, type Amount, type Quantity, type Unit } from '../../domain/units/quantity';
import { parseNumberInput } from '../components/fields';
import { useI18n } from '../i18n/I18nProvider';

type Kind = Quantity['kind'];
type AmountKind = Amount['kind'];
type UnitKind = Unit['kind'];

interface Form {
  kind: Kind;
  amountKind: AmountKind;
  a: string;
  b: string;
  unitKind: UnitKind;
  label: string;
  text: string;
}

function toForm(q: Quantity): Form {
  const base: Form = { kind: q.kind, amountKind: 'exact', a: '', b: '', unitKind: 'g', label: '', text: '' };
  if (q.kind === 'unquantified') return { ...base, text: q.text ?? '' };
  if (q.kind === 'unlimited') return base;
  const a = q.amount;
  const [x, y] =
    a.kind === 'exact' ? [a.value] : a.kind === 'range' ? [a.min, a.max] : a.kind === 'atLeast' ? [a.min] : [a.max];
  return {
    ...base,
    amountKind: a.kind,
    a: x === undefined ? '' : String(x),
    b: y === undefined ? '' : String(y),
    unitKind: q.unit.kind,
    label: q.unit.kind === 'piece' || q.unit.kind === 'household' ? q.unit.label : '',
  };
}

function fromForm(f: Form, previous: Quantity): Quantity | null {
  if (f.kind === 'unlimited') return { kind: 'unlimited' };
  if (f.kind === 'unquantified')
    return f.text.trim() ? { kind: 'unquantified', text: f.text.trim() } : { kind: 'unquantified' };
  const x = parseNumberInput(f.a);
  const y = parseNumberInput(f.b);
  if (typeof x !== 'number') return null;
  let amount: Amount;
  if (f.amountKind === 'range') {
    if (typeof y !== 'number') return null;
    amount = { kind: 'range', min: x, max: y };
  } else if (f.amountKind === 'exact') amount = { kind: 'exact', value: x };
  else if (f.amountKind === 'atLeast') amount = { kind: 'atLeast', min: x };
  else amount = { kind: 'upTo', max: x };
  // Keep a known conversion weight when only the label or the numbers change.
  const old = previous.kind === 'amount' ? previous.unit : undefined;
  let unit: Unit;
  if (f.unitKind === 'piece') {
    unit = {
      kind: 'piece',
      label: f.label.trim(),
      ...(old?.kind === 'piece' && old.gramsPerPiece ? { gramsPerPiece: old.gramsPerPiece } : {}),
    };
  } else if (f.unitKind === 'household') {
    unit =
      old?.kind === 'household'
        ? { ...old, label: f.label.trim() }
        : { kind: 'household', id: f.label.trim(), label: f.label.trim() };
  } else unit = { kind: f.unitKind };
  const q: Quantity = { kind: 'amount', amount, unit };
  return quantityProblems(q).length === 0 ? q : null;
}

export function QuantityEditor({ value, onChange }: { value: Quantity; onChange: (q: Quantity) => void }) {
  const { t, num } = useI18n();
  const id = useId();
  const [form, setForm] = useState(() => toForm(value));
  const [invalid, setInvalid] = useState(false);
  const [quick, setQuick] = useState(() =>
    value.kind === 'unquantified' && !value.text ? '' : formatQuantity(value, t, num),
  );
  const [quickInvalid, setQuickInvalid] = useState(false);

  const update = (patch: Partial<Form>) => {
    const next = { ...form, ...patch };
    setForm(next);
    const q = fromForm(next, value);
    setInvalid(q === null);
    if (q) {
      onChange(q);
      setQuick(formatQuantity(q, t, num));
      setQuickInvalid(false);
    }
  };
  const typed = (text: string) => {
    setQuick(text);
    const q = quantityFromText(text);
    setQuickInvalid(text.trim() !== '' && q === null);
    if (q) {
      onChange(q);
      setForm(toForm(q));
      setInvalid(false);
    }
  };

  const select = <V extends string>(label: string, key: keyof Form, current: V, options: [V, string][]) => (
    <div className="field">
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <select id={`${id}-${key}`} value={current} onChange={(e) => update({ [key]: e.target.value } as Partial<Form>)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
  const input = (label: string, key: 'a' | 'b' | 'label' | 'text', decimal = false) => (
    <div className="field">
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input
        id={`${id}-${key}`}
        type="text"
        inputMode={decimal ? 'decimal' : undefined}
        value={form[key]}
        autoComplete="off"
        aria-invalid={decimal && invalid ? true : undefined}
        onChange={(e) => update({ [key]: e.target.value })}
      />
    </div>
  );

  return (
    <div className="qty-editor">
      <div className="field">
        <label htmlFor={`${id}-quick`}>{t('qty.quick')}</label>
        <input
          id={`${id}-quick`}
          type="text"
          value={quick}
          autoComplete="off"
          placeholder={t('qty.quickExample')}
          aria-invalid={quickInvalid || undefined}
          aria-describedby={`${id}-quick-hint`}
          onChange={(e) => typed(e.target.value)}
        />
        <p id={`${id}-quick-hint`} className={quickInvalid ? 'field-error' : 'hint'}>
          {quickInvalid ? t('qty.quickInvalid') : t('qty.quickHint')}
        </p>
      </div>
      <details className="qty-more">
        <summary>{t('qty.more')}</summary>
        {select<Kind>(t('qty.kind'), 'kind', form.kind, [
          ['amount', t('qty.kind.amount')],
          ['unquantified', t('qty.kind.unquantified')],
          ['unlimited', t('qty.kind.unlimited')],
        ])}
        {form.kind === 'unquantified' && input(t('qty.label'), 'text')}
        {form.kind === 'amount' && (
          <>
            {select<AmountKind>(t('qty.amountKind'), 'amountKind', form.amountKind, [
              ['exact', t('qty.exact')],
              ['range', t('qty.range')],
              ['atLeast', t('qty.atLeast')],
              ['upTo', t('qty.upTo')],
            ])}
            <div className="qty-numbers">
              {input(form.amountKind === 'range' ? t('qty.min') : t('qty.value'), 'a', true)}
              {form.amountKind === 'range' && input(t('qty.max'), 'b', true)}
            </div>
            {select<UnitKind>(t('qty.unit'), 'unitKind', form.unitKind, [
              ['g', t('qty.unit.g')],
              ['ml', t('qty.unit.ml')],
              ['piece', t('qty.unit.piece')],
              ['household', t('qty.unit.household')],
            ])}
            {(form.unitKind === 'piece' || form.unitKind === 'household') && input(t('qty.label'), 'label')}
            {invalid && (
              <p className="field-error" role="alert">
                {t('qty.invalid')}
              </p>
            )}
          </>
        )}
      </details>
    </div>
  );
}
