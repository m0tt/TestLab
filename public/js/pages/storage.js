import { api, ApiRequestError } from '/js/api.js';
import { startPage } from '/js/app.js';
import { h } from '/js/ui.js';

const COOKIE_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const DB_NAME = 'testlab-practice';
const STORE = 'notes';

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

/** Fills a viewer's tbody with rows of cells, or one "empty" row. */
function fillRows(tbody, rows, columns, emptyText) {
  tbody.replaceChildren(
    ...(rows.length
      ? rows.map((cells) =>
          h(
            'tr',
            {},
            cells.map((cell) => h('td', {}, cell)),
          ),
        )
      : [h('tr', {}, h('td', { colspan: columns, class: 'empty-cell' }, emptyText))]),
  );
}

/**
 * Keeps a viewer in step with something the page can only poll (storage changed by a test or
 * another tab, cookies): re-renders when the snapshot changes, so a click on the page is never
 * lost to a re-render that changed nothing.
 */
function live(read, render) {
  let last;
  const refresh = () => {
    const snapshot = read();
    const key = JSON.stringify(snapshot);
    if (key === last) return;
    last = key;
    render(snapshot);
  };
  refresh();
  setInterval(refresh, 1000);
  addEventListener('storage', refresh);
  addEventListener('focus', refresh);
  return refresh;
}

/** Local or session storage: save, remove one key, clear, and a live table. */
function webStorageExercise($, prefix, storage, label) {
  const form = $(`${prefix}-form`);
  const key = $(`${prefix}-key`);
  const value = $(`${prefix}-value`);
  const result = $(`${prefix}-result`);
  const rows = $(`${prefix}-rows`);

  const refresh = live(
    () =>
      Object.keys(storage)
        .sort()
        .map((k) => [k, storage.getItem(k)]),
    (entries) => fillRows(rows, entries, 2, `${label} is empty.`),
  );

  const needKey = () => {
    if (key.value.trim()) return key.value.trim();
    setOutcome(result, 'Enter a key first.', 'warn');
    key.focus();
    return null;
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const k = needKey();
    if (k === null) return;
    try {
      storage.setItem(k, value.value);
      setOutcome(result, `Saved “${k}” in ${label.toLowerCase()}.`, 'done');
    } catch (err) {
      setOutcome(result, `The browser refused to save: ${err.message}`, 'warn');
    }
    refresh();
  });
  $(`${prefix}-remove`).addEventListener('click', () => {
    const k = needKey();
    if (k === null) return;
    if (storage.getItem(k) === null) {
      setOutcome(result, `There is no “${k}” in ${label.toLowerCase()}.`, 'warn');
      return;
    }
    storage.removeItem(k);
    setOutcome(result, `Removed “${k}” from ${label.toLowerCase()}.`, 'done');
    refresh();
  });
  $(`${prefix}-clear`).addEventListener('click', () => {
    const count = storage.length;
    storage.clear();
    setOutcome(
      result,
      `Cleared ${label.toLowerCase()}: ${count} ${count === 1 ? 'key' : 'keys'} removed.`,
      'done',
    );
    refresh();
  });
}

const readCookies = () =>
  document.cookie
    .split(';')
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const at = pair.indexOf('=');
      const name = at < 0 ? pair : pair.slice(0, at);
      const raw = at < 0 ? '' : pair.slice(at + 1);
      let value = raw;
      try {
        value = decodeURIComponent(raw);
      } catch {
        // Not URL-encoded by us: show it as it is.
      }
      return [name, value];
    })
    .sort(([a], [b]) => a.localeCompare(b));

const hasCookie = (name) => readCookies().some(([n]) => n === name);

/** Reads the shared name and lifetime fields; shows what is wrong in the outcome line. */
function cookieFields(name, maxAge, result) {
  const n = name.value.trim();
  if (!COOKIE_NAME.test(n)) {
    setOutcome(
      result,
      n
        ? 'A cookie name can’t contain spaces or ( ) < > @ , ; : \\ " / [ ] ? = { }.'
        : 'Enter a name first.',
      'warn',
    );
    name.focus();
    return null;
  }
  const age = maxAge.value.trim();
  if (age && !(Number.isInteger(Number(age)) && Number(age) > 0)) {
    setOutcome(result, 'The lifetime must be a whole number of seconds, or empty.', 'warn');
    maxAge.focus();
    return null;
  }
  return { name: n, maxAge: age ? Number(age) : undefined };
}

function browserCookieExercise($) {
  const form = $('cookie-form');
  const name = $('cookie-name');
  const value = $('cookie-value');
  const maxAge = $('cookie-max-age');
  const result = $('cookie-result');
  const rows = $('cookie-rows');

  const refresh = live(readCookies, (cookies) =>
    fillRows(rows, cookies, 2, 'The page can’t see any cookies.'),
  );

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = cookieFields(name, maxAge, result);
    if (!fields) return;
    const lifetime = fields.maxAge ? `; max-age=${fields.maxAge}` : '';
    document.cookie = `${fields.name}=${encodeURIComponent(value.value)}; path=/; SameSite=Lax${lifetime}`;
    refresh();
    if (hasCookie(fields.name)) {
      setOutcome(
        result,
        `Set “${fields.name}”${fields.maxAge ? ` for ${fields.maxAge} seconds` : ' until the browser closes'}.`,
        'done',
      );
    } else {
      setOutcome(
        result,
        `The browser refused “${fields.name}”. An HttpOnly cookie with that name may already exist.`,
        'warn',
      );
    }
  });
  $('cookie-delete').addEventListener('click', () => {
    const fields = cookieFields(name, maxAge, result);
    if (!fields) return;
    if (!hasCookie(fields.name)) {
      setOutcome(result, `The page has no cookie called “${fields.name}”.`, 'warn');
      return;
    }
    document.cookie = `${fields.name}=; path=/; max-age=0`;
    refresh();
    setOutcome(result, `Deleted “${fields.name}”.`, 'done');
  });
}

