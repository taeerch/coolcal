/**
 * Changes to the plan in force that are not in force yet (DL-103): an edit copy holds them until "save changes",
 * and until then Today neither shows nor counts them. Said where she looks, with the save at hand.
 */
import { useCallback, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useI18n } from '../i18n/I18nProvider';
import { useQuery, useServices } from '../app/services';

export function PendingChanges() {
  const { t } = useI18n();
  const { plans } = useServices();
  const [, navigate] = useLocation();
  const [busy, setBusy] = useState(false);
  const pending = useQuery(
    ['plan'],
    useCallback(() => plans.pendingEdit(), [plans]),
  );
  if (pending.status !== 'ready' || !pending.data) return null;
  const { versionId } = pending.data;
  const editor = `/plan/draft/${versionId}`;

  const save = async () => {
    setBusy(true);
    const result = await plans.activate(versionId);
    setBusy(false);
    // Something to fix first (a red mark): the editor shows it.
    if (!result.ok) navigate(editor);
  };

  return (
    <div className="pending-note" role="status">
      <p>{t('plan.pending')}</p>
      <div className="actions">
        <button type="button" className="primary small" disabled={busy} onClick={() => void save()}>
          {t('plan.saveChanges')}
        </button>
        <Link href={editor}>{t('plan.pendingOpen')}</Link>
      </div>
    </div>
  );
}
