// First run → onboarding → Today → Settings → Backup and data, with in-memory storage. Synthetic values only.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryReferenceCatalog, SAMPLE_REFERENCE_FOODS } from '../../adapters/catalog/memoryCatalog';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { webCryptoBackup } from '../../adapters/crypto/webCryptoBackup';
import type { FileSharing } from '../../application/ports';
import { backupUseCases } from '../../application/usecases/backup';
import { MIN_ITERATIONS } from '../../domain/backup/envelope';
import { ChangeBus } from '../../application/changes';
import { profileUseCases } from '../../application/usecases/profile';
import { planUseCases } from '../../application/usecases/plan';
import { diaryUseCases } from '../../application/usecases/diary';
import { foodUseCases } from '../../application/usecases/foods';
import { bodyUseCases } from '../../application/usecases/body';
import { waterUseCases } from '../../application/usecases/water';
import { workoutUseCases } from '../../application/usecases/workout';
import { coffeeUseCases } from '../../application/usecases/coffee';
import { importUseCases } from '../../application/usecases/import';
import { formatUuidV7 } from '../../domain/shared/id';
import { Root } from './Root';

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, () => {}],
    offlineReady: [false, () => {}],
    updateServiceWorker: async () => {},
  }),
}));

afterEach(cleanup);

function renderApp(path = '/') {
  const bus = new ChangeBus();
  let n = 0;
  let persisted = false;
  let now = new Date('2027-01-05T10:00:00Z');
  const clock = { now: () => now, utcOffsetMinutes: () => 120 };
  const { uow, data } = memoryStorage();
  const saved: { name: string; text: string }[] = [];
  const files: FileSharing = {
    save: async (f) => {
      if ('text' in f) saved.push(f);
      return 'shared';
    },
  };
  const backup = backupUseCases({
    uow,
    data,
    crypto: webCryptoBackup(MIN_ITERATIONS),
    files,
    clock,
    bus,
    appVersion: '0.1.0',
  });
  const ids = { next: () => formatUuidV7(1_800_000_000_000 + n++, new Uint8Array(10)) };
  const plans = planUseCases({ uow, clock, ids, bus });
  const imports = importUseCases({ ocr: { version: 'none', readPages: async () => [] }, plans, ids });
  const diary = diaryUseCases({ uow, clock, ids, bus });
  const foods = foodUseCases({ uow, clock, ids, bus, catalog: memoryReferenceCatalog(SAMPLE_REFERENCE_FOODS) });
  const profile = profileUseCases({
    uow,
    clock,
    ids,
    storage: {
      status: async () => ({ persisted, usageBytes: 2_100_000, quotaBytes: 41_000_000_000 }),
      request: async () => (persisted = true),
    },
    bus,
  });
  const { hook } = memoryLocation({ path });
  render(
    <Router hook={hook}>
      <Root
        services={{
          bus,
          profile,
          backup,
          plans,
          imports,
          diary,
          foods,
          water: waterUseCases({ uow, clock, ids, bus }),
          files,
          body: bodyUseCases({ uow, clock, ids, bus }),
          workout: workoutUseCases({ uow, clock, ids, bus }),
          coffee: coffeeUseCases({ uow, clock, ids, bus }),
        }}
      />
    </Router>,
  );
  const laterDays = (days: number) => (now = new Date(now.getTime() + days * 86_400_000));
  return { profile, backup, saved, laterDays, foods };
}

const field = (name: RegExp) => screen.getByLabelText(name);

