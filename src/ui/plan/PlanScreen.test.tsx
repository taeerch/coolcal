/* eslint-disable @typescript-eslint/no-non-null-assertion -- elements the test just found */
// PDF → a draft shown as the menu and edited in place → plan in force; editing and deleting (IMP-1, IMP-5, IMP-6,
// PLN-1, PLN-15, DL-65, DL-73, DL-74). Fake OCR, synthetic text only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryReferenceCatalog, SAMPLE_REFERENCE_FOODS } from '../../adapters/catalog/memoryCatalog';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { ChangeBus } from '../../application/changes';
import type { OcrEngine } from '../../application/ports';
import { importUseCases } from '../../application/usecases/import';
import { planUseCases } from '../../application/usecases/plan';
import { profileUseCases } from '../../application/usecases/profile';
import { foodUseCases } from '../../application/usecases/foods';
import { syntheticJpeg, syntheticPdf } from '../../domain/import/syntheticPdf.fixture';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7 } from '../../domain/shared/id';
import { ServicesProvider, type AppServices } from '../app/services';
import { I18nProvider } from '../i18n/I18nProvider';
import { PlanDraft } from './PlanDraft';
import { PlanScreen } from './PlanScreen';
import { Route, Switch } from 'wouter';

afterEach(cleanup);
// jsdom cannot make object URLs for the page images; the screen only needs a string.
beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:synthetic');
  vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
});

const PAGES = [
  ['מרפאה סינתטית לתזונה', 'לשתות מים לאורך היום', 'ארוחת בוקר:', '2 פרוסות לחם מלא', 'סלט ירקות'],
  ['מרפאה סינתטית לתזונה', 'ארוחת ערב:', '150 גרם חזה עוף / טופו'],
];

async function renderPlan(pages: readonly (readonly string[])[] = PAGES) {
  const clock = { now: () => new Date('2027-01-05T10:00:00Z'), utcOffsetMinutes: () => 120 };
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
  const ocr: OcrEngine = { version: 'fake', readPages: async () => pages.map((lines) => ({ lines: [...lines] })) };
  const plans = planUseCases({ uow, clock, ids, bus });
  const foods = foodUseCases({ uow, clock, ids, bus, catalog: memoryReferenceCatalog(SAMPLE_REFERENCE_FOODS) });
  const services = {
    bus,
    profile,
    plans,
    foods,
    imports: importUseCases({ ocr, plans, ids }),
  } as unknown as AppServices;
  const location = memoryLocation({ path: '/plan', record: true });
  render(
    <ServicesProvider services={services}>
      <I18nProvider locale="he">
        <Router hook={location.hook} searchHook={location.searchHook}>
          <Switch>
            <Route path="/plan">
              <PlanScreen />
            </Route>
            <Route path="/plan/draft/:id">{(p) => <PlanDraft versionId={p.id} />}</Route>
          </Switch>
        </Router>
      </I18nProvider>
    </ServicesProvider>,
  );
  return { plans, location, foods };
}

const choose = async (bytes: Uint8Array, name = 'plan.pdf') => {
  const input = await screen.findByLabelText('ייבוא תפריט מ-PDF');
  fireEvent.change(input, {
    target: { files: [new File([bytes as Uint8Array<ArrayBuffer>], name, { type: 'application/pdf' })] },
  });
};

const PLAN_H1 = { level: 1, name: 'plan' } as const; // the file name without ".pdf"

