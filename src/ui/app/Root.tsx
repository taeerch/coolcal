/** Decides what to show: loading, onboarding (no profile yet) or the app, in the user's language. */
import { useCallback, useState } from 'react';
import type { AppLocale } from '../../domain/profile/profile';
import { I18nProvider } from '../i18n/I18nProvider';
import { catalogues } from '../i18n/messages';
import { Onboarding } from '../screens/Onboarding';
import { App } from './App';
import { ServicesProvider, useQuery, useServices, type AppServices } from './services';

export function Root({ services }: { services: AppServices }) {
  return (
    <ServicesProvider services={services}>
      <Gate />
    </ServicesProvider>
  );
}

function Gate() {
  const { profile } = useServices();
  const state = useQuery(
    ['settings'],
    useCallback(() => profile.getAppState(), [profile]),
  );
  // Before onboarding the language lives here; onboarding saves it into the profile.
  const [draftLocale, setDraftLocale] = useState<AppLocale>('he');

  if (state.status === 'loading') {
    return (
      <p className="splash" aria-busy="true">
        {catalogues.he.loading}
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <p className="splash" role="alert">
        {catalogues.he['error.generic']}
      </p>
    );
  }
  if (!state.data.profile) {
    return (
      <I18nProvider locale={draftLocale}>
        <Onboarding locale={draftLocale} onLocaleChange={setDraftLocale} />
      </I18nProvider>
    );
  }
  return (
    <I18nProvider locale={state.data.profile.locale}>
      <App />
    </I18nProvider>
  );
}
