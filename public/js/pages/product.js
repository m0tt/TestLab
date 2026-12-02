import { api, ApiRequestError } from '/js/api.js';
import { startPage } from '/js/app.js';
import '/js/components/tl-rating.js';
import { setFieldError, setNotice } from '/js/forms.js';
import { addToCart, money, MAX_QUANTITY, quantityInCart, renderTrail } from '/js/shop.js';
import { h } from '/js/ui.js';

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    renderTrail($('trail'), 'products');
    const detail = $('detail');
    const image = $('image');
    const title = $('title');
    const quantity = $('quantity');
    const quantityError = $('quantity-error');
    const add = $('add');
    const inCart = $('in-cart');
    const result = $('result');
    const error = $('error');
    const back = $('back');
    const decrease = $('decrease');
    const increase = $('increase');
    const form = $('form');
    // Filled once the product loads; looked up now, because Hard mode removes data-hook.
    const fields = {
      category: $('category'),
      description: $('description'),
      price: $('price'),
      sku: $('sku'),
      stock: $('stock'),
      rating: $('rating'),
      ratingValue: $('rating-value'),
      buy: $('buy'),
    };

    // Coming from a filtered list? Go back to that same list.
    try {
      const from = new URL(document.referrer);
      if (from.origin === location.origin && from.pathname === '/pages/shop.html') {
        back.href = from.pathname + from.search;
      }
    } catch {
      // No referrer: keep the plain link.
    }

    const fail = (heading, message) => {
      title.textContent = heading;
      document.title = `${heading} · Mini shop · TestLab`;
      setNotice(error, 'error', message);
      detail.removeAttribute('aria-busy');
    };

    const id = Number(new URLSearchParams(location.search).get('id'));
    if (!Number.isInteger(id) || id < 1) {
      fail('Product not found', 'This link has no valid product ID. Pick a product from the list.');
      return undefined;
    }

    let product;
    /** How many more can go in the cart: stock minus what is already there. */
    const room = () => Math.min(product.stock, MAX_QUANTITY) - quantityInCart(product.id);

    function refresh() {
      const left = room();
      inCart.textContent = String(quantityInCart(product.id));
      quantity.max = String(Math.max(left, 1));
      const canAdd = product.inStock && left > 0;
      quantity.disabled = !canAdd;
      add.disabled = !canAdd;
      decrease.disabled = !canAdd;
      increase.disabled = !canAdd;
      if (Number(quantity.value) > left && left > 0) quantity.value = String(left);
    }

    function check() {
      const value = quantity.value.trim();
      const n = Number(value);
      const left = room();
      const message =
        !value || !Number.isInteger(n) || n < 1
          ? 'Enter a whole number of at least 1.'
          : n > left
            ? `You can add at most ${left} more.`
            : '';
      setFieldError(quantity, quantityError, message);
      return message ? null : n;
    }

    const step = (delta) => {
      const n = Number(quantity.value) || 0;
      quantity.value = String(Math.min(Math.max(n + delta, 1), Math.max(room(), 1)));
      check();
    };
    decrease.addEventListener('click', () => step(-1));
    increase.addEventListener('click', () => step(1));
    quantity.addEventListener('input', () => setFieldError(quantity, quantityError, ''));

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const n = check();
      if (n === null) {
        quantity.focus();
        return;
      }
      const outcome = addToCart(product.id, n, product.stock);
      if (outcome.error) {
        result.textContent = outcome.error;
        result.dataset.state = 'warn';
      } else {
        result.textContent = `Added ${outcome.added} × ${product.name}. Your cart now has ${outcome.quantity}.`;
        result.dataset.state = 'done';
        quantity.value = '1';
      }
      refresh();
    });

    return api
      .get(`/api/products/${id}`)
      .then((data) => {
        product = data;
        document.title = `${product.name} · Mini shop · TestLab`;
        title.textContent = product.name;
        image.src = product.image;
        image.hidden = false;
        fields.category.textContent = product.category;
        fields.description.textContent = product.description;
        fields.price.textContent = money(product.price);
        fields.sku.textContent = product.sku;
        fields.stock.replaceChildren(
          h(
            'span',
            { class: 'stock', 'data-state': product.inStock ? 'in' : 'out' },
            product.inStock ? `${product.stock} in stock` : 'Out of stock',
          ),
        );
        fields.rating.setAttribute('value', String(Math.round(product.rating)));
        fields.ratingValue.textContent = `${product.rating} out of 5`;
        fields.buy.hidden = false;
        refresh();
        detail.removeAttribute('aria-busy');
      })
      .catch((err) => {
        if (err instanceof ApiRequestError && err.status === 404) {
          fail('Product not found', `There is no product with ID ${id}. It may have been deleted.`);
        } else {
          fail('Product unavailable', `The product could not be loaded: ${err.message}`);
        }
      });
  },
});
