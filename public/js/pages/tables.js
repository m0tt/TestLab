import { startPage } from '/js/app.js';
import { request } from '/js/api.js';
import { h } from '/js/ui.js';

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** `cents` as `$1,299.00`. */
const formatCents = (cents) => money.format(cents / 100);

/** `2025-03-03` as `3 Mar 2025`, without depending on the browser's locale. */
function formatDate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

/**
 * Wires the sort buttons in a header row. Each button carries `data-key`; its `th` gets
 * `aria-sort`. Calls `onSort(key, direction)` with direction 'ascending' or 'descending'.
 */
function sortableHeader(headRow, onSort) {
  const buttons = [...headRow.querySelectorAll('button[data-key]')];
  const current = { key: '', direction: 'ascending' };
  for (const th of headRow.children) {
    if (th.getAttribute('aria-sort')) {
      current.key = th.querySelector('button').dataset.key;
      current.direction = th.getAttribute('aria-sort');
    }
  }
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const { key } = button.dataset;
      current.direction =
        current.key === key && current.direction === 'ascending' ? 'descending' : 'ascending';
      current.key = key;
      for (const other of buttons) {
        const th = other.closest('th');
        if (other === button) th.setAttribute('aria-sort', current.direction);
        else th.removeAttribute('aria-sort');
      }
      onSort(key, current.direction, button.textContent.trim());
    });
  }
  return current;
}

/** Static table: a Contact button per row. */
function staticTable($) {
  const body = $('static-body');
  const result = $('static-result');
  for (const button of body.querySelectorAll('button')) {
    button.addEventListener('click', () => {
      const cells = button.closest('tr').cells;
      setOutcome(
        result,
        `Contacted ${cells[0].textContent} (${cells[1].textContent}, ${cells[3].textContent}).`,
        'done',
      );
    });
  }
}

const GADGETS = [
  { id: 1, name: 'Laptop stand', price: 4950, released: '2024-11-03', stock: 12 },
  { id: 2, name: '4K monitor', price: 129900, released: '2025-03-03', stock: 4 },
  { id: 3, name: 'Desk lamp', price: 8950, released: '2023-07-19', stock: 31 },
  { id: 4, name: 'Office chair', price: 34900, released: '2025-01-28', stock: 7 },
  { id: 5, name: 'Keyboard', price: 12900, released: '2024-02-11', stock: 12 },
  { id: 6, name: 'Webcam', price: 8900, released: '2025-10-09', stock: 0 },
  { id: 7, name: 'Standing desk', price: 104900, released: '2022-12-05', stock: 3 },
  { id: 8, name: 'USB hub', price: 2499, released: '2024-08-30', stock: 58 },
];

/** Sortable: client-side sorting by value, with the name as a tie-breaker. */
function sortableTable($) {
  const body = $('sortable-body');
  const result = $('sortable-result');
  const rows = new Map(
    GADGETS.map((g) => [
      g.id,
      h(
        'tr',
        { dataset: { testid: `sortable-row-${g.id}` } },
        h('td', {}, g.name),
        h('td', { class: 'num' }, formatCents(g.price)),
        h('td', {}, formatDate(g.released)),
        h('td', { class: 'num' }, String(g.stock)),
      ),
    ]),
  );

  const byName = (a, b) => a.name.localeCompare(b.name, 'en', { numeric: true });
  const compare = {
    name: byName,
    price: (a, b) => a.price - b.price,
    released: (a, b) => a.released.localeCompare(b.released),
    stock: (a, b) => a.stock - b.stock,
  };

  const render = (key, direction) => {
    const sign = direction === 'ascending' ? 1 : -1;
    const sorted = [...GADGETS].sort((a, b) => sign * compare[key](a, b) || byName(a, b));
    body.replaceChildren(...sorted.map((g) => rows.get(g.id)));
  };

  const initial = sortableHeader($('sortable-head'), (key, direction, label) => {
    render(key, direction);
    setOutcome(result, `Sorted by ${label}, ${direction}.`, 'done');
  });
  render(initial.key, initial.direction);
}

