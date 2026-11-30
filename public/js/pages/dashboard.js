import { api, ApiRequestError } from '/js/api.js';
import { startPage } from '/js/app.js';
import { h } from '/js/ui.js';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
const formatDate = (iso) => dateFormat.format(new Date(iso));
const formatMoney = (value) => value.toFixed(2);

/** The session has gone (logged out elsewhere, data reset): log in again and come back. */
function backToLogin() {
  location.assign(`/pages/login.html?next=${encodeURIComponent(location.pathname)}`);
}

function ordersTable(orders, total) {
  if (orders.length === 0) {
    return h(
      'p',
      { dataset: { testid: 'dashboard-orders-empty' } },
      'You have no orders yet. Orders you place in the mini shop will appear here.',
    );
  }
  return [
    h(
      'div',
      { class: 'table-wrap' },
      h(
        'table',
        { class: 'table', dataset: { testid: 'dashboard-orders-table' } },
        h('caption', { class: 'visually-hidden' }, 'The most recent orders'),
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            h('th', { scope: 'col' }, 'Order'),
            h('th', { scope: 'col' }, 'Placed'),
            h('th', { scope: 'col' }, 'Items'),
            h('th', { scope: 'col' }, 'Status'),
            h('th', { scope: 'col', class: 'num' }, 'Total'),
          ),
        ),
        h(
          'tbody',
          {},
          orders.map((order) =>
            h(
              'tr',
              { dataset: { testid: `dashboard-order-${order.id}` } },
              h('td', {}, `#${order.id}`),
              h('td', {}, formatDate(order.createdAt)),
              h('td', {}, String(order.items.reduce((sum, item) => sum + item.quantity, 0))),
              h(
                'td',
                {},
                h('span', { class: 'status', 'data-status': order.status }, order.status),
              ),
              h('td', { class: 'num' }, formatMoney(order.total)),
            ),
          ),
        ),
      ),
    ),
    h(
      'p',
      { class: 'field-hint', dataset: { testid: 'dashboard-orders-count' } },
      `Showing ${orders.length} of ${total} ${total === 1 ? 'order' : 'orders'}, newest first.`,
    ),
  ];
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    const title = $('title');
    const account = $('account');
    const fields = { name: $('name'), email: $('email'), role: $('role'), since: $('since') };
    const orders = $('orders');
    const admin = $('admin');
    const adminSummary = $('admin-summary');
    const logout = $('logout');

    logout.addEventListener('click', async () => {
      logout.disabled = true;
      await api.post('/api/auth/logout').catch(() => {});
      location.assign('/pages/login.html?loggedOut=1');
    });

    const handle = (err) => {
      if (err instanceof ApiRequestError && err.status === 401) backToLogin();
      else throw err;
    };

    const loadUser = api
      .get('/api/auth/me')
      .then(async ({ user }) => {
        title.textContent = `Welcome, ${user.firstName}`;
        fields.name.textContent = `${user.firstName} ${user.lastName}`;
        fields.email.textContent = user.email;
        fields.role.textContent = user.role === 'admin' ? 'Admin' : 'User';
        fields.since.textContent = formatDate(user.createdAt);
        account.removeAttribute('aria-busy');
        if (user.role === 'admin') {
          admin.hidden = false;
          const { pagination } = await api.get('/api/users?limit=1');
          adminSummary.textContent = `There are ${pagination.total} user accounts. As an admin you also see every order, not just your own.`;
        }
      })
      .catch(handle);

    const loadOrders = api
      .get('/api/orders?limit=5&sort=-createdAt')
      .then(({ data, pagination }) => {
        orders.replaceChildren(...[ordersTable(data, pagination.total)].flat());
        orders.removeAttribute('aria-busy');
      })
      .catch(handle);

    return Promise.all([loadUser, loadOrders]);
  },
});
