import { Link, Redirect, Route, Switch, useLocation } from 'wouter';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
import { Backup } from '../screens/Backup';
import { PlanDraft } from '../plan/PlanDraft';
import { PlanScreen } from '../plan/PlanScreen';
import { Settings } from '../screens/Settings';
import { History } from '../history/History';
import { Report } from '../history/Report';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { isDiaryDay } from '../../domain/shared/diaryDay';
import { Today } from '../today/Today';
import { UpdateBanner } from './UpdateBanner';

const TABS: { path: string; label: MessageKey }[] = [
  { path: '/', label: 'nav.today' },
  { path: '/history', label: 'nav.history' },
  { path: '/plan', label: 'nav.plan' },
  { path: '/body', label: 'nav.body' },
];

function Placeholder({ title }: { title: MessageKey }) {
  const { t } = useI18n();
  return (
    <section className="screen">
      <header className="screen-header">
        <h1>{t(title)}</h1>
      </header>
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
          <Route path="/">
            <Today />
          </Route>
          <Route path="/plan">
            <PlanScreen />
          </Route>
          <Route path="/history">
            <History />
          </Route>
          {/* The dietitian report (DAT-7), under the History tab */}
          <Route path="/report">
            <Report />
          </Route>
          {/* A day opened from History (DIA-1, DIA-2): Today's screen, at that day */}
          <Route path="/day/:day">
            {(params) =>
              isDiaryDay(params.day) ? <Today key={params.day} initialDay={params.day as DiaryDay} /> : <NotFound />
            }
          </Route>
          <Route path="/plan/draft/:id">{(params) => <PlanDraft versionId={params.id} />}</Route>
          {/* The address before DL-74, in case a page is still open on it */}
          <Route path="/plan/review/:id">{(params) => <Redirect to={`/plan/draft/${params.id}`} replace />}</Route>
          {TABS.filter((tab) => tab.path === '/body').map((tab) => (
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
              location === tab.path ||
              (tab.path !== '/' && location.startsWith(`${tab.path}/`)) ||
              (tab.path === '/history' && (location.startsWith('/day/') || location === '/report'))
                ? 'page'
                : undefined
            }
          >
            {t(tab.label)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
