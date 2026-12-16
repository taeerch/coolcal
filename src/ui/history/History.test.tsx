// History with in-memory storage (DIA-1, DIA-3, DIA-4). Synthetic plan and foods only.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { memoryReferenceCatalog, SAMPLE_REFERENCE_FOODS } from '../../adapters/catalog/memoryCatalog';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { ChangeBus } from '../../application/changes';
import { diaryUseCases } from '../../application/usecases/diary';
import { foodUseCases } from '../../application/usecases/foods';
import { planUseCases } from '../../application/usecases/plan';
import { profileUseCases } from '../../application/usecases/profile';
import { workoutUseCases } from '../../application/usecases/workout';
import type { DayTemplate } from '../../domain/plan/plan';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7 } from '../../domain/shared/id';
import { ServicesProvider, type AppServices } from '../app/services';
import { I18nProvider } from '../i18n/I18nProvider';
import { History } from './History';

afterEach(cleanup);

const template = (foodId: string): DayTemplate => ({
  key: 'every',
  name: 'יום רגיל',
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  meals: ['ארוחת בוקר', 'ארוחת צהריים'].map((name, i) => ({
    key: `m${i}`,
    name,
    optional: false,
    allowEatenOut: true,
    components: [
      {
        key: `c${i}`,
        selection: { kind: 'chooseOne' },
        options: [
          {
            key: `o${i}`,
            parts: [
              {
                foodText: 'דג',
                foodId: foodId as never,
                quantity: { kind: 'amount', amount: { kind: 'exact', value: 500 }, unit: { kind: 'g' } },
              },
            ],
            constraints: [],
          },
        ],
      },
    ],
  })),
});

async function renderHistory() {
  // Tuesday 2027-01-05; the week starts on Sunday 2027-01-03.
  const clock = { now: () => new Date('2027-01-05T08:00:00Z'), utcOffsetMinutes: () => 120 };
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
  await profile.completeOnboarding({ units: 'metric', locale: 'he', weightDevice: 'homeScale', goal: 'cut' });
  const plans = planUseCases({ uow, clock, ids, bus });
  const foods = foodUseCases({ uow, clock, ids, bus, catalog: memoryReferenceCatalog(SAMPLE_REFERENCE_FOODS) });
  // 180 kcal and 20 g protein per 100 g: one 500 g portion is 900 kcal, 100 g protein.
  const fish = await foods.saveLabel({
    name: 'דג',
    basisUnit: 'g',
    energyKcal: 180,
    protein: 20,
    carbohydrate: 0,
    fat: 10,
    servings: [],
  });
  if (!fish.ok) throw new Error('not saved');
  const id = await plans.createDraft({
    name: 'סינתטי',
    source: { kind: 'manual' },
    instructions: [],
    // Targets in force on the days logged (they apply from the day they are set, DL-93).
    targets: { energyKcal: { ideal: 1800, source: 'manual' }, protein: { min: 150, max: 250, source: 'manual' } },
    dayTemplates: [template(fish.value.food.id)],
  });
  await plans.activate(id, '2026-12-01' as DiaryDay);
  const diary = diaryUseCases({ uow, clock, ids, bus });
  // Keys are unique in a plan, as the import and the editor make them.
  const ref = (mealKey: string) => ({
    mealKey,
    componentKey: `c${mealKey.slice(1)}`,
    optionKey: `o${mealKey.slice(1)}`,
  });
  // Sunday: both meals; Monday: breakfast only, lunch skipped; today: nothing yet.
  await diary.toggleOption('2027-01-03' as DiaryDay, ref('m0'));
  await diary.toggleOption('2027-01-03' as DiaryDay, ref('m1'));
  await diary.toggleOption('2027-01-04' as DiaryDay, ref('m0'));
  await diary.toggleSkip('2027-01-04' as DiaryDay, 'm1');
  // Workout A on Sunday and B today, the day with no food yet (WRK-3, DL-108, DL-114).
  const workout = workoutUseCases({ uow, clock, ids, bus });
  await workout.set('2027-01-03' as DiaryDay, 'A');
  await workout.set('2027-01-05' as DiaryDay, 'B');
  const services = { bus, profile, plans, diary, foods } as unknown as AppServices;
  const location = memoryLocation({ path: '/history', record: true });
  render(
    <ServicesProvider services={services}>
      <I18nProvider locale="he">
        <Router hook={location.hook}>
          <History />
        </Router>
      </I18nProvider>
    </ServicesProvider>,
  );
  return { location };
}

