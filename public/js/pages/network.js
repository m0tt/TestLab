import { api, ApiRequestError } from '/js/api.js';
import { startPage } from '/js/app.js';
import { h } from '/js/ui.js';

const TICKER_LIMIT = 30;
const SYMBOLS = ['TLAB', 'BUGS', 'FLKY', 'WAIT'];

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** `GET /api/delay/:ms`, with a spinner and a Cancel that aborts the request. */
function slowExercise($) {
  const delay = $('slow-delay');
  const send = $('slow-send');
  const cancel = $('slow-cancel');
  const spinner = $('slow-spinner');
  const result = $('slow-result');
  let controller;

  send.addEventListener('click', async () => {
    controller = new AbortController();
    const started = performance.now();
    send.disabled = true;
    cancel.disabled = false;
    spinner.hidden = false;
    setOutcome(result, 'Waiting for the answer…');
    try {
      const { delayedMs } = await api.get(`/api/delay/${delay.value}`, {
        signal: controller.signal,
      });
      setOutcome(
        result,
        `Answered after ${seconds(performance.now() - started)} (the server waited ${delayedMs} ms).`,
        'done',
      );
    } catch (err) {
      if (err.name === 'AbortError') {
        setOutcome(result, `Cancelled after ${seconds(performance.now() - started)}.`, 'warn');
      } else {
        setOutcome(result, `The request failed: ${err.message}`, 'warn');
      }
    } finally {
      send.disabled = false;
      cancel.disabled = true;
      spinner.hidden = true;
    }
  });
  cancel.addEventListener('click', () => controller?.abort());
}

/** `GET /api/status/:code` for a chosen error status. */
function failExercise($) {
  const status = $('fail-status');
  const send = $('fail-send');
  const result = $('fail-result');

  send.addEventListener('click', async () => {
    send.disabled = true;
    setOutcome(result, 'Sending…');
    try {
      await api.get(`/api/status/${status.value}`);
      setOutcome(result, 'Unexpected: the request succeeded.', 'warn');
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setOutcome(result, `Failed with HTTP ${err.status} ${err.code}: ${err.message}`, 'done');
      } else {
        setOutcome(result, `The server could not be reached: ${err.message}`, 'warn');
      }
    } finally {
      send.disabled = false;
    }
  });
}

/** `GET /api/flaky`, once or with up to three retries; every attempt is listed. */
function flakyExercise($) {
  const retry = $('flaky-retry');
  const send = $('flaky-send');
  const attempts = $('flaky-attempts');
  const result = $('flaky-result');

  send.addEventListener('click', async () => {
    send.disabled = true;
    attempts.replaceChildren();
    setOutcome(result, 'Sending…');
    const tries = retry.checked ? 4 : 1;
    for (let attempt = 1; attempt <= tries; attempt += 1) {
      const item = h(
        'li',
        { 'data-state': 'pending', dataset: { testid: `flaky-attempt-${attempt}` } },
        `Attempt ${attempt}: waiting…`,
      );
      attempts.append(item);
      try {
        await api.get('/api/flaky');
        item.textContent = `Attempt ${attempt}: 200 OK`;
        item.dataset.state = 'done';
        setOutcome(
          result,
          `Succeeded on attempt ${attempt} of ${tries === 1 ? 1 : `up to ${tries}`}.`,
          'done',
        );
        send.disabled = false;
        return;
      } catch (err) {
        item.textContent = `Attempt ${attempt}: ${err.status ?? 'no answer'} ${err.code ?? err.message}`;
        item.dataset.state = 'warn';
        if (attempt < tries) await sleep(500);
      }
    }
    setOutcome(
      result,
      tries === 1 ? 'Failed. Try again, or tick Retry.' : `Failed ${tries} times in a row.`,
      'warn',
    );
    send.disabled = false;
  });
}