const BUGS = [
  [101, 'Login button misaligned on mobile', 'Low', 'Open', 'Ada'],
  [102, 'Checkout total ignores the discount', 'Critical', 'Open', 'Grace'],
  [103, 'Search returns duplicates', 'Medium', 'Fixed', 'Linus'],
  [104, 'Session expires too early', 'High', 'Open', 'Katherine'],
  [105, 'Typo on the pricing page', 'Low', 'Fixed', 'Alex'],
  [106, 'Upload fails for large files', 'High', 'Fixed', 'Grace'],
  [107, 'Dark mode loses the focus ring', 'Medium', 'Open', 'Ada'],
  [108, 'Password reset email never arrives', 'Critical', 'Fixed', 'Linus'],
  [109, 'Sorting by date is wrong', 'Medium', 'Open', 'Alex'],
  [110, 'Cart badge shows a stale count', 'Low', 'Open', 'Katherine'],
  [111, 'CSV export has no header row', 'Medium', 'Fixed', 'Grace'],
  [112, 'Crash when the API times out', 'Critical', 'Open', 'Alex'],
].map(([id, title, severity, status, assignee]) => ({ id, title, severity, status, assignee }));

/** Filterable: debounced text search plus a severity select and an "open only" box. */
function filterTable($) {
  const search = $('filter-search');
  const severity = $('filter-severity');
  const openOnly = $('filter-open');
  const clear = $('filter-clear');
  const body = $('filter-body');
  const result = $('filter-result');
  let timer = 0;

  const rows = BUGS.map((bug) => ({
    bug,
    row: h(
      'tr',
      { dataset: { testid: `filter-row-${bug.id}` } },
      h('td', {}, `BUG-${bug.id}`),
      h('td', {}, bug.title),
      h('td', {}, bug.severity),
      h(
        'td',
        {},
        h('span', { class: 'status', 'data-status': bug.status.toLowerCase() }, bug.status),
      ),
      h('td', {}, bug.assignee),
    ),
  }));
  const empty = h(
    'tr',
    { dataset: { testid: 'filter-empty' } },
    h('td', { colspan: 5, class: 'empty-cell' }, 'No bugs match these filters.'),
  );

  const apply = () => {
    const text = search.value.trim().toLowerCase();
    const shown = rows.filter(
      ({ bug }) =>
        (!text || `${bug.title} ${bug.assignee}`.toLowerCase().includes(text)) &&
        (!severity.value || bug.severity === severity.value) &&
        (!openOnly.checked || bug.status === 'Open'),
    );
    body.replaceChildren(...(shown.length ? shown.map((r) => r.row) : [empty]));
    if (shown.length === BUGS.length) setOutcome(result, `Showing all ${BUGS.length} bugs.`);
    else if (shown.length === 0) setOutcome(result, `Showing 0 of ${BUGS.length} bugs.`, 'warn');
    else setOutcome(result, `Showing ${shown.length} of ${BUGS.length} bugs.`, 'done');
  };

  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(apply, 300);
  });
  severity.addEventListener('change', apply);
  openOnly.addEventListener('change', apply);
  clear.addEventListener('click', () => {
    clearTimeout(timer);
    search.value = '';
    severity.value = '';
    openOnly.checked = false;
    apply();
  });
  apply();
}

const CUSTOMERS = [
  'Mia Schmidt',
  'Noah Kowalski',
  'Olivia Brown',
  'Liam Rossi',
  'Emma Dubois',
  'Lucas Silva',
  'Sofia Nowak',
  'Elias Jensen',
  'Hana Sato',
];
const ORDER_STATUSES = ['Pending', 'Paid', 'Shipped', 'Delivered', 'Cancelled'];
const ORDERS = Array.from({ length: 47 }, (_, i) => ({
  id: 1001 + i,
  customer: CUSTOMERS[(i * 4) % CUSTOMERS.length],
  status: ORDER_STATUSES[(i * 3) % ORDER_STATUSES.length],
  cents: ((i * 7919 + 1234) % 40000) + 1000,
}));

