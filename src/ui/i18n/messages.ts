/** UI strings (I18N-1). Hebrew is the default; every key must exist in both languages (checked by the type). */
const he = {
  appName: 'COOLCAL',
  loading: 'טוען…',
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
  'error.generic': 'משהו השתבש. כדאי לנסות שוב.',
  'action.save': 'שמירה',
  'action.back': 'חזרה',
  saved: 'נשמר',
  optional: 'רשות',

  'lang.label': 'שפה',
  'lang.he': 'עברית',
  'lang.en': 'English',
  'units.label': 'יחידות',
  'units.metric': 'ק"ג, ס"מ',
  'units.imperial': 'lb, in',
  'goal.label': 'מטרה',
  'goal.cut': 'ירידה במשקל',
  'goal.maintain': 'שמירה על המשקל',
  'goal.bulk': 'עלייה במסה',
  'device.label': 'מכשיר השקילה',
  'device.homeScale': 'משקל ביתי',
  'device.seca': 'seca',

  'onb.title': 'שלום! כמה פרטים ומתחילים',
  'onb.intro': 'רק המטרה חובה. את השאר אפשר להשאיר ריק ולשנות אחר כך בהגדרות.',
  'onb.birth': 'חודש ושנת לידה',
  'onb.height': 'גובה ({unit})',
  'onb.weight': 'משקל ({unit})',
  'onb.waist': 'היקף מותניים בגובה הטבור ({unit})',
  'onb.submit': 'להתחיל',
  'onb.fix': 'יש שדות לתיקון:',
  'err.goal': 'צריך לבחור מטרה.',
  'err.birthYearMonth': 'חודש הלידה לא תקין.',
  'err.height': 'הגובה נראה לא סביר. כדאי לבדוק את המספר ואת היחידות.',
  'err.weight': 'המשקל נראה לא סביר. כדאי לבדוק את המספר ואת היחידות.',
  'err.waist': 'ההיקף נראה לא סביר. כדאי לבדוק את המספר ואת היחידות.',
  'err.number': 'צריך להקליד מספר.',
  'err.form': 'משהו השתבש בטופס. כדאי לנסות שוב.',

  'settings.title': 'הגדרות',
  'settings.weekStart': 'היום הראשון בשבוע',
  'settings.dayStart': 'היום ביומן מתחיל בשעה',
  'settings.dayStartHint': 'מה שנאכל אחרי חצות ולפני השעה הזו נרשם ליום הקודם.',
  'settings.goalHint': 'שינוי מטרה חל מהיום. ימים קודמים שומרים על המטרה שהייתה.',
  'settings.water': 'גודל כוס מים (מ"ל)',
  'settings.waterInvalid': 'בין 10 ל-2000 מ"ל.',
  'settings.storage': 'שמירת הנתונים במכשיר',
  'storage.persisted': 'מוגן: הדפדפן לא ימחק את הנתונים מעצמו.',
  'storage.notPersisted': 'עוד לא מוגן. הדפדפן עלול למחוק נתונים כשחסר מקום.',
  'storage.unsupported': 'הדפדפן הזה לא מאפשר לבדוק.',
  'storage.request': 'לבקש הגנה',
  'storage.usage': 'בשימוש {used} מתוך {quota}',
  'storage.backupNote': 'גם כשהנתונים מוגנים, מחיקת האפליקציה מוחקת אותם. גיבוי יגיע בהמשך.',
} as const;

export type MessageKey = keyof typeof he;

const en: Record<MessageKey, string> = {
  appName: 'COOLCAL',
  loading: 'Loading…',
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
  'error.generic': 'Something went wrong. Please try again.',
  'action.save': 'Save',
  'action.back': 'Back',
  saved: 'Saved',
  optional: 'optional',

  'lang.label': 'Language',
  'lang.he': 'עברית',
  'lang.en': 'English',
  'units.label': 'Units',
  'units.metric': 'kg, cm',
  'units.imperial': 'lb, in',
  'goal.label': 'Goal',
  'goal.cut': 'Lose weight',
  'goal.maintain': 'Maintain weight',
  'goal.bulk': 'Gain mass',
  'device.label': 'Weighed on',
  'device.homeScale': 'Home scale',
  'device.seca': 'seca',

  'onb.title': 'Hi! A few details to get started',
  'onb.intro': 'Only the goal is required. Leave the rest empty if you like; you can change it all later in Settings.',
  'onb.birth': 'Birth month and year',
  'onb.height': 'Height ({unit})',
  'onb.weight': 'Weight ({unit})',
  'onb.waist': 'Waist at the navel ({unit})',
  'onb.submit': 'Start',
  'onb.fix': 'Please check:',
  'err.goal': 'Choose a goal.',
  'err.birthYearMonth': 'The birth month is not valid.',
  'err.height': 'That height looks unlikely. Check the number and the units.',
  'err.weight': 'That weight looks unlikely. Check the number and the units.',
  'err.waist': 'That waist size looks unlikely. Check the number and the units.',
  'err.number': 'Enter a number.',
  'err.form': 'Something went wrong with the form. Please try again.',

  'settings.title': 'Settings',
  'settings.weekStart': 'First day of the week',
  'settings.dayStart': 'The diary day starts at',
  'settings.dayStartHint': 'Food eaten after midnight and before this hour counts for the previous day.',
  'settings.goalHint': 'A goal change applies from today. Earlier days keep the goal they had.',
  'settings.water': 'Water glass size (ml)',
  'settings.waterInvalid': 'Between 10 and 2000 ml.',
  'settings.storage': 'Data storage on this device',
  'storage.persisted': 'Protected: the browser will not delete the data on its own.',
  'storage.notPersisted': 'Not protected yet. The browser may delete data when space runs low.',
  'storage.unsupported': 'This browser cannot report it.',
  'storage.request': 'Ask for protection',
  'storage.usage': '{used} used of {quota}',
  'storage.backupNote': 'Even when protected, deleting the app deletes the data. Backups come later.',
};

export type Locale = 'he' | 'en';
export const catalogues: Record<Locale, Record<MessageKey, string>> = { he, en };
export const directionOf = (locale: Locale): 'rtl' | 'ltr' => (locale === 'he' ? 'rtl' : 'ltr');

/**
 * Replaces {name} placeholders. Values are plain text; React escapes them when rendered (T6).
 * Each value is wrapped in Unicode isolate marks (FSI … PDI), so "0.5 MB" or "cm" keeps its own
 * direction inside a Hebrew sentence (I18N-3).
 */
export function format(template: string, vars?: Readonly<Record<string, string | number>>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? `\u2068${String(vars[name])}\u2069` : whole,
  );
}
