/**
 * Strict schemas for food records: used when restoring a backup (T7) and, later, for data from a server (CON-8).
 * They mirror food.ts; extra fields are refused.
 */
import { z } from 'zod';
import { isId } from '../shared/id';
import { isInstant } from '../shared/instant';

const id = z.string().refine(isId, 'not an id');
const instant = z.string().refine(isInstant, 'not an instant');
const finite = z.number().finite();
const text = (max: number) => z.string().max(max);
const meta = { id, userId: id, createdAt: instant, updatedAt: instant, deletedAt: instant.optional() };

export const foodSchema = z.strictObject({
  ...meta,
  names: z.strictObject({ he: text(300).optional(), en: text(300).optional() }),
  kind: z.enum(['generic', 'branded', 'custom']),
  origin: z.strictObject({
    source: z.enum(['tzameret', 'usda', 'label', 'user']),
    sourceId: text(100).optional(),
    datasetVersion: text(40).optional(),
  }),
  currentProfileId: id,
  searchTokens: z.array(text(100)).max(100),
});

export const nutritionProfileSchema = z.strictObject({
  ...meta,
  foodId: id,
  version: z.number().int().min(1),
  basis: z.strictObject({ quantity: finite.positive(), unit: z.enum(['g', 'ml']) }),
  state: z.enum(['raw', 'cooked', 'dry', 'prepared', 'asSold']),
  ediblePortion: z.boolean(),
  nutrients: z.record(text(50), finite.nonnegative().nullable()),
  densityGPerMl: finite.positive().optional(),
  servings: z.array(z.strictObject({ label: text(50).min(1), amount: finite.positive() })).max(20),
  capturedAt: instant,
});
