import bcrypt from 'bcryptjs';
import type { Database } from 'better-sqlite3';
import { TABLES } from './db.js';
import { clearUploads } from './uploads.js';

/**
 * Seed data is fully deterministic: fixed timestamps and a seeded random generator,
 * so every reset produces exactly the same rows and IDs. Tests can rely on that.
 */

export const SEED_PASSWORDS = {
  admin: 'Admin123!',
  user: 'User123!',
} as const;

export const SEED_ACCOUNTS = {
  admin: 'admin@testlab.dev',
  user: 'user@testlab.dev',
  locked: 'locked@testlab.dev',
} as const;

const BASE_TIME = Date.UTC(2026, 0, 1, 9, 0, 0); // 2026-01-01T09:00:00Z
const HOUR = 3_600_000;

function at(hoursAfterBase: number): string {
  return new Date(BASE_TIME + hoursAfterBase * HOUR).toISOString();
}

/** Small seeded PRNG (mulberry32) so the "random" seed data never changes. */
export function createRandom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return { next, int };
}

interface SeedUser {
  email: string;
  firstName: string;
  lastName: string;
  role: 'admin' | 'user';
  locked: boolean;
  password: string;
}

const USERS: SeedUser[] = [
  {
    email: SEED_ACCOUNTS.admin,
    firstName: 'Ada',
    lastName: 'Admin',
    role: 'admin',
    locked: false,
    password: SEED_PASSWORDS.admin,
  },
  {
    email: SEED_ACCOUNTS.user,
    firstName: 'Uma',
    lastName: 'User',
    role: 'user',
    locked: false,
    password: SEED_PASSWORDS.user,
  },
  {
    email: SEED_ACCOUNTS.locked,
    firstName: 'Leo',
    lastName: 'Locked',
    role: 'user',
    locked: true,
    password: SEED_PASSWORDS.user,
  },
  ...[
    ['olivia.brown', 'Olivia', 'Brown'],
    ['liam.smith', 'Liam', 'Smith'],
    ['emma.jones', 'Emma', 'Jones'],
    ['noah.garcia', 'Noah', 'Garcia'],
    ['ava.miller', 'Ava', 'Miller'],
    ['lucas.davis', 'Lucas', 'Davis'],
    ['mia.wilson', 'Mia', 'Wilson'],
    ['ethan.moore', 'Ethan', 'Moore'],
    ['sofia.taylor', 'Sofia', 'Taylor'],
  ].map(([handle, firstName, lastName]) => ({
    email: `${handle}@testlab.dev`,
    firstName,
    lastName,
    role: 'user' as const,
    locked: false,
    password: SEED_PASSWORDS.user,
  })),
];

const PRODUCT_NAMES: Record<string, string[]> = {
  Electronics: [
    'Wireless Headphones',
    'Bluetooth Speaker',
    'USB-C Hub',
    'Mechanical Keyboard',
    'Gaming Mouse',
    '27" Monitor',
    'Webcam HD',
    'Smart Watch',
    'Portable Charger',
    'Noise-Cancelling Earbuds',
  ],
  Books: [
    'Clean Code Habits',
    'Testing in Practice',
    'The Pragmatic Tester',
    'Automation Patterns',
    'API Design Basics',
    'Learning TypeScript',
    'Debugging Stories',
    'Refactoring Notes',
    'Agile Field Guide',
    'Selenium Cookbook',
  ],
  Home: [
    'Ceramic Mug',
    'Desk Lamp',
    'Plant Pot',
    'Wall Clock',
    'Throw Blanket',
    'Coffee Grinder',
    'Cutting Board',
    'Glass Teapot',
    'Storage Basket',
    'Scented Candle',
  ],
  Clothing: [
    'Cotton T-Shirt',
    'Hoodie',
    'Denim Jacket',
    'Running Socks',
    'Baseball Cap',
    'Wool Scarf',
    'Rain Jacket',
    'Chino Trousers',
    'Knitted Beanie',
    'Canvas Sneakers',
  ],
  Sports: [
    'Yoga Mat',
    'Water Bottle',
    'Resistance Bands',
    'Jump Rope',
    'Dumbbell Set',
    'Tennis Balls',
    'Cycling Gloves',
    'Foam Roller',
    'Gym Bag',
    'Fitness Tracker',
  ],
};

export const PRODUCT_CATEGORIES = Object.keys(PRODUCT_NAMES);

const ORDER_COUNT = 20;
const CITIES = [
  ['Warsaw', '00-001', 'Poland'],
  ['Berlin', '10115', 'Germany'],
  ['London', 'SW1A 1AA', 'United Kingdom'],
  ['Paris', '75001', 'France'],
  ['Madrid', '28001', 'Spain'],
] as const;
const STREETS = ['Main St', 'Oak Ave', 'Station Rd', 'River Lane', 'Market Sq'];
const STATUSES = ['pending', 'paid', 'shipped', 'cancelled'] as const;

