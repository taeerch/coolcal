// The dietitian report with in-memory storage (DAT-7, DAT-3, US-14). Synthetic plan and foods only.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { memoryReferenceCatalog, SAMPLE_REFERENCE_FOODS } from '../../adapters/catalog/memoryCatalog';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { ChangeBus } from '../../application/changes';
import { bodyUseCases } from '../../application/usecases/body';
import { diaryUseCases } from '../../application/usecases/diary';
import { foodUseCases } from '../../application/usecases/foods';
import { planUseCases } from '../../application/usecases/plan';
import { profileUseCases } from '../../application/usecases/profile';
import { waterUseCases } from '../../application/usecases/water';
import { workoutUseCases } from '../../application/usecases/workout';
import type { DayTemplate } from '../../domain/plan/plan';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7 } from '../../domain/shared/id';
import { ServicesProvider, type AppServices } from '../app/services';
import { I18nProvider } from '../i18n/I18nProvider';
import type { Block } from '../pdf/layout';
import { renderPdf } from '../pdf/render';
import { Report } from './Report';

// The canvas is not there in tests: the PDF's content is checked as the blocks it is drawn from (DL-110).
vi.mock('../pdf/render', () => ({
  renderPdf: vi.fn(async () => ({ bytes: new Uint8Array([37, 80, 68, 70]), pages: 2 })),
}));

afterEach(() => {
  cleanup();
  vi.mocked(renderPdf).mockClear();
});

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

