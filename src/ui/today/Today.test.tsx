// The Today checklist with in-memory storage (CHK-1, CHK-2, CHK-6, CHK-7, CHK-14, CHK-15). Synthetic plan only.
import { afterEach, describe, expect, it } from 'vitest';
import { memoryReferenceCatalog, SAMPLE_REFERENCE_FOODS } from '../../adapters/catalog/memoryCatalog';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { ChangeBus } from '../../application/changes';
import { diaryUseCases } from '../../application/usecases/diary';
import { foodUseCases } from '../../application/usecases/foods';
import { waterUseCases } from '../../application/usecases/water';
import { planUseCases } from '../../application/usecases/plan';
import { profileUseCases } from '../../application/usecases/profile';
import type { DayTemplate } from '../../domain/plan/plan';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7 } from '../../domain/shared/id';
import { ServicesProvider, type AppServices } from '../app/services';
import { I18nProvider } from '../i18n/I18nProvider';
import { Today } from './Today';

afterEach(cleanup);

const g = { kind: 'g' } as const;
const template: DayTemplate = {
  key: 'every',
  name: 'יום רגיל',
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  meals: [
    {
      key: 'breakfast',
      name: 'ארוחת בוקר',
      optional: false,
      allowEatenOut: false,
      components: [
        {
          key: 'bread',
          selection: { kind: 'chooseOne' },
          options: [
            {
              key: 'slices',
              parts: [
                {
                  foodText: 'לחם מלא',
                  quantity: {
                    kind: 'amount',
                    amount: { kind: 'exact', value: 2 },
                    unit: { kind: 'piece', label: 'פרוסות' },
                  },
                },
              ],
              constraints: [],
            },
            { key: 'crackers', parts: [{ foodText: 'קרקרים', quantity: { kind: 'unquantified' } }], constraints: [] },
          ],
        },
        {
          key: 'veg',
          selection: { kind: 'chooseOne' },
          options: [{ key: 'salad', parts: [{ foodText: 'ירקות', quantity: { kind: 'unlimited' } }], constraints: [] }],
        },
      ],
    },
    {
      key: 'lunch',
      name: 'ארוחת צהריים',
      optional: false,
      allowEatenOut: true,
      components: [
        {
          key: 'grain',
          selection: { kind: 'chooseOne' },
          options: [
            {
              key: 'rice',
              parts: [
                {
                  foodText: 'אורז',
                  quantity: {
                    kind: 'amount',
                    amount: { kind: 'range', min: 3, max: 4 },
                    unit: { kind: 'household', id: 'tbsp', label: 'כפות' },
                  },
                },
              ],
              constraints: [],
            },
            {
              key: 'fish',
              parts: [{ foodText: 'דג', quantity: { kind: 'amount', amount: { kind: 'exact', value: 150 }, unit: g } }],
              constraints: [],
            },
          ],
        },
      ],
    },
  ],
};

async function renderToday(withPlan = true, fishLabel = false) {
  // Tuesday 2027-01-05, 10:00 local.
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
  let days = [template];
  if (fishLabel) {
    // A synthetic fish typed in from its label (DL-82): 120 kcal and 20 g protein per 100 g.
    const saved = await foods.saveLabel({
      name: 'דג',
      basisUnit: 'g',
      energyKcal: 120,
      protein: 20,
      carbohydrate: 0,
      fat: null,
      servings: [],
    });
    if (!saved.ok) throw new Error('not saved');
    days = [
      JSON.parse(
        JSON.stringify(template).replace('"foodText":"דג"', `"foodText":"דג","foodId":"${saved.value.food.id}"`),
      ),
    ];
  }
  if (withPlan) {
    const id = await plans.createDraft({
      name: 'סינתטי',
      source: { kind: 'manual' },
      instructions: [],
      dayTemplates: days,
    });
    await plans.activate(id, '2027-01-01' as DiaryDay);
  }
  const diary = diaryUseCases({ uow, clock, ids, bus });
  const water = waterUseCases({ uow, clock, ids, bus });
  const services = {
    bus,
    profile,
    plans,
    diary,
    water,
    backup: { status: async () => ({ due: false }) },
  } as unknown as AppServices;
  render(
    <ServicesProvider services={services}>
      <I18nProvider locale="he">
        <Router hook={memoryLocation({ path: '/' }).hook}>
          <Today />
        </Router>
      </I18nProvider>
    </ServicesProvider>,
  );
  await screen.findByText(withPlan ? /מתוך/ : /עוד אין תפריט פעיל/);
  return { diary, plans, profile, water };
}

