/** Settings (PRO-3, PRO-4, I18N-1, I18N-4, HYD-1, DAT-6). Every change is saved at once, in one transaction. */
import { useCallback, useState } from 'react';
import { Link } from 'wouter';
import type { Goal, Settings as SettingsRecord, UserProfile } from '../../domain/profile/profile';
import type { StorageStatus } from '../../application/ports';
import { useQuery, useServices } from '../app/services';
import { ChoiceGroup, TextField, parseNumberInput } from '../components/fields';
import { useI18n } from '../i18n/I18nProvider';
import { CoffeeSettings } from './CoffeeSettings';

export function Settings() {
  const { t } = useI18n();
  const { profile: uc } = useServices();
  const state = useQuery(
    ['settings'],
    useCallback(() => uc.getAppState(), [uc]),
  );
  const storage = useQuery(
    ['settings'],
    useCallback(() => uc.storageStatus(), [uc]),
  );

  return (
    <section className="screen form">
      <Link href="/" className="back">
        {t('action.back')}
      </Link>
      <h1>{t('settings.title')}</h1>
      {state.status === 'loading' && <p>{t('loading')}</p>}
      {state.status === 'error' && <p role="alert">{t('error.generic')}</p>}
      {state.status === 'ready' && state.data.profile && state.data.settings && (
        <>
          <SettingsForm profile={state.data.profile} settings={state.data.settings} goal={state.data.goal} />
          <CoffeeSettings />
        </>
      )}
      <StorageSection status={storage.status === 'ready' ? storage.data : undefined} />
      <About />
    </section>
  );
}

function SettingsForm({
  profile,
  settings,
  goal,
}: {
  profile: UserProfile;
  settings: SettingsRecord;
  goal: Goal | null;
}) {
  const { t, locale } = useI18n();
  const { profile: uc } = useServices();
  const [glass, setGlass] = useState(String(settings.waterGlassMl));
  const [glassMsg, setGlassMsg] = useState<string>();
  const [target, setTarget] = useState(settings.waterTargetMl ? String(settings.waterTargetMl / 1000) : '');
  const [targetMsg, setTargetMsg] = useState<string>();

  const weekdays = Array.from({ length: 7 }, (_, d) => ({
    value: String(d),
    // 2027-01-03 was a Sunday: day d of that week gives the localized weekday name.
    label: new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2027, 0, 3 + d)),
    ),
  }));

  async function saveTarget() {
    const litres = parseNumberInput(target);
    if (litres === 'invalid') return setTargetMsg(t('settings.waterTargetInvalid'));
    const r = await uc.updateWaterTarget(litres === undefined ? null : Math.round(litres * 1000));
    setTargetMsg(r.ok ? t('saved') : t('settings.waterTargetInvalid'));
  }

  async function saveGlass() {
    const ml = parseNumberInput(glass);
    if (typeof ml !== 'number') return setGlassMsg(t('settings.waterInvalid'));
    const r = await uc.updateWaterGlass(ml);
    setGlassMsg(r.ok ? t('saved') : t('settings.waterInvalid'));
  }

  return (
    <>
      <ChoiceGroup
        legend={t('lang.label')}
        name="locale"
        value={profile.locale}
        onChange={(l) => void uc.updatePreferences({ locale: l })}
        choices={[
          { value: 'he', label: t('lang.he') },
          { value: 'en', label: t('lang.en') },
        ]}
      />
      <ChoiceGroup
        legend={t('goal.label')}
        name="goal"
        hint={t('settings.goalHint')}
        value={goal ?? undefined}
        onChange={(g) => void uc.changeGoal(g)}
        choices={[
          { value: 'cut', label: t('goal.cut') },
          { value: 'maintain', label: t('goal.maintain') },
          { value: 'bulk', label: t('goal.bulk') },
        ]}
      />
      <ChoiceGroup
        legend={t('units.label')}
        name="units"
        value={profile.units}
        onChange={(u) => void uc.updatePreferences({ units: u })}
        choices={[
          { value: 'metric', label: t('units.metric') },
          { value: 'imperial', label: t('units.imperial') },
        ]}
      />
      <div className="field">
        <label htmlFor="weekStart">{t('settings.weekStart')}</label>
        <select
          id="weekStart"
          value={String(profile.weekStart)}
          onChange={(e) => void uc.updatePreferences({ weekStart: Number(e.target.value) })}
        >
          {weekdays.map((w) => (
            <option key={w.value} value={w.value}>
              {w.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="dayStart">{t('settings.dayStart')}</label>
        <p className="hint">{t('settings.dayStartHint')}</p>
        <select
          id="dayStart"
          value={String(profile.dayStartHour)}
          onChange={(e) => void uc.updatePreferences({ dayStartHour: Number(e.target.value) })}
        >
          {Array.from({ length: 24 }, (_, h) => (
            <option key={h} value={h}>
              {`${String(h).padStart(2, '0')}:00`}
            </option>
          ))}
        </select>
      </div>
      <TextField label={t('settings.water')} inputMode="numeric" value={glass} onChange={setGlass}>
        <button type="button" className="secondary" onClick={() => void saveGlass()}>
          {t('action.save')}
        </button>
        {glassMsg && (
          <p className="hint" role="status">
            {glassMsg}
          </p>
        )}
      </TextField>
      <TextField
        label={t('settings.waterTarget')}
        optionalLabel={t('optional')}
        inputMode="decimal"
        value={target}
        onChange={setTarget}
      >
        <button type="button" className="secondary" onClick={() => void saveTarget()}>
          {t('action.save')}
        </button>
        {targetMsg && (
          <p className="hint" role="status">
            {targetMsg}
          </p>
        )}
      </TextField>
    </>
  );
}

function StorageSection({ status }: { status: StorageStatus | undefined }) {
  const { t, locale } = useI18n();
  const { profile: uc } = useServices();
  const size = (bytes: number) =>
    new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: bytes >= 1e9 ? 'gigabyte' : 'megabyte',
      maximumFractionDigits: 1,
    }).format(bytes >= 1e9 ? bytes / 1e9 : bytes / 1e6);

  return (
    <div className="field">
      <h2>{t('settings.storage')}</h2>
      {status && (
        <p role="status">
          {status.persisted === true
            ? t('storage.persisted')
            : status.persisted === 'unsupported'
              ? t('storage.unsupported')
              : t('storage.notPersisted')}
        </p>
      )}
      {status?.usageBytes !== undefined && status.quotaBytes !== undefined && (
        <p className="hint">{t('storage.usage', { used: size(status.usageBytes), quota: size(status.quotaBytes) })}</p>
      )}
      {status?.persisted === false && (
        <button type="button" className="secondary" onClick={() => void uc.requestPersistence()}>
          {t('storage.request')}
        </button>
      )}
      <p className="hint">{t('storage.backupNote')}</p>
      <Link href="/settings/backup" className="row-link">
        {t('settings.backupLink')}
      </Link>
    </div>
  );
}

/** Version and data sources (ADR 0005: the national nutrition database is credited; no state endorsement). */
function About() {
  const { t } = useI18n();
  return (
    <div className="field">
      <h2>{t('settings.about')}</h2>
      <p className="hint">{t('settings.version', { version: __APP_VERSION__ })}</p>
      <p className="hint">{t('settings.foodSource')}</p>
    </div>
  );
}
