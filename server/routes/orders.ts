import { Router } from 'express';
import type { Database } from 'better-sqlite3';
import { z } from 'zod';
import type { UserRow } from '../auth.js';
import { listQuery, orderBy, sendPage } from '../listing.js';
import { ApiError, type ErrorDetail } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { parse, parseId, toPrice } from '../validation.js';

/**
 * `/api/orders`: needs a login. Users see and change only their own orders; admins see all.
 *
 * Status flow: pending → paid → shipped, and pending/paid → cancelled.
 * Paying is done by the owner or an admin, shipping by an admin only. Any other change
 * answers 409 INVALID_STATUS_TRANSITION. Cancelling puts the items back in stock.
 */

const STATUSES = ['pending', 'paid', 'shipped', 'cancelled'] as const;
type Status = (typeof STATUSES)[number];

const TRANSITIONS: Record<Status, Status[]> = {
  pending: ['paid', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: [],
  cancelled: [],
};
const ADMIN_ONLY_STATUSES: Status[] = ['shipped'];

interface OrderRow {
  id: number;
  user_id: number;
  status: Status;
  shipping_name: string;
  shipping_address: string;
  shipping_city: string;
  shipping_zip: string;
  shipping_country: string;
  total_cents: number;
  created_at: string;
  updated_at: string;
}

interface ItemRow {
  order_id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  unit_price_cents: number;
}

const SORT_COLUMNS = { id: 'id', createdAt: 'created_at', total: 'total_cents' };

const status = z.enum(STATUSES, `Must be one of: ${STATUSES.join(', ')}`);

const listSchema = listQuery(SORT_COLUMNS, { status: status.optional() });

const shippingText = z.string().trim().min(1, 'Is required').max(200);

const createSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1, 'Add at least one item')
    .max(20, 'At most 20 items')
    .superRefine((items, ctx) => {
      const seen = new Set<number>();
      items.forEach((item, i) => {
        if (seen.has(item.productId)) {
          ctx.addIssue({
            code: 'custom',
            path: [i, 'productId'],
            message: 'Product is already in this order; increase its quantity instead',
          });
        }
        seen.add(item.productId);
      });
    }),
  shipping: z.object({
    name: shippingText,
    address: shippingText,
    city: shippingText,
    zip: z.string().trim().min(1, 'Is required').max(20),
    country: shippingText,
  }),
});

const statusSchema = z.object({ status });