/** The browser's geolocation, behind its permission prompt. */
function geoExercise($) {
  const locate = $('geo-locate');
  const result = $('geo-result');
  const reasons = {
    1: 'Location access was blocked. Allow it for this site and try again.',
    2: 'The browser could not work out where you are.',
    3: 'Finding your location took too long (over 10 seconds).',
  };

  locate.addEventListener('click', () => {
    if (!('geolocation' in navigator)) {
      setOutcome(result, 'This browser has no geolocation.', 'warn');
      return;
    }
    locate.disabled = true;
    setOutcome(result, 'Asking the browser…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        locate.disabled = false;
        setOutcome(
          result,
          `Latitude ${coords.latitude.toFixed(4)}, longitude ${coords.longitude.toFixed(4)} (accurate to ${Math.round(coords.accuracy)} m).`,
          'done',
        );
      },
      (error) => {
        locate.disabled = false;
        setOutcome(result, reasons[error.code] ?? error.message, 'warn');
      },
      { timeout: 10_000 },
    );
  });
}

/** The WebSocket chat on /ws/chat. */
function chatExercise($) {
  const connectForm = $('chat-connect-form');
  const name = $('chat-name');
  const connect = $('chat-connect');
  const disconnect = $('chat-disconnect');
  const status = $('chat-status');
  const log = $('chat-log');
  const usersList = $('chat-users');
  const sendForm = $('chat-send-form');
  const message = $('chat-message');
  const send = $('chat-send');
  const result = $('chat-result');
  let socket;
  let me;

  function setConnected(state, label) {
    status.dataset.state = state;
    status.textContent = label;
    const open = state === 'open';
    connect.disabled = state !== 'closed';
    name.disabled = state !== 'closed';
    disconnect.disabled = state === 'closed';
    message.disabled = !open;
    send.disabled = !open;
  }

  function showUsers(users) {
    usersList.replaceChildren(
      ...users.map((u) =>
        h(
          'li',
          { 'data-state': u.id === me?.id ? 'me' : null },
          u.id === me?.id ? `${u.name} (you)` : u.name,
        ),
      ),
    );
  }

  function addEntry(kind, ...content) {
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    const entry = h('li', { 'data-kind': kind }, ...content);
    log.append(entry);
    if (atBottom) log.scrollTop = log.scrollHeight;
    return entry;
  }

  const addMessage = (m) =>
    addEntry(
      m.from.id === me?.id ? 'mine' : 'message',
      h('span', { class: 'chat-from' }, m.from.name),
      ' ',
      h('span', { class: 'chat-text', dataset: { testid: `chat-message-${m.id}` } }, m.text),
    );

  const handlers = {
    welcome(data) {
      me = data.you;
      log.replaceChildren();
      data.history.forEach(addMessage);
      showUsers(data.users);
      addEntry('system', `You joined as ${me.name}.`);
      setOutcome(
        result,
        `Connected as ${me.name}. ${data.users.length} ${data.users.length === 1 ? 'person is' : 'people are'} in the room.`,
        'done',
      );
    },
    message: addMessage,
    join(data) {
      showUsers(data.users);
      addEntry('system', `${data.user.name} joined.`);
    },
    leave(data) {
      showUsers(data.users);
      addEntry('system', `${data.user.name} left.`);
    },
    bot(data) {
      addEntry('bot', h('span', { class: 'chat-from' }, data.from.name), ' ', data.text);
    },
    system(data) {
      addEntry('system', data.text);
    },
    error(data) {
      addEntry('error', `The server refused that: ${data.message}`);
    },
  };

  connectForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const query = name.value.trim() ? `?name=${encodeURIComponent(name.value.trim())}` : '';
    setConnected('connecting', 'Connecting…');
    setOutcome(result, 'Connecting…');
    socket = new WebSocket(`${scheme}://${location.host}/ws/chat${query}`);
    socket.addEventListener('open', () => {
      setConnected('open', 'Connected');
      message.focus();
    });
    socket.addEventListener('message', (event) => {
      const data = JSON.parse(event.data);
      handlers[data.type]?.(data);
    });
    socket.addEventListener('close', (event) => {
      const byUs = event.code === 1000;
      setConnected('closed', 'Not connected');
      usersList.replaceChildren();
      me = undefined;
      addEntry('system', byUs ? 'You left the room.' : 'The connection was lost.');
      setOutcome(
        result,
        byUs ? 'Disconnected.' : 'The connection was lost. Press Connect to join again.',
        byUs ? null : 'warn',
      );
    });
  });

  disconnect.addEventListener('click', () => socket?.close(1000, 'Left the room'));

  sendForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = message.value.trim();
    if (!text || socket?.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: 'message', text }));
    message.value = '';
  });

  // Suggest the account's first name as the nickname (always 200, logged in or not).
  return api
    .get('/api/auth/session')
    .then(({ user }) => {
      if (user && !name.value) name.value = user.firstName;
    })
    .catch(() => {});
}

