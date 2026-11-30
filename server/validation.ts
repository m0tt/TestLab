import { z } from 'zod';
import { ApiError } from './middleware/errors.js';

/** Parses `data` with `schema`, or throws a 400 VALIDATION_ERROR listing every invalid field. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Request validation failed',
      result.error.issues.map((issue) => ({
        field: issue.path.join('.') || undefined,
        message: issue.message,
      })),
    );
  }
  return result.data;
}

/** Parses the `:id` route parameter as a positive integer (400 otherwise). */
export function parseId(params: unknown): number {
  return parse(
    z.object({ id: z.coerce.number().int().positive('Must be a positive integer') }),
    params,
  ).id;
}

/** Rejects a PATCH body with no recognised fields. */
export function nonEmpty<T extends z.ZodObject>(schema: T) {
  return schema.refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: 'Send at least one field to update',
  });
}

// ---- Field rules shared by several endpoints ----

export const emailField = z.email('Must be a valid email address').max(254);

export const passwordField = z
  .string()
  .min(8, 'Must be at least 8 characters')
  .max(128, 'Must be at most 128 characters')
  .regex(/[A-Za-z]/, 'Must contain a letter')
  .regex(/\d/, 'Must contain a digit');

export const nameField = z.string().trim().min(1, 'Is required').max(100);

/** A decimal price with at most two decimal places, e.g. 49.99. */
export const priceField = z
  .number()
  .nonnegative()
  .max(1_000_000)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'At most 2 decimal places');

export const toCents = (price: number) => Math.round(price * 100);
export const toPrice = (cents: number) => cents / 100;
