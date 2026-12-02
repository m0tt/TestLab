import { api, ApiRequestError } from '/js/api.js';
import { startPage } from '/js/app.js';
import { backToLogin } from '/js/forms.js';
import { formatDate, money, renderTrail } from '/js/shop.js';
import { h, toast } from '/js/ui.js';

const PAGE_SIZE = 10;

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    renderTrail($('trail'), 'orders');
    const status = $('status');
    const count = $('count');
    const list = $('list');
    const pager = $('pager');
    const prev = $('prev');
    const next = $('next');
    const pageInfo = $('page-info');
    const adminNote = $('admin-note');
    let page = 1;

    function statusCell(order) {
      return h('span', { class: 'status', 'data-status': order.status }, order.status);
    }

    function row(order) {
      const tr = h('tr', { dataset: { testid: `orders-row-${order.id}` } });
      const fill = (o) => {
        const canCancel = o.status === 'pending' || o.status === 'paid';
        const cancel = canCancel
          ? h(
              'button',
              {
                type: 'button',
                class: 'btn btn-quiet btn-small',
                dataset: { testid: `orders-cancel-${o.id}` },
                on: {
                  click: async () => {
                    // Busy without changing the label, which has a visually hidden part.
                    cancel.disabled = true;
                    cancel.setAttribute('aria-busy', 'true');
                    try {
                      fill(await api.post(`/api/orders/${o.id}/cancel`));
                      toast(`Order #${o.id} is cancelled.`, { tone: 'success' });
                    } catch (err) {
                      if (err instanceof ApiRequestError && err.status === 401)
                        return backToLogin();
                      cancel.disabled = false;
                      cancel.removeAttribute('aria-busy');
                      toast(err.message, { tone: 'error' });
                    }
                    return undefined;
                  },
                },
              },
              'Cancel',
              h('span', { class: 'visually-hidden' }, ` order ${o.id}`),
            )
          : null;
        const items = o.items.reduce((sum, item) => sum + item.quantity, 0);
        tr.replaceChildren(
          h(
            'td',
            {},
            h(
              'a',
              { href: `/pages/order.html?id=${o.id}`, dataset: { testid: `orders-link-${o.id}` } },
              `#${o.id}`,
            ),
          ),
          h('td', {}, formatDate(o.createdAt)),
          h('td', { class: 'num' }, String(items)),
          h('td', { class: 'num' }, money(o.total)),
          h('td', { dataset: { testid: `orders-status-${o.id}` } }, statusCell(o)),
          h('td', {}, cancel),
        );
      };
      fill(order);
      return tr;
    }

    async function load() {
      list.setAttribute('aria-busy', 'true');
      count.textContent = 'Loading your orders…';
      const params = new URLSearchParams({ sort: '-createdAt', limit: PAGE_SIZE, page });
      if (status.value) params.set('status', status.value);
      try {
        const { data, pagination } = await api.get(`/api/orders?${params}`);
        const { total, totalPages } = pagination;
        if (total === 0) {
          count.textContent = status.value
            ? `No ${status.value} orders.`
            : 'No orders yet. Orders you place in the shop appear here.';
          list.replaceChildren(
            ...(status.value
              ? []
              : [
                  h(
                    'a',
                    {
                      href: '/pages/shop.html',
                      class: 'btn',
                      dataset: { testid: 'orders-browse' },
                    },
                    'Browse products',
                  ),
                ]),
          );
        } else {
          const first = (page - 1) * PAGE_SIZE + 1;
          count.textContent = `Showing ${first}–${first + data.length - 1} of ${total} ${total === 1 ? 'order' : 'orders'}`;
          list.replaceChildren(
            h(
              'div',
              { class: 'table-wrap' },
              h(
                'table',
                { class: 'table', dataset: { testid: 'orders-table' } },
                h('caption', { class: 'visually-hidden' }, 'Your orders, newest first'),
                h(
                  'thead',
                  {},
                  h(
                    'tr',
                    {},
                    h('th', { scope: 'col' }, 'Order'),
                    h('th', { scope: 'col' }, 'Placed (UTC)'),
                    h('th', { scope: 'col', class: 'num' }, 'Items'),
                    h('th', { scope: 'col', class: 'num' }, 'Total'),
                    h('th', { scope: 'col' }, 'Status'),
                    h('th', { scope: 'col' }, h('span', { class: 'visually-hidden' }, 'Actions')),
                  ),
                ),
                h('tbody', {}, data.map(row)),
              ),
            ),
          );
        }
        pager.hidden = totalPages <= 1;
        prev.disabled = page <= 1;
        next.disabled = page >= totalPages;
        pageInfo.textContent = `Page ${page} of ${Math.max(totalPages, 1)}`;
      } catch (err) {
        if (err instanceof ApiRequestError && err.status === 401) return backToLogin();
        count.textContent = `Your orders could not be loaded: ${err.message}`;
        list.replaceChildren();
      } finally {
        list.removeAttribute('aria-busy');
      }
      return undefined;
    }

    status.addEventListener('change', () => {
      page = 1;
      load();
    });
    prev.addEventListener('click', () => {
      page -= 1;
      load();
    });
    next.addEventListener('click', () => {
      page += 1;
      load();
    });

    const session = api
      .get('/api/auth/session')
      .then(({ user }) => {
        adminNote.hidden = user?.role !== 'admin';
      })
      .catch(() => {});
    return Promise.all([session, load()]);
  },
});
