/** First run (PRO-1, PRO-2, PRO-5): only the goal is required; under two minutes. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AppLocale, Goal, WeightDevice } from '../../domain/profile/profile';
import { displayUnitSymbol, type UnitSystem } from '../../domain/units/display';
import { useServices } from '../app/services';
import { ChoiceGroup, TextField, parseNumberInput } from '../components/fields';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';

type NumberField = 'height' | 'weight' | 'waist';
type FieldError = NumberField | 'goal' | 'birthYearMonth' | 'form';

const ERROR_TEXT: Record<FieldError, MessageKey> = {
  goal: 'err.goal',
  birthYearMonth: 'err.birthYearMonth',
  height: 'err.height',
  weight: 'err.weight',
  waist: 'err.waist',
  form: 'err.form',
};

export function Onboarding({ locale, onLocaleChange }: { locale: AppLocale; onLocaleChange: (l: AppLocale) => void }) {
  const { t } = useI18n();
  const { profile } = useServices();
  const [units, setUnits] = useState<UnitSystem>('metric');
  const [goal, setGoal] = useState<Goal>();
  const [device, setDevice] = useState<WeightDevice>('homeScale');
  const [birth, setBirth] = useState('');
  const [numbers, setNumbers] = useState<Record<NumberField, string>>({ height: '', weight: '', waist: '' });
  const [errors, setErrors] = useState<Partial<Record<FieldError, MessageKey>>>({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // After a failed submit, bring the first problem into view and focus it: on a phone the
  // "Start" button is far below the goal field (NFR-9).
  useEffect(() => {
    const first = formRef.current?.querySelector('.field-error')?.closest('.field');
    if (!first) return;
    first.scrollIntoView?.({ block: 'center' });
    first.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  }, [errors]);

  const length = displayUnitSymbol('length', units);
  const mass = displayUnitSymbol('bodyMass', units);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = {
      height: parseNumberInput(numbers.height),
      weight: parseNumberInput(numbers.weight),
      waist: parseNumberInput(numbers.waist),
    };
    const typed: Partial<Record<FieldError, MessageKey>> = {};
    for (const f of ['height', 'weight', 'waist'] as const) if (parsed[f] === 'invalid') typed[f] = 'err.number';
    if (Object.keys(typed).length > 0) {
      setErrors(typed);
      return;
    }
    setBusy(true);
    try {
      const result = await profile.completeOnboarding({
        units,
        locale,
        weightDevice: device,
        ...(goal && { goal }),
        ...(birth.trim() && { birthYearMonth: birth }),
        ...(parsed.height !== undefined && { height: parsed.height }),
        ...(parsed.weight !== undefined && { weight: parsed.weight }),
        ...(parsed.waist !== undefined && { waist: parsed.waist }),
      });
      if (result.ok) {
        // DAT-6: ask the browser to keep the data, right after the first save.
        void profile.requestPersistence().catch(() => undefined);
        return; // The ChangeBus moves the app on to Today.
      }
      setErrors(result.error === 'alreadyDone' ? {} : Object.fromEntries(result.error.map((f) => [f, ERROR_TEXT[f]])));
    } catch {
      setErrors({ form: 'err.form' });
    } finally {
      setBusy(false);
    }
  }

  const err = (f: FieldError) => (errors[f] ? t(errors[f]) : undefined);
  const setNumber = (f: NumberField) => (v: string) => setNumbers((n) => ({ ...n, [f]: v }));

  return (
    <main className="content">
      <form ref={formRef} className="screen form" onSubmit={submit} noValidate>
        <h1>{t('onb.title')}</h1>
        <p className="muted">{t('onb.intro')}</p>

        <ChoiceGroup
          legend={t('lang.label')}
          name="locale"
          value={locale}
          onChange={onLocaleChange}
          choices={[
            { value: 'he', label: t('lang.he') },
            { value: 'en', label: t('lang.en') },
          ]}
        />
        <ChoiceGroup
          legend={t('goal.label')}
          name="goal"
          value={goal}
          onChange={setGoal}
          error={err('goal')}
          choices={[
            { value: 'cut', label: t('goal.cut') },
            { value: 'maintain', label: t('goal.maintain') },
            { value: 'bulk', label: t('goal.bulk') },
          ]}
        />
        <ChoiceGroup
          legend={t('units.label')}
          name="units"
          value={units}
          onChange={setUnits}
          choices={[
            { value: 'metric', label: t('units.metric') },
            { value: 'imperial', label: t('units.imperial') },
          ]}
        />
        <TextField
          label={t('onb.birth')}
          optionalLabel={t('optional')}
          type="month"
          value={birth}
          onChange={setBirth}
          error={err('birthYearMonth')}
        />
        <TextField
          label={t('onb.height', { unit: length })}
          optionalLabel={t('optional')}
          inputMode="decimal"
          value={numbers.height}
          onChange={setNumber('height')}
          error={err('height')}
        />
        <TextField
          label={t('onb.weight', { unit: mass })}
          optionalLabel={t('optional')}
          inputMode="decimal"
          value={numbers.weight}
          onChange={setNumber('weight')}
          error={err('weight')}
        />
        <ChoiceGroup
          legend={t('device.label')}
          name="device"
          value={device}
          onChange={setDevice}
          choices={[
            { value: 'homeScale', label: t('device.homeScale') },
            { value: 'seca', label: t('device.seca') },
          ]}
        />
        <TextField
          label={t('onb.waist', { unit: length })}
          optionalLabel={t('optional')}
          inputMode="decimal"
          value={numbers.waist}
          onChange={setNumber('waist')}
          error={err('waist')}
        />

        {errors.form && (
          <p className="field-error" role="alert">
            {t(errors.form)}
          </p>
        )}
        <button type="submit" className="primary" disabled={busy}>
          {t('onb.submit')}
        </button>
      </form>
    </main>
  );
}