function serverCookieExercise($) {
  const form = $('server-cookie-form');
  const name = $('server-cookie-name');
  const value = $('server-cookie-value');
  const maxAge = $('server-cookie-max-age');
  const httpOnly = $('server-cookie-http-only');
  const result = $('server-cookie-result');
  const rows = $('server-cookie-rows');
  const buttons = ['set', 'delete', 'list'].map((b) => $(`server-cookie-${b}`));

  fillRows(rows, [], 2, 'Press “Ask the server” to see what it receives.');

  /** Runs a request with the buttons disabled, then shows what the server now receives. */
  async function run(send, done) {
    for (const b of buttons) b.disabled = true;
    try {
      const message = await send();
      const { cookies } = await api.get('/api/cookies');
      const entries = Object.entries(cookies).sort(([a], [b]) => a.localeCompare(b));
      fillRows(rows, entries, 2, 'The browser sent no cookies.');
      setOutcome(result, message ?? done(entries.length), 'done');
    } catch (err) {
      const detail = err instanceof ApiRequestError ? err.details[0]?.message : '';
      setOutcome(
        result,
        `The server refused: ${err.message}${detail ? ` (${detail})` : ''}`,
        'warn',
      );
    } finally {
      for (const b of buttons) b.disabled = false;
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = cookieFields(name, maxAge, result);
    if (!fields) return;
    run(async () => {
      await api.post('/api/cookies', {
        name: fields.name,
        value: value.value,
        httpOnly: httpOnly.checked,
        ...(fields.maxAge ? { maxAge: fields.maxAge } : {}),
      });
      return `The server set “${fields.name}”${httpOnly.checked ? ' (HttpOnly)' : ''}.`;
    });
  });
  $('server-cookie-delete').addEventListener('click', () => {
    const fields = cookieFields(name, maxAge, result);
    if (!fields) return;
    run(async () => {
      await api.delete(`/api/cookies/${encodeURIComponent(fields.name)}`);
      return `The server told the browser to delete “${fields.name}”.`;
    });
  });
  $('server-cookie-list').addEventListener('click', () =>
    run(
      async () => undefined,
      (count) => `The server received ${count} ${count === 1 ? 'cookie' : 'cookies'}.`,
    ),
  );
}

/** Promise wrapper for one IndexedDB request. */
const done = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function indexedDbExercise($) {
  const form = $('idb-form');
  const text = $('idb-text');
  const result = $('idb-result');
  const rows = $('idb-rows');
  let dbPromise;

  function open() {
    dbPromise ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      request.onsuccess = () => {
        // Another tab deleting the database asks us to let go.
        request.result.onversionchange = () => {
          request.result.close();
          dbPromise = undefined;
        };
        resolve(request.result);
      };
      request.onerror = () => {
        dbPromise = undefined;
        reject(request.error);
      };
    });
    return dbPromise;
  }

  async function store(mode) {
    return (await open()).transaction(STORE, mode).objectStore(STORE);
  }

  async function render() {
    const notes = await done((await store('readonly')).getAll());
    fillRows(
      rows,
      notes.map((note) => [
        String(note.id),
        note.text,
        note.addedAt.slice(0, 19).replace('T', ' '),
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-quiet btn-small',
            dataset: { testid: `idb-delete-${note.id}` },
            on: { click: () => act(() => remove(note.id)) },
          },
          'Delete',
          h('span', { class: 'visually-hidden' }, ` note ${note.id}`),
        ),
      ]),
      4,
      'The store is empty.',
    );
    return notes.length;
  }

  async function remove(id) {
    await done((await store('readwrite')).delete(id));
    return `Deleted note ${id}.`;
  }

  /** Runs an action, re-reads the store and reports; errors end up in the outcome line. */
  async function act(action) {
    try {
      const message = await action();
      await render();
      setOutcome(result, message, 'done');
    } catch (err) {
      setOutcome(result, `IndexedDB failed: ${err.message}`, 'warn');
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const note = text.value.trim();
    if (!note) {
      setOutcome(result, 'Write a note first.', 'warn');
      text.focus();
      return;
    }
    act(async () => {
      const id = await done(
        (await store('readwrite')).add({ text: note, addedAt: new Date().toISOString() }),
      );
      text.value = '';
      return `Added note ${id}.`;
    });
  });
  $('idb-clear').addEventListener('click', () =>
    act(async () => {
      await done((await store('readwrite')).clear());
      return 'Cleared the notes store.';
    }),
  );
  $('idb-delete-db').addEventListener('click', () =>
    act(async () => {
      if (dbPromise) (await dbPromise).close();
      dbPromise = undefined;
      await done(indexedDB.deleteDatabase(DB_NAME));
      // Showing the table opens it again, which creates a new, empty database.
      return 'Deleted the database. It was created again, empty.';
    }),
  );
  addEventListener('focus', () => render().catch(() => {}));

  return render()
    .then((count) =>
      setOutcome(result, `The database is open with ${count} ${count === 1 ? 'note' : 'notes'}.`),
    )
    .catch((err) => setOutcome(result, `IndexedDB is not available: ${err.message}`, 'warn'));
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    webStorageExercise($, 'local', localStorage, 'Local storage');
    webStorageExercise($, 'session', sessionStorage, 'Session storage');
    browserCookieExercise($);
    serverCookieExercise($);
    return indexedDbExercise($);
  },
});
