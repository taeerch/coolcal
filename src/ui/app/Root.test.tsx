// First run → onboarding → Today → Settings, with in-memory storage. Synthetic values only.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { memoryUnitOfWork } from '../../adapters/persistence/memory/unitOfWork';
import { ChangeBus } from '../../application/changes';
import { profileUseCases } from '../../application/usecases/profile';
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
  const profile = profileUseCases({
    uow: memoryUnitOfWork(),
    clock: { now: () => new Date('2027-01-05T10:00:00Z'), utcOffsetMinutes: () => 120 },
    ids: { next: () => formatUuidV7(1_800_000_000_000 + n++, new Uint8Array(10)) },
    storage: {
      status: async () => ({ persisted, usageBytes: 2_100_000, quotaBytes: 41_000_000_000 }),
      request: async () => (persisted = true),
    },
    bus,
  });
  const { hook } = memoryLocation({ path });
  render(
    <Router hook={hook}>
      <Root services={{ bus, profile }} />
    </Router>,
  );
  return { profile };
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
    expect(glass.value).toBe('250');
    fireEvent.change(glass, { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
    expect(await screen.findByText('בין 10 ל-2000 מ"ל.')).toBeTruthy();
    fireEvent.change(glass, { target: { value: '300' } });
    fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
    expect(await screen.findByText('נשמר')).toBeTruthy();
    expect((await profile.getAppState()).settings?.waterGlassMl).toBe(300);
  });

  it('DAT-6: shows storage protection and usage', async () => {
    await onboarded();
    const status = await screen.findByText('מוגן: הדפדפן לא ימחק את הנתונים מעצמו.');
    expect(status).toBeTruthy();
    expect(within(status.parentElement as HTMLElement).getByText(/בשימוש/)).toBeTruthy();
  });
});
