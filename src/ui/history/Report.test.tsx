// The dietitian report with in-memory storage (DAT-7, DAT-3, US-14). Synthetic plan and foods only.
import { afterEach, describe, expect, it, vi } from 'vitest';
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
import { waterUseCases } from '../../application/usecases/water';
import type { DayTemplate } from '../../domain/plan/plan';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7 } from '../../domain/shared/id';
import { ServicesProvider, type AppServices } from '../app/services';
import { I18nProvider } from '../i18n/I18nProvider';
import { Report } from './Report';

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

async function renderReport(path = '/report?from=2027-01-03&to=2027-01-05') {
  // Tuesday 2027-01-05.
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
  const label = (name: string, energyKcal: number, protein: number) =>
    foods.saveLabel({ name, basisUnit: 'g', energyKcal, protein, carbohydrate: 0, fat: 10, servings: [] });
  // 180 kcal and 20 g protein per 100 g: one 500 g portion is 900 kcal, 100 g protein.
  const fish = await label('דג', 180, 20);
  const snack = await label('חטיף בדיקה', 200, 5);
  if (!fish.ok || !snack.ok) throw new Error('not saved');
  const id = await plans.createDraft({
    name: 'סינתטי',
    source: { kind: 'manual' },
    instructions: [],
    targets: { energyKcal: { ideal: 1800, source: 'manual' } },
    dayTemplates: [template(fish.value.food.id)],
  });
  await plans.activate(id, '2026-12-01' as DiaryDay);
  const diary = diaryUseCases({ uow, clock, ids, bus });
  const water = waterUseCases({ uow, clock, ids, bus });
  const ref = (mealKey: string) => ({
    mealKey,
    componentKey: `c${mealKey.slice(1)}`,
    optionKey: `o${mealKey.slice(1)}`,
  });
  // Sunday: both meals. Monday: breakfast 10 g over the plan, lunch skipped, a snack, 1.5 L of water.
  const sunday = '2027-01-03' as DiaryDay;
  const monday = '2027-01-04' as DiaryDay;
  await diary.toggleOption(sunday, ref('m0'));
  await diary.toggleOption(sunday, ref('m1'));
  await diary.toggleOption(monday, ref('m0'));
  await diary.stepOption(monday, ref('m0'), 1);
  await diary.toggleSkip(monday, 'm1');
  await diary.addFood(monday, { kind: 'snack' }, snack.value.food.id, {
    kind: 'amount',
    amount: { kind: 'exact', value: 100 },
    unit: { kind: 'g' },
  });
  await water.add(1500, monday);
  const files = { save: vi.fn(async () => 'shared' as const) };
  const services = { bus, profile, plans, diary, foods, water, files } as unknown as AppServices;
  render(
    <ServicesProvider services={services}>
      <I18nProvider locale="he">
        <Router hook={memoryLocation({ path }).hook} searchHook={memoryLocation({ path }).searchHook}>
          <Report />
        </Router>
      </I18nProvider>
    </ServicesProvider>,
  );
  return { files };
}

const plain = (el: Element | null) => el?.textContent?.replace(/[\u2068\u2069]/g, '') ?? '';
const day = (name: RegExp) => screen.getByRole('region', { name });

describe('the dietitian report (DAT-7, DAT-3, US-14)', () => {
  it('US-14: every day of the range, oldest first, with meals, changed amounts, skips, snacks and totals', async () => {
    await renderReport();
    expect(plain(await screen.findByRole('heading', { level: 2, name: /^יומן אכילה/ }))).toBe(
      'יומן אכילה, 3.1.2027–5.1.2027',
    );
    expect(plain(screen.getByText(/^יעדים:/))).toBe('יעדים: קלוריות: יעד 1,800 קלוריות');
    expect(plain(screen.getByText(/^ימים עם רישום/))).toContain('2 מתוך 3');
    const days = screen.getAllByRole('heading', { level: 3 }).map(plain);
    expect(days).toEqual(['יום ראשון, 3.1.2027', 'יום שני, 4.1.2027', 'יום שלישי, 5.1.2027']);

    const monday = day(/4\.1\.2027/);
    expect(plain(monday.querySelector('.report-totals'))).toBe(
      'קלוריות 1,118 קלוריות · חלבון 107 גרם · פחמימה 0 גרם · שומן 61 גרם',
    );
    const rows = within(monday).getAllByRole('row').map(plain);
    expect(rows).toEqual([
      'מה נאכלכמותקלוריותחלבון',
      'ארוחת בוקר · הושלם',
      'דג510 גרם (בתפריט: 500 גרם)918102 גרם',
      'ארוחת צהריים · דילגתי',
      'מחוץ לארוחות',
      'חטיף בדיקה100 גרם2005 גרם',
    ]);
    expect(plain(monday)).toContain('מים: 1.5 ליטר');
    expect(plain(day(/5\.1\.2027/))).toContain('אין נתונים');

    // Without the food in each meal: the meals' states only. Without water: no water line.
    fireEvent.click(screen.getByLabelText('פירוט האוכל בכל ארוחה'));
    fireEvent.click(screen.getByLabelText('מים'));
    expect(within(day(/4\.1\.2027/)).queryByRole('table')).toBeNull();
    expect(within(day(/4\.1\.2027/)).getByText('ארוחת בוקר: הושלם · ארוחת צהריים: דילגתי')).toBeTruthy();
    expect(within(day(/4\.1\.2027/)).queryByText(/^מים:/)).toBeNull();
  });

  it('DAT-7: "print or save as PDF" prints the page; DAT-3: the CSV is shared as a file with a BOM', async () => {
    const { files } = await renderReport();
    await screen.findByRole('heading', { level: 2, name: /^יומן אכילה/ });
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'הדפסה או שמירה כ-PDF' }));
    expect(print).toHaveBeenCalledOnce();
    print.mockRestore();

    fireEvent.click(screen.getByRole('button', { name: 'קובץ CSV ל-Excel' }));
    expect(await screen.findByText('הקובץ שותף.')).toBeTruthy();
    const saved = files.save.mock.calls[0] as unknown as [{ name: string; text: string; type: string }];
    expect(saved[0].name).toBe('coolcal-report-2027-01-03-2027-01-05.csv');
    expect(saved[0].type).toBe('text/csv');
    expect(saved[0].text.startsWith('\uFEFF"תאריך","ארוחה"')).toBe(true);
    expect(saved[0].text).toContain(
      '"2027-01-04","ארוחת בוקר","הושלם","מהתפריט","דג","510 גרם","500 גרם","918","102","0","51","",""',
    );
    expect(saved[0].text).toContain('"2027-01-04","","","סה""כ ליום","","","","1118","107","0","61","","1.5"');
    expect(saved[0].text).not.toContain('2026-12');
  });

  it('two weeks by default; a start after the end is refused', async () => {
    await renderReport('/report');
    expect(plain(await screen.findByRole('heading', { level: 2, name: /^יומן אכילה/ }))).toBe(
      'יומן אכילה, 23.12.2026–5.1.2027',
    );
    fireEvent.change(screen.getByLabelText('מתאריך'), { target: { value: '2027-01-05' } });
    fireEvent.change(screen.getByLabelText('עד תאריך'), { target: { value: '2027-01-04' } });
    expect(plain(await screen.findByRole('alert'))).toBe('תאריך ההתחלה הוא אחרי תאריך הסיום.');
    expect(screen.getByRole('button', { name: 'קובץ CSV ל-Excel' })).toHaveProperty('disabled', true);
  });
});