// bcrypt is slow on purpose; hash each distinct password once per process so resets stay fast.
const hashCache = new Map<string, string>();
function hashPassword(password: string): string {
  let hash = hashCache.get(password);
  if (!hash) {
    hash = bcrypt.hashSync(password, 10);
    hashCache.set(password, hash);
  }
  return hash;
}

export interface SeedCounts {
  users: number;
  products: number;
  orders: number;
  orderItems: number;
}

export function isEmpty(db: Database): boolean {
  const row = db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number };
  return row.n === 0;
}

/**
 * Wipes every table, resets auto-increment IDs and inserts the seed data in one transaction,
 * then deletes the stored uploads (the seed has no files).
 */
export function resetDatabase(db: Database): SeedCounts {
  const run = db.transaction((): SeedCounts => {
    for (const table of TABLES) db.prepare(`DELETE FROM ${table}`).run();
    db.prepare('DELETE FROM sqlite_sequence').run();

    const random = createRandom(42);

    const insertUser = db.prepare(`
      INSERT INTO users (email, password_hash, first_name, last_name, role, is_locked,
                         failed_login_attempts, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    USERS.forEach((u, i) => {
      const created = at(i * 24);
      insertUser.run(
        u.email,
        hashPassword(u.password),
        u.firstName,
        u.lastName,
        u.role,
        u.locked ? 1 : 0,
        u.locked ? 3 : 0,
        created,
        created,
      );
    });

    const insertProduct = db.prepare(`
      INSERT INTO products (sku, name, description, category, price_cents, stock, rating, image,
                            created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const productPrices: number[] = [];
    let productIndex = 0;
    for (const [category, names] of Object.entries(PRODUCT_NAMES)) {
      for (const name of names) {
        productIndex += 1;
        const priceCents = random.int(5, 300) * 100 - 1; // e.g. 49.99
        // Every 7th product is out of stock, so the `inStock` filter has something to hide.
        const stock = productIndex % 7 === 0 ? 0 : random.int(1, 120);
        const rating = Math.round((3 + random.next() * 2) * 10) / 10;
        const created = at(productIndex * 6);
        insertProduct.run(
          `${category.slice(0, 3).toUpperCase()}-${String(productIndex).padStart(4, '0')}`,
          name,
          `${name} from the TestLab ${category.toLowerCase()} range. Practice data, not a real product.`,
          category,
          priceCents,
          stock,
          rating,
          `/img/products/${category.toLowerCase()}.svg`,
          created,
          created,
        );
        productPrices.push(priceCents);
      }
    }

    const insertOrder = db.prepare(`
      INSERT INTO orders (user_id, status, shipping_name, shipping_address, shipping_city,
                          shipping_zip, shipping_country, total_cents, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertItem = db.prepare(`
      INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents)
      VALUES (?, ?, ?, ?)`);
    const updateTotal = db.prepare('UPDATE orders SET total_cents = ? WHERE id = ?');

    let orderItems = 0;
    for (let i = 0; i < ORDER_COUNT; i += 1) {
      // user@testlab.dev (id 2) owns the first 6 orders so the order-history page has data;
      // the rest go to the other unlocked regular users (ids 4..12).
      const userId = i < 6 ? 2 : 4 + ((i - 6) % (USERS.length - 3));
      const user = USERS[userId - 1];
      const [city, zip, country] = CITIES[i % CITIES.length];
      const status = STATUSES[i % STATUSES.length];
      const created = at(24 * 30 + i * 36);
      const orderId = insertOrder.run(
        userId,
        status,
        `${user.firstName} ${user.lastName}`,
        `${random.int(1, 199)} ${STREETS[i % STREETS.length]}`,
        city,
        zip,
        country,
        0,
        created,
        created,
      ).lastInsertRowid as number;

      const productIds = new Set<number>();
      const itemCount = random.int(1, 4);
      while (productIds.size < itemCount) productIds.add(random.int(1, productPrices.length));

      let total = 0;
      for (const productId of productIds) {
        const quantity = random.int(1, 3);
        const unitPrice = productPrices[productId - 1];
        insertItem.run(orderId, productId, quantity, unitPrice);
        total += quantity * unitPrice;
        orderItems += 1;
      }
      updateTotal.run(total, orderId);
    }

    return {
      users: USERS.length,
      products: productPrices.length,
      orders: ORDER_COUNT,
      orderItems,
    };
  });

  const counts = run();
  clearUploads();
  return counts;
}
