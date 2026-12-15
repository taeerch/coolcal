/** Form building blocks with native semantics (NFR-9): fieldset + radio, label + input, errors linked to fields. */
import { useId, type ReactNode } from 'react';

export interface Choice<V extends string> {
  readonly value: V;
  readonly label: string;
}

/** A row of large radio buttons. Native radios: arrow keys and screen readers work without extra code. */
export function ChoiceGroup<V extends string>(props: {
  legend: string;
  name: string;
  choices: readonly Choice<V>[];
  value: V | undefined;
  onChange: (value: V) => void;
  error?: string | undefined;
  hint?: string;
}) {
  const errorId = useId();
  return (
    <fieldset className="field choice-group" aria-describedby={props.error ? errorId : undefined}>
      <legend>{props.legend}</legend>
      {props.hint && <p className="hint">{props.hint}</p>}
      <div className="choices">
        {props.choices.map((c) => (
          <label key={c.value} className="choice">
            <input
              type="radio"
              name={props.name}
              value={c.value}
              checked={props.value === c.value}
              onChange={() => props.onChange(c.value)}
            />
            <span>{c.label}</span>
          </label>
        ))}
      </div>
      {props.error && (
        <p id={errorId} className="field-error">
          {props.error}
        </p>
      )}
    </fieldset>
  );
}

export function TextField(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'month' | 'password';
  inputMode?: 'decimal' | 'numeric';
  /** Default 'off'. Passphrase fields use 'new-password' / 'current-password' so a password manager can help. */
  autoComplete?: string;
  /** A fixed id, when another part of the screen needs to focus this field */
  id?: string;
  optionalLabel?: string;
  placeholder?: string;
  error?: string | undefined;
  children?: ReactNode;
}) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  const errorId = useId();
  return (
    <div className="field">
      <label htmlFor={id}>
        {props.label}
        {props.optionalLabel && <span className="optional"> · {props.optionalLabel}</span>}
      </label>
      <input
        id={id}
        type={props.type ?? 'text'}
        inputMode={props.inputMode}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? errorId : undefined}
        autoComplete={props.autoComplete ?? 'off'}
        placeholder={props.placeholder}
      />
      {props.children}
      {props.error && (
        <p id={errorId} className="field-error">
          {props.error}
        </p>
      )}
    </div>
  );
}

/** "" → undefined; "70,5" or "70.5" → 70.5; anything else → 'invalid'. */
export function parseNumberInput(text: string): number | undefined | 'invalid' {
  const t = text.trim().replace(',', '.');
  if (t === '') return undefined;
  if (!/^\d+(\.\d+)?$/.test(t)) return 'invalid';
  return Number(t);
}
