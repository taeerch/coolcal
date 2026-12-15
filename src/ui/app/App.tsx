import { useCallback } from 'react';
import { Link, Redirect, Route, Switch, useLocation } from 'wouter';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
import { Backup } from '../screens/Backup';
import { PlanDraft } from '../plan/PlanDraft';
import { PlanScreen } from '../plan/PlanScreen';
import { Settings } from '../screens/Settings';
import { useQuery, useServices } from './services';
import { UpdateBanner } from './UpdateBanner';

const TABS: { path: string; label: MessageKey }[] = [
  { path: '/', label: 'nav.today' },
  { path: '/history', label: 'nav.history' },
  { path: '/plan', label: 'nav.plan' },
  { path: '/body', label: 'nav.body' },
];

/** DAT-5: shown on Today when the last backup is older than the reminder interval. */
function BackupReminder() {
  const { t } = useI18n();
  const { backup } = useServices();
  const status = useQuery(
    ['settings'],
    useCallback(() => backup.status(), [backup]),
  );
  if (status.status !== 'ready' || !status.data.due) return null;
  return (
    <div className="reminder" role="status">
      <span>{status.data.lastBackupAt ? t('reminder.due') : t('reminder.never')}</span>
      <Link href="/settings/backup">{t('reminder.action')}</Link>
    </div>
  );
}

function Placeholder({ title }: { title: MessageKey }) {
  const { t } = useI18n();
  return (
    <section className="screen">
      <header className="screen-header">
        <h1>{t(title)}</h1>
        {title === 'nav.today' && (
          <Link href="/settings" className="icon-link" aria-label={t('settings.title')}>
            <svg viewBox="-12 -12 24 24" width="26" height="26" aria-hidden="true" focusable="false">
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <rect
                  key={deg}
                  x="-1.7"
                  y="-10.5"
                  width="3.4"
                  height="4.5"
                  rx="0.8"
                  fill="currentColor"
                  transform={`rotate(${deg})`}
                />
              ))}
              <circle r="6.2" fill="none" stroke="currentColor" strokeWidth="3.2" />
            </svg>
          </Link>
        )}
      </header>
      {title === 'nav.today' && <BackupReminder />}
      <p className="muted">{t('screen.comingSoon')}</p>
    </section>
  );
}

function NotFound() {
  const { t } = useI18n();
  return (
    <section className="screen">
      <h1>{t('notFound.title')}</h1>
      <Link href="/">{t('notFound.back')}</Link>
    </section>
  );
}

export function App() {
  const { t } = useI18n();
  const [location] = useLocation();
  return (
    <div className="app">
      <UpdateBanner />
      <main className="content">
        <Switch>
          <Route path="/plan">
            <PlanScreen />
          </Route>
          <Route path="/plan/draft/:id">{(params) => <PlanDraft versionId={params.id} />}</Route>
          {/* The address before DL-74, in case a page is still open on it */}
          <Route path="/plan/review/:id">{(params) => <Redirect to={`/plan/draft/${params.id}`} replace />}</Route>
          {TABS.filter((tab) => tab.path !== '/plan').map((tab) => (
            <Route key={tab.path} path={tab.path}>
              <Placeholder title={tab.label} />
            </Route>
          ))}
          <Route path="/settings/backup">
            <Backup />
          </Route>
          <Route path="/settings">
            <Settings />
          </Route>
          <Route>
            <NotFound />
          </Route>
        </Switch>
      </main>
      <nav className="tabbar" aria-label={t('nav.main')}>
        {TABS.map((tab) => (
          <Link
            key={tab.path}
            href={tab.path}
            aria-current={
              location === tab.path || (tab.path !== '/' && location.startsWith(`${tab.path}/`)) ? 'page' : undefined
            }
          >
            {t(tab.label)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