/** The server-sent events ticker on /api/stream/ticker. */
function tickerExercise($) {
  const start = $('ticker-start');
  const stop = $('ticker-stop');
  const status = $('ticker-status');
  const rows = $('ticker-rows');
  const result = $('ticker-result');
  const cells = {};
  let source;
  let lastId = 0;

  rows.replaceChildren(
    ...SYMBOLS.map((symbol) => {
      const key = symbol.toLowerCase();
      cells[symbol] = {
        price: h('td', { class: 'num', dataset: { testid: `ticker-price-${key}` } }, '–'),
        change: h('td', { class: 'num', dataset: { testid: `ticker-change-${key}` } }, '–'),
      };
      return h(
        'tr',
        { dataset: { testid: `ticker-row-${key}` } },
        h('th', { scope: 'row' }, symbol),
        cells[symbol].price,
        cells[symbol].change,
      );
    }),
  );

  function setRunning(state, label) {
    status.dataset.state = state;
    status.textContent = label;
    start.disabled = state !== 'closed';
    stop.disabled = state === 'closed';
  }

  function close() {
    source?.close();
    source = undefined;
    setRunning('closed', 'Stopped');
  }

  start.addEventListener('click', () => {
    if (lastId >= TICKER_LIMIT) lastId = 0;
    setRunning('connecting', 'Connecting…');
    source = new EventSource(
      `/api/stream/ticker?limit=${TICKER_LIMIT}${lastId ? `&lastEventId=${lastId}` : ''}`,
    );
    source.addEventListener('open', () => setRunning('open', 'Live'));
    source.addEventListener('tick', (event) => {
      const { seq, prices } = JSON.parse(event.data);
      lastId = seq;
      for (const { symbol, price, change } of prices) {
        const cell = cells[symbol];
        if (!cell) continue;
        cell.price.textContent = price.toFixed(2);
        cell.change.textContent = `${change > 0 ? '+' : ''}${change.toFixed(2)}`;
        cell.change.dataset.state = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
      }
      setOutcome(result, `Event ${seq} of ${TICKER_LIMIT} received.`);
    });
    source.addEventListener('end', () => {
      close();
      setOutcome(result, `The stream ended after ${TICKER_LIMIT} events.`, 'done');
    });
    source.addEventListener('error', () => {
      // EventSource reconnects by itself (sending Last-Event-ID) unless it gave up.
      if (source?.readyState === EventSource.CONNECTING) setRunning('connecting', 'Reconnecting…');
      else if (source) {
        close();
        setOutcome(result, 'The stream failed. Press Start to try again.', 'warn');
      }
    });
  });

  stop.addEventListener('click', () => {
    close();
    setOutcome(result, `Stopped after event ${lastId}. Start carries on from there.`);
  });
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    slowExercise($);
    failExercise($);
    flakyExercise($);
    geoExercise($);
    tickerExercise($);
    return chatExercise($);
  },
});