/** Paged: client-side paging with a page-size select. */
function pagedTable($) {
  const size = $('paged-size');
  const body = $('paged-body');
  const pages = $('paged-pages');
  const first = $('paged-first');
  const prev = $('paged-prev');
  const next = $('paged-next');
  const last = $('paged-last');
  const result = $('paged-result');
  let page = 1;

  const pageCount = () => Math.ceil(ORDERS.length / Number(size.value));

  const render = () => {
    const limit = Number(size.value);
    const count = pageCount();
    const start = (page - 1) * limit;
    const slice = ORDERS.slice(start, start + limit);
    body.replaceChildren(
      ...slice.map((o) =>
        h(
          'tr',
          { dataset: { testid: `paged-row-${o.id}` } },
          h('td', {}, `#${o.id}`),
          h('td', {}, o.customer),
          h('td', {}, o.status),
          h('td', { class: 'num' }, formatCents(o.cents)),
        ),
      ),
    );
    pages.replaceChildren(
      ...Array.from({ length: count }, (_, i) =>
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-quiet btn-small page-button',
            'aria-current': i + 1 === page ? 'page' : null,
            'aria-label': `Page ${i + 1}`,
            dataset: { testid: `paged-page-${i + 1}` },
            on: {
              click: () => {
                page = i + 1;
                render();
              },
            },
          },
          String(i + 1),
        ),
      ),
    );
    first.disabled = prev.disabled = page === 1;
    next.disabled = last.disabled = page === count;
    setOutcome(
      result,
      `Rows ${start + 1}–${start + slice.length} of ${ORDERS.length}, page ${page} of ${count}.`,
    );
  };

  const go = (target) => () => {
    page = Math.min(Math.max(target(), 1), pageCount());
    render();
  };
  first.addEventListener(
    'click',
    go(() => 1),
  );
  prev.addEventListener(
    'click',
    go(() => page - 1),
  );
  next.addEventListener(
    'click',
    go(() => page + 1),
  );
  last.addEventListener('click', go(pageCount));
  size.addEventListener('change', () => {
    page = 1;
    render();
  });
  render();
}

const SUPPLIES = [
  { id: 1, item: 'Notebook', qty: 3, cents: 450 },
  { id: 2, item: 'Pens, pack of 10', qty: 2, cents: 625 },
  { id: 3, item: 'Stapler', qty: 1, cents: 1290 },
  { id: 4, item: 'Sticky notes', qty: 5, cents: 320 },
  { id: 5, item: 'Desk tray', qty: 1, cents: 1800 },
];

/** Editable cells: double-click (or Enter / F2) opens an input; Enter saves, Esc cancels. */
function editTable($) {
  const body = $('edit-body');
  const total = $('edit-total');
  const result = $('edit-result');
  const reset = $('edit-reset');
  let items = SUPPLIES.map((s) => ({ ...s }));
  /** The current cell buttons by `${id}:${field}`, to put focus back after a keyboard edit. */
  const buttons = new Map();

  const FIELDS = {
    item: {
      label: 'Item',
      check: (v) =>
        v.length === 0
          ? 'Item cannot be empty.'
          : v.length > 40
            ? 'Item is too long (40 characters at most).'
            : '',
      parse: (v) => v,
    },
    qty: {
      label: 'Quantity',
      check: (v) => (/^\d{1,3}$/.test(v) ? '' : 'Quantity must be a whole number from 0 to 999.'),
      parse: Number,
    },
  };

  const render = () => {
    buttons.clear();
    body.replaceChildren(...items.map((it) => row(it)));
    total.textContent = formatCents(items.reduce((sum, it) => sum + it.qty * it.cents, 0));
  };

  /** The cell's resting state: a button showing the value. */
  function cellButton(it, field) {
    const button = h(
      'button',
      {
        type: 'button',
        class: 'cell-button',
        'aria-label': `${FIELDS[field].label} of ${it.item}: ${it[field]}. Double-click to edit.`,
        dataset: { testid: `edit-${field}-${it.id}` },
      },
      String(it[field]),
    );
    buttons.set(`${it.id}:${field}`, button);
    button.addEventListener('click', (event) => {
      // detail is 0 for a keyboard click (Enter/Space); a mouse click only shows a hint.
      if (event.detail === 0) edit(button, it, field);
      else if (event.detail === 1)
        setOutcome(result, 'That was a single click. Double-click the cell to edit it.', 'warn');
    });
    button.addEventListener('dblclick', () => edit(button, it, field));
    button.addEventListener('keydown', (event) => {
      if (event.key === 'F2') {
        event.preventDefault();
        edit(button, it, field);
      }
    });
    return button;
  }

  function edit(button, it, field) {
    const input = h('input', {
      class: 'cell-input',
      value: String(it[field]),
      inputmode: field === 'qty' ? 'numeric' : null,
      'aria-label': `${FIELDS[field].label} of ${it.item}`,
      dataset: { testid: 'edit-input' },
    });
    let done = false;
    const finish = (save) => {
      if (done) return;
      const value = input.value.trim();
      const error = save ? FIELDS[field].check(value) : '';
      if (error) {
        input.setAttribute('aria-invalid', 'true');
        setOutcome(result, `Not saved: ${error}`, 'warn');
        // Enter keeps the editor open to fix the value; leaving the cell gives up on it.
        if (save === 'enter') return;
      }
      done = true;
      if (save && !error) {
        const old = it[field];
        it[field] = FIELDS[field].parse(value);
        render();
        setOutcome(
          result,
          old === it[field]
            ? `${FIELDS[field].label} unchanged.`
            : `Saved: ${FIELDS[field].label} of ${field === 'item' ? old : it.item} is now ${it[field]}.`,
          'done',
        );
      } else {
        input.replaceWith(cellButton(it, field));
        if (!error) setOutcome(result, 'Edit cancelled.');
      }
      // After Enter or Esc, focus goes back to the cell; after a click elsewhere it stays there.
      if (save !== 'blur') buttons.get(`${it.id}:${field}`)?.focus();
    };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        finish('enter');
      } else if (event.key === 'Escape') {
        event.preventDefault();
        finish(false);
      }
    });
    input.addEventListener('input', () => input.removeAttribute('aria-invalid'));
    input.addEventListener('blur', () => finish('blur'));
    button.replaceWith(input);
    input.focus();
    input.select();
  }

  function row(it) {
    return h(
      'tr',
      { dataset: { testid: `edit-row-${it.id}` } },
      h('td', {}, cellButton(it, 'item')),
      h('td', { class: 'num' }, cellButton(it, 'qty')),
      h('td', { class: 'num' }, formatCents(it.cents)),
      h('td', { class: 'num' }, formatCents(it.qty * it.cents)),
    );
  }

  reset.addEventListener('click', () => {
    items = SUPPLIES.map((s) => ({ ...s }));
    render();
    setOutcome(result, 'All edits undone.');
  });
  render();
}