describe('first run (PRO-1, PRO-5, I18N-1)', () => {
  it('shows onboarding in Hebrew, right to left', async () => {
    renderApp();
    expect(await screen.findByRole('heading', { level: 1, name: 'שלום! כמה פרטים ומתחילים' })).toBeTruthy();
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('PRO-5: asks only for the goal', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'להתחיל' }));
    expect(await screen.findByText('צריך לבחור מטרה.')).toBeTruthy();
    // The first problem gets focus, so it is not hidden above the fold on a phone.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'ירידה במשקל' })));
  });

  it('points at a field with text instead of a number, before saving anything', async () => {
    const { profile } = renderApp();
    fireEvent.click(await screen.findByRole('radio', { name: 'שמירה על המשקל' }));
    fireEvent.change(field(/^משקל \(/), { target: { value: 'שבעים' } });
    fireEvent.click(screen.getByRole('button', { name: 'להתחיל' }));
    expect(await screen.findByText('צריך להקליד מספר.')).toBeTruthy();
    expect((await profile.getAppState()).profile).toBeUndefined();
  });

  it('can switch to English before starting', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('radio', { name: 'English' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Hi! A few details to get started' })).toBeTruthy();
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('completes onboarding, lands on Today and asks for persistent storage (DAT-6)', async () => {
    const { profile } = renderApp();
    fireEvent.click(await screen.findByRole('radio', { name: 'ירידה במשקל' }));
    fireEvent.change(field(/^גובה/), { target: { value: '165' } });
    fireEvent.change(field(/^משקל \(/), { target: { value: '64,2' } });
    fireEvent.click(screen.getByRole('button', { name: 'להתחיל' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'היום' })).toBeTruthy();
    const state = await profile.getAppState();
    expect(state.profile?.heightCm).toBe(165);
    expect(state.goal).toBe('cut');
    await waitFor(async () => expect((await profile.storageStatus()).persisted).toBe(true));
  });
});

describe('coffee types in Settings (COF-1, COF-2, COF-4, DL-111)', () => {
  it('a new type with milk from the foods, its calories, and coffee counted as drinking', async () => {
    const { foods } = renderApp('/settings');
    fireEvent.click(await screen.findByRole('radio', { name: 'ירידה במשקל' }));
    fireEvent.click(screen.getByRole('button', { name: 'להתחיל' }));
    const milk = await foods.saveLabel({
      name: 'חלב סינתטי',
      basisUnit: 'ml',
      energyKcal: 60,
      protein: 3,
      carbohydrate: 5,
      fat: 3,
      servings: [],
    });
    expect(milk.ok).toBe(true);
    const section = await screen.findByRole('region', { name: 'קפה' });
    expect(
      within(section)
        .getAllByRole('listitem')
        .map((li) => li.textContent?.replace(/[\u2068\u2069]/g, '')),
    ).toEqual(['קפה שחור · 200 מ"ל · 0 קלוריותעריכה', 'אספרסו · 30 מ"ל · 0 קלוריותעריכה']);

    fireEvent.click(within(section).getByRole('button', { name: '+ סוג קפה חדש' }));
    const editor = within(section).getByRole('group', { name: 'סוג קפה' });
    fireEvent.change(within(editor).getByLabelText('שם'), { target: { value: 'הפוך' } });
    fireEvent.change(within(editor).getByLabelText('גודל הכוס (מ"ל)'), { target: { value: '250' } });
    fireEvent.click(within(editor).getByRole('button', { name: '+ תוספת (חלב, סוכר…)' }));
    fireEvent.change(within(editor).getByLabelText('חיפוש תוספת'), { target: { value: 'חלב' } });
    fireEvent.click(await within(editor).findByRole('button', { name: /חלב סינתטי/ }));
    // 100 ml of milk at first: 60 kcal; 150 ml: 90.
    expect((await within(editor).findByRole('status')).textContent?.replace(/[\u2068\u2069]/g, '')).toBe('60 קלוריות');
    fireEvent.change(within(editor).getByLabelText(/כמות/), { target: { value: '150 מ"ל' } });
    fireEvent.click(within(editor).getByRole('button', { name: 'הוספה' }));
    expect(await within(editor).findByText(/חלב סינתטי · 150 מ"ל/)).toBeTruthy();
    fireEvent.click(within(editor).getByRole('button', { name: 'שמירה' }));
    await waitFor(() => expect(within(section).queryByRole('group', { name: 'סוג קפה' })).toBeNull());
    expect(
      within(section)
        .getAllByRole('listitem')
        .at(-1)
        ?.textContent?.replace(/[\u2068\u2069]/g, ''),
    ).toBe('הפוך · 250 מ"ל · חלב סינתטי 150 מ"ל · 90 קלוריותעריכה');

    // A type without a name is not saved.
    fireEvent.click(within(section).getAllByRole('button', { name: 'עריכה' })[0] as HTMLElement);
    fireEvent.change(within(section).getByLabelText('שם'), { target: { value: '' } });
    fireEvent.click(within(section).getByRole('button', { name: 'שמירה' }));
    expect(await within(section).findByText('צריך שם לסוג הקפה.')).toBeTruthy();
    fireEvent.click(within(section).getByRole('button', { name: 'מחיקת הסוג' }));
    await waitFor(() => expect(within(section).getAllByRole('listitem')).toHaveLength(2));

    const counts = within(section).getByLabelText('קפה נספר בשתייה של היום') as HTMLInputElement;
    expect(counts.checked).toBe(false);
    fireEvent.click(counts);
    await waitFor(() => expect(counts.checked).toBe(true));
  });
});

describe('settings (PRO-3, I18N-1, HYD-1, DAT-6)', () => {
  async function onboarded(path = '/settings') {
    const app = renderApp(path);
    fireEvent.click(await screen.findByRole('radio', { name: 'ירידה במשקל' }));
    fireEvent.click(screen.getByRole('button', { name: 'להתחיל' }));
    await screen.findByRole('heading', { level: 1, name: 'הגדרות' });
    await screen.findByLabelText('היום ביומן מתחיל בשעה'); // the form has loaded
    return app;
  }

  it('opens from the gear on Today', async () => {
    renderApp('/');
    fireEvent.click(await screen.findByRole('radio', { name: 'ירידה במשקל' }));
    fireEvent.click(screen.getByRole('button', { name: 'להתחיל' }));
    fireEvent.click(await screen.findByRole('link', { name: 'הגדרות' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'הגדרות' })).toBeTruthy();
  });

  it('switching to English changes the whole app to left-to-right', async () => {
    await onboarded();
    fireEvent.click(screen.getByRole('radio', { name: 'English' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy();
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('en');
  });

  it('PRO-3: changing the goal is saved', async () => {
    const { profile } = await onboarded();
    fireEvent.click(screen.getByRole('radio', { name: 'עלייה במסה' }));
    await waitFor(async () => expect((await profile.getAppState()).goal).toBe('bulk'));
    expect((screen.getByRole('radio', { name: 'עלייה במסה' }) as HTMLInputElement).checked).toBe(true);
  });

  it('day start hour and week start are saved', async () => {
    const { profile } = await onboarded();
    fireEvent.change(screen.getByLabelText('היום ביומן מתחיל בשעה'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('היום הראשון בשבוע'), { target: { value: '1' } });
    await waitFor(async () =>
      expect((await profile.getAppState()).profile).toMatchObject({ dayStartHour: 5, weekStart: 1 }),
    );
  });

  it('HYD-1: the water glass defaults to 250 ml and can be changed', async () => {
    const { profile } = await onboarded();
    const glass = screen.getByLabelText('גודל כוס מים (מ"ל)') as HTMLInputElement;
    const save = () => within(glass.closest('.field') as HTMLElement).getByRole('button', { name: 'שמירה' });
    expect(glass.value).toBe('250');
    fireEvent.change(glass, { target: { value: '5' } });
    fireEvent.click(save());
    expect(await screen.findByText('בין 10 ל-2000 מ"ל.')).toBeTruthy();
    fireEvent.change(glass, { target: { value: '300' } });
    fireEvent.click(save());
    expect(await screen.findByText('נשמר')).toBeTruthy();
    expect((await profile.getAppState()).settings?.waterGlassMl).toBe(300);
  });

  it('HYD-3: an optional daily water target in litres', async () => {
    const { profile } = await onboarded();
    const target = screen.getByLabelText(/יעד מים יומי/) as HTMLInputElement;
    const save = () => within(target.closest('.field') as HTMLElement).getByRole('button', { name: 'שמירה' });
    expect(target.value).toBe('');
    fireEvent.change(target, { target: { value: '50' } });
    fireEvent.click(save());
    expect(await screen.findByText('ליטרים בין 0.1 ל-10, או ריק בלי יעד')).toBeTruthy();
    fireEvent.change(target, { target: { value: '2.5' } });
    fireEvent.click(save());
    expect(await screen.findByText('נשמר')).toBeTruthy();
    expect((await profile.getAppState()).settings?.waterTargetMl).toBe(2500);
  });

  it('DAT-6: shows storage protection and usage', async () => {
    await onboarded();
    const status = await screen.findByText('מוגן: הדפדפן לא ימחק את הנתונים מעצמו.');
    expect(status).toBeTruthy();
    expect(within(status.parentElement as HTMLElement).getByText(/בשימוש/)).toBeTruthy();
  });
});

describe('backup and data (DAT-1, DAT-2, DAT-4, DAT-5, T4, T18)', () => {
  async function onBackupScreen() {
    const app = renderApp('/settings');
    fireEvent.click(await screen.findByRole('radio', { name: 'ירידה במשקל' }));
    fireEvent.click(screen.getByRole('button', { name: 'להתחיל' }));
    fireEvent.click(await screen.findByRole('link', { name: 'גיבוי ונתונים' }));
    await screen.findByRole('heading', { level: 1, name: 'גיבוי ונתונים' });
    return app;
  }
  const pass = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const chooseFile = (text: string) =>
    fireEvent.change(screen.getByLabelText('בחירת קובץ גיבוי'), {
      target: { files: [new File([text], 'coolcal-backup.json', { type: 'application/json' })] },
    });

  it('DAT-1: prepares an encrypted backup, then saves it with a second tap', async () => {
    const { saved } = await onBackupScreen();
    expect(screen.getByText('עוד לא נשמר גיבוי.')).toBeTruthy();
    pass('סיסמה לקובץ', 'correct horse battery');
    pass('הסיסמה שוב', 'correct horse battery');
    expect(screen.getByText('סיסמה טובה.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'הכנת קובץ גיבוי' }));
    fireEvent.click(await screen.findByRole('button', { name: 'שמירה או שיתוף של הקובץ' }));
    expect(await screen.findByText('הגיבוי נשמר.')).toBeTruthy();
    expect(saved).toHaveLength(1);
    expect(saved[0]?.name).toBe('coolcal-backup-2027-01-05.json');
    expect(saved[0]?.text).toContain('coolcal-backup-encrypted');
    expect(await screen.findByText(/^גיבוי אחרון:/)).toBeTruthy();
  });

  it('refuses a short or mistyped passphrase', async () => {
    const { saved } = await onBackupScreen();
    pass('סיסמה לקובץ', 'short');
    pass('הסיסמה שוב', 'shorter');
    fireEvent.click(screen.getByRole('button', { name: 'הכנת קובץ גיבוי' }));
    expect(await screen.findByText('לפחות 8 תווים.')).toBeTruthy();
    expect(screen.getByText('הסיסמאות לא זהות.')).toBeTruthy();
    expect(saved).toHaveLength(0);
  });

  it('T4: an unencrypted export needs an explicit choice and shows a warning', async () => {
    const { saved } = await onBackupScreen();
    fireEvent.click(screen.getByRole('checkbox', { name: 'ייצוא בלי הצפנה' }));
    expect(screen.getByRole('note').textContent).toContain('כל מי שיגיע לקובץ');
    expect(screen.queryByLabelText('סיסמה לקובץ')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'הכנת קובץ גיבוי' }));
    fireEvent.click(await screen.findByRole('button', { name: 'שמירה או שיתוף של הקובץ' }));
    await screen.findByText('הגיבוי נשמר.');
    expect(saved[0]?.name).toBe('coolcal-backup-2027-01-05-UNENCRYPTED.json');
  });

  it('DAT-2/T18: restore shows the date and size, and writes only after confirmation', async () => {
    const { backup, profile } = await onBackupScreen();
    const file = await backup.create('correct horse battery');
    if (!file.ok) throw new Error('create failed');
    await profile.changeGoal('bulk');

    chooseFile(file.value.text);
    fireEvent.change(await screen.findByLabelText('סיסמת הקובץ'), { target: { value: 'wrong passphrase' } });
    fireEvent.click(await screen.findByRole('button', { name: 'פתיחת הקובץ' }));
    expect(await screen.findByText('הסיסמה שגויה, או שהקובץ פגום.')).toBeTruthy();

    pass('סיסמת הקובץ', 'correct horse battery');
    fireEvent.click(screen.getByRole('button', { name: 'פתיחת הקובץ' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/^גיבוי מ-/)).toBeTruthy();
    expect(within(dialog).getByText(/^רשומות בקובץ:/)).toBeTruthy();
    expect((await profile.getAppState()).goal).toBe('bulk'); // nothing written yet

    fireEvent.click(within(dialog).getByRole('button', { name: 'שחזור והחלפת הנתונים' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'היום' })).toBeTruthy();
    expect((await profile.getAppState()).goal).toBe('cut');
  });

  it('T7: a file that is not a backup is refused with a clear message', async () => {
    await onBackupScreen();
    chooseFile('{"some":"other json"}');
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'זה לא קובץ גיבוי של COOLCAL.');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('DAT-4: delete all asks first, then returns to onboarding with no data', async () => {
    const { profile } = await onBackupScreen();
    fireEvent.click(screen.getByRole('button', { name: 'מחיקת כל הנתונים…' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'ביטול' }));
    expect((await profile.getAppState()).profile).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'מחיקת כל הנתונים…' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'כן, למחוק הכל' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'שלום! כמה פרטים ומתחילים' })).toBeTruthy();
    expect((await profile.getAppState()).profile).toBeUndefined();
  });

  it('DAT-5: Today reminds about a backup after 7 days', async () => {
    const app = renderApp('/');
    fireEvent.click(await screen.findByRole('radio', { name: 'ירידה במשקל' }));
    fireEvent.click(screen.getByRole('button', { name: 'להתחיל' }));
    await screen.findByRole('heading', { level: 1, name: 'היום' });
    expect(screen.queryByText('לגבות עכשיו')).toBeNull();

    app.laterDays(8);
    fireEvent.click(screen.getByRole('link', { name: 'מדידות' }));
    fireEvent.click(await screen.findByRole('link', { name: 'היום' }));
    fireEvent.click(await screen.findByRole('link', { name: 'לגבות עכשיו' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'גיבוי ונתונים' })).toBeTruthy();
  });
});
