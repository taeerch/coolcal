/**
 * Strict schemas for plan records: used when restoring a backup (T7) and, later, for data from a server (CON-8).
 * They mirror the types in plan.ts and units/quantity.ts; extra fields are refused.
 */
import { z } from 'zod';
import { isDiaryDay } from '../shared/diaryDay';
import { isId } from '../shared/id';
import { isInstant } from '../shared/instant';

const id = z.string().refine(isId, 'not an id');
const instant = z.string().refine(isInstant, 'not an instant');
const day = z.string().refine(isDiaryDay, 'not a diary day');
const finite = z.number().finite();
const text = (max: number) => z.string().max(max);
const key = z.string().min(1).max(100);
const meta = { id, userId: id, createdAt: instant, updatedAt: instant, deletedAt: instant.optional() };

const amountSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('exact'), value: finite }),
  z.strictObject({ kind: z.literal('range'), min: finite, max: finite }),
  z.strictObject({ kind: z.literal('atLeast'), min: finite }),
  z.strictObject({ kind: z.literal('upTo'), max: finite }),
]);

const unitSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('g') }),
  z.strictObject({ kind: z.literal('ml') }),
  z.strictObject({ kind: z.literal('piece'), label: text(100), gramsPerPiece: finite.optional() }),
  z.strictObject({ kind: z.literal('household'), id: text(50), label: text(100), grams: finite.optional() }),
]);

export const quantitySchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('amount'), amount: amountSchema, unit: unitSchema }),
  z.strictObject({ kind: z.literal('unlimited') }),
  z.strictObject({ kind: z.literal('unquantified'), text: text(500).optional() }),
]);

const confidence = z.enum(['parsed', 'uncertain', 'missing']);

const optionSchema = z.strictObject({
  key,
  parts: z
    .array(
      z.strictObject({
        foodText: text(500),
        foodId: id.optional(),
        quantity: quantitySchema,
        attributes: z.strictObject({ fatPercent: finite.optional() }).optional(),
      }),
    )
    .max(20),
  constraints: z
    .array(
      z.discriminatedUnion('kind', [
        z.strictObject({ kind: z.literal('maxKcalPerItem'), kcal: finite }),
        z.strictObject({ kind: z.literal('minProteinPerItem'), grams: finite, preferred: z.boolean() }),
        z.strictObject({ kind: z.literal('frequency'), times: finite, per: z.enum(['day', 'week']) }),
        z.strictObject({ kind: z.literal('text'), text: text(500) }),
      ]),
    )
    .max(20),
  note: text(2000).optional(),
  footnote: text(2000).optional(),
  importInfo: z
    .strictObject({
      sourceLine: text(2000),
      page: z.number().int().min(0).max(1000).optional(),
      confidence: z.record(z.string().max(50), confidence),
    })
    .optional(),
  addedOn: day.optional(),
});

const componentSchema = z.strictObject({
  key,
  label: text(200).optional(),
  category: z.enum(['protein', 'carb', 'fat', 'vegetable', 'dairy', 'drink', 'other']).optional(),
  selection: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('chooseOne') }),
    z.strictObject({ kind: z.literal('chooseN'), n: z.number().int() }),
    z.strictObject({ kind: z.literal('free') }),
  ]),
  options: z.array(optionSchema).max(100),
  defaultOptionKey: key.optional(),
});

const mealSchema = z.strictObject({
  key,
  name: text(200),
  optional: z.boolean(),
  allowEatenOut: z.boolean(),
  byPortion: z.boolean().optional(),
  components: z.array(componentSchema).max(50),
});

const dayTemplateSchema = z.strictObject({
  key,
  name: text(200),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7),
  meals: z.array(mealSchema).max(30),
});

const targetSchema = z.strictObject({
  ideal: finite.optional(),
  min: finite.optional(),
  max: finite.optional(),
  source: z.enum(['dietitian', 'manual']),
});

export const planSchema = z.strictObject({ ...meta, name: text(200), archivedAt: instant.optional() });

export const planVersionSchema = z.strictObject({
  ...meta,
  planId: id,
  number: z.number().int().positive(),
  status: z.enum(['draft', 'final']),
  basedOnVersionId: id.optional(),
  source: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('manual') }),
    z.strictObject({ kind: z.literal('import'), blobId: id.optional(), ocrEngineVersion: text(100) }),
  ]),
  instructions: z.array(text(2000)).max(100),
  targets: z.strictObject({
    energyKcal: targetSchema.optional(),
    protein: targetSchema.optional(),
    carbohydrate: targetSchema.optional(),
    fat: targetSchema.optional(),
    fiber: targetSchema.optional(),
  }),
  dayTemplates: z.array(dayTemplateSchema).max(7),
  lockedAt: instant.optional(),
});

export const planActivationSchema = z.strictObject({ ...meta, planVersionId: id.nullable(), effectiveFrom: day });
