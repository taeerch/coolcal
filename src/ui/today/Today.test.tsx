// The Today checklist with in-memory storage (CHK-1, CHK-2, CHK-6, CHK-7, CHK-14, CHK-15). Synthetic plan only.
import { afterEach, describe, expect, it } from 'vitest';
import { memoryReferenceCatalog, SAMPLE_REFERENCE_FOODS } from '../../adapters/catalog/memoryCatalog';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { ChangeBus } from '../../application/changes';
import { diaryUseCases } from '../../application/usecases/diary';
import { foodUseCases } from '../../application/usecases/foods';
import { bodyUseCases } from '../../application/usecases/body';
import { waterUseCases } from '../../application/usecases/water';
import { workoutUseCases } from '../../application/usecases/workout';
import { coffeeUseCases } from '../../application/usecases/coffee';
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

async function renderToday(withPlan = true, fishLabel = false, change = (t: DayTemplate) => t) {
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
      dayTemplates: days.map(change),
    });
    await plans.activate(id, '2027-01-01' as DiaryDay);
  }
  const diary = diaryUseCases({ uow, clock, ids, bus });
  const water = waterUseCases({ uow, clock, ids, bus });
  const workout = workoutUseCases({ uow, clock, ids, bus });
  const coffee = coffeeUseCases({ uow, clock, ids, bus });
  const services = {
    bus,
    profile,
    plans,
    diary,
    water,
    workout,
    coffee,
    foods,
    body: bodyUseCases({ uow, clock, ids, bus }),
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
  return { diary, plans, profile, water, workout, coffee };
}

/** A meal's card, by the start of its heading (a meal by portion says so after its name). */
const meal = (name: string) => screen.getByRole('region', { name: new RegExp(`^${name}`) }) as HTMLElement;
const box = (name: string | RegExp) => screen.getByRole('checkbox', { name });
/** Opens the list of the meal's item that has more than one option (DL-94; one such item per meal here). */
const openList = (mealName: string) => {
  fireEvent.click(within(meal(mealName)).getByRole('button', { name: /^אפשרויות/ }));
  return within(meal(mealName)).getByRole('group', { name: /בחירת אפשרות/ }) as HTMLElement;
};
/** Chooses an option in its item's list (DL-94). */
const pick = (mealName: string, option: string) =>
  fireEvent.click(within(openList(mealName)).getByRole('button', { name: new RegExp(`^${option}`) }));
/** The options of an open list, as shown. */
const listed = (list: HTMLElement) =>
  [...list.querySelectorAll('.pick-list li > button:first-child')].map((b) => b.textContent?.replace('✓', ''));
/** A row of the macro card, without the isolate marks. */
const macro = (name: string) => {
  const row = [...document.querySelectorAll('.macro-row')].find(
    (r) => r.querySelector('.macro-name')?.textContent === name,
  );
  const plain = (sel: string) => row?.querySelector(sel)?.textContent?.replace(/[\u2068\u2069]/g, '');
  return { value: plain('.macro-value'), foot: plain('.macro-foot') };
};