function toOrder(row: OrderRow, items: ItemRow[]) {
  return {
    id: row.id,
    userId: row.user_id,
    status: row.status,
    total: toPrice(row.total_cents),
    shipping: {
      name: row.shipping_name,
      address: row.shipping_address,
      city: row.shipping_city,
      zip: row.shipping_zip,
      country: row.shipping_country,
    },
    items: items.map((item) => ({
      productId: item.product_id,
      productName: item.product_name,
      quantity: item.quantity,
      unitPrice: toPrice(item.unit_price_cents),
      lineTotal: toPrice(item.quantity * item.unit_price_cents),
    })),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createOrdersRouter(db: Database) {
  const router = Router();
  router.use('/orders', requireAuth(db));

  /** Loads orders with their items (one query for all items) in the given order. */
  function withItems(rows: OrderRow[]) {
    if (rows.length === 0) return [];
    const items = db
      .prepare(
        `SELECT oi.order_id, oi.product_id, p.name AS product_name, oi.quantity, oi.unit_price_cents
         FROM order_items oi JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id IN (${rows.map(() => '?').join(', ')})
         ORDER BY oi.id`,
      )
      .all(...rows.map((r) => r.id)) as ItemRow[];
    return rows.map((row) =>
      toOrder(
        row,
        items.filter((item) => item.order_id === row.id),
      ),
    );
  }

  const findOrder = (id: number) =>
    db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as OrderRow | undefined;

  /** 404 if the order doesn't exist, 403 if it belongs to someone else and the user isn't an admin. */
  function getAccessibleOrder(id: number, user: UserRow): OrderRow {
    const order = findOrder(id);
    if (!order) throw new ApiError(404, 'NOT_FOUND', `Order ${id} not found`);
    if (order.user_id !== user.id && user.role !== 'admin') {
      throw new ApiError(403, 'FORBIDDEN', 'This order belongs to another user');
    }
    return order;
  }

  /** Validates and applies a status change; cancelling returns the items to stock. */
  const changeStatus = db.transaction((order: OrderRow, next: Status, user: UserRow) => {
    if (ADMIN_ONLY_STATUSES.includes(next) && user.role !== 'admin') {
      throw new ApiError(403, 'FORBIDDEN', `Only an admin can mark an order as ${next}`);
    }
    if (!TRANSITIONS[order.status].includes(next)) {
      throw new ApiError(
        409,
        'INVALID_STATUS_TRANSITION',
        `Cannot change an order from ${order.status} to ${next}`,
        [
          {
            field: 'status',
            message: `Allowed from ${order.status}: ${TRANSITIONS[order.status].join(', ') || 'none'}`,
          },
        ],
      );
    }
    const now = new Date().toISOString();
    if (next === 'cancelled') {
      db.prepare(
        `UPDATE products SET stock = stock + oi.quantity, updated_at = @now
         FROM (SELECT product_id, quantity FROM order_items WHERE order_id = @id) AS oi
         WHERE products.id = oi.product_id`,
      ).run({ id: order.id, now });
    }
    db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(
      next,
      now,
      order.id,
    );
    return findOrder(order.id)!;
  });

  /** Checks stock, snapshots prices, reduces stock and stores the order, all or nothing. */
  const placeOrder = db.transaction((user: UserRow, body: z.infer<typeof createSchema>) => {
    const getProduct = db.prepare('SELECT id, name, price_cents, stock FROM products WHERE id = ?');
    const problems: ErrorDetail[] = [];
    const lines = body.items.map((item, i) => {
      const product = getProduct.get(item.productId) as
        { id: number; name: string; price_cents: number; stock: number } | undefined;
      if (!product) {
        problems.push({
          field: `items.${i}.productId`,
          message: `Product ${item.productId} does not exist`,
        });
      } else if (product.stock < item.quantity) {
        problems.push({
          field: `items.${i}.quantity`,
          message: `Only ${product.stock} of "${product.name}" in stock`,
        });
      }
      return { ...item, unitPriceCents: product?.price_cents ?? 0 };
    });
    if (problems.length) {
      throw new ApiError(422, 'UNPROCESSABLE_ORDER', 'The order cannot be fulfilled', problems);
    }

    const now = new Date().toISOString();
    const total = lines.reduce((sum, line) => sum + line.quantity * line.unitPriceCents, 0);
    const { name, address, city, zip, country } = body.shipping;
    const orderId = Number(
      db
        .prepare(
          `INSERT INTO orders (user_id, status, shipping_name, shipping_address, shipping_city,
                               shipping_zip, shipping_country, total_cents, created_at, updated_at)
           VALUES (?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(user.id, name, address, city, zip, country, total, now, now).lastInsertRowid,
    );
    const insertItem = db.prepare(
      'INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents) VALUES (?, ?, ?, ?)',
    );
    const reduceStock = db.prepare(
      'UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?',
    );
    for (const line of lines) {
      insertItem.run(orderId, line.productId, line.quantity, line.unitPriceCents);
      reduceStock.run(line.quantity, now, line.productId);
    }
    return findOrder(orderId)!;
  });

  router.get('/orders', (req, res) => {
    const query = parse(listSchema, req.query);
    const { page, limit, sort } = query;
    const user = req.user!;

    const conditions: string[] = [];
    if (user.role !== 'admin') conditions.push('user_id = @userId');
    if (query.status) conditions.push('status = @status');
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const params = { userId: user.id, status: query.status, limit, offset: (page - 1) * limit };

    const { total } = db.prepare(`SELECT COUNT(*) AS total FROM orders ${where}`).get(params) as {
      total: number;
    };
    const rows = db
      .prepare(
        `SELECT * FROM orders ${where} ${orderBy(sort, SORT_COLUMNS)} LIMIT @limit OFFSET @offset`,
      )
      .all(params) as OrderRow[];
    sendPage(res, withItems(rows), { page, limit, total });
  });

  router.get('/orders/:id', (req, res) => {
    const order = getAccessibleOrder(parseId(req.params), req.user!);
    res.json(withItems([order])[0]);
  });

  router.post('/orders', (req, res) => {
    const body = parse(createSchema, req.body);
    const order = placeOrder(req.user!, body);
    res
      .status(201)
      .location(`/api/orders/${order.id}`)
      .json(withItems([order])[0]);
  });

  router.post('/orders/:id/cancel', (req, res) => {
    const order = getAccessibleOrder(parseId(req.params), req.user!);
    res.json(withItems([changeStatus(order, 'cancelled', req.user!)])[0]);
  });

  router.patch('/orders/:id/status', (req, res) => {
    const order = getAccessibleOrder(parseId(req.params), req.user!);
    const { status: next } = parse(statusSchema, req.body);
    res.json(withItems([changeStatus(order, next, req.user!)])[0]);
  });

  return router;
}
