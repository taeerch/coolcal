/**
 * The workout checkbox on Today (WRK-2, simplified by the owner, DL-108): tick it if there was a workout that day.
 * History and the dietitian report count the ticked days.
 */
import { useCallback } from 'react';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { useQuery, useServices } from '../app/services';
import { useI18n } from '../i18n/I18nProvider';

export function WorkoutCard({ day }: { day: DiaryDay }) {
  const { t } = useI18n();
  const { workout } = useServices();
  const view = useQuery(
    ['workout'],
    useCallback(() => workout.day(day), [workout, day]),
  );
  if (view.status !== 'ready') return null;
  return (
    <section className="panel workout-card" aria-label={t('workout.title')}>
      <label className="check">
        <input type="checkbox" checked={view.data} onChange={(e) => void workout.set(day, e.target.checked)} />
        {t('workout.done')}
      </label>
    </section>
  );
}