const plain = (el: Element | null) => el?.textContent?.replace(/[⁨⁩]/g, '') ?? '';

describe('History (DIA-1, DIA-3, DIA-4)', () => {
  it('a week: averages over logged days, days on target, meals, and the days with links', async () => {
    await renderHistory();
    const summary = await screen.findByRole('region', { name: 'סיכום' });
    expect(plain(within(summary).getByText(/^ימים עם רישום/))).toBe(
      'ימים עם רישום: 2 מתוך 3. הממוצעים הם רק על ימים עם רישום.',
    );
    const row = (name: string) => plain(within(summary).getByText(name).closest('.summary-row'));
    expect(row('קלוריות')).toBe('קלוריותממוצע ליום: 1,350 קלוריותביעד: 1 מתוך 2 ימים');
    expect(row('חלבון')).toBe('חלבוןממוצע ליום: 150 גרםביעד: 1 מתוך 2 ימים');
    expect(row('שומן')).toBe('שומןממוצע ליום: 75 גרם');
    expect(plain(within(summary).getByText(/^ארוחות:/))).toBe('ארוחות: הושלם ✓ 3 · דילגתי 1');
    expect(plain(within(summary).getByText(/^אימונים:/))).toBe('אימונים: 2 מתוך 3 ימים (אימון A: 1 · אימון B: 1)');

    // DL-109: the week as a calendar, no long list; a day up to today opens on Today's screen.
    const days = screen.getByRole('region', { name: 'ימים' });
    const links = within(days)
      .getAllByRole('link')
      .filter((l) => l.getAttribute('href')?.startsWith('/day/'));
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/day/2027-01-03', '/day/2027-01-04', '/day/2027-01-05']);
    // The day's number, then the letter of its workout (DL-114).
    expect(links.map((l) => plain(l).trim())).toEqual(['3A', '4', '5B']);
    expect(links.map((l) => l.getAttribute('aria-label')?.replace(/[\u2068\u2069]/g, ''))).toEqual([
      'יום ראשון, 3.1: יש רישום, אימון A',
      'יום שני, 4.1: יש רישום',
      'היום: אין נתונים, אימון B',
    ]);
    expect(days.querySelectorAll('.day-cell.future')).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'שבוע הבא' })).toHaveProperty('disabled', true);
    // DAT-7: the report for the days shown, up to today.
    expect(screen.getByRole('link', { name: 'ייצוא לדיאטנית (PDF או Excel)' }).getAttribute('href')).toBe(
      '/report?from=2027-01-03&to=2027-01-05',
    );
  });

  it('DL-109: a date field opens any day up to today', async () => {
    const { location } = await renderHistory();
    await screen.findByRole('region', { name: 'סיכום' });
    const field = screen.getByLabelText('פתיחת תאריך') as HTMLInputElement;
    expect(field.max).toBe('2027-01-05');
    fireEvent.change(field, { target: { value: '2027-01-06' } });
    expect(location.history?.at(-1)).toBe('/history');
    fireEvent.change(field, { target: { value: '2026-11-20' } });
    expect(location.history?.at(-1)).toBe('/day/2026-11-20');
  });

  it('moves to the week before, and to the month', async () => {
    await renderHistory();
    await screen.findByRole('region', { name: 'סיכום' });
    fireEvent.click(screen.getByRole('button', { name: 'שבוע קודם' }));
    expect(await screen.findByText('27.12–2.1')).toBeTruthy();
    expect(plain(await screen.findByText(/^ימים עם רישום/))).toContain('0 מתוך 7');
    fireEvent.click(screen.getByRole('button', { name: 'שבוע הבא' }));
    expect(await screen.findByText('3.1–9.1')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'חודש' }));
    expect(screen.getByRole('tab', { name: 'חודש' }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByText('ינואר 2027')).toBeTruthy();
    expect(plain(await screen.findByText(/^ימים עם רישום/))).toContain('2 מתוך 5');
    // The month as a calendar: 1 January 2027 is a Friday, under the week's sixth column.
    const grid = screen.getByRole('region', { name: 'ימים' }).querySelector('.day-grid') as HTMLElement;
    const cells = [...grid.children].slice(7);
    expect(cells.slice(0, 5).every((c) => c.textContent === '')).toBe(true);
    expect(plain(cells[5] ?? null)).toBe('1');
    expect(cells.filter((c) => c.classList.contains('day-cell'))).toHaveLength(31);
    expect(within(grid).getAllByRole('link')).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'חודש קודם' }));
    expect(await screen.findByText('דצמבר 2026')).toBeTruthy();
  });
});
