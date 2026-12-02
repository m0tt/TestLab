import { startPage } from '/js/app.js';
import {
  cartTotalCents,
  clearCart,
  loadProducts,
  MAX_QUANTITY,
  money,
  lineCents,
  productImage,
  quantityInCart,
  readCart,
  removeFromCart,
  renderTrail,
  setQuantity,
  stockProblem,
} from '/js/shop.js';
import { h, toast } from '/js/ui.js';

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    renderTrail($('trail'), 'cart');
    const cart = $('cart');
    let products = new Map();
    /** The rendered rows, by product ID, so a change updates them in place. */
    const rows = new Map();
    let summary;

    function emptyState() {
      return [
        h(
          'p',
          { class: 'empty', dataset: { testid: 'cart-empty' } },
          'Your cart is empty. Add something from the product list to get started.',
        ),
        h(
          'a',
          { href: '/pages/shop.html', class: 'btn', dataset: { testid: 'cart-browse' } },
          'Browse products',
        ),
      ];
    }

    const warning = (productId, problem) =>
      problem
        ? h(
            'p',
            {
              class: 'line-warning',
              'data-state': 'warn',
              dataset: { testid: `cart-line-warning-${productId}` },
            },
            problem,
          )
        : null;

    /** Brings the item count and total up to date. */
    function updateSummary() {
      const lines = readCart();
      if (lines.length === 0) {
        render();
        return;
      }
      const items = lines.reduce((sum, line) => sum + line.quantity, 0);
      summary.items.textContent = `${items} ${items === 1 ? 'item' : 'items'}`;
      summary.total.textContent = money(cartTotalCents(lines, products) / 100);
    }

    /**
     * Changes are applied to the rows in place, never by rebuilding the table: a quantity is
     * committed on blur, and a rebuild between mousedown and mouseup would swallow the click
     * that caused the blur.
     */
    function removeLine(productId, name) {
      removeFromCart(productId);
      rows.get(productId)?.tr.remove();
      rows.delete(productId);
      toast(`Removed ${name} from your cart.`);
      updateSummary();
    }

    function setLine(productId, quantity) {
      setQuantity(productId, quantity);
      const product = products.get(productId);
      const row = rows.get(productId);
      row.total.textContent = product ? money(lineCents(product, quantity) / 100) : '–';
      row.warning?.remove();
      row.warning = warning(productId, stockProblem(product, quantity));
      if (row.warning) row.remove.before(row.warning);
      updateSummary();
    }

    function row(line) {
      const product = products.get(line.productId);
      const name = product?.name ?? `Product ${line.productId}`;
      const input = h('input', {
        type: 'number',
        class: 'qty-input',
        inputmode: 'numeric',
        min: 0,
        max: MAX_QUANTITY,
        value: line.quantity,
        'aria-label': `Quantity of ${name}`,
        dataset: { testid: `cart-quantity-${line.productId}` },
      });
      // Browsers fire change on blur and on Enter.
      input.addEventListener('change', () => {
        const n = Number(input.value);
        if (input.value.trim() === '' || !Number.isInteger(n) || n < 0 || n > MAX_QUANTITY) {
          input.value = String(quantityInCart(line.productId));
          toast(`Enter a whole number from 0 to ${MAX_QUANTITY}.`, { tone: 'error' });
        } else if (n === 0) {
          removeLine(line.productId, name);
        } else {
          setLine(line.productId, n);
        }
      });
      const remove = h(
        'button',
        {
          type: 'button',
          class: 'btn btn-quiet btn-small',
          dataset: { testid: `cart-remove-${line.productId}` },
          on: { click: () => removeLine(line.productId, name) },
        },
        'Remove',
        h('span', { class: 'visually-hidden' }, ` ${name}`),
      );
      const lineWarning = warning(line.productId, stockProblem(product, line.quantity));
      const total = h(
        'td',
        { class: 'num', dataset: { testid: `cart-line-total-${line.productId}` } },
        product ? money(lineCents(product, line.quantity) / 100) : '–',
      );
      const tr = h(
        'tr',
        { dataset: { testid: `cart-line-${line.productId}` } },
        h(
          'td',
          {},
          h(
            'div',
            { class: 'line-product' },
            product ? productImage(product, 'line-image') : null,
            h(
              'div',
              { class: 'line-name' },
              product
                ? h(
                    'a',
                    {
                      href: `/pages/product.html?id=${product.id}`,
                      dataset: { testid: `cart-line-link-${line.productId}` },
                    },
                    name,
                  )
                : h('span', {}, name),
              lineWarning,
              remove,
            ),
          ),
        ),
        h('td', { class: 'num unit' }, product ? money(product.price) : '–'),
        h('td', {}, input),
        total,
      );
      rows.set(line.productId, { tr, total, remove, warning: lineWarning });
      return tr;
    }

    function render() {
      rows.clear();
      const lines = readCart();
      if (lines.length === 0) {
        cart.replaceChildren(...emptyState());
        return;
      }
      summary = {
        items: h('span', { dataset: { testid: 'cart-items' } }),
        total: h('span', { class: 'num cart-total', dataset: { testid: 'cart-total' } }),
      };
      cart.replaceChildren(
        h(
          'div',
          { class: 'table-wrap' },
          h(
            'table',
            { class: 'table cart-table', dataset: { testid: 'cart-table' } },
            h('caption', { class: 'visually-hidden' }, 'Products in your cart'),
            h(
              'thead',
              {},
              h(
                'tr',
                {},
                h('th', { scope: 'col' }, 'Product'),
                h('th', { scope: 'col', class: 'num unit' }, 'Price'),
                h('th', { scope: 'col' }, 'Quantity'),
                h('th', { scope: 'col', class: 'num' }, 'Total'),
              ),
            ),
            h('tbody', {}, lines.map(row)),
          ),
        ),
        h(
          'p',
          { class: 'cart-summary' },
          h('span', {}, 'Order total, ', summary.items),
          summary.total,
        ),
        h(
          'div',
          { class: 'form-actions' },
          h(
            'a',
            { href: '/pages/checkout.html', class: 'btn', dataset: { testid: 'cart-checkout' } },
            'Go to checkout',
          ),
          h(
            'a',
            {
              href: '/pages/shop.html',
              class: 'btn btn-quiet',
              dataset: { testid: 'cart-continue' },
            },
            'Keep shopping',
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-quiet',
              dataset: { testid: 'cart-clear' },
              on: {
                click: () => {
                  clearCart();
                  toast('Your cart is empty now.');
                  render();
                },
              },
            },
            'Empty the cart',
          ),
        ),
      );
      updateSummary();
    }

    if (readCart().length === 0) {
      render();
      cart.removeAttribute('aria-busy');
      return undefined;
    }
    return loadProducts()
      .then((map) => {
        products = map;
        render();
      })
      .catch((err) => {
        cart.replaceChildren(
          h(
            'p',
            { class: 'notice', 'data-tone': 'error' },
            `Your cart could not be loaded: ${err.message}`,
          ),
        );
      })
      .finally(() => cart.removeAttribute('aria-busy'));
  },
});
