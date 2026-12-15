// Synthetic values only.
import { describe, expect, it } from 'vitest';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import { DEFAULT_SETTINGS, goalOn, parseOnboarding, preferenceProblems, type GoalChange } from './profile';

const base = { units: 'metric', locale: 'he', weightDevice: 'homeScale' } as const;

describe('onboarding (PRO-1, PRO-5)', () => {
  it('PRO-5: only the goal is required', () => {
    const r = parseOnboarding({ ...base, goal: 'maintain' }, '2027-01');
    expect(r).toEqual({
      ok: true,
      value: {
        goal: 'maintain',
        weightDevice: 'homeScale',
        preferences: { units: 'metric', locale: 'he', weekStart: 0, dayStartHour: 4 },
      },
    });
  });

  it('without a goal, asks for it', () => {
    expect(parseOnboarding({ ...base }, '2027-01')).toEqual({ ok: false, error: ['goal'] });
  });

  it('keeps all values, in canonical units', () => {
    const r = parseOnboarding(
      { ...base, goal: 'cut', birthYearMonth: '1995-06', height: 170, weight: 70.5, waist: 80 },
      '2027-01',
    );
    expect(r.ok && r.value).toMatchObject({ birthYearMonth: '1995-06', heightCm: 170, weightKg: 70.5, waistCm: 80 });
  });

  it('PRO-4: imperial input is stored as kg and cm', () => {
    const r = parseOnboarding(
      { ...base, units: 'imperial', goal: 'bulk', height: 65, weight: 150, waist: 30 },
      '2027-01',
    );
    if (!r.ok) throw new Error('expected ok');
    expect(r.value.heightCm).toBeCloseTo(165.1, 6);
    expect(r.value.weightKg).toBeCloseTo(68.0389, 3);
    expect(r.value.waistCm).toBeCloseTo(76.2, 6);
    expect(r.value.preferences.units).toBe('imperial');
  });

  it('catches typos such as height in metres, and names every bad field', () => {
    const r = parseOnboarding(
      { ...base, goal: 'cut', height: 1.7, weight: 700, waist: 5, birthYearMonth: '1995-13' },
      '2027-01',
    );
    expect(r).toEqual({ ok: false, error: ['birthYearMonth', 'height', 'weight', 'waist'] });
  });

  it('a birth month in the future or before 1900 is rejected; blank is skipped', () => {
    expect(parseOnboarding({ ...base, goal: 'cut', birthYearMonth: '2027-02' }, '2027-01').ok).toBe(false);
    expect(parseOnboarding({ ...base, goal: 'cut', birthYearMonth: '1899-12' }, '2027-01').ok).toBe(false);
    const blank = parseOnboarding({ ...base, goal: 'cut', birthYearMonth: '  ' }, '2027-01');
    expect(blank.ok && 'birthYearMonth' in blank.value).toBe(false);
  });

  it('rejects a malformed form', () => {
    expect(parseOnboarding({ goal: 'cut' }, '2027-01')).toEqual({ ok: false, error: ['form'] });
    expect(parseOnboarding({ ...base, goal: 'lose-it-all' }, '2027-01')).toEqual({ ok: false, error: ['form'] });
    expect(parseOnboarding({ ...base, goal: 'cut', weight: '70' }, '2027-01')).toEqual({ ok: false, error: ['form'] });
  });
});

describe('preferences', () => {
  it('week start 0–6 and day start 0–23', () => {
    expect(preferenceProblems({ weekStart: 1, dayStartHour: 0 })).toEqual([]);
    expect(preferenceProblems({ weekStart: 7, dayStartHour: 24 })).toEqual(['weekStart', 'dayStartHour']);
    expect(preferenceProblems({ weekStart: 1.5 })).toEqual(['weekStart']);
    expect(preferenceProblems({})).toEqual([]);
  });

  it('defaults: 250 ml glass (DL-48), backup reminder after 7 days (DAT-5)', () => {
    expect(DEFAULT_SETTINGS.waterGlassMl).toBe(250);
    expect(DEFAULT_SETTINGS.backupReminderDays).toBe(7);
  });
});

describe('goal history (PRO-3)', () => {
  const at = (s: string) => s as Instant;
  const change = (
    goal: GoalChange['goal'],
    from: string,
    created = '2027-01-01T00:00:00.000Z',
    deleted?: string,
  ): GoalChange => ({
    id: from as Id,
    userId: 'u' as Id,
    createdAt: at(created),
    updatedAt: at(created),
    goal,
    effectiveFrom: from as DiaryDay,
    ...(deleted && { deletedAt: at(deleted) }),
  });
  const day = (s: string) => s as DiaryDay;

  it('uses the latest change on or before the day; earlier days keep their goal', () => {
    const changes = [change('cut', '2027-01-01'), change('maintain', '2027-03-01')];
    expect(goalOn(changes, day('2026-12-31'))).toBeNull();
    expect(goalOn(changes, day('2027-02-15'))).toBe('cut');
    expect(goalOn(changes, day('2027-03-01'))).toBe('maintain');
  });

  it('two changes on the same day: the later one wins; deleted changes are ignored', () => {
    const changes = [
      change('cut', '2027-01-01', '2027-01-01T08:00:00.000Z'),
      change('bulk', '2027-01-01', '2027-01-01T09:00:00.000Z'),
      change('maintain', '2027-01-01', '2027-01-01T10:00:00.000Z', '2027-01-01T11:00:00.000Z'),
    ];
    expect(goalOn(changes, day('2027-01-02'))).toBe('bulk');
  });
});