describe('Today checklist', () => {
  it('CHK-1/CHK-2: lists today’s meals; one tap checks, a second tap unchecks; a used-up item greys (DL-81)', async () => {
    await renderToday();
    expect(screen.getByRole('heading', { level: 1, name: 'היום' })).toBeTruthy();
    expect(screen.getByText('סומנו ⁨0⁩ מתוך ⁨2⁩ ארוחות')).toBeTruthy();

    // DL-91, DL-94: every item is one row; one with several options has its list, an item with one has none.
    expect(screen.queryByRole('checkbox', { name: 'קרקרים' })).toBeNull();
    expect(within(meal('ארוחת בוקר')).getAllByRole('button', { name: /^אפשרויות/ })).toHaveLength(1);
    expect(within(meal('ארוחת בוקר')).getByRole('button', { name: '+ חלופה חדשה' })).toBeTruthy(); // vegetables
    expect(listed(openList('ארוחת בוקר'))).toEqual(['2 פרוסות לחם מלא', 'קרקרים']);
    fireEvent.click(within(meal('ארוחת בוקר')).getByRole('button', { name: 'סגירה' }));
    fireEvent.click(box('2 פרוסות לחם מלא'));
    await waitFor(() => expect(box('2 פרוסות לחם מלא').getAttribute('aria-checked')).toBe('true'));
    expect(within(meal('ארוחת בוקר')).getByText('חלקי')).toBeTruthy();

    // DL-81: the item's portion is ticked; "+ also" in its list logs another option as an extra.
    fireEvent.click(within(openList('ארוחת בוקר')).getByRole('button', { name: 'גם ⁨קרקרים⁩' }));
    const crackersRow = () => box('קרקרים').closest('.check-row') as HTMLElement;
    await waitFor(() => expect(box('קרקרים').getAttribute('aria-checked')).toBe('true'));
    expect(box('2 פרוסות לחם מלא').getAttribute('aria-checked')).toBe('true');
    expect(within(crackersRow()).getByText('מעבר לתפריט: המנה של הפריט הזה כבר סומנה')).toBeTruthy();
    // Untick the first: the other is then the portion, and the only row.
    fireEvent.click(box('2 פרוסות לחם מלא'));
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: '2 פרוסות לחם מלא' })).toBeNull());
    expect(within(crackersRow()).queryByText(/מעבר לתפריט/)).toBeNull();

    fireEvent.click(box('ירקות (חופשי)'));
    await waitFor(() => expect(within(meal('ארוחת בוקר')).getByText('הושלם ✓')).toBeTruthy());
    expect(screen.getByText('סומנו ⁨1⁩ מתוך ⁨2⁩ ארוחות')).toBeTruthy();

    // A tap in the list swaps what is logged (DL-94).
    pick('ארוחת בוקר', '2 פרוסות');
    await waitFor(() => expect(box('2 פרוסות לחם מלא').getAttribute('aria-checked')).toBe('true'));
    expect(screen.queryByRole('checkbox', { name: 'קרקרים' })).toBeNull();
    fireEvent.click(box('2 פרוסות לחם מלא'));
    await waitFor(() => expect(box('2 פרוסות לחם מלא').getAttribute('aria-checked')).toBe('false'));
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
    fireEvent.click(within(openList('ארוחת צהריים')).getByRole('button', { name: 'גם ⁨150 גרם דג⁩' }));
    await waitFor(() => expect(box('150 גרם דג').getAttribute('aria-checked')).toBe('true'));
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
    expect(within(lunch).queryByRole('button', { name: 'יותר ⁨אורז⁩' })).toBeNull();
    fireEvent.click(within(lunch).getByLabelText('אכלתי בחוץ'));
    expect(await within(lunch).findByRole('button', { name: 'יותר ⁨אורז⁩' })).toBeTruthy();

    // Once an item is logged, skip and eaten out are gone.
    fireEvent.click(within(lunch).getByRole('button', { name: 'יותר ⁨אורז⁩' }));
    await waitFor(() => expect(within(lunch).queryByLabelText('אכלתי בחוץ')).toBeNull());
    expect(within(lunch).queryByRole('button', { name: 'דילגתי על הארוחה' })).toBeNull();
  });

  it('an earlier day can be filled in, then back to today', async () => {
    const { diary } = await renderToday();
    fireEvent.click(screen.getByRole('button', { name: 'יום קודם' }));
    expect(await screen.findByRole('heading', { level: 1, name: /יום שני/ })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'יום הבא' }) as HTMLButtonElement).disabled).toBe(false);
    pick('ארוחת בוקר', 'קרקרים');
    fireEvent.click(box('קרקרים'));
    await waitFor(() => expect(box('קרקרים').getAttribute('aria-checked')).toBe('true'));
    expect((await diary.day('2027-01-04' as DiaryDay)).entries).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'חזרה להיום' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'היום' })).toBeTruthy();
    // DL-91: the picker starts at the option chosen last (yesterday's crackers).
    expect(box('קרקרים').getAttribute('aria-checked')).toBe('false');
    expect((screen.getByRole('button', { name: 'יום הבא' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('DL-103: menu changes not saved yet are said on Today, and can be saved from there', async () => {
    const { plans } = await renderToday();
    const active = await plans.forDay();
    const copy = active && (await plans.editCopy(active.version.id));
    const loaded = copy && (await plans.getVersion(copy));
    if (!copy || !loaded) throw new Error('no copy');
    await act(async () => {
      await plans.saveDraft({ ...loaded.version, instructions: ['synthetic note'] });
    });
    const note = (await screen.findByText(/עוד לא נכנסו לתוקף/)).closest('.pending-note');
    if (!(note instanceof HTMLElement)) throw new Error('no note');
    expect(within(note).getByRole('link', { name: 'לראות את השינויים' }).getAttribute('href')).toBe(
      `/plan/draft/${copy}`,
    );
    fireEvent.click(within(note).getByRole('button', { name: 'שמירת השינויים' }));
    await waitFor(() => expect(screen.queryByText(/עוד לא נכנסו לתוקף/)).toBeNull());
    expect((await plans.forDay())?.version.id).toBe(copy);
  });

  it('DL-73: entries of a plan deleted since are listed apart and can be removed', async () => {
    const { diary, plans } = await renderToday();
    pick('ארוחת בוקר', 'קרקרים');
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
    expect(macro('קלוריות').value).toBe('0');
    const lunch = meal('ארוחת צהריים');
    pick('ארוחת צהריים', '150 גרם דג');
    fireEvent.click(box('150 גרם דג'));
    await waitFor(() => expect(macro('קלוריות').value).toBe('180'));
    expect(macro('חלבון').value).toBe('30 גרם');
    expect(within(lunch).getByText('⁨180⁩ קלוריות')).toBeTruthy();
    fireEvent.click(box('2 פרוסות לחם מלא'));
    await waitFor(() => expect(macro('קלוריות').value).toBe('לפחות 180'));
    expect(screen.getByText('(לחלק מהפריטים עוד אין ערכים)')).toBeTruthy();
  });
});

describe('the product of a portion or a capped item (CHK-13, DL-95), and a meal by portion (DL-96)', () => {
  // The crackers are capped at 150 kcal, as "up to N kcal" items are.
  const capped = (t: DayTemplate): DayTemplate =>
    JSON.parse(
      JSON.stringify(t).replace(
        '"key":"crackers","parts":[{"foodText":"קרקרים","quantity":{"kind":"unquantified"}}],"constraints":[]',
        '"key":"crackers","parts":[{"foodText":"קרקרים","quantity":{"kind":"unquantified"}}],"constraints":[{"kind":"maxKcalPerItem","kcal":150}]',
      ),
    );

  it('CHK-13: ticking asks which product and how much, within the cap; the row and the day count it', async () => {
    const { diary } = await renderToday(true, false, capped);
    pick('ארוחת בוקר', 'קרקרים');
    fireEvent.click(box(/^קרקרים/));
    const step = await screen.findByRole('group', { name: 'מה אכלת: ⁨קרקרים⁩' });
    expect(within(step).getByText(/עד ⁨150⁩ קלוריות/)).toBeTruthy();
    fireEvent.change(within(step).getByLabelText('חיפוש מוצר'), { target: { value: 'אורז מבושל' } });
    fireEvent.click(await within(step).findByRole('button', { name: /^אורז לבן, מבושל/ }));
    // 130 kcal per 100 g: the most within 150 kcal, in steps of 5 g.
    const amount = (await within(step).findByLabelText('כמות')) as HTMLInputElement;
    expect(amount.value).toBe('115 גרם');
    expect(within(step).getByText('בערך ⁨150⁩ קלוריות')).toBeTruthy();
    fireEvent.change(amount, { target: { value: '200 גרם' } });
    expect(within(step).getByText('מעל ⁨150⁩ הקלוריות שבתפריט')).toBeTruthy();
    fireEvent.click(within(step).getByRole('button', { name: 'שמירה' }));
    const row = () => box(/^קרקרים/).closest('.check-row') as HTMLElement;
    expect(await within(row()).findByText('אורז לבן, מבושל · 200 גרם')).toBeTruthy();
    expect(within(row()).getByText('⁨260⁩ קלוריות')).toBeTruthy();
    expect(within(row()).getByText('מעל ⁨150⁩ הקלוריות שבתפריט')).toBeTruthy();
    expect(macro('קלוריות').value).toBe('260');
    // "Change" opens it again at the product and amount saved.
    fireEvent.click(within(row()).getByRole('button', { name: 'מוצר וכמות: ⁨קרקרים⁩' }));
    const again = await screen.findByRole('group', { name: 'מה אכלת: ⁨קרקרים⁩' });
    expect(((await within(again).findByLabelText('כמות')) as HTMLInputElement).value).toBe('200 גרם');
    fireEvent.click(within(again).getByRole('button', { name: 'אחר כך' }));
    expect((await diary.day()).entries[0]).toMatchObject({
      foodName: 'אורז לבן, מבושל',
      nutrients: { energyKcal: 260 },
    });
  });

  it('CHK-13: "later" leaves the question on the row', async () => {
    await renderToday();
    pick('ארוחת בוקר', 'קרקרים');
    fireEvent.click(box(/^קרקרים/));
    const step = await screen.findByRole('group', { name: 'מה אכלת: ⁨קרקרים⁩' });
    fireEvent.click(within(step).getByRole('button', { name: 'אחר כך' }));
    expect(await screen.findByText('איזה מוצר ובאיזו כמות?')).toBeTruthy();
  });

  it('DL-96: a meal by portion is not counted in the day, and its rows show no calories', async () => {
    const byPortion = (t: DayTemplate): DayTemplate => ({
      ...t,
      meals: t.meals.map((m) => (m.key === 'lunch' ? { ...m, byPortion: true } : m)),
    });
    await renderToday(true, true, byPortion);
    const lunch = meal('ארוחת צהריים');
    expect(within(lunch).getByText(/לפי מנות, בלי ספירת קלוריות/)).toBeTruthy();
    expect(screen.getByText('לא נספר כאן (לפי מנות): ⁨ארוחת צהריים⁩')).toBeTruthy();
    pick('ארוחת צהריים', '150 גרם דג');
    fireEvent.click(box('150 גרם דג'));
    await waitFor(() => expect(box('150 גרם דג').getAttribute('aria-checked')).toBe('true'));
    expect(macro('קלוריות').value).toBe('0');
    expect(within(lunch).queryByText('⁨180⁩ קלוריות')).toBeNull();
  });
});

describe('coffee on Today (COF-1, COF-2, DL-111)', () => {
  const plain = (el: Element | null) => el?.textContent?.replace(/[\u2068\u2069]/g, '') ?? '';
  const named = (text: string) => (name: string) => name.replace(/[\u2068\u2069]/g, '') === text;

  it('a tap on a type logs a cup; a cup can be deleted', async () => {
    const { coffee } = await renderToday(false);
    const card = await screen.findByRole('region', { name: 'קפה' });
    expect(plain(within(card).getByRole('status'))).toBe('0 כוסות');
    fireEvent.click(within(card).getByRole('button', { name: named('הוספת כוס קפה שחור') }));
    fireEvent.click(within(card).getByRole('button', { name: named('הוספת כוס אספרסו') }));
    await waitFor(() => expect(plain(within(card).getByRole('status'))).toBe('2 כוסות'));
    expect(plain(within(card).getByText(/^הכוסות של היום/))).toBe('הכוסות של היום (2)');
    fireEvent.click(within(card).getByRole('button', { name: named('מחיקת הכוס (אספרסו)') }));
    await waitFor(() => expect(plain(within(card).getByRole('status'))).toBe('1 כוסות'));
    expect((await coffee.day('2027-01-05' as DiaryDay)).cups.map((c) => c.name)).toEqual(['קפה שחור']);
    expect(within(card).getByRole('link', { name: 'עריכת סוגי הקפה' }).getAttribute('href')).toBe('/settings');
  });
});

describe('an item eaten with another meal (DL-113)', () => {
  const bare = (s: string) => s.replace(/[\u2068\u2069]/g, '');
  const handle = (where: HTMLElement) =>
    within(where).getByRole('button', { name: (n) => bare(n).startsWith('העברת ירקות') });

  it("the item's handle opens the day's other meals; the item moves there, says where from, and moves back", async () => {
    const { diary } = await renderToday();
    await screen.findByRole('region', { name: /^ארוחת בוקר/ });
    fireEvent.click(handle(meal('ארוחת בוקר')));
    const menu = within(meal('ארוחת בוקר')).getByRole('group', { name: (n) => bare(n).startsWith('העברת ירקות') });
    expect(
      within(menu)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['ארוחת צהריים', 'ביטול']);
    fireEvent.click(within(menu).getByRole('button', { name: 'ארוחת צהריים' }));
    await waitFor(() =>
      expect(within(meal('ארוחת צהריים')).queryByText((t) => bare(t) === 'הועבר מארוחת בוקר')).toBeTruthy(),
    );
    expect(
      within(meal('ארוחת בוקר')).queryByRole('button', { name: (n) => bare(n).startsWith('העברת ירקות') }),
    ).toBeNull();
    expect((await diary.day('2027-01-05' as DiaryDay)).moves).toEqual([
      { componentKey: 'veg', fromMealKey: 'breakfast', toMealKey: 'lunch' },
    ]);
    fireEvent.click(handle(meal('ארוחת צהריים')));
    fireEvent.click(within(meal('ארוחת צהריים')).getByRole('button', { name: (n) => bare(n) === 'החזרה לארוחת בוקר' }));
    await waitFor(() => expect(handle(meal('ארוחת בוקר'))).toBeTruthy());
    expect((await diary.day('2027-01-05' as DiaryDay)).moves).toEqual([]);
  });
});

describe('workout A / B on Today (WRK-2, DL-114)', () => {
  it('marks A or B for the day shown, the other replaces it, a second tap clears it', async () => {
    const { workout } = await renderToday(false);
    const named = (text: string) => (name: string) => name.replace(/[\u2068\u2069]/g, '') === text;
    const a = await screen.findByRole('button', { name: named('אימון A') });
    const b = screen.getByRole('button', { name: named('אימון B') });
    expect([a.getAttribute('aria-pressed'), b.getAttribute('aria-pressed')]).toEqual(['false', 'false']);
    fireEvent.click(a);
    await waitFor(() => expect(a.getAttribute('aria-pressed')).toBe('true'));
    expect(await workout.day('2027-01-05' as DiaryDay)).toBe('A');
    fireEvent.click(b);
    await waitFor(() => expect(b.getAttribute('aria-pressed')).toBe('true'));
    expect(a.getAttribute('aria-pressed')).toBe('false');
    expect(await workout.day('2027-01-05' as DiaryDay)).toBe('B');
    fireEvent.click(b);
    await waitFor(() => expect(b.getAttribute('aria-pressed')).toBe('false'));
    expect(await workout.day('2027-01-05' as DiaryDay)).toBeNull();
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

describe('foods outside the plan on Today (CHK-4, CHK-5, DL-90)', () => {
  it('CHK-4: "just this once" on an item: search, amount, calories; the item counts as done', async () => {
    const { diary, plans } = await renderToday();
    const lunch = () => meal('ארוחת צהריים');
    openList('ארוחת צהריים');
    const panel = () => within(lunch()).getByRole('group', { name: /בחירת אפשרות/ });
    // DL-94: the list's search shows the item's own options first, then foods to add as an alternative.
    fireEvent.change(within(panel()).getByLabelText('חיפוש, או חלופה חדשה מהמאגר'), { target: { value: 'דג' } });
    expect(listed(panel())).toEqual(['150 גרם דג']);
    fireEvent.change(within(panel()).getByLabelText('חיפוש, או חלופה חדשה מהמאגר'), {
      target: { value: 'אורז מבושל' },
    });
    expect(within(panel()).getByText('אין אפשרות כזו בחלק הזה.')).toBeTruthy();
    fireEvent.click(await within(panel()).findByRole('button', { name: /^אורז לבן, מבושל/ }));
    // No option of the item has calories: the amount is typed by hand (DL-91), starting at a known unit.
    expect(((await within(panel()).findByLabelText('כמות')) as HTMLInputElement).value).toBe('1 כוס');
    expect(within(panel()).getByText(/עוד אין קלוריות ידועות/)).toBeTruthy();
    expect(within(panel()).getByText('בכמות הזו: ⁨⁨208⁩ קלוריות⁩')).toBeTruthy();
    fireEvent.change(within(panel()).getByLabelText('כמות'), { target: { value: '2 כפות' } });
    expect(within(panel()).getByText(/אי אפשר לחשב/)).toBeTruthy();
    fireEvent.change(within(panel()).getByLabelText('כמות'), { target: { value: '200 גרם' } });
    fireEvent.click(within(panel()).getByRole('button', { name: 'רק הפעם, בלי לשמור בתפריט' }));

    expect(await within(lunch()).findByText(/במקום: אורז לבן, מבושל · 200 גרם/)).toBeTruthy();
    expect(within(lunch()).getByText('· ⁨260⁩ קלוריות')).toBeTruthy();
    expect(within(lunch()).queryByRole('button', { name: /^אפשרויות/ })).toBeNull(); // the item is done
    expect(within(lunch()).getByText('הושלם ✓')).toBeTruthy();
    expect((await diary.day()).entries[0]?.kind).toBe('substitution');
    expect((await plans.forDay())?.version.number).toBe(1); // the menu is unchanged
  });

  it('DL-91/DL-92: an alternative matches the item by its kind, keeps a short name, and lists like the others', async () => {
    const { diary, plans } = await renderToday(true, true);
    const lunch = () => meal('ארוחת צהריים');
    openList('ארוחת צהריים');
    const panel = () => within(lunch()).getByRole('group', { name: /בחירת אפשרות/ });
    fireEvent.change(within(panel()).getByLabelText('חיפוש, או חלופה חדשה מהמאגר'), {
      target: { value: 'אורז מבושל' },
    });
    fireEvent.click(await within(panel()).findByRole('button', { name: /^אורז לבן, מבושל/ }));
    const amount = () => (within(panel()).getByLabelText('כמות') as HTMLInputElement).value;
    // Rice and fish: no kind is clear, so "other" and calories. The fish (150 g, 180 kcal) is the reference;
    // cooked rice at 130 kcal per 100 g: 138 g → 140 g.
    await waitFor(() => expect(amount()).toBe('140 גרם'));
    expect((within(panel()).getByLabelText('אחר (לפי קלוריות)') as HTMLInputElement).checked).toBe(true);
    expect(within(panel()).getByText('השוואה ל: ⁨150 גרם דג⁩ (⁨⁨180⁩ קלוריות⁩)')).toBeTruthy();
    fireEvent.change(within(panel()).getByLabelText('כמות'), { target: { value: '200 גרם' } });
    expect(within(panel()).getByText('לא שווה ערך: ⁨⁨260⁩ קלוריות⁩ במקום ⁨⁨180⁩ קלוריות⁩')).toBeTruthy();

    // As a protein item: matched by protein (30 g), with the calories next to it, and the rice is not a protein.
    fireEvent.click(within(panel()).getByLabelText('חלבון'));
    expect(amount()).toBe('1110 גרם');
    expect(within(panel()).getByText('השוואה ל: ⁨150 גרם דג⁩ (⁨⁨30⁩ גרם חלבון · ⁨180⁩ קלוריות⁩)')).toBeTruthy();
    expect(within(panel()).getByText('הקלוריות שונות: ⁨1,443⁩ במקום ⁨180⁩')).toBeTruthy();
    expect(within(panel()).getByText('המזון הזה הוא בעיקר ⁨פחמימה⁩, והחלק הוא ⁨חלבון⁩')).toBeTruthy();
    fireEvent.click(within(panel()).getByLabelText('אחר (לפי קלוריות)'));
    expect(amount()).toBe('140 גרם');
    expect(within(panel()).queryByText(/לא שווה ערך|המזון הזה/)).toBeNull();

    // The name in the menu is short, like the plan's lines.
    expect((within(panel()).getByLabelText('השם בתפריט') as HTMLInputElement).value).toBe('אורז לבן');
    fireEvent.click(within(panel()).getByRole('button', { name: 'הוספה לתפריט' }));
    const rice = '140 גרם אורז לבן';
    await waitFor(() => expect(box(rice).getAttribute('aria-checked')).toBe('true'));
    expect(within(lunch()).queryByText(/נוסף על ידך/)).toBeNull();
    expect(within(lunch()).getByText('הושלם ✓')).toBeTruthy();
    const plan = await plans.forDay();
    expect(plan?.version.number).toBe(2);
    const item = plan?.template?.meals[1]?.components[0];
    expect(item?.options.map((o) => o.parts[0]?.foodText)).toEqual(['אורז', 'דג', 'אורז לבן']);
    expect(item?.options[2]?.addedOn).toBe('2027-01-05');
    expect(item?.category).toBe('other');
    expect((await diary.day()).entries.map((e) => e.kind)).toEqual(['planned']);

    // Unticked, the row stays on it, and the list shows it exactly like the plan's options.
    fireEvent.click(box(rice));
    await waitFor(() => expect(box(rice).getAttribute('aria-checked')).toBe('false'));
    const list = openList('ארוחת צהריים');
    expect(listed(list)).toEqual(['3–4 כפות אורז', '150 גרם דג', rice]);
    expect(within(list).getByRole('button', { name: rice }).getAttribute('aria-pressed')).toBe('true');
  });

  it('DL-93: targets set on Today: one number for calories, a range for protein; progress against them', async () => {
    const { plans } = await renderToday(true, true);
    const card = () => screen.getByRole('region', { name: 'קלוריות ומאקרו' }) as HTMLElement;
    expect(macro('קלוריות').foot).toBeUndefined(); // no target yet: the total only
    fireEvent.click(within(card()).getByRole('button', { name: 'הגדרת יעדים' }));
    const field = (legend: string, label: string) =>
      within(within(card()).getByRole('group', { name: legend })).getByLabelText(label);
    fireEvent.change(field('קלוריות', 'מספר'), { target: { value: '1,800' } });
    fireEvent.change(field('חלבון (גרם)', 'מ־'), { target: { value: '110' } });
    fireEvent.change(field('חלבון (גרם)', 'עד'), { target: { value: '90' } });
    fireEvent.click(within(card()).getByRole('button', { name: 'שמירת היעדים' }));
    expect(await within(card()).findByText(/טווח הפוך/)).toBeTruthy();
    fireEvent.change(field('חלבון (גרם)', 'מ־'), { target: { value: '90' } });
    fireEvent.change(field('חלבון (גרם)', 'עד'), { target: { value: '110' } });
    fireEvent.click(within(card()).getByRole('button', { name: 'שמירת היעדים' }));
    await waitFor(() => expect(macro('קלוריות').foot).toBe('יעד 1,800 · נשארו 1,800'));
    expect(macro('חלבון').foot).toBe('טווח 90–110 · חסרים 90 עד הטווח');
    expect(within(card()).getByText('יעדים ידניים')).toBeTruthy();
    expect((await plans.forDay())?.version.targets).toEqual({
      energyKcal: { ideal: 1800, source: 'manual' },
      protein: { min: 90, max: 110, source: 'manual' },
    });

    // The fish: 180 kcal and 30 g protein.
    pick('ארוחת צהריים', '150 גרם דג');
    fireEvent.click(box('150 גרם דג'));
    await waitFor(() => expect(macro('קלוריות').foot).toBe('יעד 1,800 · נשארו 1,620'));
    expect(macro('חלבון').foot).toBe('טווח 90–110 · חסרים 60 עד הטווח');
    expect(macro('פחמימה').foot).toBeUndefined();

    // Earlier days keep their targets, and are not edited from there.
    fireEvent.click(screen.getByRole('button', { name: 'יום קודם' }));
    await screen.findByRole('heading', { level: 1, name: /יום שני/ });
    expect(macro('קלוריות').foot).toBeUndefined();
    expect(within(card()).queryByRole('button', { name: /יעדים/ })).toBeNull();
  });

  it('CHK-5: a food added to a meal and a snack outside meals; the amount can change; delete removes it', async () => {
    await renderToday();
    const breakfast = () => meal('ארוחת בוקר');
    fireEvent.click(within(breakfast()).getByRole('button', { name: '+ הוספת מזון לארוחה' }));
    fireEvent.change(within(breakfast()).getByLabelText('חיפוש מזון'), { target: { value: 'טחינה' } });
    fireEvent.click(await within(breakfast()).findByRole('button', { name: /^טחינה גולמית/ }));
    expect(((await within(breakfast()).findByLabelText('כמות')) as HTMLInputElement).value).toBe('1 כף');
    fireEvent.click(within(breakfast()).getByRole('button', { name: 'הוספה' }));
    expect(await within(breakfast()).findByText(/\+ טחינה גולמית · 1 כף/)).toBeTruthy();

    fireEvent.click(within(breakfast()).getByRole('button', { name: 'שינוי כמות' }));
    fireEvent.change(within(breakfast()).getByLabelText('כמות'), { target: { value: '2 כפות' } });
    fireEvent.click(within(breakfast()).getByRole('button', { name: 'שמירה' }));
    expect(await within(breakfast()).findByText('· ⁨180⁩ קלוריות')).toBeTruthy();

    const snacksCard = () => screen.getByRole('region', { name: 'מחוץ לארוחות' }) as HTMLElement;
    fireEvent.click(within(snacksCard()).getByRole('button', { name: '+ הוספת מזון' }));
    fireEvent.change(within(snacksCard()).getByLabelText('חיפוש מזון'), { target: { value: 'אורז' } });
    fireEvent.click(await within(snacksCard()).findByRole('button', { name: /^אורז לבן, מבושל/ }));
    fireEvent.change(await within(snacksCard()).findByLabelText('כמות'), { target: { value: '100 גרם' } });
    fireEvent.click(within(snacksCard()).getByRole('button', { name: 'הוספה' }));
    expect(await within(snacksCard()).findByText(/אורז לבן, מבושל · 100 גרם/)).toBeTruthy();
    // The day's totals count both.
    expect(macro('קלוריות').value).toBe('310');
    expect(macro('חלבון').value).toBe('7.8 גרם');

    fireEvent.click(within(snacksCard()).getByRole('button', { name: 'מחיקת ⁨אורז לבן, מבושל⁩' }));
    await waitFor(() => expect(within(snacksCard()).queryByText(/אורז לבן, מבושל/)).toBeNull());
  });

  it('DL-88: a food known only in sizes starts at "1 יחידה", counted as the medium size, and says so', async () => {
    await renderToday(false);
    const snacksCard = () => screen.getByRole('region', { name: 'מחוץ לארוחות' }) as HTMLElement;
    fireEvent.click(within(snacksCard()).getByRole('button', { name: '+ הוספת מזון' }));
    fireEvent.change(within(snacksCard()).getByLabelText('חיפוש מזון'), { target: { value: 'פרי' } });
    fireEvent.click(await within(snacksCard()).findByRole('button', { name: /^פרי לדוגמה/ }));
    expect(((await within(snacksCard()).findByLabelText('כמות')) as HTMLInputElement).value).toBe('1 יחידה');
    expect(within(snacksCard()).getByText('חישוב "⁨יחידה⁩" לפי ⁨יחידה בינונית⁩ = ⁨150⁩ גרם')).toBeTruthy();
    expect(within(snacksCard()).getByText('בערך ⁨90⁩ קלוריות')).toBeTruthy();
  });

  it('a snack can be logged without a plan', async () => {
    await renderToday(false);
    const snacksCard = () => screen.getByRole('region', { name: 'מחוץ לארוחות' }) as HTMLElement;
    fireEvent.click(within(snacksCard()).getByRole('button', { name: '+ הוספת מזון' }));
    fireEvent.change(within(snacksCard()).getByLabelText('חיפוש מזון'), { target: { value: 'טחינה' } });
    fireEvent.click(await within(snacksCard()).findByRole('button', { name: /^טחינה גולמית/ }));
    fireEvent.click(await within(snacksCard()).findByRole('button', { name: 'הוספה' }));
    expect(await within(snacksCard()).findByText(/טחינה גולמית · 1 כף/)).toBeTruthy();
  });
});
