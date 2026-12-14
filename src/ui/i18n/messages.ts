/** UI strings (I18N-1). Hebrew is the default; every key must exist in both languages (checked by the type). */
const he = {
  appName: 'COOLCAL',
  'nav.today': 'היום',
  'nav.history': 'היסטוריה',
  'nav.plan': 'תפריט',
  'nav.body': 'מדידות',
  'nav.main': 'ניווט ראשי',
  'screen.comingSoon': 'המסך הזה ייבנה בשלב 6.',
  'update.available': 'גרסה חדשה זמינה',
  'update.reload': 'רענון',
  'notFound.title': 'הדף לא נמצא',
  'notFound.back': 'חזרה להיום',
} as const;

export type MessageKey = keyof typeof he;

const en: Record<MessageKey, string> = {
  appName: 'COOLCAL',
  'nav.today': 'Today',
  'nav.history': 'History',
  'nav.plan': 'Plan',
  'nav.body': 'Body',
  'nav.main': 'Main navigation',
  'screen.comingSoon': 'This screen is built in Phase 6.',
  'update.available': 'A new version is available',
  'update.reload': 'Reload',
  'notFound.title': 'Page not found',
  'notFound.back': 'Back to Today',
};

export type Locale = 'he' | 'en';
export const catalogues: Record<Locale, Record<MessageKey, string>> = { he, en };
export const directionOf = (locale: Locale): 'rtl' | 'ltr' => (locale === 'he' ? 'rtl' : 'ltr');