describe('PDF import → the plan as a menu → plan in force', () => {
  it('imports, flags what is missing, refuses to activate until it is checked, then shows the plan', async () => {
    const { plans } = await renderPlan();
    expect(await screen.findByText(/עוד אין תפריט פעיל/)).toBeTruthy();
    await choose(syntheticPdf([syntheticJpeg(1), syntheticJpeg(2)]));

    expect(await screen.findByRole('heading', PLAN_H1)).toBeTruthy();
    expect(screen.getByText('טיוטה: עוד לא בתוקף. השינויים נשמרים לבד.')).toBeTruthy();
    expect(screen.getByText('חסרים: ⁨1⁩ · לבדיקה: ⁨1⁩')).toBeTruthy();
    expect(screen.getByText('שורות שלא נכנסו לתפריט (⁨2⁩)')).toBeTruthy();
    expect(screen.getByDisplayValue('לשתות מים לאורך היום')).toBeTruthy();
    expect(await screen.findAllByRole('img', { name: /עמוד/ })).toHaveLength(2);
    // The draft reads like the menu: each option is a button, flagged ones say why.
    expect(screen.getByRole('button', { name: '2 פרוסות לחם מלא' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'סלט ירקות חסר' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '150 גרם טופו לבדיקה' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'הפעלת התפריט' }));
    const alert = await screen.findByRole('alert');
    // DL-80: one short line; what blocks is red in the menu. Only "missing" blocks activation; "check"
    // (uncertain) is a flag the user may leave (IMP-6).
    expect(alert.textContent).toBe('יש לתקן או לאשר את מה שמסומן באדום.למקום הבא');
    expect(screen.getByRole('button', { name: 'סלט ירקות חסר' }).classList.contains('blocking')).toBe(true);
    expect(screen.getByRole('button', { name: '150 גרם טופו לבדיקה' }).classList.contains('blocking')).toBe(false);
    fireEvent.click(within(alert).getByRole('button', { name: 'למקום הבא' }));
    expect(screen.getByText('חסר: צריך להשלים כמות או מזון')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'סגירה' }));

    // "Next item" opens the missing one first, then the uncertain one.
    fireEvent.click(screen.getByRole('button', { name: 'לפריט הבא' }));
    expect(screen.getByText('חסר: צריך להשלים כמות או מזון')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'נכון כך' }));
    fireEvent.click(screen.getByRole('button', { name: 'לפריט הבא' }));
    expect(screen.getByText('לבדיקה: כדאי להשוות לשורה מהקובץ')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'נכון כך' }));
    expect(screen.getByText('אין פריטים שמסומנים לבדיקה.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'הפעלת התפריט' }));

    expect(await screen.findByRole('heading', { name: /התפריט הפעיל/ })).toBeTruthy();
    for (const line of ['2 פרוסות לחם מלא', 'סלט ירקות', '150 גרם חזה עוף', '150 גרם טופו'])
      expect(screen.getByRole('button', { name: line })).toBeTruthy();
    expect((await plans.forDay())?.version.status).toBe('final');
  });

  it('PLN-12: tapping an item shows its amount editor at once; a written amount clears the flag', async () => {
    await renderPlan();
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', PLAN_H1);

    fireEvent.click(screen.getByRole('button', { name: 'סלט ירקות חסר' }));
    const editor = screen.getByLabelText('סוג הכמות').closest('.inline-editor') as HTMLElement;
    expect(within(editor).getByText('בקובץ: ⁨סלט ירקות⁩')).toBeTruthy();
    fireEvent.change(within(editor).getByLabelText('סוג הכמות'), { target: { value: 'amount' } });
    expect(within(editor).getByRole('alert')).toBeTruthy();
    fireEvent.change(within(editor).getByLabelText('מספר'), { target: { value: '100' } });
    expect(screen.getByRole('button', { name: '100 גרם סלט ירקות' })).toBeTruthy();
    expect(screen.getByText('חסרים: ⁨0⁩ · לבדיקה: ⁨1⁩')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('נשמר')).toBeTruthy());
  });

  it('a file that is not a PDF says so; building by hand opens an editable draft', async () => {
    await renderPlan();
    await choose(new TextEncoder().encode('hello'), 'notes.txt');
    expect((await screen.findByRole('alert')).textContent).toBe('זה לא קובץ PDF.');

    fireEvent.click(screen.getByRole('button', { name: 'בניית תפריט ידנית' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'התפריט שלי' })).toBeTruthy();
    expect(screen.getByText('ימים: ⁨א ב ג ד ה ו ש⁩')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'עריכת סוג היום' }));
    expect(screen.getByDisplayValue('יום רגיל')).toBeTruthy();
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(7);
  });

  it('PLN-15: tapping an item of the plan in force edits a copy, which takes effect only when saved', async () => {
    const { plans } = await renderPlan();
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', PLAN_H1);
    fireEvent.click(screen.getByRole('button', { name: 'לפריט הבא' }));
    fireEvent.click(screen.getByRole('button', { name: 'נכון כך' }));
    fireEvent.click(screen.getByRole('button', { name: 'הפעלת התפריט' }));
    await screen.findByRole('heading', { name: /התפריט הפעיל/ });

    fireEvent.click(screen.getByRole('button', { name: '2 פרוסות לחם מלא' }));
    expect(await screen.findByText(/עריכה של התפריט הפעיל/)).toBeTruthy();
    // The tapped item's editor is already open in the copy.
    const food = screen.getByLabelText('מזון'); // the item's food text (the food search below starts from it)
    fireEvent.change(food, { target: { value: 'לחם שיפון' } });
    expect((await plans.forDay())?.version.number).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'שמירת השינויים' }));

    expect(await screen.findByRole('button', { name: '2 פרוסות לחם שיפון' })).toBeTruthy();
    expect((await plans.forDay())?.version.number).toBe(2);
  });

  it('DL-103: changes not saved yet are said above the menu, not listed as a draft, and can be saved from there', async () => {
    const { plans, location } = await renderPlan();
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', PLAN_H1);
    fireEvent.click(screen.getByRole('button', { name: 'לפריט הבא' }));
    fireEvent.click(screen.getByRole('button', { name: 'נכון כך' }));
    fireEvent.click(screen.getByRole('button', { name: 'הפעלת התפריט' }));
    await screen.findByRole('heading', { name: /התפריט הפעיל/ });
    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '2 פרוסות לחם מלא' }));
    expect(await screen.findByText('השינויים עוד לא בתוקף')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('מזון'), { target: { value: 'לחם שיפון' } });
    await waitFor(async () => expect(await plans.pendingEdit()).not.toBeNull());
    act(() => location.navigate('/plan'));

    const note = await screen.findByRole('status');
    expect(note.textContent).toContain('עוד לא נכנסו לתוקף');
    expect(screen.queryByRole('heading', { name: 'טיוטות' })).toBeNull();
    expect(screen.getByRole('button', { name: '2 פרוסות לחם מלא' })).toBeTruthy();
    fireEvent.click(within(note).getByRole('button', { name: 'שמירת השינויים' }));
    expect(await screen.findByRole('button', { name: '2 פרוסות לחם שיפון' })).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('DL-73: a draft imported twice can be deleted from the list, and the plan in force too', async () => {
    const { plans } = await renderPlan();
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', PLAN_H1);
    fireEvent.click(screen.getByRole('link', { name: 'חזרה לתפריט' }));
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', PLAN_H1);
    fireEvent.click(screen.getByRole('link', { name: 'חזרה לתפריט' }));

    const list = await screen.findByRole('region', { name: 'טיוטות' });
    expect(within(list).getAllByRole('link', { name: 'להמשיך את ⁨plan⁩' })).toHaveLength(2);
    fireEvent.click(within(list).getAllByRole('button', { name: /^מחיקת הטיוטה/ })[0] as HTMLElement);
    expect(within(list).getByText('למחוק את הטיוטה ⁨plan⁩?')).toBeTruthy();
    fireEvent.click(within(list).getByRole('button', { name: 'כן, למחוק' }));
    await waitFor(() => expect(within(list).getAllByRole('link')).toHaveLength(1));
    expect(await plans.drafts()).toHaveLength(1);

    fireEvent.click(within(list).getByRole('link'));
    await screen.findByRole('heading', PLAN_H1);
    fireEvent.click(screen.getByRole('button', { name: 'לפריט הבא' }));
    fireEvent.click(screen.getByRole('button', { name: 'נכון כך' }));
    fireEvent.click(screen.getByRole('button', { name: 'הפעלת התפריט' }));
    await screen.findByRole('heading', { name: /התפריט הפעיל/ });

    fireEvent.click(screen.getByRole('button', { name: 'מחיקת התפריט' }));
    expect(screen.getByText(/אם היה לפניו תפריט אחר, הוא יחזור להיות בתוקף/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'כן, למחוק' }));
    expect(await screen.findByText(/עוד אין תפריט פעיל/)).toBeTruthy();
    expect(await plans.forDay()).toBeNull();
  });

  it('DL-78/DL-79/DL-77: an edit reaches the same item on Friday; a part becomes its own item; a note splits', async () => {
    await renderPlan([
      [
        'קטניות: עדשים, אפונה',
        'ארוחת בוקר:',
        '1 גביע יוגורט + 2 כפות גרנולה / 2 פרוסות לחם',
        'ארוחת צהריים:',
        '100 גרם קטניות מבושלות',
        'יום שישי:',
        'ארוחת בוקר:',
        '1 גביע יוגורט + 2 כפות גרנולה / 2 פרוסות לחם',
        'ארוחת ערב:',
        '1 פרי',
      ],
    ]);
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', PLAN_H1);

    fireEvent.click(screen.getByRole('button', { name: /^1 גביע יוגורט \+ 2 כפות גרנולה/ }));
    expect((screen.getByLabelText('אותו שינוי גם ב: ⁨יום שישי⁩') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'לפריט נפרד' })[1]!);
    expect(screen.getByRole('button', { name: /^1 גביע יוגורט$/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^2 כפות גרנולה/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'יום שישי' }));
    expect(screen.getByRole('button', { name: /^1 גביע יוגורט$/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^2 כפות גרנולה/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'יום רגיל' }));
    fireEvent.click(screen.getByRole('button', { name: /^100 גרם קטניות מבושלות/ }));
    expect(screen.queryByLabelText(/אותו שינוי גם ב/)).toBeNull(); // no such item on Friday
    fireEvent.click(screen.getByRole('button', { name: 'פיצול לפי ההערה "⁨קטניות⁩" (⁨2⁩ אפשרויות)' }));
    expect(screen.getByRole('button', { name: /^100 גרם עדשים/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^100 גרם אפונה/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /קטניות מבושלות/ })).toBeNull();
  });

  it('DL-80: a refused activation marks each place in red with a few words', async () => {
    await renderPlan([['ארוחת בוקר:', '2 פרוסות לחם']]);
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', PLAN_H1);
    fireEvent.click(screen.getByRole('button', { name: /^2 פרוסות לחם/ }));
    fireEvent.change(screen.getByLabelText('מזון'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'הוספת ארוחה' }));
    fireEvent.click(screen.getByRole('button', { name: 'הפעלת התפריט' }));
    await screen.findByRole('alert');
    // The emptied food, and the new meal's empty item
    const noFood = screen.getAllByText('חסר שם מזון');
    expect(noFood.map((e) => e.closest('.option-chip')?.classList.contains('blocking'))).toEqual([true, true]);
    expect(screen.getByText('חסר שם').closest('.meal-view')?.classList.contains('blocking')).toBe(true);
    // Fixed: the mark and the message go.
    fireEvent.click(screen.getByRole('button', { name: /^2 פרוסות/ }));
    fireEvent.change(screen.getByLabelText('מזון'), { target: { value: 'לחם' } });
    await waitFor(() => expect(screen.getAllByText('חסר שם מזון')).toHaveLength(1));
    expect(screen.getByRole('button', { name: /^2 פרוסות לחם$/ }).classList.contains('blocking')).toBe(false);
  });

  it('NUT-8, DL-86: search the national database from an item, link a cooked food, see one portion', async () => {
    await renderPlan([['ארוחת צהריים:', '1 כוס אורז']]);
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', PLAN_H1);
    fireEvent.click(screen.getByRole('button', { name: /^1 כוס אורז/ }));
    const editor = () => document.querySelector('.option-editor') as HTMLElement;

    // The search starts from the item's own words; nothing is linked until a food is tapped (IMP-7).
    expect((within(editor()).getByLabelText('חיפוש מזון') as HTMLInputElement).value).toBe('אורז');
    expect(await within(editor()).findByText('ממאגר התזונה הלאומי')).toBeTruthy();
    const results = within(editor()).getAllByRole('button', { name: /^אורז לבן/ });
    expect(results.map((b) => b.textContent)).toEqual([
      'אורז לבן, מבושל⁨130⁩ קלוריות ל-100 גרם',
      'אורז לבן, לא מבושל⁨360⁩ קלוריות ל-100 גרםלפני בישול',
    ]);
    expect(within(editor()).getByText('מקור: מאגר לדוגמה')).toBeTruthy();
    expect(within(editor()).getByText('ערכים תזונתיים: עוד לא הוזנו.')).toBeTruthy();

    fireEvent.click(results[0] as HTMLElement);
    expect(await within(editor()).findByText('מוצר: ⁨אורז לבן, מבושל⁩')).toBeTruthy();
    expect(within(editor()).getByText('הערכים ממאגר התזונה הלאומי של משרד הבריאות.')).toBeTruthy();
    expect(within(editor()).getByText('מנה אחת: ⁨208⁩ קלוריות · ⁨4.3⁩ גרם חלבון')).toBeTruthy(); // a cup = 160 g
    // Official values are not edited; another food can still be chosen.
    expect(within(editor()).queryByRole('button', { name: 'עריכת הערכים' })).toBeNull();

    // A weight before cooking is linked only with a warning (NUT-5, DL-87).
    fireEvent.click(within(editor()).getByText('החלפה במזון אחר'));
    fireEvent.click(await within(editor()).findByRole('button', { name: /^אורז לבן, לא מבושל/ }));
    expect(await within(editor()).findByText(/הערכים של המזון הזה הם למשקל לפני בישול/)).toBeTruthy();
    expect(within(editor()).getByText(/לא ידוע כמה זה "⁨כוס⁩" במזון הזה/)).toBeTruthy();
  });

  it('IMP-7, DL-97, DL-99: an import links foods linked before, says so, and adds nothing else from the plan before', async () => {
    const { plans, foods } = await renderPlan([['ארוחת צהריים:', '1 כוס אורז']]);
    const rice = await foods.useReference('1');
    if (!rice.ok) throw new Error('no rice');
    // The plan in force: its rice linked, an alternative added on Today, the meal by portion.
    const earlier = await plans.createDraft({
      name: 'earlier',
      source: { kind: 'import', ocrEngineVersion: 'fake' },
      instructions: [],
      dayTemplates: [
        {
          key: 't',
          name: 't',
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          meals: [
            {
              key: 'm',
              name: 'ארוחת צהריים',
              optional: false,
              allowEatenOut: false,
              byPortion: true,
              components: [
                {
                  key: 'c',
                  selection: { kind: 'chooseOne' },
                  options: [
                    {
                      key: 'o',
                      parts: [{ foodText: 'אורז', foodId: rice.value.food.id, quantity: { kind: 'unquantified' } }],
                      constraints: [],
                    },
                    {
                      key: 'mine',
                      parts: [{ foodText: 'פתיתים', quantity: { kind: 'unquantified' } }],
                      constraints: [],
                      addedOn: '2027-01-04' as DiaryDay,
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    await plans.activate(earlier);
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', PLAN_H1);
    expect(screen.getByText(/^מזונות שמחוברים למוצר: ⁨1⁩/)).toBeTruthy();
    // DL-99: only the PDF's own menu: the alternative and the mark of the plan before are not taken.
    expect(screen.queryByRole('button', { name: /פתיתים/ })).toBeNull();
    expect(screen.queryByText(/לפי מנות/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^1 כוס אורז/ }));
    expect(await screen.findByText('מוצר: ⁨אורז לבן, מבושל⁩')).toBeTruthy();
  });

  it('DL-105: label values entered once reach the same food in another meal, each with its own amount', async () => {
    await renderPlan([
      ['ארוחת צהריים:', '2 קופסאות שימור סינתטי'],
      ['ארוחת ערב:', '1 קופסה שימור סינתטי'],
    ]);
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', PLAN_H1);
    const editor = () => document.querySelector('.option-editor') as HTMLElement;

    fireEvent.click(screen.getByRole('button', { name: /^1 קופסה שימור סינתטי/ }));
    fireEvent.click(within(editor()).getByRole('button', { name: 'הזנת ערכים מהתווית' }));
    fireEvent.change(within(editor()).getByLabelText(/^קלוריות/), { target: { value: '100' } });
    fireEvent.change(within(editor()).getByLabelText(/^חלבון/), { target: { value: '25' } });
    fireEvent.change(within(editor()).getByLabelText('כמה גרם ביחידה'), { target: { value: '120' } });
    fireEvent.click(within(editor()).getByRole('button', { name: 'שמירת המוצר' }));
    expect(await within(editor()).findByText('מנה אחת: ⁨120⁩ קלוריות · ⁨30⁩ גרם חלבון')).toBeTruthy();
    expect(within(editor()).getByText(/^אותו מוצר מחובר גם ל-⁨1⁩ פריטים נוספים/)).toBeTruthy();

    // Lunch: the same product, two cans.
    fireEvent.click(screen.getByRole('button', { name: /^2 קופסאות שימור סינתטי/ }));
    expect(within(editor()).getByText('מוצר: ⁨שימור סינתטי⁩')).toBeTruthy();
    expect(within(editor()).getByText('מנה אחת: ⁨240⁩ קלוריות · ⁨60⁩ גרם חלבון')).toBeTruthy();

    // Removing it there removes it from both.
    fireEvent.click(within(editor()).getByRole('button', { name: 'הסרת המוצר' }));
    expect(await within(editor()).findByText('ערכים תזונתיים: עוד לא הוזנו.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^1 קופסה שימור סינתטי/ }));
    expect(within(editor()).queryByText(/^מוצר:/)).toBeNull();
  });

  it('DL-105: a menu linked before offers the product linked to the same words elsewhere, in one tap', async () => {
    const { plans, foods, location } = await renderPlan();
    const canned = await foods.saveLabel({
      name: 'שימור סינתטי',
      basisUnit: 'g',
      energyKcal: 100,
      protein: 25,
      carbohydrate: 0,
      fat: 1,
      servings: [],
    });
    if (!canned.ok) throw new Error('not saved');
    const can = (value: number, foodId?: string) => ({
      foodText: 'שימור סינתטי',
      quantity: { kind: 'amount', amount: { kind: 'exact', value }, unit: { kind: 'g' } },
      ...(foodId && { foodId: foodId as never }),
    });
    const meal = (key: string, name: string, part: ReturnType<typeof can>) => ({
      key,
      name,
      optional: false,
      allowEatenOut: false,
      components: [
        {
          key: `c-${key}`,
          selection: { kind: 'chooseOne' },
          options: [{ key: `o-${key}`, parts: [part], constraints: [] }],
        },
      ],
    });
    const id = await plans.createDraft({
      name: 'synthetic',
      source: { kind: 'manual' },
      instructions: [],
      dayTemplates: [
        {
          key: 't',
          name: 'day',
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          meals: [meal('lunch', 'צהריים', can(200)), meal('dinner', 'ערב', can(100, canned.value.food.id))],
        },
      ] as never,
    });
    act(() => location.navigate(`/plan/draft/${id}`));
    fireEvent.click(await screen.findByRole('button', { name: /^200 גרם שימור סינתטי/ }));
    const editor = () => document.querySelector('.option-editor') as HTMLElement;
    fireEvent.click(within(editor()).getByRole('button', { name: /^לחבר ל"⁨שימור סינתטי⁩"/ }));
    expect(await within(editor()).findByText('מוצר: ⁨שימור סינתטי⁩')).toBeTruthy();
    expect(within(editor()).getByText('מנה אחת: ⁨200⁩ קלוריות · ⁨50⁩ גרם חלבון')).toBeTruthy();
  });

  it('DL-82/DL-83/DL-84: type "1 בקבוק", enter the label, see one portion against the item’s limits', async () => {
    await renderPlan([['ארוחת ביניים:', 'גביע יוגורט / משקה סינתטי (עד 160 קלוריות)']]);
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', PLAN_H1);

    // A calorie-capped item is one unit of itself, not "1 cup" from the yogurt before it.
    fireEvent.click(screen.getByRole('button', { name: /^1 יחידה משקה סינתטי/ }));
    const editor = () => document.querySelector('.option-editor') as HTMLElement;
    fireEvent.change(within(editor()).getByLabelText('כמות'), { target: { value: 'בקבוק אחד' } });
    expect(within(editor()).getByText(/לא הבנתי את הכמות/)).toBeTruthy();
    fireEvent.change(within(editor()).getByLabelText('כמות'), { target: { value: '1 בקבוק' } });
    expect(screen.getByRole('button', { name: /^1 בקבוק משקה סינתטי \(עד/ })).toBeTruthy();

    fireEvent.click(within(editor()).getByRole('button', { name: 'הזנת ערכים מהתווית' }));
    expect((within(editor()).getByLabelText('שם המוצר') as HTMLInputElement).value).toBe('משקה סינתטי');
    expect(
      (within(editor().querySelector('.label-form') as HTMLElement).getByLabelText('יחידה') as HTMLInputElement).value,
    ).toBe('בקבוק');
    fireEvent.click(within(editor()).getByRole('button', { name: 'ל-100 מ"ל' }));
    fireEvent.change(within(editor()).getByLabelText(/^קלוריות/), { target: { value: '56' } });
    fireEvent.change(within(editor()).getByLabelText(/^חלבון/), { target: { value: '10' } });
    fireEvent.change(within(editor()).getByLabelText('כמה מ"ל ביחידה'), { target: { value: '250' } });
    expect(within(editor()).getByText('⁨בקבוק⁩ אחד = ⁨140⁩ קלוריות')).toBeTruthy();
    fireEvent.click(within(editor()).getByRole('button', { name: 'שמירת המוצר' }));

    expect(await within(editor()).findByText('מוצר: ⁨משקה סינתטי⁩')).toBeTruthy();
    expect(within(editor()).getByText('מנה אחת: ⁨140⁩ קלוריות · ⁨25⁩ גרם חלבון')).toBeTruthy();
    expect(within(editor()).getByText('עד ⁨160⁩ קלוריות: עומד ✓')).toBeTruthy();

    // A limit the plan did not write can be added; a portion that breaks one says so.
    fireEvent.change(within(editor()).getByLabelText(/לפחות כמה גרם חלבון/), { target: { value: '30' } });
    expect(within(editor()).getByText('רצוי לפחות ⁨30⁩ גרם חלבון: פחות מזה')).toBeTruthy();
    fireEvent.click(within(editor()).getByRole('button', { name: 'עריכת הערכים' }));
    await waitFor(() => expect((within(editor()).getByLabelText(/^קלוריות/) as HTMLInputElement).value).toBe('56'));
    fireEvent.change(within(editor()).getByLabelText(/^קלוריות/), { target: { value: '70' } });
    fireEvent.click(within(editor()).getByRole('button', { name: 'שמירת המוצר' }));
    expect(await within(editor()).findByText('עד ⁨160⁩ קלוריות: חורג')).toBeTruthy();

    // The product can go on another item too.
    fireEvent.click(screen.getByRole('button', { name: /^1 גביע יוגורט/ }));
    fireEvent.change(within(editor()).getByLabelText('חיפוש מזון'), { target: { value: 'משקה' } });
    fireEvent.click(await within(editor()).findByRole('button', { name: /^משקה סינתטי/ }));
    expect(await within(editor()).findByText('מוצר: ⁨משקה סינתטי⁩')).toBeTruthy();
    expect(within(editor()).getByText(/לא ידוע כמה זה/)).toBeTruthy(); // a cup of a bottled product
    fireEvent.click(within(editor()).getByRole('button', { name: 'הסרת המוצר' }));
    expect(within(editor()).getByText('ערכים תזונתיים: עוד לא הוזנו.')).toBeTruthy();
  });
});