const FILES = [
  { id: 1, name: 'report.pdf', type: 'PDF', size: '2.4 MB' },
  { id: 2, name: 'photo.jpg', type: 'JPEG image', size: '3.1 MB' },
  { id: 3, name: 'notes.txt', type: 'Text', size: '4 KB' },
  { id: 4, name: 'budget.xlsx', type: 'Spreadsheet', size: '88 KB' },
  { id: 5, name: 'slides.pptx', type: 'Presentation', size: '5.6 MB' },
  { id: 6, name: 'archive.zip', type: 'ZIP archive', size: '12 MB' },
];

/** Row checkboxes with an indeterminate "select all" and a delete button. */
function selectTable($) {
  const all = $('select-all');
  const body = $('select-body');
  const remove = $('select-delete');
  const restore = $('select-restore');
  const result = $('select-result');
  let rows = [];

  const update = () => {
    const ticked = rows.filter((r) => r.box.checked);
    for (const r of rows) {
      if (r.box.checked) r.row.dataset.state = 'selected';
      else delete r.row.dataset.state;
    }
    all.checked = rows.length > 0 && ticked.length === rows.length;
    all.indeterminate = ticked.length > 0 && ticked.length < rows.length;
    all.disabled = rows.length === 0;
    remove.disabled = ticked.length === 0;
    setOutcome(result, `${ticked.length} of ${rows.length} selected.`);
  };

  const build = () => {
    rows = FILES.map((file) => {
      const box = h('input', {
        type: 'checkbox',
        'aria-label': `Select ${file.name}`,
        dataset: { testid: `select-check-${file.id}` },
        on: { change: update },
      });
      const row = h(
        'tr',
        { dataset: { testid: `select-row-${file.id}` } },
        h('td', { class: 'check-cell' }, box),
        h('td', {}, file.name),
        h('td', {}, file.type),
        h('td', { class: 'num' }, file.size),
      );
      return { file, box, row };
    });
    body.replaceChildren(...rows.map((r) => r.row));
    update();
  };

  all.addEventListener('change', () => {
    for (const r of rows) r.box.checked = all.checked;
    update();
  });
  remove.addEventListener('click', () => {
    const gone = rows.filter((r) => r.box.checked);
    for (const r of gone) r.row.remove();
    rows = rows.filter((r) => !r.box.checked);
    update();
    const names = gone.map((r) => r.file.name).join(', ');
    setOutcome(
      result,
      `Deleted ${gone.length} ${gone.length === 1 ? 'file' : 'files'} (${names}). ${rows.length} left.`,
      'done',
    );
  });
  restore.addEventListener('click', () => {
    build();
    setOutcome(result, `All ${FILES.length} files restored. 0 selected.`);
  });
  build();
}

