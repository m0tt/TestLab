import { z } from 'zod';
import type { Response } from 'express';

/** Helpers shared by the paginated list endpoints (`GET /users`, `/products`, `/orders`). */

/** Maps each allowed camelCase sort field to its SQL column. */
export type SortColumns = Record<string, string>;

/**
 * Builds the query schema for a list endpoint: `page` (default 1), `limit` (default 10, max 100),
 * `sort` (`field` ascending or `-field` descending, from `columns` only), plus any extra filters.
 */
export function listQuery<S extends z.ZodRawShape>(columns: SortColumns, extra: S) {
  const fields = Object.keys(columns);
  const sortOptions = [...fields, ...fields.map((f) => `-${f}`)];
  return z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sort: z
      .string()
      .refine((s) => sortOptions.includes(s), `Must be one of: ${sortOptions.join(', ')}`)
      .default('id'),
    ...extra,
  });
}

/** Turns a validated `sort` value into an ORDER BY clause, with `id` as a stable tie-breaker. */
export function orderBy(sort: string, columns: SortColumns): string {
  const descending = sort.startsWith('-');
  const column = columns[descending ? sort.slice(1) : sort];
  return `ORDER BY ${column} ${descending ? 'DESC' : 'ASC'}, id ASC`;
}

/** `?q=` free-text search; an empty or blank value counts as no search. */
export const searchQuery = z
  .string()
  .trim()
  .max(100)
  .optional()
  .transform((v) => v || undefined);

/** `?inStock=true|false` style boolean query parameter. */
export const booleanQuery = z
  .enum(['true', 'false'], 'Must be true or false')
  .transform((v) => v === 'true');

/** A case-insensitive "contains" LIKE pattern; use with `ESCAPE '\'`. */
export function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export function sendPage<T>(
  res: Response,
  data: T[],
  { page, limit, total }: { page: number; limit: number; total: number },
) {
  res.set('X-Total-Count', String(total));
  res.json({ data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}
