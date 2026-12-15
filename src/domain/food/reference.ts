/**
 * The bundled reference foods (ADR 0005, NUT-8, DL-86): the national nutrition database, read-only, searched
 * offline. A food is copied into the user's own data the first time it is used (DL-28), so history and backups
 * never depend on a dataset edition.
 */
import { z } from 'zod';
import type { NutrientValues } from '../nutrition/nutrients';
import { err, ok, type Result } from '../shared/result';
import type { NutritionProfile, Serving } from './food';

export type ReferenceState = Extract<NutritionProfile['state'], 'asSold' | 'raw' | 'dry' | 'cooked'>;

export interface ReferenceFood {
  /** The dataset's own code */
  readonly code: string;
  readonly he: string;
  readonly en: string;
  /** Per 100 g; an empty value is unknown (NUT-6) */
  readonly nutrients: NutrientValues;
  /** What the name says: "not cooked" or "dry" weights differ from the cooked weights the plan uses (DL-87) */
  readonly state: ReferenceState;
  /** Household units in grams: "כף" = 15 */
  readonly servings: readonly Serving[];
}

export interface ReferenceSet {
  readonly source: 'tzameret';
  readonly datasetVersion: string;
  readonly attribution: { readonly he: string; readonly en: string };
  readonly foods: readonly ReferenceFood[];
}

const value = z.number().finite().nonnegative().nullable();
const fileSchema = z.object({
  header: z.object({
    format: z.literal(1),
    source: z.literal('tzameret'),
    datasetVersion: z.string().max(40),
    attribution: z.object({ he: z.string().max(300), en: z.string().max(300) }),
    states: z.array(z.enum(['asSold', 'raw', 'dry', 'cooked'])),
    units: z.array(z.string().min(1).max(50)),
  }),
  foods: z.array(
    z.tuple([
      z.string().min(1).max(40),
      z.string().min(1).max(300),
      z.string().max(300),
      z.number().finite().nonnegative(),
      value,
      value,
      value,
      value,
      z.number().int().nonnegative(),
      z.array(z.number().finite().nonnegative()).max(40),
    ]),
  ),
});

/** Reads the bundled file; anything unexpected refuses the whole file rather than showing wrong values. */
export function parseReferenceFile(raw: unknown): Result<ReferenceSet, 'invalid'> {
  const parsed = fileSchema.safeParse(raw);
  if (!parsed.success) return err('invalid');
  const { header } = parsed.data;
  const foods: ReferenceFood[] = [];
  for (const [code, he, en, energyKcal, protein, carbohydrate, fat, fiber, stateIndex, flat] of parsed.data.foods) {
    const state = header.states[stateIndex];
    if (!state || flat.length % 2 !== 0) return err('invalid');
    const servings: Serving[] = [];
    for (let i = 0; i < flat.length; i += 2) {
      const label = header.units[flat[i] ?? -1];
      const amount = flat[i + 1] ?? 0;
      if (!label || !(amount > 0)) return err('invalid');
      servings.push({ label, amount });
    }
    foods.push({ code, he, en, nutrients: { energyKcal, protein, carbohydrate, fat, fiber }, state, servings });
  }
  return ok({ source: header.source, datasetVersion: header.datasetVersion, attribution: header.attribution, foods });
}

// ---- Search (NUT-8) ----

const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };

/** Lower case, no niqqud or geresh, final letters as regular ones: "עוף" and "עופות" share "עופ". */
export function searchWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[֑-ׇ]/g, '')
    .replace(/["'׳״`]/g, '')
    .replace(/[ךםןףץ]/g, (c) => FINALS[c] ?? c)
    .split(/[^\p{L}\p{N}%]+/u)
    .filter((w) => w !== '');
}

/** One-letter prefixes Hebrew attaches to words: "ו" (and), "ה" (the), "ב" (in), "ל" (to), "מ" (from), "ש". */
const PREFIXES = /^[והבלמש]/;

interface Entry<T> {
  readonly item: T;
  /** Words of the name, in order */
  readonly words: readonly string[];
  /** Words of the other name (English), searched too but worth less */
  readonly other: readonly string[];
  readonly penalty: number;
}

export interface SearchIndex<T> {
  readonly entries: readonly Entry<T>[];
}

export function buildIndex<T>(
  items: readonly T[],
  describe: (item: T) => { readonly name: string; readonly other?: string; readonly penalty?: number },
): SearchIndex<T> {
  return {
    entries: items.map((item) => {
      const { name, other = '', penalty = 0 } = describe(item);
      return { item, words: searchWords(name), other: searchWords(other), penalty };
    }),
  };
}

const matches = (word: string, query: string) =>
  word.startsWith(query) || (PREFIXES.test(word) && word.length > 2 && word.slice(1).startsWith(query));

/** "with": a dish with additions, ranked after the plain food unless it was asked for */
const WITH = searchWords('עם')[0] ?? '';

/**
 * Foods with a word starting with each word of the query, best first: whole words over beginnings of words,
 * words early in the name, plain foods over dishes "with" additions (fewer other words), and weights "before
 * cooking" last (DL-87).
 */
export function search<T>(index: SearchIndex<T>, query: string, limit = 20): T[] {
  const terms = searchWords(query);
  if (terms.length === 0) return [];
  const scored: { item: T; score: number }[] = [];
  for (const e of index.entries) {
    let score = 0;
    let found = true;
    for (const q of terms) {
      const at = e.words.findIndex((w) => matches(w, q));
      if (at >= 0) {
        score += (e.words[at] === q ? 6 : 4) + Math.max(0, 3 - at);
        continue;
      }
      if (e.other.some((w) => w.startsWith(q))) score += 2;
      else found = false;
    }
    if (!found) continue;
    score -= 0.6 * Math.max(0, e.words.length - terms.length) + e.penalty;
    if (e.words.includes(WITH) && !terms.includes(WITH)) score -= 2;
    scored.push({ item: e.item, score });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.item);
}

/** Weights "before cooking" or "dry" rank after foods as eaten (NUT-5, DL-87). */
export const referencePenalty = (food: ReferenceFood) => (food.state === 'raw' || food.state === 'dry' ? 15 : 0);
