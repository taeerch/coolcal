/**
 * "List" footnotes: "** term = item, item (N), item". A plan item that names the term (e.g. "cooked legumes") stands for
 * each listed item, so it is split into one option per item (owner, DL-77). OCR often drops the asterisks that tie
 * the item to the footnote, so the tie is also guessed from the words they share; a guessed split is flagged.
 */
import type { Confidence, PlanOption } from './plan';

export interface ListNote {
  /** The words before "=" */
  readonly term: string;
  readonly items: readonly { readonly text: string; readonly sure: boolean }[];
}

/** Hebrew prefixes (ה, ו, ב, ל, מ, ש, כ) do not make a different word for matching. */
const stem = (w: string) => w.replace(/^[והבלמשכ](?=[֐-׿]{3,})/, '');
const words = (text: string) =>
  text
    .replace(/[^֐-׿A-Za-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => [...w].length >= 3)
    .map(stem);

/** Reads "term = a, b (5), c" (also "term: a, b, c"); null unless at least two items are listed. */
export function parseListNote(text: string): ListNote | null {
  const m = /^\**\s*([^=:]{2,60}?)\s*[=:]\s*(.+)$/.exec(text.trim());
  if (!m?.[1] || !m[2]) return null;
  const items = m[2]
    .split(/\s*[,،]\s*/)
    .map(cleanItem)
    .filter((t) => t !== '');
  if (items.length < 2) return null;
  return {
    term: m[1].replace(/^\*+/, '').trim(),
    items: items.map((t) => ({ text: t, sure: /[\u0590-\u05FFA-Za-z]{2}/.test(t) })),
  };
}

/**
 * One listed food, tidied (owner, DL-84): a bare number in brackets ("(3)", or ")3(" from right-to-left OCR) is
 * dropped as noise, a bracket left open is closed, and a stray closing bracket goes.
 */
function cleanItem(raw: string): string {
  const t = raw.replace(/\)\s*[\d.,%]+\s*\(/g, ' ').replace(/[\s.;:]+$/, '');
  let open = 0;
  let out = '';
  for (const ch of t) {
    if (ch === ')' && open === 0) continue;
    if (ch === '(') open++;
    if (ch === ')') open--;
    out += ch;
  }
  out = out.replace(/\(\s*$/, '') + (/\(\s*\S/.test(out) && open > 0 ? ')'.repeat(open) : '');
  return out
    .replace(/\(\s*[\d.,%]*\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** How many words a food name shares with a footnote's term: 0 = unrelated. */
export function sharedWords(food: string, term: string): number {
  const termWords = new Set(words(term));
  return new Set(words(food).filter((w) => termWords.has(w))).size;
}

/**
 * One option per listed item, each with the option's amount and limits. `sure` = the footnote was tied to the
 * option by its asterisks; otherwise every new option asks for a look (IMP-6). Keys: the first keeps the option's.
 */
export function expandOption(option: PlanOption, note: ListNote, newKey: () => string, sure: boolean): PlanOption[] {
  const part = option.parts[0];
  if (!part || option.parts.length !== 1) return [option];
  return note.items.map((item, i) => {
    const level: Confidence = sure && item.sure ? 'parsed' : 'uncertain';
    const confidence: Record<string, Confidence> = { ...(option.importInfo?.confidence ?? {}), foodText: level };
    const copy: { -readonly [K in keyof PlanOption]: PlanOption[K] } = {
      ...option,
      key: i === 0 ? option.key : newKey(),
      parts: [{ ...part, foodText: item.text }],
      importInfo: {
        sourceLine: option.importInfo?.sourceLine ?? part.foodText,
        ...(option.importInfo?.page !== undefined ? { page: option.importInfo.page } : {}),
        confidence,
      },
    };
    delete copy.footnote;
    return copy;
  });
}

/** List footnotes among the plan's instructions that may explain this food, best match first. */
export function notesFor(food: string, instructions: readonly string[]): { text: string; note: ListNote }[] {
  return instructions
    .map((text) => ({ text, note: parseListNote(text) }))
    .filter((x): x is { text: string; note: ListNote } => x.note !== null && sharedWords(food, x.note.term) > 0)
    .sort((a, b) => sharedWords(food, b.note.term) - sharedWords(food, a.note.term));
}
