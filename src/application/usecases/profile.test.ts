// Use cases with in-memory adapters and a fixed clock. Synthetic values only.
import { describe, expect, it, vi } from 'vitest';
import { memoryUnitOfWork } from '../../adapters/persistence/memory/unitOfWork';
import { formatUuidV7, type Id } from '../../domain/shared/id';
import { ChangeBus } from '../changes';
import type { Clock, IdGenerator, StoragePersistence } from '../ports';
import { profileUseCases } from './profile';

// 2027-01-06 01:30 in Israel (UTC+2): before the 04:00 day start, so the diary day is 5 Jan.
const clock: Clock = { now: () => new Date('2027-01-05T23:30:00Z'), utcOffsetMinutes: () => 120 };

function counterIds(): IdGenerator {
  let n = 0;
  return { next: () => formatUuidV7(1_700_000_000_000 + n++, new Uint8Array(10)) };
}

function storageStub(persisted = false): StoragePersistence & { requested: number } {
  const s = {
    requested: 0,
    persisted,
    async status() {
      return { persisted: s.persisted };
    },
    async request() {
      s.requested++;
      s.persisted = true;
      return true;
    },
  };
  return s;
}

function setup(ids: IdGenerator = counterIds()) {
  const uow = memoryUnitOfWork();
  const bus = new ChangeBus();
  const storage = storageStub();
  const uc = profileUseCases({ uow, clock, ids, storage, bus });
  return { uow, bus, storage, uc };
}

const form = {
  units: 'metric',
  locale: 'he',
  weightDevice: 'homeScale',
  goal: 'cut',
  height: 165,
  weight: 64.2,
  waist: 78,
} as const;

describe('completeOnboarding (PRO-1, PRO-2)', () => {
  it('saves profile, settings, goal and the first measurement session together', async () => {
    const { uc, uow } = setup();
    expect(await uc.completeOnboarding(form)).toEqual({ ok: true, value: undefined });

    const state = await uc.getAppState();
    expect(state.profile).toMatchObject({ heightCm: 165, units: 'metric', locale: 'he', dayStartHour: 4 });
    expect(state.settings?.waterGlassMl).toBe(250);
    expect(state.goal).toBe('cut');
    expect(state.today).toBe('2027-01-05');

    const ms = await uow.read((r) => r.measurements.list());
    expect(ms.map((m) => [m.kind, m.value, m.device, m.diaryDay])).toEqual([
      ['weight', 64.2, 'homeScale', '2027-01-05'],
      ['waist', 78, 'tape', '2027-01-05'],
    ]);
    expect(ms[0]?.sessionId).toBeDefined();
    expect(ms[0]?.sessionId).toBe(ms[1]?.sessionId);
    expect(ms[1]?.site).toBe('navel');
    // Every record belongs to the one local user (NFR-13).
    const userId = await uow.read((r) => r.meta.get('userId'));
    expect(new Set([state.profile?.userId, state.settings?.userId, ...ms.map((m) => m.userId)])).toEqual(
      new Set([userId]),
    );
  });

  it('PRO-5: skipped fields create no measurements', async () => {
    const { uc, uow } = setup();
    await uc.completeOnboarding({ units: 'metric', locale: 'en', weightDevice: 'seca', goal: 'maintain' });
    expect(await uow.read((r) => r.measurements.list())).toEqual([]);
    expect((await uc.getAppState()).profile?.locale).toBe('en');
  });

  it('returns the fields to fix and saves nothing', async () => {
    const { uc } = setup();
    expect(await uc.completeOnboarding({ ...form, goal: undefined, height: 1.65 })).toEqual({
      ok: false,
      error: ['goal', 'height'],
    });
    expect((await uc.getAppState()).profile).toBeUndefined();
  });

  it('NFR-5: a failure half-way leaves no partial profile', async () => {
    // A broken id generator repeats ids, so the second measurement cannot be added.
    const same = formatUuidV7(1_700_000_000_000, new Uint8Array(10));
    const { uc } = setup({ next: () => same as Id });
    await expect(uc.completeOnboarding(form)).rejects.toThrow();
    const state = await uc.getAppState();
    expect(state.profile).toBeUndefined();
    expect(state.settings).toBeUndefined();
    expect(state.goal).toBeNull();
  });

  it('cannot run twice', async () => {
    const { uc } = setup();
    await uc.completeOnboarding(form);
    expect(await uc.completeOnboarding(form)).toEqual({ ok: false, error: 'alreadyDone' });
  });

  it('announces changes only after a successful commit', async () => {
    const { uc, bus } = setup();
    const seen = vi.fn();
    bus.subscribe(['settings'], seen);
    await uc.completeOnboarding({ ...form, goal: undefined });
    expect(seen).not.toHaveBeenCalled();
    await uc.completeOnboarding(form);
    expect(seen).toHaveBeenCalledTimes(1);
  });
});

describe('preferences, goal and water glass (PRO-3, I18N-1, HYD-1)', () => {
  it('switches language and day start', async () => {
    const { uc } = setup();
    await uc.completeOnboarding(form);
    expect(await uc.updatePreferences({ locale: 'en', dayStartHour: 5 })).toEqual({ ok: true, value: undefined });
    expect((await uc.getAppState()).profile).toMatchObject({ locale: 'en', dayStartHour: 5 });
  });

  it('rejects invalid preferences and refuses before onboarding', async () => {
    const { uc } = setup();
    expect(await uc.updatePreferences({ locale: 'en' })).toEqual({ ok: false, error: 'noProfile' });
    await uc.completeOnboarding(form);
    expect(await uc.updatePreferences({ weekStart: 9 })).toEqual({ ok: false, error: ['weekStart'] });
  });

  it('PRO-3: a goal change applies from today', async () => {
    const { uc } = setup();
    expect(await uc.changeGoal('bulk')).toEqual({ ok: false, error: 'noProfile' });
    await uc.completeOnboarding(form);
    await uc.changeGoal('maintain');
    expect((await uc.getAppState()).goal).toBe('maintain');
  });

  it('water glass size between 10 and 2000 ml', async () => {
    const { uc } = setup();
    expect(await uc.updateWaterGlass(300)).toEqual({ ok: false, error: 'noProfile' });
    await uc.completeOnboarding(form);
    expect(await uc.updateWaterGlass(5)).toEqual({ ok: false, error: 'invalid' });
    expect(await uc.updateWaterGlass(300)).toEqual({ ok: true, value: undefined });
    expect((await uc.getAppState()).settings?.waterGlassMl).toBe(300);
  });
});

describe('persistent storage (DAT-6)', () => {
  it('asks the browser and reports the result', async () => {
    const { uc, storage } = setup();
    expect(await uc.storageStatus()).toEqual({ persisted: false });
    expect(await uc.requestPersistence()).toEqual({ persisted: true });
    expect(storage.requested).toBe(1);
  });
});

describe('ChangeBus', () => {
  it('only listeners of a changed topic hear about it, and unsubscribe works', () => {
    const bus = new ChangeBus();
    const body = vi.fn();
    const diary = vi.fn();
    const off = bus.subscribe(['body'], body);
    bus.subscribe(['diary'], diary);
    bus.publish(['body', 'settings']);
    expect(body).toHaveBeenCalledTimes(1);
    expect(diary).not.toHaveBeenCalled();
    off();
    bus.publish(['body']);
    expect(body).toHaveBeenCalledTimes(1);
  });
});
