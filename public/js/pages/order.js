import { api, ApiRequestError } from '/js/api.js';
import { startPage } from '/js/app.js';
import { backToLogin, setBusy, setNotice } from '/js/forms.js';
import { formatDate, money, renderTrail } from '/js/shop.js';
import { h } from '/js/ui.js';

/** The receipt's lines, total and address for an order from the API. */
function receiptBody(order) {
  return [
    h(
      'dl',
      { class: 'receipt-meta' },
      h('dt', {}, 'Order'),
      h('dd', { dataset: { testid: 'order-id' } }, `#${order.id}`),
      h('dt', {}, 'Placed'),
      h('dd', { dataset: { testid: 'order-date' } }, formatDate(order.createdAt)),
      h('dt', {}, 'Status'),
      h(
        'dd',
        {},
        h(
          'span',
          { class: 'status', 'data-status': order.status, dataset: { testid: 'order-status' } },
          order.status,
        ),
      ),
    ),
    h(
      'table',
      { class: 'receipt-lines', dataset: { testid: 'order-items' } },
      h('caption', { class: 'visually-hidden' }, 'Items in this order'),
      h(
        'thead',
        { class: 'visually-hidden' },
        h('tr', {}, h('th', { scope: 'col' }, 'Item'), h('th', { scope: 'col' }, 'Line total')),
      ),
      h(
        'tbody',
        {},
        order.items.map((item) =>
          h(
            'tr',
            { dataset: { testid: `order-item-${item.productId}` } },
            h(
              'td',
              {},
              h('span', { class: 'receipt-item' }, item.productName),
              h('span', { class: 'receipt-qty' }, `${item.quantity} × ${money(item.unitPrice)}`),
            ),
            h('td', { class: 'num' }, money(item.lineTotal)),
          ),
        ),
      ),
      h(
        'tfoot',
        {},
        h(
          'tr',
          {},
          h('th', { scope: 'row' }, 'Total'),
          h('td', { class: 'num', dataset: { testid: 'order-total' } }, money(order.total)),
        ),
      ),
    ),
    h(
      'address',
      { class: 'receipt-address', dataset: { testid: 'order-shipping' } },
      h('span', { class: 'receipt-label' }, 'Ship to'),
      h('span', {}, order.shipping.name),
      h('span', {}, order.shipping.address),
      h('span', {}, `${order.shipping.zip} ${order.shipping.city}`),
      h('span', {}, order.shipping.country),
    ),
  ];
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    renderTrail($('trail'), 'confirmation');
    const title = $('title');
    const lede = $('lede');
    const error = $('error');
    const receipt = $('receipt');
    const body = $('receipt-body');
    const actions = $('actions');
    const pay = $('pay');
    const cancel = $('cancel');
    const result = $('result');

    const params = new URLSearchParams(location.search);
    const id = Number(params.get('id'));
    let justPlaced = params.has('placed');

    const fail = (heading, message) => {
      title.textContent = heading;
      lede.textContent = '';
      setNotice(error, 'error', message);
      receipt.hidden = true;
    };

    function show(order) {
      document.title = `Order #${order.id} · Mini shop · TestLab`;
      title.textContent = justPlaced
        ? `Thank you! Order #${order.id} is placed.`
        : `Order #${order.id}`;
      lede.textContent = {
        pending: 'It is waiting for payment. Pay now, or cancel it while it is still pending.',
        paid: 'It is paid and waiting to be shipped. You can still cancel it.',
        shipped: 'It has been shipped, so it can no longer be cancelled.',
        cancelled: 'It was cancelled and its items went back into stock.',
      }[order.status];
      body.replaceChildren(...receiptBody(order));
      receipt.removeAttribute('aria-busy');
      pay.hidden = order.status !== 'pending';
      cancel.hidden = !['pending', 'paid'].includes(order.status);
      actions.hidden = pay.hidden && cancel.hidden;
    }

    async function change(button, busyLabel, send, done) {
      setNotice(error, 'error');
      setBusy(button, true, busyLabel);
      try {
        const order = await send();
        setBusy(button, false);
        // The "Thank you" heading is only for the order as placed.
        justPlaced = false;
        history.replaceState(null, '', `?id=${id}`);
        show(order);
        result.textContent = done(order);
        result.dataset.state = 'done';
      } catch (err) {
        setBusy(button, false);
        if (err instanceof ApiRequestError && err.status === 401) return backToLogin();
        result.textContent = '';
        setNotice(error, 'error', err.message);
        // Someone else may have changed it (another tab, the API): show the current state.
        if (err instanceof ApiRequestError && err.status === 409) {
          await api
            .get(`/api/orders/${id}`)
            .then(show)
            .catch(() => {});
        }
      }
      return undefined;
    }

    pay.addEventListener('click', () =>
      change(
        pay,
        'Paying…',
        () => api.patch(`/api/orders/${id}/status`, { status: 'paid' }),
        (order) => `Paid. Order #${order.id} is now ${order.status}.`,
      ),
    );
    cancel.addEventListener('click', () =>
      change(
        cancel,
        'Cancelling…',
        () => api.post(`/api/orders/${id}/cancel`),
        (order) => `Cancelled. Order #${order.id} is now ${order.status}.`,
      ),
    );

    if (!Number.isInteger(id) || id < 1) {
      fail(
        'Order not found',
        'This link has no valid order ID. Find the order in your order history.',
      );
      return undefined;
    }

    return api
      .get(`/api/orders/${id}`)
      .then(show)
      .catch((err) => {
        if (!(err instanceof ApiRequestError)) fail('Order unavailable', err.message);
        else if (err.status === 401) backToLogin();
        else if (err.status === 403)
          fail(
            'Not your order',
            `Order #${id} belongs to another account. Log in as its owner or as an admin to see it.`,
          );
        else if (err.status === 404)
          fail(
            'Order not found',
            `There is no order #${id}. It may have been removed by a data reset.`,
          );
        else fail('Order unavailable', err.message);
      });
  },
});
