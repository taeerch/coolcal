import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { App } from './App';
import { I18nProvider } from '../i18n/I18nProvider';
import { ChangeBus } from '../../application/changes';
import { ServicesProvider, type AppServices } from './services';

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, () => {}],
    offlineReady: [false, () => {}],
    updateServiceWorker: async () => {},
  }),
}));

afterEach(cleanup);

function renderAt(path: string, locale: 'he' | 'en' = 'he') {
  const { hook } = memoryLocation({ path });
  // Only what the shell itself reads: Today's day view and backup reminder.
  const day = '2027-01-05';
  const services = {
    bus: new ChangeBus(),
    backup: { status: async () => ({ due: false }) },
    diary: {
      day: async () => ({ day, today: day, plan: null, entries: [], skippedMeals: [], lastChoices: new Map() }),
      calendar: async () => ({ today: day, weekStart: 0 }),
      period: async () => ({ today: day, days: [] }),
      report: async () => ({ today: day, days: [] }),
    },
    plans: { pendingEdit: async () => null },
    body: { overview: async () => ({ due: [], series: [], measurements: [], units: 'metric' }) },
    foods: { list: async () => [] },
    workout: { day: async () => false },
    coffee: { day: async () => ({ day, cups: [], kcal: {}, types: [], countsAsWater: false }) },
    water: { day: async () => ({ day, drinks: [], totalMl: 0, glassMl: 250, targetMl: null }) },
  } as unknown as AppServices;
  return render(
    <ServicesProvider services={services}>
      <I18nProvider locale={locale}>
        <Router hook={hook}>
          <App />
        </Router>
      </I18nProvider>
    </ServicesProvider>,
  );
}

describe('App shell (I18N-1, NFR-9)', () => {
  it('I18N-1: renders in Hebrew, right-to-left, by default', () => {
    renderAt('/');
    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByRole('heading', { level: 1 })).toHaveProperty('textContent', 'היום');
  });

  it('marks the current tab for assistive technology', () => {
    renderAt('/history');
    const nav = screen.getByRole('navigation', { name: 'ניווט ראשי' });
    const current = nav.querySelector('[aria-current="page"]');
    expect(current?.textContent).toBe('היסטוריה');
  });

  it('switches to English, left-to-right', () => {
    renderAt('/history', 'en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('History');
  });

  it('shows a not-found screen for unknown addresses', () => {
    renderAt('/nope');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('הדף לא נמצא');
    cleanup();
    renderAt('/day/not-a-day');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('הדף לא נמצא');
  });

  it('DIA-1: a day opened from History is under the History tab', () => {
    renderAt('/day/2027-01-03');
    const nav = screen.getByRole('navigation', { name: 'ניווט ראשי' });
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe('היסטוריה');
  });

  it('DAT-7: the report is under the History tab', async () => {
    renderAt('/report');
    expect(await screen.findByRole('heading', { level: 1, name: 'דוח לדיאטנית' })).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'ניווט ראשי' });
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe('היסטוריה');
  });
});