const meal = (name: string) => screen.getByRole('region', { name }) as HTMLElement;
const box = (name: string | RegExp) => screen.getByRole('checkbox', { name });

describe('Today checklist', () => {
  it('CHK-1/CHK-2: lists today’s meals; one tap checks, a second tap unchecks; a used-up item greys (DL-81)', async () => {
    await renderToday();
    expect(screen.getByRole('heading', { level: 1, name: 'היום' })).toBeTruthy();
    expect(screen.getByText('סומנו ⁨0⁩ מתוך ⁨2⁩ ארוחות')).toBeTruthy();

    fireEvent.click(box('2 פרוסות לחם מלא'));
    await waitFor(() => expect(box('2 פרוסות לחם מלא').getAttribute('aria-checked')).toBe('true'));
    expect(within(meal('ארוחת בוקר')).getByText('חלקי')).toBeTruthy();

    // DL-81: the item's portion is ticked; its other option is greyed, and a tap on it is an extra.
    const crackersRow = () => box('קרקרים').closest('.check-row') as HTMLElement;
    expect(crackersRow().classList.contains('used-up')).toBe(true);
    fireEvent.click(box('קרקרים'));
    await waitFor(() => expect(box('קרקרים').getAttribute('aria-checked')).toBe('true'));
    expect(box('2 פרוסות לחם מלא').getAttribute('aria-checked')).toBe('true');
    expect(within(crackersRow()).getByText('מעבר לתפריט: המנה של הפריט הזה כבר סומנה')).toBeTruthy();
    // A swap: untick the first; the other is then the portion.
    fireEvent.click(box('2 פרוסות לחם מלא'));
    await waitFor(() => expect(box('2 פרוסות לחם מלא').getAttribute('aria-checked')).toBe('false'));
    expect(within(crackersRow()).queryByText(/מעבר לתפריט/)).toBeNull();

    fireEvent.click(box('ירקות (חופשי)'));
    await waitFor(() => expect(within(meal('ארוחת בוקר')).getByText('הושלם ✓')).toBeTruthy());
    expect(screen.getByText('סומנו ⁨1⁩ מתוך ⁨2⁩ ארוחות')).toBeTruthy();

    fireEvent.click(box('קרקרים'));
    await waitFor(() => expect(box('קרקרים').getAttribute('aria-checked')).toBe('false'));
  });

  it('CHK-15: − / + in the plan’s unit; a range has no checkbox and starts at its lower number', async () => {
    await renderToday();
    const lunch = meal('ארוחת צהריים');
    expect(within(lunch).queryByRole('checkbox', { name: /אורז/ })).toBeNull();
    expect((within(lunch).getByRole('button', { name: 'פחות ⁨אורז⁩' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(lunch).getByRole('button', { name: 'יותר ⁨אורז⁩' }));
    expect(await within(lunch).findByText('3 כפות אורז')).toBeTruthy();
    fireEvent.click(within(lunch).getByRole('button', { name: 'יותר ⁨אורז⁩' }));
    expect(await within(lunch).findByText('4 כפות אורז')).toBeTruthy();
    // Inside the plan's range: not a change.
    expect(lunch.querySelector('.deviation')).toBeNull();
    expect(within(lunch).queryByText(/בתפריט/)).toBeNull();
    fireEvent.click(within(lunch).getByRole('button', { name: 'יותר ⁨אורז⁩' }));
    // DL-76: outside it, the amount is red and the plan's amount is next to it.
    await waitFor(() => expect(lunch.querySelector('.deviation')?.textContent).toBe('5 כפות'));
    expect(within(lunch).getByText('בתפריט: ⁨3–4 כפות⁩')).toBeTruthy();

    // An exact amount: + on an unlogged row logs the amount plus one step. The rice stays the item's
    // portion, and the fish is on top of it (DL-81).
    const reds = () => [...lunch.querySelectorAll('.deviation')].map((e) => e.textContent);
    fireEvent.click(within(lunch).getByRole('button', { name: 'יותר ⁨דג⁩' }));
    await waitFor(() => expect(reds()).toEqual(['5 כפות', '160 גרם']));
    expect(within(lunch).getByText('בתפריט: ⁨150 גרם⁩')).toBeTruthy();
    expect(within(lunch).getByText('מעבר לתפריט: המנה של הפריט הזה כבר סומנה')).toBeTruthy();
    fireEvent.click(within(lunch).getByRole('button', { name: 'פחות ⁨דג⁩' }));
    await waitFor(() => expect(reds()).toEqual(['5 כפות']));
    expect(box('150 גרם דג').getAttribute('aria-checked')).toBe('true');
  });

  it('CHK-6/CHK-14: skip a meal, undo it; mark lunch eaten out, untick it', async () => {
    await renderToday();
    const breakfast = meal('ארוחת בוקר');
    fireEvent.click(within(breakfast).getByRole('button', { name: 'דילגתי על הארוחה' }));
    expect(await within(breakfast).findByText('סימנת שדילגת על הארוחה הזאת.')).toBeTruthy();
    expect(within(breakfast).queryByRole('checkbox')).toBeNull();
    fireEvent.click(within(breakfast).getByRole('button', { name: 'ביטול הדילוג' }));
    await waitFor(() => expect(within(breakfast).getAllByRole('checkbox').length).toBeGreaterThan(0));

    const lunch = meal('ארוחת צהריים');
    fireEvent.click(within(lunch).getByLabelText('אכלתי בחוץ'));
    expect(await within(lunch).findByText('הארוחה הזאת סומנה כארוחה בחוץ.')).toBeTruthy();
    expect(within(lunch).queryByRole('button', { name: 'יותר ⁨דג⁩' })).toBeNull();
    fireEvent.click(within(lunch).getByLabelText('אכלתי בחוץ'));
    expect(await within(lunch).findByRole('button', { name: 'יותר ⁨דג⁩' })).toBeTruthy();

    // Once an item is logged, skip and eaten out are gone.
    fireEvent.click(within(lunch).getByRole('button', { name: 'יותר ⁨דג⁩' }));
    await waitFor(() => expect(within(lunch).queryByLabelText('אכלתי בחוץ')).toBeNull());
    expect(within(lunch).queryByRole('button', { name: 'דילגתי על הארוחה' })).toBeNull();
  });

  it('an earlier day can be filled in, then back to today', async () => {
    const { diary } = await renderToday();
    fireEvent.click(screen.getByRole('button', { name: 'יום קודם' }));
    expect(await screen.findByRole('heading', { level: 1, name: /יום שני/ })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'יום הבא' }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(box('קרקרים'));
    await waitFor(() => expect(box('קרקרים').getAttribute('aria-checked')).toBe('true'));
    expect((await diary.day('2027-01-04' as DiaryDay)).entries).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'חזרה להיום' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'היום' })).toBeTruthy();
    expect(box('קרקרים').getAttribute('aria-checked')).toBe('false');
    expect((screen.getByRole('button', { name: 'יום הבא' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('DL-73: entries of a plan deleted since are listed apart and can be removed', async () => {
    const { diary, plans } = await renderToday();
    fireEvent.click(box('קרקרים'));
    await waitFor(() => expect(box('קרקרים').getAttribute('aria-checked')).toBe('true'));
    const active = await plans.forDay();
    if (!active) throw new Error('no plan');
    await plans.deletePlan(active.plan.id);
    const other = await screen.findByRole('region', { name: 'נרשם גם' });
    expect(within(other).getByText('קרקרים')).toBeTruthy();
    fireEvent.click(within(other).getByRole('button', { name: 'מחיקת ⁨קרקרים⁩' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'נרשם גם' })).toBeNull());
    expect((await diary.day()).entries).toEqual([]);
  });

  it('without a plan, it points to the plan screen', async () => {
    await renderToday(false);
    expect(screen.getByRole('link', { name: 'למסך התפריט' })).toBeTruthy();
  });

  it('DL-82: items with label values add up to the day’s calories and protein; others make it "at least"', async () => {
    await renderToday(true, true);
    expect(screen.getByText(/קלוריות יופיעו לפריטים שהוזנו להם ערכים/)).toBeTruthy();
    const lunch = meal('ארוחת צהריים');
    fireEvent.click(box('150 גרם דג'));
    expect(await screen.findByText('עד עכשיו: ⁨180⁩ קלוריות · ⁨30⁩ גרם חלבון')).toBeTruthy();
    expect(within(lunch).getByText('⁨180⁩ קלוריות')).toBeTruthy();
    fireEvent.click(box('2 פרוסות לחם מלא'));
    expect(await screen.findByText('עד עכשיו: לפחות ⁨180⁩ קלוריות · ⁨30⁩ גרם חלבון')).toBeTruthy();
    expect(screen.getByText('(לחלק מהפריטים עוד אין ערכים)')).toBeTruthy();
  });
});

describe('water on Today (HYD-1…HYD-3)', () => {
  const card = () => screen.getByRole('region', { name: 'מים' }) as HTMLElement;

  it('HYD-1/HYD-2: a tap adds a glass; "−" asks first and removes the last glass', async () => {
    const { water } = await renderToday(false);
    await screen.findByRole('region', { name: 'מים' });
    expect(within(card()).getByText('⁨0⁩ ליטר')).toBeTruthy();
    const minus = within(card()).getByRole('button', { name: 'הסרת כוס מים' }) as HTMLButtonElement;
    expect(minus.disabled).toBe(true);

    fireEvent.click(within(card()).getByRole('button', { name: 'הוספת כוס מים (⁨250⁩ מ"ל)' }));
    fireEvent.click(within(card()).getByRole('button', { name: 'הוספת כוס מים (⁨250⁩ מ"ל)' }));
    expect(await within(card()).findByText('⁨0.5⁩ ליטר')).toBeTruthy();

    fireEvent.click(minus);
    fireEvent.click(within(card()).getByRole('button', { name: 'ביטול' }));
    expect((await water.day()).totalMl).toBe(500); // cancelled: nothing removed
    fireEvent.click(minus);
    expect(within(card()).getByText('להסיר כוס אחת?')).toBeTruthy();
    fireEvent.click(within(card()).getByRole('button', { name: 'כן, להסיר' }));
    expect(await within(card()).findByText('⁨0.25⁩ ליטר')).toBeTruthy();
  });

  it('HYD-2: another amount, and the day’s drinks can be changed or deleted', async () => {
    await renderToday(false);
    await screen.findByRole('region', { name: 'מים' });
    fireEvent.click(within(card()).getByText('שתייה היום (⁨0⁩)'));
    expect(within(card()).getByText('עוד לא נרשמה שתייה היום.')).toBeTruthy();
    const other = within(card()).getByLabelText('כמות אחרת (מ"ל)');
    fireEvent.change(other, { target: { value: '9000' } });
    fireEvent.click(within(card()).getByRole('button', { name: 'הוספה' }));
    expect(await within(card()).findByText('מספר מ"ל בין 1 ל-3000')).toBeTruthy();
    fireEvent.change(other, { target: { value: '500' } });
    fireEvent.click(within(card()).getByRole('button', { name: 'הוספה' }));
    expect(await within(card()).findByText('⁨0.5⁩ ליטר')).toBeTruthy();
    expect(within(card()).getByText(/⁨500⁩ מ"ל/)).toBeTruthy();

    fireEvent.click(within(card()).getByRole('button', { name: 'שינוי' }));
    fireEvent.change(within(card()).getByLabelText('כמה מ"ל'), { target: { value: '330' } });
    fireEvent.click(within(card()).getByRole('button', { name: 'שמירה' }));
    expect(await within(card()).findByText('⁨0.33⁩ ליטר')).toBeTruthy();
    fireEvent.click(within(card()).getByRole('button', { name: 'מחיקה' }));
    expect(await within(card()).findByText('⁨0⁩ ליטר')).toBeTruthy();
  });

  it('HYD-3: with a target, the total reads "of" the target', async () => {
    const { profile, water } = await renderToday(false);
    await screen.findByRole('region', { name: 'מים' });
    await profile.updateWaterTarget(2000);
    await water.add(500);
    expect(await within(card()).findByText('⁨0.5⁩ מתוך ⁨2⁩ ליטר')).toBeTruthy();
  });
});
