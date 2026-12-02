import { api, ApiRequestError } from '/js/api.js';
import { startPage } from '/js/app.js';
import {
  backToLogin,
  clearErrors,
  setBusy,
  setFieldError,
  setNotice,
  showApiFieldErrors,
  validate,
} from '/js/forms.js';
import {
  cartTotalCents,
  clearCart,
  lineCents,
  loadProducts,
  money,
  readCart,
  renderTrail,
  stockProblem,
} from '/js/shop.js';
import { h } from '/js/ui.js';

/** Postcode rules per country: a pattern and an example for the message. */
const COUNTRIES = {
  Poland: { pattern: /^\d{2}-\d{3}$/, example: '00-001' },
  Germany: { pattern: /^\d{5}$/, example: '10115' },
  'United Kingdom': {
    pattern: /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i,
    example: 'SW1A 1AA',
  },
  France: { pattern: /^\d{5}$/, example: '75001' },
  Spain: { pattern: /^\d{5}$/, example: '28001' },
  'United States': { pattern: /^\d{5}(-\d{4})?$/, example: '10001 or 10001-1234' },
};

const required = (what) => (value) => (value.trim() ? '' : `Enter ${what}.`);

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    renderTrail($('trail'), 'checkout');
    const form = $('form');
    const submit = $('submit');
    const error = $('error');
    const summary = $('summary');
    const country = $('country');
    const zip = $('zip');
    const zipHint = $('zip-hint');
    country.append(...Object.keys(COUNTRIES).map((c) => h('option', { value: c }, c)));

    const rule = (hook, check) => ({ input: $(hook), error: $(`${hook}-error`), check });
    // Keyed by the API's field names, so its 400 details land on the right field.
    const rules = {
      'shipping.name': rule('name', required('your full name')),
      'shipping.address': rule('address', required('the street and number')),
      'shipping.city': rule('city', required('the city')),
      'shipping.zip': rule('zip', (value) => {
        const v = value.trim();
        if (!v) return 'Enter the postcode.';
        const postcode = COUNTRIES[country.value];
        if (postcode && !postcode.pattern.test(v)) {
          return `Enter a postcode for ${country.value}, like ${postcode.example}.`;
        }
        return '';
      }),
      'shipping.country': rule('country', (value) => (value ? '' : 'Choose a country.')),
      terms: rule('terms', (checked) => (checked ? '' : 'Accept the terms of sale to order.')),
    };
    let submitted = false;

    const showZipHint = () => {
      const postcode = COUNTRIES[country.value];
      zipHint.textContent = postcode ? `For example ${postcode.example}.` : '';
    };
    country.addEventListener('change', () => {
      showZipHint();
      if (submitted && zip.value.trim()) {
        const { input, error: el, check } = rules['shipping.zip'];
        setFieldError(input, el, check(input.value));
      }
    });
    for (const r of Object.values(rules)) {
      r.input.addEventListener(r.input.type === 'checkbox' ? 'change' : 'input', () =>
        setFieldError(r.input, r.error, ''),
      );
    }

    let products = new Map();
    /** Problems the server reported, by product ID. */
    let refused = new Map();

    function renderSummary() {
      const lines = readCart();
      summary.removeAttribute('aria-busy');
      if (lines.length === 0) {
        summary.replaceChildren(
          h(
            'p',
            { class: 'empty', dataset: { testid: 'checkout-empty' } },
            'Your cart is empty, so there is nothing to order yet.',
          ),
          h(
            'a',
            { href: '/pages/shop.html', class: 'btn', dataset: { testid: 'checkout-browse' } },
            'Browse products',
          ),
        );
        submit.disabled = true;
        return;
      }
      const items = lines.map((line) => {
        const product = products.get(line.productId);
        const cents = lineCents(product, line.quantity);
        const problem = refused.get(line.productId) ?? stockProblem(product, line.quantity);
        return h(
          'li',
          {
            'data-state': refused.has(line.productId) ? 'refused' : null,
            dataset: { testid: `checkout-line-${line.productId}` },
          },
          h('span', {}, `${product?.name ?? `Product ${line.productId}`} × ${line.quantity}`),
          h('span', { class: 'num' }, product ? money(cents / 100) : '–'),
          problem
            ? h(
                'p',
                {
                  class: 'line-warning',
                  'data-state': 'warn',
                  dataset: { testid: `checkout-line-warning-${line.productId}` },
                },
                problem,
              )
            : null,
        );
      });
      summary.replaceChildren(
        h('ul', { class: 'summary-lines' }, items),
        h(
          'p',
          { class: 'summary-total' },
          h('span', {}, 'Total'),
          h(
            'span',
            { class: 'num', dataset: { testid: 'checkout-total' } },
            money(cartTotalCents(lines, products) / 100),
          ),
        ),
        h(
          'p',
          { class: 'field-hint' },
          'Free shipping. Prices are fixed when the order is placed.',
        ),
      );
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      submitted = true;
      setNotice(error, 'error');
      if (!validate(rules)) return;
      const lines = readCart();
      if (lines.length === 0) {
        setNotice(error, 'error', 'Your cart is empty. Add a product before placing an order.');
        return;
      }

      setBusy(submit, true, 'Placing order…');
      const value = (key) => rules[`shipping.${key}`].input.value.trim();
      try {
        const order = await api.post('/api/orders', {
          items: lines.map(({ productId, quantity }) => ({ productId, quantity })),
          shipping: {
            name: value('name'),
            address: value('address'),
            city: value('city'),
            zip: value('zip'),
            country: value('country'),
          },
        });
        clearCart();
        location.assign(`/pages/order.html?id=${order.id}&placed=1`);
      } catch (err) {
        setBusy(submit, false);
        if (!(err instanceof ApiRequestError)) {
          setNotice(
            error,
            'error',
            'The server could not be reached. Check that TestLab is running and try again.',
          );
        } else if (err.status === 401) {
          backToLogin();
        } else if (err.code === 'UNPROCESSABLE_ORDER') {
          // Details look like { field: 'items.2.quantity', message: 'Only 3 of "…" in stock' }.
          refused = new Map();
          for (const { field, message } of err.details) {
            const index = Number(field.split('.')[1]);
            if (lines[index]) refused.set(lines[index].productId, message);
          }
          products = await loadProducts().catch(() => products);
          renderSummary();
          setNotice(
            error,
            'error',
            h(
              'p',
              {},
              h('strong', {}, 'The order was not placed. '),
              'Some products can’t be supplied in the numbers you asked for; they are marked in the summary.',
            ),
            h(
              'p',
              {},
              h(
                'a',
                { href: '/pages/cart.html', dataset: { testid: 'checkout-fix-cart' } },
                'Change your cart',
              ),
              ' and try again.',
            ),
          );
        } else if (!showApiFieldErrors(rules, err.details)) {
          setNotice(error, 'error', err.message);
        }
      }
    });

    const loadSession = api.get('/api/auth/session').then(({ user }) => {
      const name = rules['shipping.name'].input;
      if (user && !name.value) name.value = `${user.firstName} ${user.lastName}`;
    });
    const loadSummary =
      readCart().length === 0
        ? Promise.resolve(renderSummary())
        : loadProducts()
            .then((map) => {
              products = map;
              renderSummary();
            })
            .catch((err) => {
              summary.removeAttribute('aria-busy');
              summary.replaceChildren(h('p', {}, `Your cart could not be loaded: ${err.message}`));
            });
    clearErrors(rules);
    return Promise.all([loadSession.catch(() => {}), loadSummary]);
  },
});
