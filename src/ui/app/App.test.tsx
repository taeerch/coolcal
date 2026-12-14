import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { App } from './App';
import { I18nProvider } from '../i18n/I18nProvider';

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
  return render(
    <I18nProvider locale={locale}>
      <Router hook={hook}>
        <App />
      </Router>
    </I18nProvider>,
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
    renderAt('/plan', 'en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Plan');
  });

  it('shows a not-found screen for unknown addresses', () => {
    renderAt('/nope');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('הדף לא נמצא');
  });
});