async function renderReport(path = '/report?from=2027-01-03&to=2027-01-05', measured = false) {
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
  // A workout on Monday and on Tuesday, a day with no food logged (DL-108).
  const workout = workoutUseCases({ uow, clock, ids, bus });
  await workout.set(monday, true);
  await workout.set('2027-01-05' as DiaryDay, true);
  const body = bodyUseCases({ uow, clock, ids, bus });
  if (measured) {
    // One weighing before the range (left out), two in it and a waist; the seca weighs on its own (BOD-7).
    await body.addSession({ day: '2027-01-01' as DiaryDay, device: 'homeScale', weightKg: 81 });
    await body.addSession({ day: sunday, device: 'homeScale', weightKg: 80.4, waistCm: 90 });
    await body.addSession({ day: '2027-01-05' as DiaryDay, device: 'homeScale', weightKg: 79.9 });
    await body.addSession({ day: monday, device: 'seca', weightKg: 80.1, bodyFatPct: 30 });
  }
  const files = { save: vi.fn(async () => 'shared' as const) };
  const services = { bus, profile, plans, diary, foods, water, body, files } as unknown as AppServices;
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

const plain = (el: Element | null) => el?.textContent?.replace(/[⁨⁩]/g, '') ?? '';
const bare = (text: string) => text.replace(/[⁨⁩]/g, '');

/** The PDF's content as lines of text: a table row is its cells joined with " | ", a cell's note in brackets. */
function docText(blocks: readonly Block[]): string[] {
  return blocks.flatMap((b) => {
    if (b.kind === 'chart') return [`[chart: ${b.series.map((s) => `${s.label} ${s.points.length}`).join(', ')}]`];
    if (b.kind !== 'table') return [`${b.kind === 'subheading' ? '## ' : ''}${bare(b.text)}`];
    return [
      b.columns.map((c) => bare(c.header)).join(' | '),
      ...b.rows.map((r) =>
        r.kind === 'group'
          ? `# ${bare(r.text)}`
          : r.cells.map((c) => bare(c.sub ? `${c.text} (${c.sub})` : c.text)).join(' | '),
      ),
    ];
  });
}

/** Makes the PDF and returns what went into it. */
async function makePdf(): Promise<string[]> {
  const make = await screen.findByRole('button', { name: 'הכנת PDF' });
  await waitFor(() => expect(make).toHaveProperty('disabled', false));
  fireEvent.click(make);
  await screen.findByRole('button', { name: 'שיתוף ה-PDF' });
  const call = vi.mocked(renderPdf).mock.calls.at(-1);
  if (!call) throw new Error('no PDF made');
  return docText(call[0]);
}

describe('the dietitian report (DAT-7, DAT-3, US-14, DL-110)', () => {
  it('US-14: the PDF has every day of the range, oldest first, with meals, changed amounts, skips, snacks and totals', async () => {
    await renderReport();
    const doc = await makePdf();
    expect(plain(screen.getByRole('status'))).toBe('ה-PDF מוכן (2 עמודים).');
    expect(doc.slice(0, 3)).toEqual([
      'יומן אכילה, 3.1.2027–5.1.2027',
      'הופק ב-5.1.2027 באפליקציית COOLCAL.',
      'יעדים: קלוריות: יעד 1,800 קלוריות',
    ]);
    expect(doc).toContain('ימים עם רישום: 2 מתוך 3. הממוצעים הם רק על ימים עם רישום.');
    expect(doc).toContain('אימונים: 2 מתוך 3 ימים');
    expect(doc.filter((l) => l.startsWith('## '))).toEqual([
      '## יום ראשון, 3.1.2027',
      '## יום שני, 4.1.2027',
      '## יום שלישי, 5.1.2027',
    ]);
    const monday = doc.slice(doc.indexOf('## יום שני, 4.1.2027'), doc.indexOf('## יום שלישי, 5.1.2027'));
    expect(monday).toEqual([
      '## יום שני, 4.1.2027',
      'קלוריות 1,118 קלוריות · חלבון 107 גרם · פחמימה 0 גרם · שומן 61 גרם',
      'מה נאכל | כמות | קלוריות | חלבון',
      '# ארוחת בוקר · הושלם',
      'דג | 510 גרם (בתפריט: 500 גרם) | 918 | 102 גרם',
      '# ארוחת צהריים · דילגתי',
      '# מחוץ לארוחות',
      'חטיף בדיקה | 100 גרם | 200 | 5 גרם',
      'מים: 1.5 ליטר',
      'היה אימון',
    ]);
    expect(doc.slice(doc.indexOf('## יום שלישי, 5.1.2027'))).toEqual([
      '## יום שלישי, 5.1.2027',
      'אין נתונים',
      'היה אימון',
    ]);
    expect(doc.filter((l) => l === 'היה אימון')).toHaveLength(2);

    // Without the food in each meal: the meals' states only. Without water: no water line. A change asks for a new PDF.
    fireEvent.click(screen.getByLabelText('פירוט האוכל בכל ארוחה'));
    fireEvent.click(screen.getByLabelText('מים'));
    const shorter = await makePdf();
    const monday2 = shorter.slice(shorter.indexOf('## יום שני, 4.1.2027'), shorter.indexOf('## יום שלישי, 5.1.2027'));
    expect(monday2).toEqual([
      '## יום שני, 4.1.2027',
      'קלוריות 1,118 קלוריות · חלבון 107 גרם · פחמימה 0 גרם · שומן 61 גרם',
      'ארוחת בוקר: הושלם · ארוחת צהריים: דילגתי',
      'היה אימון',
    ]);
  });

  it('DL-110: the PDF is shared as a file on a second tap; DAT-3: the CSV as a file with a BOM', async () => {
    const { files } = await renderReport();
    await makePdf();
    fireEvent.click(screen.getByRole('button', { name: 'שיתוף ה-PDF' }));
    expect(await screen.findByText(/הקובץ שותף\./)).toBeTruthy();
    const pdf = files.save.mock.calls[0] as unknown as [{ name: string; bytes: Uint8Array; type: string }];
    expect(pdf[0]).toEqual({
      name: 'coolcal-report-2027-01-03-2027-01-05.pdf',
      bytes: new Uint8Array([37, 80, 68, 70]),
      type: 'application/pdf',
    });

    fireEvent.click(screen.getByRole('button', { name: 'קובץ CSV ל-Excel' }));
    await waitFor(() => expect(files.save).toHaveBeenCalledTimes(2));
    const saved = files.save.mock.calls[1] as unknown as [{ name: string; text: string; type: string }];
    expect(saved[0].name).toBe('coolcal-report-2027-01-03-2027-01-05.csv');
    expect(saved[0].type).toBe('text/csv');
    expect(saved[0].text.startsWith('﻿"תאריך","ארוחה"')).toBe(true);
    expect(saved[0].text).toContain(
      '"2027-01-04","ארוחת בוקר","הושלם","מהתפריט","דג","510 גרם","500 גרם","918","102","0","51","",""',
    );
    expect(saved[0].text).toContain('"2027-01-04","","","סה""כ ליום","","","","1118","107","0","61","","1.5"');
    expect(saved[0].text).not.toContain('2026-12');
    expect(saved[0].text).toContain('"2027-01-04","","","אימון"');
    expect(saved[0].text).toContain('"2027-01-05","","","אימון"');
    expect(saved[0].text).not.toContain('"2027-01-03","","","אימון"');
  });

  it('a PDF that cannot be made says so, and can be tried again', async () => {
    await renderReport();
    vi.mocked(renderPdf).mockRejectedValueOnce(new Error('no canvas'));
    const make = await screen.findByRole('button', { name: 'הכנת PDF' });
    await waitFor(() => expect(make).toHaveProperty('disabled', false));
    fireEvent.click(make);
    expect(plain(await screen.findByText(/^לא הצלחתי/))).toBe('לא הצלחתי להכין את ה-PDF. אפשר לנסות שוב.');
    expect(screen.getByRole('button', { name: 'הכנת PDF' })).toHaveProperty('disabled', false);
  });

  it('BOD-6: the measurements in the range, each device its own series, a chart and the change; in the CSV too', async () => {
    const { files } = await renderReport(undefined, true);
    const doc = await makePdf();
    const start = doc.indexOf('מדידות');
    const section = doc.slice(start, doc.indexOf('ימים', start));
    expect(section).toEqual([
      'מדידות',
      '## משקל',
      '[chart: משקל ביתי 2, seca 1]',
      'משקל · משקל ביתי: 3.1 80.4 ק"ג · 5.1 79.9 ק"ג · שינוי בתקופה: −0.5 ק"ג',
      'משקל · seca: 4.1 80.1 ק"ג',
      '## היקף מותן',
      'היקף מותן: 3.1 90 ס"מ',
      '## אחוז שומן',
      'אחוז שומן · seca: 4.1 30%',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'קובץ CSV ל-Excel' }));
    await waitFor(() => expect(files.save).toHaveBeenCalledOnce());
    const saved = files.save.mock.calls[0] as unknown as [{ text: string }];
    expect(saved[0].text).toContain('"2027-01-03","","","מדידה","משקל · משקל ביתי","80.4 ק""ג"');

    fireEvent.click(screen.getByRole('checkbox', { name: 'מדידות' }));
    expect(await makePdf()).not.toContain('מדידות');
  });

  it('two weeks by default, with the summary on the screen; a start after the end is refused', async () => {
    await renderReport('/report');
    expect(plain(await screen.findByText(/^יומן אכילה/))).toBe('יומן אכילה, 23.12.2026–5.1.2027');
    expect(screen.getByRole('region', { name: 'סיכום' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('מתאריך'), { target: { value: '2027-01-05' } });
    fireEvent.change(screen.getByLabelText('עד תאריך'), { target: { value: '2027-01-04' } });
    expect(plain(await screen.findByRole('alert'))).toBe('תאריך ההתחלה הוא אחרי תאריך הסיום.');
    expect(screen.getByRole('button', { name: 'קובץ CSV ל-Excel' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'הכנת PDF' })).toHaveProperty('disabled', true);
  });
});
