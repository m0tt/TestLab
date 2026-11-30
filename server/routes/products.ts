import { Router } from 'express';
import type { Database } from 'better-sqlite3';
import { z } from 'zod';
import {
  booleanQuery,
  likePattern,
  listQuery,
  orderBy,
  searchQuery,
  sendPage,
} from '../listing.js';
import { ApiError } from '../middleware/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { PRODUCT_CATEGORIES } from '../seed.js';
import { nonEmpty, parse, parseId, priceField, toCents, toPrice } from '../validation.js';

/**
 * `/api/products`: reads are public, writes need an admin.
 * GET responses carry an ETag (Express adds it to every JSON response); sending it back in
 * `If-None-Match` answers 304 Not Modified while the data is unchanged.
 */

interface ProductRow {
  id: number;
  sku: string;
  name: string;
  description: string;
  category: string;
  price_cents: number;
  stock: number;
  rating: number;
  image: string;
  created_at: string;
  updated_at: string;
}

const SORT_COLUMNS = {
  id: 'id',
  name: 'name',
  price: 'price_cents',
  rating: 'rating',
  createdAt: 'created_at',
};

const category = z.enum(PRODUCT_CATEGORIES, `Must be one of: ${PRODUCT_CATEGORIES.join(', ')}`);

const listSchema = listQuery(SORT_COLUMNS, {
  q: searchQuery,
  category: category.optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  inStock: booleanQuery.optional(),
});

const productSchema = z.object({
  sku: z
    .string()
    .trim()
    .regex(/^[A-Z0-9-]{3,20}$/, 'Must be 3-20 characters: A-Z, 0-9 and dashes'),
  name: z.string().trim().min(1, 'Is required').max(200),
  description: z.string().trim().max(2000).default(''),
  category,
  price: priceField,
  stock: z.number().int().nonnegative(),
  rating: z.number().min(0).max(5).default(0),
  image: z.string().trim().min(1).max(500).optional(),
});

/** PATCH accepts any subset of the fields, without the defaults that PUT/POST apply. */
const patchSchema = nonEmpty(
  productSchema
    .extend({ description: z.string().trim().max(2000), rating: z.number().min(0).max(5) })
    .partial(),
);

type ProductInput = z.infer<typeof productSchema>;

function toProduct(row: ProductRow) {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    category: row.category,
    price: toPrice(row.price_cents),
    stock: row.stock,
    inStock: row.stock > 0,
    rating: row.rating,
    image: row.image,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const defaultImage = (cat: string) => `/img/products/${cat.toLowerCase()}.svg`;

export function createProductsRouter(db: Database) {
  const router = Router();
  const adminOnly = [requireAuth(db), requireRole('admin')];

  function getProduct(id: number): ProductRow {
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as ProductRow | undefined;
    if (!row) throw new ApiError(404, 'NOT_FOUND', `Product ${id} not found`);
    return row;
  }

  function assertSkuFree(sku: string, exceptId?: number) {
    const other = db.prepare('SELECT id FROM products WHERE sku = ?').get(sku) as
      { id: number } | undefined;
    if (other && other.id !== exceptId) {
      throw new ApiError(409, 'SKU_TAKEN', `A product with SKU ${sku} already exists`, [
        { field: 'sku', message: 'Already in use' },
      ]);
    }
  }

  function saveProduct(id: number, p: ProductInput & { image: string }): ProductRow {
    db.prepare(
      `UPDATE products SET sku = ?, name = ?, description = ?, category = ?, price_cents = ?,
         stock = ?, rating = ?, image = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      p.sku,
      p.name,
      p.description,
      p.category,
      toCents(p.price),
      p.stock,
      p.rating,
      p.image,
      new Date().toISOString(),
      id,
    );
    return getProduct(id);
  }

  router.get('/products', (req, res) => {
    const query = parse(listSchema, req.query);
    const { page, limit, sort, q, minPrice, maxPrice, inStock } = query;
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      throw new ApiError(422, 'INVALID_PRICE_RANGE', 'minPrice must not be greater than maxPrice', [
        { field: 'minPrice', message: 'Must be less than or equal to maxPrice' },
      ]);
    }

    const conditions: string[] = [];
    if (q) conditions.push(`(name LIKE @q ESCAPE '\\' OR sku LIKE @q ESCAPE '\\')`);
    if (query.category) conditions.push('category = @category');
    if (minPrice !== undefined) conditions.push('price_cents >= @minCents');
    if (maxPrice !== undefined) conditions.push('price_cents <= @maxCents');
    if (inStock !== undefined) conditions.push(inStock ? 'stock > 0' : 'stock = 0');
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const params = {
      q: q ? likePattern(q) : undefined,
      category: query.category,
      minCents: minPrice === undefined ? undefined : toCents(minPrice),
      maxCents: maxPrice === undefined ? undefined : toCents(maxPrice),
      limit,
      offset: (page - 1) * limit,
    };
    const { total } = db.prepare(`SELECT COUNT(*) AS total FROM products ${where}`).get(params) as {
      total: number;
    };
    const rows = db
      .prepare(
        `SELECT * FROM products ${where} ${orderBy(sort, SORT_COLUMNS)} LIMIT @limit OFFSET @offset`,
      )
      .all(params) as ProductRow[];
    sendPage(res, rows.map(toProduct), { page, limit, total });
  });

  router.get('/products/:id', (req, res) => {
    res.json(toProduct(getProduct(parseId(req.params))));
  });

  router.post('/products', ...adminOnly, (req, res) => {
    const body = parse(productSchema, req.body);
    assertSkuFree(body.sku);
    const now = new Date().toISOString();
    const { lastInsertRowid } = db
      .prepare(
        `INSERT INTO products (sku, name, description, category, price_cents, stock, rating, image,
                               created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        body.sku,
        body.name,
        body.description,
        body.category,
        toCents(body.price),
        body.stock,
        body.rating,
        body.image ?? defaultImage(body.category),
        now,
        now,
      );
    res
      .status(201)
      .location(`/api/products/${lastInsertRowid}`)
      .json(toProduct(getProduct(Number(lastInsertRowid))));
  });

  router.put('/products/:id', ...adminOnly, (req, res) => {
    const id = getProduct(parseId(req.params)).id;
    const body = parse(productSchema, req.body);
    assertSkuFree(body.sku, id);
    res.json(
      toProduct(saveProduct(id, { ...body, image: body.image ?? defaultImage(body.category) })),
    );
  });

  router.patch('/products/:id', ...adminOnly, (req, res) => {
    const current = toProduct(getProduct(parseId(req.params)));
    const changes = parse(patchSchema, req.body);
    if (changes.sku) assertSkuFree(changes.sku, current.id);
    res.json(toProduct(saveProduct(current.id, { ...current, ...changes })));
  });

  /** A product that appears in any order cannot be deleted, so order history stays intact. */
  router.delete('/products/:id', ...adminOnly, (req, res) => {
    const { id } = getProduct(parseId(req.params));
    const used = db.prepare('SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1').get(id);
    if (used) {
      throw new ApiError(
        409,
        'PRODUCT_IN_USE',
        `Product ${id} is part of an order and cannot be deleted`,
      );
    }
    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    res.status(204).end();
  });

  return router;
}
