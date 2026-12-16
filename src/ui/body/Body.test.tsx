// The body tab with in-memory storage (BOD-1…BOD-5, US-11). Synthetic values only.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { ChangeBus } from '../../application/changes';
import { bodyUseCases } from '../../application/usecases/body';
import { profileUseCases } from '../../application/usecases/profile';
import { formatUuidV7 } from '../../domain/shared/id';
import { ServicesProvider, type AppServices } from '../app/services';
import { I18nProvider } from '../i18n/I18nProvider';
import { Body } from './Body';

afterEach(cleanup);

async function renderBody() {
  // 2027-01-20; the onboarding seca weight was taken on 2027-01-01.
  let now = new Date('2027-01-01T08:00:00Z');
  const clock = { now: () => now, utcOffsetMinutes: () => 120 };
  let n = 0;
  const ids = { next: () => formatUuidV7(1_800_000_000_000 + n++, new Uint8Array(10)) };
  const { uow } = memoryStorage();
  const bus = new ChangeBus();
  const profile = profileUseCases({
    uow,
    clock,
    ids,
    storage: { status: async () => ({ persisted: true }), request: async () => true },
    bus,
  });
  await profile.completeOnboarding({
    units: 'metric',
    locale: 'he',
    weightDevice: 'seca',
    goal: 'cut',
    weight: 82,
    waist: 95,
  });
  now = new Date('2027-01-20T08:00:00Z');
  const body = bodyUseCases({ uow, clock, ids, bus });
  render(
    <ServicesProvider services={{ bus, profile, body } as unknown as AppServices}>
      <I18nProvider locale="he">
        <Router hook={memoryLocation({ path: '/body' }).hook}>
          <Body />
        </Router>
      </I18nProvider>
    </ServicesProvider>,
  );
  return { body };
}

const plain = (el: Element | null) => el?.textContent?.replace(/[⁨⁩]/g, '') ?? '';
/** An accessible name without the isolation marks around its variables */
const named = (text: string) => (name: string) => name.replace(/[\u2068\u2069]/g, '') === text;
const card = (name: string) => screen.getByRole('region', { name });

