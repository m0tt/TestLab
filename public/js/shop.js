/**
 * Shared by the Mini shop pages: the cart in localStorage, money formatting, the product
 * loader and the checkout trail at the top of each shop page.
 *
 * The cart is `localStorage['testlab.cart']`: a JSON array of `{ productId, quantity }`.
 * Only IDs and quantities are stored; names, prices and stock are always read fresh from the API.
 */
import { api } from './api.js';
import { h } from './ui.js';

export const CART_KEY = 'testlab.cart';
/** The API accepts at most 20 lines per order and 99 of each product. */
export const MAX_LINES = 20;
export const MAX_QUANTITY = 99;
export const CATEGORIES = ['Electronics', 'Books', 'Home', 'Clothing', 'Sports'];

/** A line's price in whole cents, so totals match the server's sum exactly (0 if unknown). */
export const lineCents = (product, quantity) =>
  product ? Math.round(product.price * 100) * quantity : 0;

/** The cart's total in cents, from fresh product data. */
export const cartTotalCents = (lines, products) =>
  lines.reduce((sum, line) => sum + lineCents(products.get(line.productId), line.quantity), 0);

const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = (value) => moneyFormat.format(value);

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});
export const formatDate = (iso) => `${dateFormat.format(new Date(iso))} UTC`;

const isQuantity = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_QUANTITY;

/** Reads the cart, dropping anything malformed (hand-edited storage, old formats). */
export function readCart() {
  let raw;
  try {
    raw = JSON.parse(localStorage.getItem(CART_KEY) ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  return raw.filter((line) => {
    const ok =
      line &&
      Number.isInteger(line.productId) &&
      line.productId > 0 &&
      isQuantity(line.quantity) &&
      !seen.has(line.productId);
    if (ok) seen.add(line.productId);
    return ok;
  });
}

function writeCart(lines) {
  if (lines.length) localStorage.setItem(CART_KEY, JSON.stringify(lines));
  else localStorage.removeItem(CART_KEY);
  updateCartCount();
}

export const cartCount = () => readCart().reduce((sum, line) => sum + line.quantity, 0);
export const quantityInCart = (productId) =>
  readCart().find((line) => line.productId === productId)?.quantity ?? 0;

/**
 * Adds `quantity` of a product, capped at `stock` (and 99). Returns `{ added, quantity }` or
 * `{ error }` when nothing could be added.
 */
export function addToCart(productId, quantity, stock) {
  const lines = readCart();
  const line = lines.find((l) => l.productId === productId);
  const limit = Math.min(stock, MAX_QUANTITY);
  const current = line?.quantity ?? 0;
  if (stock <= 0) return { error: 'This product is out of stock.' };
  if (!line && lines.length >= MAX_LINES) {
    return { error: `An order holds at most ${MAX_LINES} different products.` };
  }
  if (current >= limit) {
    return { error: `You already have all ${limit} available in your cart.` };
  }
  const next = Math.min(current + quantity, limit);
  if (line) line.quantity = next;
  else lines.push({ productId, quantity: next });
  writeCart(lines);
  return { added: next - current, quantity: next };
}

export function setQuantity(productId, quantity) {
  writeCart(
    readCart().map((line) => (line.productId === productId ? { ...line, quantity } : line)),
  );
}

export function removeFromCart(productId) {
  writeCart(readCart().filter((line) => line.productId !== productId));
}

export function clearCart() {
  writeCart([]);
}

/** Loads every product (all pages) into a Map by ID, so the cart can show fresh data. */
export async function loadProducts() {
  const products = new Map();
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const { data, pagination } = await api.get(`/api/products?limit=100&page=${page}`);
    for (const product of data) products.set(product.id, product);
    pages = pagination.totalPages;
  }
  return products;
}

/** The product image, decorative: the name is always next to it. */
export const productImage = (product, className) =>
  h('img', { src: product.image, alt: '', class: className, width: 400, height: 300 });

let countEl;

function updateCartCount() {
  if (!countEl?.isConnected) return;
  const count = cartCount();
  countEl.textContent = String(count);
  countEl.dataset.state = count ? 'filled' : 'empty';
}

const STEPS = [
  { key: 'products', label: 'Products', href: '/pages/shop.html' },
  { key: 'cart', label: 'Cart', href: '/pages/cart.html' },
  { key: 'checkout', label: 'Checkout', href: '/pages/checkout.html' },
  { key: 'confirmation', label: 'Confirmation' },
];

/**
 * Fills the shop's trail (`<nav data-hook="trail">`): the four steps of buying, with the
 * current one marked `aria-current="step"`, the cart count, and a link to the order history.
 */
export function renderTrail(nav, current) {
  countEl = h('span', { class: 'trail-count', dataset: { testid: 'cart-count' } });
  const steps = STEPS.map((step) => {
    const here = step.key === current;
    const content = [h('span', { class: 'trail-label' }, step.label)];
    if (step.key === 'cart') content.push(' ', countEl);
    const testid = `shop-step-${step.key}`;
    return h(
      'li',
      { 'data-state': here ? 'current' : null },
      step.href && !here
        ? h('a', { href: step.href, dataset: { testid } }, content)
        : h('span', { 'aria-current': here ? 'step' : null, dataset: { testid } }, content),
    );
  });
  const history = h(
    'a',
    {
      href: '/pages/orders.html',
      class: 'trail-history',
      'aria-current': current === 'orders' ? 'page' : null,
      dataset: { testid: 'shop-orders-link' },
    },
    'Your orders',
  );
  nav.setAttribute('aria-label', 'Shop');
  nav.replaceChildren(h('ol', { class: 'trail-steps' }, steps), history);
  updateCartCount();
}

/** A cart line's problem when the shop can't supply it any more (or not that many). */
export function stockProblem(product, quantity) {
  if (!product) return 'This product is no longer sold. Remove it to check out.';
  if (product.stock === 0) return 'Out of stock now. Remove it to check out.';
  if (product.stock < quantity) return `Only ${product.stock} in stock now.`;
  return '';
}