/** Nested header: clicking a cell names its row and both levels of column headers. */
function nestedTable($) {
  const table = $('nested-table');
  const result = $('nested-result');
  const [top, bottom] = table.tHead.rows;

  // Work out, for each column index, its top header and (if any) its second-level header.
  const columns = [];
  for (const th of top.cells) {
    for (let i = 0; i < th.colSpan; i += 1)
      columns.push({ group: th.textContent.trim(), spanned: th.rowSpan > 1 });
  }
  let sub = 0;
  for (const column of columns) {
    if (!column.spanned) column.leaf = bottom.cells[sub++].textContent.trim();
  }

  table.tBodies[0].addEventListener('click', (event) => {
    const cell = event.target.closest('td');
    if (!cell) return;
    const column = columns[cell.cellIndex];
    const region = cell.parentElement.cells[0].textContent.trim();
    const heading = column.leaf ? `${column.group} ${column.leaf}` : column.group;
    setOutcome(result, `${region}, ${heading}: ${cell.textContent.trim()}.`, 'done');
  });
}

/** Loaded from the API: server-side sort, search and paging, with a spinner and a delay. */
function apiTable($) {
  const table = $('api-table');
  const body = $('api-body');
  const form = $('api-search-form');
  const search = $('api-search');
  const reload = $('api-reload');
  const prev = $('api-prev');
  const next = $('api-next');
  const pageLabel = $('api-page');
  const result = $('api-result');
  const state = { page: 1, sort: 'name', q: '', totalPages: 1 };
  let controller;

  const spinnerRow = () =>
    h(
      'tr',
      {},
      h(
        'td',
        { colspan: 5, class: 'empty-cell' },
        h(
          'span',
          { class: 'loading', dataset: { testid: 'api-spinner' } },
          h('span', { class: 'spinner', 'aria-hidden': 'true' }),
          'Loading products…',
        ),
      ),
    );

  const load = async () => {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    table.setAttribute('aria-busy', 'true');
    prev.disabled = next.disabled = true;
    body.replaceChildren(spinnerRow());
    setOutcome(result, 'Loading products…');

    const params = new URLSearchParams({ page: state.page, limit: 10, sort: state.sort });
    if (state.q) params.set('q', state.q);
    try {
      await wait(500 + Math.random() * 1000, signal);
      const { data } = await request(`/api/products?${params}`, { signal });
      const { page, total, totalPages } = data.pagination;
      state.totalPages = totalPages;
      body.replaceChildren(
        ...(data.data.length
          ? data.data.map((p) =>
              h(
                'tr',
                { dataset: { testid: `api-row-${p.id}` } },
                h('td', {}, p.name),
                h('td', {}, p.category),
                h('td', { class: 'num' }, money.format(p.price)),
                h('td', { class: 'num' }, String(p.stock)),
                h('td', { class: 'num' }, p.rating.toFixed(1)),
              ),
            )
          : [
              h(
                'tr',
                { dataset: { testid: 'api-empty' } },
                h('td', { colspan: 5, class: 'empty-cell' }, `No products match “${state.q}”.`),
              ),
            ]),
      );
      pageLabel.textContent = totalPages ? `Page ${page} of ${totalPages}` : 'No pages';
      prev.disabled = page <= 1;
      next.disabled = page >= totalPages;
      if (total === 0) setOutcome(result, `No products match “${state.q}”.`, 'warn');
      else
        setOutcome(
          result,
          `Loaded ${data.data.length} of ${total} products (page ${page} of ${totalPages}).`,
          'done',
        );
    } catch (error) {
      if (signal.aborted) return;
      body.replaceChildren(
        h(
          'tr',
          {},
          h(
            'td',
            { colspan: 5, class: 'empty-cell' },
            `Could not load products: ${error.message} `,
            h(
              'button',
              {
                type: 'button',
                class: 'btn btn-quiet btn-small',
                dataset: { testid: 'api-retry' },
                on: { click: load },
              },
              'Try again',
            ),
          ),
        ),
      );
      setOutcome(result, 'Loading failed.', 'warn');
    } finally {
      if (!signal.aborted) table.setAttribute('aria-busy', 'false');
    }
  };

  sortableHeader($('api-head'), (key, direction) => {
    state.sort = direction === 'ascending' ? key : `-${key}`;
    state.page = 1;
    load();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    state.q = search.value.trim();
    state.page = 1;
    load();
  });
  reload.addEventListener('click', load);
  prev.addEventListener('click', () => {
    state.page = Math.max(1, state.page - 1);
    load();
  });
  next.addEventListener('click', () => {
    state.page = Math.min(state.totalPages, state.page + 1);
    load();
  });
  load();
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    staticTable($);
    sortableTable($);
    filterTable($);
    pagedTable($);
    editTable($);
    selectTable($);
    nestedTable($);
    apiTable($);
  },
});
