/**
 * The day's workout on Today (WRK-2, owner, DL-114): "workout A" and "workout B", one of them or neither. A tap
 * marks it, a tap on the marked one clears it. History and the dietitian report count them (WRK-3).
 * A day ticked as "there was a workout" before A/B (DL-108) says so until A or B is chosen.
 */
import { useCallback } from 'react';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import type { WorkoutKind } from '../../domain/workout/workout';
import { useQuery, useServices } from '../app/services';
import { useI18n } from '../i18n/I18nProvider';

const KINDS: readonly WorkoutKind[] = ['A', 'B'];

export function WorkoutCard({ day }: { day: DiaryDay }) {
  const { t } = useI18n();
  const { workout } = useServices();
  const view = useQuery(
    ['workout'],
    useCallback(() => workout.day(day), [workout, day]),
  );
  if (view.status !== 'ready') return null;
  const value = view.data;
  return (
    <section className="panel workout-card" aria-labelledby="workout-heading">
      <h2 id="workout-heading">{t('workout.title')}</h2>
      <div className="workout-buttons" role="group" aria-labelledby="workout-heading">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            className={`workout-button${value === k ? ' on' : ''}`}
            aria-pressed={value === k}
            onClick={() => void workout.set(day, value === k ? null : k)}
          >
            {value === k && <span aria-hidden="true">✓ </span>}
            {t('workout.kind', { kind: k })}
          </button>
        ))}
      </div>
      {value === 'workout' && <p className="muted small-print">{t('workout.legacy')}</p>}
    </section>
  );
}
