// PDF → ready plan, through the review screen (IMP-1, IMP-5, IMP-6, PLN-1, DL-65). Fake OCR, synthetic text only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { ChangeBus } from '../../application/changes';
import type { OcrEngine } from '../../application/ports';
import { importUseCases } from '../../application/usecases/import';
import { planUseCases } from '../../application/usecases/plan';
import { profileUseCases } from '../../application/usecases/profile';
import { syntheticJpeg, syntheticPdf } from '../../domain/import/syntheticPdf.fixture';
import { formatUuidV7 } from '../../domain/shared/id';
import { ServicesProvider, type AppServices } from '../app/services';
import { I18nProvider } from '../i18n/I18nProvider';
import { PlanReview } from './PlanReview';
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

async function renderPlan() {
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
  const ocr: OcrEngine = { version: 'fake', readPages: async () => PAGES.map((lines) => ({ lines })) };
  const plans = planUseCases({ uow, clock, ids, bus });
  const services = { bus, profile, plans, imports: importUseCases({ ocr, plans, ids }) } as unknown as AppServices;
  const location = memoryLocation({ path: '/plan', record: true });
  render(
    <ServicesProvider services={services}>
      <I18nProvider locale="he">
        <Router hook={location.hook}>
          <Switch>
            <Route path="/plan">
              <PlanScreen />
            </Route>
            <Route path="/plan/review/:id">{(p) => <PlanReview versionId={p.id} />}</Route>
          </Switch>
        </Router>
      </I18nProvider>
    </ServicesProvider>,
  );
  return { plans };
}

const choose = async (bytes: Uint8Array, name = 'plan.pdf') => {
  const input = await screen.findByLabelText('ייבוא תפריט מ-PDF');
  fireEvent.change(input, {
    target: { files: [new File([bytes as Uint8Array<ArrayBuffer>], name, { type: 'application/pdf' })] },
  });
};

describe('PDF import → review → active plan', () => {
  it('imports, flags what is missing, refuses to activate until it is checked, then shows the plan', async () => {
    const { plans } = await renderPlan();
    expect(await screen.findByText(/עוד אין תפריט פעיל/)).toBeTruthy();
    await choose(syntheticPdf([syntheticJpeg(1), syntheticJpeg(2)]));

    expect(await screen.findByRole('heading', { level: 1, name: 'בדיקת התפריט' })).toBeTruthy();
    expect(screen.getByText('מסומנים לבדיקה: ⁨1⁩ בלי כמות או מזון, ⁨1⁩ לא ודאיים.')).toBeTruthy();
    expect(screen.getByText('שורות שלא נכנסו לתפריט (⁨2⁩)')).toBeTruthy();
    expect(screen.getByDisplayValue('לשתות מים לאורך היום')).toBeTruthy();
    expect(await screen.findAllByRole('img', { name: /עמוד/ })).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'הפעלת התפריט' }));
    const alert = await screen.findByRole('alert');
    // Only "missing" blocks activation; "check" (uncertain) is a flag the user may leave (IMP-6).
    expect(within(alert).getAllByRole('button')).toHaveLength(1);
    expect(alert.textContent).toContain('ארוחת בוקר › פריט ⁨2⁩ › אפשרות ⁨1⁩');

    for (const button of screen.getAllByRole('button', { name: 'נכון כך' })) fireEvent.click(button);
    expect(screen.getByText('אין פריטים שמסומנים לבדיקה.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'הפעלת התפריט' }));

    expect(await screen.findByRole('heading', { name: /התפריט הפעיל/ })).toBeTruthy();
    expect(screen.getByText('2 פרוסות לחם מלא')).toBeTruthy();
    expect(screen.getByText('סלט ירקות')).toBeTruthy();
    expect(screen.getByText('150 גרם חזה עוף או 150 גרם טופו')).toBeTruthy();
    expect((await plans.forDay())?.version.status).toBe('final');
  });

  it('PLN-12: a missing amount can be written in, which also clears its flag', async () => {
    await renderPlan();
    await choose(syntheticPdf([syntheticJpeg(1)]));
    await screen.findByRole('heading', { level: 1, name: 'בדיקת התפריט' });

    const option = screen.getByDisplayValue('סלט ירקות').closest('.option') as HTMLElement;
    expect(within(option).getByText('חסר')).toBeTruthy();
    fireEvent.click(within(option).getByText(/^כמות: .בלי כמות.$/));
    fireEvent.change(within(option).getByLabelText('סוג הכמות'), { target: { value: 'amount' } });
    expect(within(option).getByRole('alert')).toBeTruthy();
    fireEvent.change(within(option).getByLabelText('מספר'), { target: { value: '100' } });
    expect(within(option).getByText(/^כמות: .100 גרם.$/)).toBeTruthy();
    expect(within(option).queryByText('חסר')).toBeNull();
    await waitFor(() => expect(screen.getByText('נשמר')).toBeTruthy());
  });

  it('a file that is not a PDF says so; building by hand opens an editable draft', async () => {
    await renderPlan();
    await choose(new TextEncoder().encode('hello'), 'notes.txt');
    expect((await screen.findByRole('alert')).textContent).toBe('זה לא קובץ PDF.');

    fireEvent.click(screen.getByRole('button', { name: 'בניית תפריט ידנית' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'בדיקת התפריט' })).toBeTruthy();
    expect(screen.getByDisplayValue('יום רגיל')).toBeTruthy();
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(7);
  });
});
