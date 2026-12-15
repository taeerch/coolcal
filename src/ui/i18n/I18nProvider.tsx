import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { catalogues, directionOf, format, type Locale, type MessageKey } from './messages';

interface I18n {
  locale: Locale;
  t: (key: MessageKey, vars?: Readonly<Record<string, string | number>>) => string;
  /** Numbers formatted for the locale (I18N-4) */
  num: (n: number, maxFractionDigits?: number) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  // Layout effect, not a plain effect: the direction must be set before the browser paints,
  // or a Hebrew screen can flash left-to-right for a frame (DL-57).
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = directionOf(locale);
  }, [locale]);
  const value = useMemo<I18n>(() => {
    const numberFormats = new Map<number, Intl.NumberFormat>();
    return {
      locale,
      t: (key, vars) => format(catalogues[locale][key], vars),
      num: (n, digits = 1) => {
        let f = numberFormats.get(digits);
        if (!f) numberFormats.set(digits, (f = new Intl.NumberFormat(locale, { maximumFractionDigits: digits })));
        return f.format(n);
      },
    };
  }, [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
