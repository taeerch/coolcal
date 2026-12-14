import { Link, Route, Switch, useLocation } from 'wouter';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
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
      <h1>{t(title)}</h1>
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
          {TABS.map((tab) => (
            <Route key={tab.path} path={tab.path}>
              <Placeholder title={tab.label} />
            </Route>
          ))}
          <Route>
            <NotFound />
          </Route>
        </Switch>
      </main>
      <nav className="tabbar" aria-label={t('nav.main')}>
        {TABS.map((tab) => (
          <Link key={tab.path} href={tab.path} aria-current={location === tab.path ? 'page' : undefined}>
            {t(tab.label)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