describe('the body tab (BOD-1…BOD-5, US-11)', () => {
  it('US-11: the seca reminder is due; a session clears it and the series say what changed', async () => {
    const { body } = await renderBody();
    expect(plain(await screen.findByRole('status'))).toBe(
      'הגיע הזמן למדידה ב-seca ולמדידת מותן: האחרונה הייתה לפני 19 ימים.למדידה',
    );
    expect(plain(card('משקל · seca'))).toContain('82 ק"ג');
    expect(plain(card('משקל · seca'))).toContain('מעט מדידות: המגמה תופיע מ-3 מדידות.');

    fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: 'למדידה' }));
    const form = screen.getByRole('region', { name: 'מדידה במכשיר seca' });
    fireEvent.change(within(form).getByLabelText(/^משקל/), { target: { value: '80,5' } });
    fireEvent.change(within(form).getByLabelText(/^היקף מותן/), { target: { value: '93' } });
    fireEvent.change(within(form).getByLabelText(/^אחוז שומן/), { target: { value: '31' } });
    fireEvent.click(within(form).getByRole('button', { name: 'שמירה' }));

    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    expect(plain(card('משקל · seca'))).toContain('80.5 ק"ג');
    expect(plain(card('משקל · seca'))).toContain('מהמדידה הקודמת: −1.5 ק"ג');
    expect(plain(card('היקף מותן'))).toContain('מההתחלה (1.1.2027): −2 ס"מ');
    expect(plain(card('אחוז שומן · seca'))).toContain('31%');
    expect((await body.overview()).measurements).toHaveLength(5);
  });

  it('a typo is caught in the form; a home weigh-in has weight and waist only', async () => {
    await renderBody();
    await screen.findByRole('status');
    fireEvent.click(screen.getByRole('button', { name: 'שקילה בבית' }));
    const form = screen.getByRole('region', { name: 'שקילה בבית' });
    expect(within(form).queryByLabelText(/^אחוז שומן/)).toBeNull();
    fireEvent.click(within(form).getByRole('button', { name: 'שמירה' }));
    expect(plain(await within(form).findByRole('alert'))).toBe('צריך למלא לפחות ערך אחד.');
    fireEvent.change(within(form).getByLabelText(/^משקל/), { target: { value: '790' } });
    fireEvent.click(within(form).getByRole('button', { name: 'שמירה' }));
    expect(await within(form).findByText('המספר נראה לא סביר, כדאי לבדוק אותו.')).toBeTruthy();
    fireEvent.change(within(form).getByLabelText(/^משקל/), { target: { value: '79' } });
    fireEvent.click(within(form).getByRole('button', { name: 'שמירה' }));
    expect(plain(await screen.findByRole('region', { name: 'משקל · משקל ביתי' }))).toContain('79 ק"ג');
  });

  it('BOD-5: a measurement is corrected and removed from the list', async () => {
    await renderBody();
    await screen.findByRole('status');
    fireEvent.click(screen.getByText(/^כל המדידות/));
    fireEvent.click(screen.getByRole('button', { name: named('תיקון משקל · seca מ-1.1.2027') }));
    fireEvent.change(screen.getByLabelText('ערך חדש'), { target: { value: '81' } });
    fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
    await waitFor(() => expect(plain(card('משקל · seca'))).toContain('81 ק"ג'));

    fireEvent.click(screen.getByRole('button', { name: named('מחיקת היקף מותן מ-1.1.2027') }));
    expect(screen.getByText('למחוק את המדידה?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'מחיקה' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'היקף מותן' })).toBeNull());
  });

  it('BOD-3/BOD-7: a weight chart with each device as its own series, over the chosen period', async () => {
    const { body } = await renderBody();
    await screen.findByRole('status');
    const charts = screen.getByRole('region', { name: 'גרפים' });
    // One seca weight so far: too few for a chart.
    expect(within(charts).getAllByText('צריך לפחות 2 מדידות בתקופה כדי לצייר גרף.')).toHaveLength(2);
    for (const [day, weight] of [
      ['2027-01-08', 81.5],
      ['2027-01-15', 81],
    ] as const) {
      await body.addSession({ day: day as never, device: 'homeScale', weightKg: weight });
    }
    await body.addSession({ day: '2027-01-19' as never, device: 'seca', weightKg: 80 });
    const chart = await within(charts).findByRole('img', { name: named('גרף משקל, 3 חודשים. הקו המקווקו הוא המגמה.') });
    expect(chart.querySelectorAll('g.series')).toHaveLength(2);
    expect(chart.querySelectorAll('polyline')).toHaveLength(2);
    expect(chart.querySelectorAll('line.trend')).toHaveLength(0); // 2 seca and 2 home weights: no trend yet
    expect(within(charts).getByText('משקל ביתי')).toBeTruthy();
    fireEvent.click(within(charts).getByRole('tab', { name: 'הכול' }));
    expect(within(charts).getByRole('tab', { name: 'הכול' }).getAttribute('aria-selected')).toBe('true');
    await body.addSession({ day: '2027-01-20' as never, device: 'homeScale', weightKg: 80.5 });
    await waitFor(() =>
      expect(
        within(charts)
          .getByRole('img', { name: (n: string) => n.replace(/[\u2068\u2069]/g, '').startsWith('גרף משקל') })
          .querySelectorAll('line.trend'),
      ).toHaveLength(1),
    );
  });

  it('BOD-2: the reminder intervals change, within 1 to 90 days', async () => {
    await renderBody();
    await screen.findByRole('status');
    fireEvent.click(screen.getByText('תזכורות'));
    fireEvent.change(screen.getByLabelText('מדידה ב-seca ומותן: כל כמה ימים'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'שמירת התזכורות' }));
    expect(plain(await screen.findByRole('alert'))).toBe('מספר ימים שלם, בין 1 ל-90.');
    fireEvent.change(screen.getByLabelText('מדידה ב-seca ומותן: כל כמה ימים'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'שמירת התזכורות' }));
    // 19 days since the last session, now under 30: no reminder.
    await waitFor(() => expect(screen.queryByText(/הגיע הזמן/)).toBeNull());
  });
});
