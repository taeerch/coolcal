/**
 * Strict schemas for diary records: used when restoring a backup (T7) and, later, for data from a server
 * (CON-8). They mirror diary.ts; extra fields are refused.
 */
import { z } from 'zod';
import { quantitySchema } from '../plan/schema';
import { isDiaryDay } from '../shared/diaryDay';
import { isId } from '../shared/id';
import { isInstant } from '../shared/instant';

const id = z.string().refine(isId, 'not an id');
const instant = z.string().refine(isInstant, 'not an instant');
const day = z.string().refine(isDiaryDay, 'not a diary day');
const finite = z.number().finite();
const key = z.string().min(1).max(100);
const meta = { id, userId: id, createdAt: instant, updatedAt: instant, deletedAt: instant.optional() };

const refSchema = z.strictObject({
  versionId: id,
  templateKey: key,
  mealKey: key,
  componentKey: key.optional(),
  optionKey: key.optional(),
  partIndex: z.number().int().min(0).max(50).optional(),
});

export const diaryEntrySchema = z.strictObject({
  ...meta,
  diaryDay: day,
  loggedAt: instant,
  tzOffsetMin: z
    .number()
    .int()
    .min(-14 * 60)
    .max(14 * 60),
  kind: z.enum(['planned', 'substitution', 'unplanned', 'eatenOut']),
  plan: refSchema.optional(),
  foodId: id.optional(),
  profileId: id.optional(),
  estimate: z.literal(true).optional(),
  foodName: z.string().max(500),
  prescribed: quantitySchema.optional(),
  actual: z.strictObject({
    quantity: quantitySchema,
    grams: finite.nonnegative().optional(),
    ml: finite.nonnegative().optional(),
  }),
  fraction: finite.positive().optional(),
  nutrients: z.record(z.string().max(50), finite.nullable()),
  note: z.string().max(2000).optional(),
  linkedCoffeeId: id.optional(),
});

export const mealStatusSchema = z.strictObject({
  ...meta,
  diaryDay: day,
  planVersionId: id,
  mealKey: key,
  status: z.literal('skipped'),
});
