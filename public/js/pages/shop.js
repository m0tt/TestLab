import { api } from '/js/api.js';
import { startPage } from '/js/app.js';
import { setFieldError } from '/js/forms.js';
import { addToCart, CATEGORIES, money, productImage, renderTrail } from '/js/shop.js';
import { h, toast } from '/js/ui.js';

const PAGE_SIZE = 12;
const SORTS = ['', '-createdAt', 'name', 'price', '-price', '-rating'];

/** Reads the filters from the URL, dropping values the API would reject. */
function readState() {
  const params = new URLSearchParams(location.search);
  const price = (name) => {
    const value = params.get(name);
    const n = Number(value);
    return value !== null && value.trim() !== '' && Number.isFinite(n) && n >= 0
      ? value.trim()
      : '';
  };
  const page = Number(params.get('page'));
  return {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    category: CATEGORIES.includes(params.get('category')) ? params.get('category') : '',
    minPrice: price('minPrice'),
    maxPrice: price('maxPrice'),
    inStock: params.get('inStock') === 'true',
    sort: SORTS.includes(params.get('sort')) ? params.get('sort') : '',
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** The query string for a state: only the filters that are set. */
function toQuery(state) {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.category) params.set('category', state.category);
  if (state.minPrice) params.set('minPrice', state.minPrice);
  if (state.maxPrice) params.set('maxPrice', state.maxPrice);
  if (state.inStock) params.set('inStock', 'true');
  if (state.sort) params.set('sort', state.sort);
  if (state.page > 1) params.set('page', String(state.page));
  return params;
}

function productCard(product) {
  const link = `/pages/product.html?id=${product.id}`;
  const add = h(
    'button',
    {
      type: 'button',
      class: 'btn btn-small',
      disabled: !product.inStock,
      dataset: { testid: `product-add-${product.id}` },
      on: {
        click: () => {
          const result = addToCart(product.id, 1, product.stock);
          if (result.error) toast(result.error, { tone: 'error' });
          else toast(`Added ${product.name} to your cart.`, { tone: 'success' });
        },
      },
    },
    product.inStock ? 'Add to cart' : 'Out of stock',
    h('span', { class: 'visually-hidden' }, `: ${product.name}`),
  );
  return h(
    'li',
    { class: 'product-card', dataset: { testid: `product-card-${product.id}` } },
    productImage(product, 'product-card-image'),
    h(
      'div',
      { class: 'product-card-body' },
      h('p', { class: 'product-meta' }, product.category),
      h(
        'h3',
        { class: 'product-name' },
        h('a', { href: link, dataset: { testid: `product-link-${product.id}` } }, product.name),
      ),
      h(
        'p',
        { class: 'product-meta' },
        h('span', { 'aria-label': `Rated ${product.rating} out of 5` }, `★ ${product.rating}`),
        ' ',
        h(
          'span',
          {
            class: 'stock',
            'data-state': product.inStock ? 'in' : 'out',
            dataset: { testid: `product-stock-${product.id}` },
          },
          product.inStock ? `${product.stock} in stock` : 'Out of stock',
        ),
      ),
      h(
        'p',
        { class: 'product-price', dataset: { testid: `product-price-${product.id}` } },
        money(product.price),
      ),
      add,
    ),
  );
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    renderTrail($('trail'), 'products');
    const form = $('filters');
    const fields = {
      q: $('search'),
      category: $('category'),
      minPrice: $('min-price'),
      maxPrice: $('max-price'),
      inStock: $('in-stock'),
      sort: $('sort'),
    };
    const priceError = $('price-error');
    const count = $('count');
    const grid = $('grid');
    const pager = $('pager');
    const prev = $('prev');
    const next = $('next');
    const pageInfo = $('page-info');

    fields.category.append(...CATEGORIES.map((c) => h('option', { value: c }, c)));

    let state = readState();
    let controller;
    let searchTimer;

    function fillForm() {
      for (const [key, input] of Object.entries(fields)) {
        if (input.type === 'checkbox') input.checked = state[key];
        else input.value = state[key];
      }
    }

    /** The form's values, or null when the price range is invalid (shown under the field). */
    function readForm() {
      const minPrice = fields.minPrice.value.trim();
      const maxPrice = fields.maxPrice.value.trim();
      let message = '';
      if (fields.minPrice.validity.badInput || fields.maxPrice.validity.badInput) {
        message = 'Enter prices as numbers, like 25 or 19.99.';
      } else if (Number(minPrice) < 0 || Number(maxPrice) < 0) {
        message = 'Prices can’t be negative.';
      } else if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
        message = 'The “From” price must not be higher than the “To” price.';
      }
      setFieldError(fields.maxPrice, priceError, message);
      if (message) {
        fields.minPrice.setAttribute('aria-invalid', 'true');
        return null;
      }
      fields.minPrice.removeAttribute('aria-invalid');
      return {
        q: fields.q.value.trim(),
        category: fields.category.value,
        minPrice,
        maxPrice,
        inStock: fields.inStock.checked,
        sort: fields.sort.value,
        page: 1,
      };
    }

    async function load() {
      controller?.abort();
      controller = new AbortController();
      const params = toQuery(state);
      params.set('limit', String(PAGE_SIZE));
      params.set('page', String(state.page));
      grid.setAttribute('aria-busy', 'true');
      count.textContent = 'Loading products…';
      try {
        const { data, pagination } = await api.get(`/api/products?${params}`, {
          signal: controller.signal,
        });
        const { page, total, totalPages } = pagination;
        grid.replaceChildren(...data.map(productCard));
        if (total === 0) {
          count.textContent = 'No products match these filters. Clear a filter to see more.';
        } else if (data.length === 0) {
          count.textContent = `Page ${page} is past the end: there are ${totalPages} pages.`;
        } else {
          const first = (page - 1) * PAGE_SIZE + 1;
          count.textContent = `Showing ${first}–${first + data.length - 1} of ${total} ${total === 1 ? 'product' : 'products'}`;
        }
        pager.hidden = totalPages <= 1;
        prev.disabled = page <= 1;
        next.disabled = page >= totalPages;
        pageInfo.textContent = `Page ${page} of ${totalPages}`;
        grid.removeAttribute('aria-busy');
      } catch (err) {
        if (err.name === 'AbortError') return;
        grid.replaceChildren();
        grid.removeAttribute('aria-busy');
        count.textContent = `Products could not be loaded: ${err.message}`;
      }
    }

    /** Applies a new state: into the URL (a new history entry) and onto the grid. */
    function go(nextState) {
      const query = toQuery(nextState).toString();
      if (query === toQuery(state).toString()) return;
      state = nextState;
      history.pushState(null, '', query ? `?${query}` : location.pathname);
      load();
    }

    const apply = () => {
      clearTimeout(searchTimer);
      const next = readForm();
      if (next) go(next);
    };

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      apply();
    });
    form.addEventListener('change', (event) => {
      if (event.target !== fields.q) apply();
    });
    fields.q.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(apply, 300);
    });
    form.addEventListener('reset', (event) => {
      event.preventDefault();
      clearTimeout(searchTimer);
      setFieldError(fields.maxPrice, priceError, '');
      fields.minPrice.removeAttribute('aria-invalid');
      go({
        q: '',
        category: '',
        minPrice: '',
        maxPrice: '',
        inStock: false,
        sort: '',
        page: 1,
      });
      fillForm();
    });
    prev.addEventListener('click', () => go({ ...state, page: state.page - 1 }));
    next.addEventListener('click', () => go({ ...state, page: state.page + 1 }));
    /**
     * Loads the state from the URL. A link (or a Back step) to an impossible price range shows
     * the problem instead of sending a request the API would refuse.
     */
    function loadFromUrl() {
      state = readState();
      fillForm();
      if (!readForm()) {
        controller?.abort();
        grid.replaceChildren();
        grid.removeAttribute('aria-busy');
        pager.hidden = true;
        count.textContent = 'Fix the price range to see products.';
        return undefined;
      }
      return load();
    }

    addEventListener('popstate', loadFromUrl);
    return loadFromUrl();
  },
});
