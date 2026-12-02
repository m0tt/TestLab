import { startPage } from '/js/app.js';
import { api } from '/js/api.js';
import { setFieldError, validate } from '/js/forms.js';
import { h } from '/js/ui.js';
import '/js/components/tl-rating.js';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

/** Moves through `count` items with arrow keys, Home and End; returns the new index or -1. */
function arrowIndex(key, index, count, { vertical = false } = {}) {
  const next = vertical ? 'ArrowDown' : 'ArrowRight';
  const prev = vertical ? 'ArrowUp' : 'ArrowLeft';
  if (key === next) return (index + 1) % count;
  if (key === prev) return (index - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return -1;
}

// ---- Tabs ----

const REVIEWS = [
  ['Marta', 'Bright enough for reading, and the arm stays where I put it.'],
  ['Jonas', 'The base is heavy in a good way. Cable could be longer.'],
  ['Priya', 'Warm light without the flicker my old lamp had.'],
];

function tabsExercise($) {
  const root = $('tabs');
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const panels = [...root.querySelectorAll('[role="tabpanel"]')];
  const reviewsPanel = $('panel-reviews');
  const result = $('tabs-result');
  let reviews = 'not-loaded';

  const name = (i) => tabs[i].textContent.trim();

  function loadReviews() {
    reviews = 'loading';
    reviewsPanel.setAttribute('aria-busy', 'true');
    setTimeout(() => {
      reviewsPanel.replaceChildren(
        h(
          'ul',
          { class: 'reviews', dataset: { testid: 'reviews-list' } },
          REVIEWS.map(([author, text], i) =>
            h(
              'li',
              { dataset: { testid: `review-${i + 1}` } },
              h('strong', {}, author),
              h('p', {}, text),
            ),
          ),
        ),
      );
      reviewsPanel.removeAttribute('aria-busy');
      reviews = 'loaded';
      if (tabs[2].getAttribute('aria-selected') === 'true') {
        setOutcome(result, `Showing Reviews: ${REVIEWS.length} reviews.`, 'done');
      }
    }, 1000);
  }

  function select(index, { focus = false } = {}) {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (focus) tabs[index].focus();
    if (index === 2 && reviews !== 'loaded') {
      if (reviews === 'not-loaded') loadReviews();
      setOutcome(result, 'Showing Reviews. Loading…');
    } else {
      setOutcome(result, `Showing ${name(index)}.`, index === 0 ? undefined : 'done');
    }
  }

  tabs.forEach((tab, i) => tab.addEventListener('click', () => select(i)));
  root.querySelector('[role="tablist"]').addEventListener('keydown', (event) => {
    const current = tabs.indexOf(document.activeElement);
    if (current === -1) return;
    const next = arrowIndex(event.key, current, tabs.length);
    if (next === -1) return;
    event.preventDefault();
    select(next, { focus: true });
  });
}

// ---- Accordion: one section open at a time ----

function accordionExercise($) {
  const root = $('accordion');
  const result = $('accordion-result');
  const triggers = [...root.querySelectorAll('button[aria-controls]')];
  const panelOf = (trigger) => trigger.closest('h3').nextElementSibling;

  const set = (trigger, open) => {
    trigger.setAttribute('aria-expanded', String(open));
    panelOf(trigger).hidden = !open;
  };

  triggers.forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const opening = trigger.getAttribute('aria-expanded') !== 'true';
      triggers.forEach((other) => set(other, false));
      set(trigger, opening);
      const question = trigger.textContent.trim();
      if (opening) setOutcome(result, `Open: ${question}`, 'done');
      else setOutcome(result, 'All questions are closed.');
    });
  });
}

// ---- Carousel ----

const TIPS = [
  [
    'Prefer roles and labels',
    'Locators built on roles and labels follow what people see, so they survive markup changes.',
  ],
  [
    'Wait for a state, not a time',
    'Check for the thing that should appear instead of sleeping for a fixed number of seconds.',
  ],
  ['One reason to fail', 'A test that checks one behaviour tells you exactly what broke.'],
  ['Start from known data', 'Reset before a run: POST /api/reset puts the seed data back.'],
  ['Read the trace', 'A trace or a screenshot usually explains a failure faster than a rerun.'],
];
const ROTATE_MS = 5000;

function carouselExercise($) {
  const root = $('carousel');
  const track = $('carousel-track');
  const dotsBox = $('carousel-dots');
  const pause = $('carousel-pause');
  const prev = $('carousel-prev');
  const next = $('carousel-next');
  const result = $('carousel-result');
  let index = 0;
  let paused = false;
  let hovered = false;
  let focused = false;

  const slides = TIPS.map(([title, text], i) =>
    h(
      'div',
      {
        class: 'slide',
        role: 'group',
        'aria-roledescription': 'slide',
        'aria-label': `${i + 1} of ${TIPS.length}`,
        dataset: { testid: `carousel-slide-${i + 1}` },
      },
      h('p', { class: 'slide-number', 'aria-hidden': 'true' }, String(i + 1)),
      h('h3', {}, title),
      h('p', {}, text),
    ),
  );
  const dots = TIPS.map((_, i) =>
    h('button', {
      type: 'button',
      class: 'carousel-dot',
      'aria-label': `Show tip ${i + 1}`,
      dataset: { testid: `carousel-dot-${i + 1}` },
      on: { click: () => show(i) },
    }),
  );
  track.replaceChildren(...slides);
  dotsBox.replaceChildren(...dots);

  const report = () => {
    const state = paused ? 'Paused' : hovered || focused ? 'On hold while in use' : 'Rotating';
    setOutcome(result, `Showing tip ${index + 1} of ${TIPS.length}. ${state}.`);
  };

  function show(i) {
    index = (i + TIPS.length) % TIPS.length;
    track.style.transform = `translateX(-${index * 100}%)`;
    slides.forEach((slide, n) => {
      const current = n === index;
      slide.setAttribute('aria-hidden', String(!current));
      slide.inert = !current;
      if (current) dots[n].setAttribute('aria-current', 'true');
      else dots[n].removeAttribute('aria-current');
    });
    report();
  }

  const update = () => {
    pause.textContent = paused ? 'Play' : 'Pause';
    // Announce slide changes only when they don't happen on their own.
    track.setAttribute('aria-live', paused ? 'polite' : 'off');
    report();
  };

  setInterval(() => {
    if (!paused && !hovered && !focused) show(index + 1);
  }, ROTATE_MS);

  pause.addEventListener('click', () => {
    paused = !paused;
    update();
  });
  prev.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  root.addEventListener('pointerenter', () => {
    hovered = true;
    report();
  });
  root.addEventListener('pointerleave', () => {
    hovered = false;
    report();
  });
  root.addEventListener('focusin', () => {
    focused = true;
    report();
  });
  root.addEventListener('focusout', (event) => {
    if (root.contains(event.relatedTarget)) return;
    focused = false;
    report();
  });

  show(0);
}

// ---- Date picker ----

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAYS_AHEAD = 60;

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const longDate = (d) =>
  `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d, n) => {
  // Keep the day of the month where possible (31 March + 1 month → 30 April).
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last));
};
const monthStart = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const sameDay = (a, b) => a && b && isoDate(a) === isoDate(b);

function datePickerExercise($) {
  const stage = $('date-stage');
  const input = $('date-input');
  const toggle = $('date-toggle');
  const error = $('date-error');
  const calendar = $('calendar');
  const prev = $('calendar-prev');
  const next = $('calendar-next');
  const monthLabel = $('calendar-month');
  const body = $('calendar-body');
  const result = $('date-result');

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const min = today;
  const max = addDays(today, DAYS_AHEAD);
  const firstShown = monthStart(min);
  const lastShown = new Date(max.getFullYear(), max.getMonth() + 1, 0);

  let selected = null;
  let active = today;
  const buttons = new Map();

  /** Why a day can't be chosen, or '' when it can. */
  function problem(d) {
    if (d < min) return 'That day has already passed.';
    if (d > max) return `Choose a day at most ${DAYS_AHEAD} days ahead.`;
    if (d.getDay() === 0 || d.getDay() === 6) return 'Deliveries are on weekdays only.';
    return '';
  }

  function firstAvailable() {
    let d = min;
    while (problem(d)) d = addDays(d, 1);
    return d;
  }

  function render() {
    const month = monthStart(active);
    monthLabel.textContent = `${MONTHS[month.getMonth()]} ${month.getFullYear()}`;
    prev.disabled = month <= firstShown;
    next.disabled = monthStart(addMonths(month, 1)) > lastShown;
    buttons.clear();
    const rows = [];
    let row = h('tr');
    for (let i = 0, offset = (month.getDay() + 6) % 7; i < offset; i++) row.append(h('td'));
    for (let d = month; d.getMonth() === month.getMonth(); d = addDays(d, 1)) {
      const day = d;
      const blocked = Boolean(problem(day));
      const button = h(
        'button',
        {
          type: 'button',
          class: 'day',
          tabindex: sameDay(day, active) ? '0' : '-1',
          'aria-label': longDate(day),
          'aria-disabled': blocked ? 'true' : null,
          'aria-current': sameDay(day, today) ? 'date' : null,
          dataset: { testid: `date-${isoDate(day)}` },
          on: { click: () => choose(day) },
        },
        String(day.getDate()),
      );
      buttons.set(isoDate(day), button);
      row.append(
        h(
          'td',
          { role: 'gridcell', 'aria-selected': sameDay(day, selected) ? 'true' : 'false' },
          button,
        ),
      );
      if (row.children.length === 7) {
        rows.push(row);
        row = h('tr');
      }
    }
    if (row.children.length) rows.push(row);
    body.replaceChildren(...rows);
  }

  function focusActive() {
    buttons.get(isoDate(active))?.focus();
  }

  function open() {
    active = selected ?? firstAvailable();
    render();
    calendar.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    focusActive();
  }

  function close({ returnFocus = false } = {}) {
    if (calendar.hidden) return;
    calendar.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    if (returnFocus) toggle.focus();
  }

  function accept(d) {
    selected = d;
    input.value = isoDate(d);
    setFieldError(input, error, '');
    setOutcome(result, `Delivery on ${longDate(d)}.`, 'done');
  }

  function choose(d) {
    const reason = problem(d);
    if (reason) {
      move(d);
      setOutcome(result, `${longDate(d)} can't be chosen. ${reason}`, 'warn');
      return;
    }
    accept(d);
    close({ returnFocus: true });
  }

  function move(d) {
    if (d < firstShown) d = firstShown;
    if (d > lastShown) d = lastShown;
    const redraw = monthStart(d).getTime() !== monthStart(active).getTime();
    const old = buttons.get(isoDate(active));
    active = d;
    if (redraw) render();
    else {
      old?.setAttribute('tabindex', '-1');
      buttons.get(isoDate(d))?.setAttribute('tabindex', '0');
    }
    focusActive();
  }

  /** Reads what was typed: an empty field clears the choice, anything else must be valid. */
  function readTyped() {
    const text = input.value.trim();
    if (!text) {
      selected = null;
      setFieldError(input, error, '');
      setOutcome(result, 'No date chosen.');
      return;
    }
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    let message;
    let d;
    if (!match) message = 'Use the format YYYY-MM-DD, for example 2027-01-15.';
    else {
      const [y, m, day] = match.slice(1).map(Number);
      d = new Date(y, m - 1, day);
      if (d.getFullYear() !== y || d.getMonth() !== m - 1 || d.getDate() !== day)
        message = 'That date does not exist.';
      else message = problem(d);
    }
    if (message) {
      selected = null;
      setFieldError(input, error, message);
      setOutcome(result, `Not accepted: ${message}`, 'warn');
    } else accept(d);
  }

  toggle.addEventListener('click', () => (calendar.hidden ? open() : close()));
  prev.addEventListener('click', () => {
    active = addMonths(active, -1);
    if (active < firstShown) active = firstShown;
    render();
  });
  next.addEventListener('click', () => {
    active = addMonths(active, 1);
    if (active > lastShown) active = lastShown;
    render();
  });

  body.addEventListener('keydown', (event) => {
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const weekday = (active.getDay() + 6) % 7;
    let target;
    if (event.key in steps) target = addDays(active, steps[event.key]);
    else if (event.key === 'Home') target = addDays(active, -weekday);
    else if (event.key === 'End') target = addDays(active, 6 - weekday);
    else if (event.key === 'PageUp') target = addMonths(active, -1);
    else if (event.key === 'PageDown') target = addMonths(active, 1);
    else return;
    event.preventDefault();
    move(target);
  });

  calendar.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    close({ returnFocus: true });
  });

  input.addEventListener('change', readTyped);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      readTyped();
    } else if (event.key === 'ArrowDown' && event.altKey) {
      event.preventDefault();
      open();
    }
  });

  // Clicking or tabbing anywhere outside the picker closes the calendar.
  const outside = (event) => {
    if (calendar.hidden || stage.contains(event.target)) return;
    close();
  };
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  // Inside the stage, only the calendar and its button keep it open.
  stage.addEventListener('focusin', (event) => {
    if (!calendar.contains(event.target) && event.target !== toggle) close();
  });
}

// ---- Autocomplete ----

const MIN_CHARS = 2;
const DEBOUNCE_MS = 300;

function autocompleteExercise($) {
  const input = $('ac-input');
  const list = $('ac-list');
  const status = $('ac-status');
  const count = $('ac-count');
  const result = $('ac-result');
  let timer;
  let controller;
  let requests = 0;
  let options = [];
  let active = -1;

  function setActive(i) {
    active = i;
    options.forEach(({ el }, n) => el.setAttribute('aria-selected', String(n === i)));
    if (i === -1) input.removeAttribute('aria-activedescendant');
    else {
      input.setAttribute('aria-activedescendant', `ac-option-${options[i].product.id}`);
      options[i].el.scrollIntoView({ block: 'nearest' });
    }
  }

  function openList() {
    if (!options.length) return;
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function closeList() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    setActive(-1);
  }

  function choose(product) {
    input.value = product.name;
    options = [];
    closeList();
    status.textContent = '';
    setOutcome(
      result,
      `Chosen: ${product.name} (${product.sku}), ${money.format(product.price)}.`,
      'done',
    );
  }

  function render(products, query) {
    options = products.map((product) => ({
      product,
      el: h(
        'li',
        {
          role: 'option',
          id: `ac-option-${product.id}`,
          'aria-selected': 'false',
          class: 'option',
          dataset: { testid: `autocomplete-option-${product.id}` },
          on: {
            // Keep focus in the input so the list doesn't close before the click lands.
            mousedown: (event) => event.preventDefault(),
            click: () => choose(product),
          },
        },
        h('span', {}, product.name),
        h('span', { class: 'option-meta' }, money.format(product.price)),
      ),
    }));
    list.replaceChildren(...options.map((o) => o.el));
    setActive(-1);
    if (options.length) {
      status.textContent = `${options.length} suggestion${options.length === 1 ? '' : 's'}.`;
      openList();
    } else {
      status.textContent = `No products match “${query}”.`;
      closeList();
    }
  }

  async function search(query) {
    controller?.abort();
    controller = new AbortController();
    requests += 1;
    count.textContent = String(requests);
    status.textContent = 'Searching…';
    try {
      const params = new URLSearchParams({ q: query, limit: '8', sort: 'name' });
      const { data } = await api.get(`/api/products?${params}`, { signal: controller.signal });
      render(data, query);
    } catch (err) {
      if (err.name === 'AbortError') return;
      status.textContent = `Search failed: ${err.message}`;
      closeList();
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    controller?.abort();
    const query = input.value.trim();
    options = [];
    closeList();
    if (query.length < MIN_CHARS) {
      status.textContent = query ? `Type at least ${MIN_CHARS} characters.` : '';
      return;
    }
    status.textContent = '';
    timer = setTimeout(() => search(query), DEBOUNCE_MS);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!options.length) return;
      event.preventDefault();
      openList();
      const down = event.key === 'ArrowDown';
      const last = options.length - 1;
      if (active === -1) setActive(down ? 0 : last);
      else setActive(down ? (active === last ? 0 : active + 1) : active === 0 ? last : active - 1);
    } else if (event.key === 'Enter') {
      if (list.hidden || active === -1) return;
      event.preventDefault();
      choose(options[active].product);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      if (!list.hidden) closeList();
      else {
        input.value = '';
        options = [];
        status.textContent = '';
      }
    }
  });

  input.addEventListener('blur', closeList);
  input.addEventListener('focus', openList);
}

// ---- Wizard ----

const STEP_NAMES = ['Details', 'Plan', 'Confirm'];
const PLANS = { free: 'Free', team: 'Team', business: 'Business' };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function wizardExercise($) {
  const form = $('wizard');
  const stepList = [...$('wizard-steps').children];
  const steps = [1, 2, 3].map((n) => $(`wizard-step-${n}`));
  const name = $('wiz-name');
  const email = $('wiz-email');
  const seatsField = $('wiz-seats-field');
  const seats = $('wiz-seats');
  const terms = $('wiz-terms');
  const summary = $('wiz-summary');
  const back = $('wiz-back');
  const next = $('wiz-next');
  const result = $('wizard-result');
  const errors = {
    name: $('wiz-name-error'),
    email: $('wiz-email-error'),
    seats: $('wiz-seats-error'),
    terms: $('wiz-terms-error'),
  };
  let step = 1;
  let finished = false;

  const plan = () => form.elements.plan.value;
  const paid = () => plan() !== 'free';

  const rules = {
    1: {
      name: {
        input: name,
        error: errors.name,
        check: (v) => (v.trim() ? '' : 'Enter your name.'),
      },
      email: {
        input: email,
        error: errors.email,
        check: (v) =>
          !v.trim()
            ? 'Enter your email address.'
            : EMAIL.test(v.trim())
              ? ''
              : 'Enter an email address like name@example.com.',
      },
    },
    2: {
      seats: {
        input: seats,
        error: errors.seats,
        check: (v) => {
          if (!paid()) return '';
          const n = Number(v);
          return Number.isInteger(n) && n >= 2 && n <= 50 ? '' : 'Choose from 2 to 50 seats.';
        },
      },
    },
    3: {
      terms: {
        input: terms,
        error: errors.terms,
        check: (v) => (v ? '' : 'Tick the box to agree to the terms.'),
      },
    },
  };

  function fillSummary() {
    const rows = [
      ['Name', name.value.trim()],
      ['Email', email.value.trim()],
      ['Plan', PLANS[plan()]],
    ];
    if (paid()) rows.push(['Seats', seats.value]);
    summary.replaceChildren(
      ...rows.flatMap(([label, value]) => [h('dt', {}, label), h('dd', {}, value)]),
    );
  }

  function goTo(n) {
    step = n;
    steps.forEach((fieldset, i) => (fieldset.hidden = i !== n - 1));
    stepList.forEach((li, i) => {
      if (i === n - 1) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
      if (i < n - 1) li.dataset.state = 'done';
      else delete li.dataset.state;
    });
    back.hidden = n === 1;
    next.textContent = n === 3 ? 'Create account' : 'Next';
    if (n === 3) fillSummary();
    steps[n - 1].querySelector('legend').focus();
    setOutcome(result, `Step ${n} of 3: ${STEP_NAMES[n - 1]}.`);
  }

  function startOver() {
    finished = false;
    form.reset();
    setFieldError(name, errors.name, '');
    setFieldError(email, errors.email, '');
    setFieldError(seats, errors.seats, '');
    setFieldError(terms, errors.terms, '');
    seatsField.hidden = true;
    steps.forEach((fieldset) => (fieldset.disabled = false));
    goTo(1);
  }

  form.addEventListener('change', (event) => {
    if (event.target.name === 'plan') {
      seatsField.hidden = !paid();
      if (!paid()) setFieldError(seats, errors.seats, '');
    }
  });

  back.addEventListener('click', () => goTo(step - 1));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (finished) return startOver();
    if (!validate(rules[step])) {
      setOutcome(result, `Step ${step} of 3: fix the highlighted fields.`, 'warn');
      return;
    }
    if (step < 3) return goTo(step + 1);
    finished = true;
    steps.forEach((fieldset) => (fieldset.disabled = true));
    stepList.forEach((li) => {
      li.removeAttribute('aria-current');
      li.dataset.state = 'done';
    });
    back.hidden = true;
    next.textContent = 'Start over';
    const seatText = paid() ? ` with ${seats.value} seats` : '';
    setOutcome(
      result,
      `Account created for ${name.value.trim()} on the ${PLANS[plan()]} plan${seatText}.`,
      'done',
    );
  });
}

// ---- Star rating ----

function ratingExercise($) {
  const rating = $('rating-input');
  const clear = $('rating-clear');
  const result = $('rating-result');

  rating.addEventListener('change', (event) => {
    clear.disabled = false;
    setOutcome(result, `You rated it ${event.detail.value} of ${rating.max}.`, 'done');
  });
  clear.addEventListener('click', () => {
    rating.value = 0;
    clear.disabled = true;
    setOutcome(result, 'Not rated yet.');
  });
}

// ---- Switches ----

const SAVE_MS = 1000;

function togglesExercise($) {
  const root = $('toggles');
  const result = $('toggles-result');
  const controls = [...root.querySelectorAll('[role="switch"]')];
  const isOn = (el) =>
    el instanceof HTMLInputElement ? el.checked : el.getAttribute('aria-checked') === 'true';

  const report = () => {
    const on = controls.filter(isOn).map((el) => el.dataset.name);
    setOutcome(result, on.length ? `On: ${on.join(', ')}.` : 'All settings are off.');
  };

  for (const control of controls) {
    if (control instanceof HTMLInputElement) {
      control.addEventListener('change', report);
      continue;
    }
    control.addEventListener('click', () => {
      if (control.getAttribute('aria-busy') === 'true') return;
      const value = !isOn(control);
      if (!control.dataset.slow) {
        control.setAttribute('aria-checked', String(value));
        report();
        return;
      }
      control.setAttribute('aria-busy', 'true');
      setOutcome(result, `Saving ${control.dataset.name}…`);
      setTimeout(() => {
        control.setAttribute('aria-checked', String(value));
        control.removeAttribute('aria-busy');
        report();
      }, SAVE_MS);
    });
  }
}

// ---- Tree view and breadcrumbs ----

const TREE = {
  name: 'testlab',
  children: [
    {
      name: 'docs',
      children: [
        { name: 'plan.txt' },
        { name: 'reports', children: [{ name: 'q1.csv' }, { name: 'q2.csv' }, { name: 'q3.pdf' }] },
      ],
    },
    {
      name: 'public',
      children: [
        { name: 'index.html' },
        { name: 'css', children: [{ name: 'base.css' }, { name: 'theme.css' }] },
      ],
    },
    {
      name: 'server',
      children: [
        { name: 'app.ts' },
        { name: 'routes', children: [{ name: 'files.ts' }, { name: 'orders.ts' }] },
      ],
    },
    { name: 'package.json' },
  ],
};

const FILE_KINDS = {
  txt: 'Text file',
  csv: 'CSV file',
  pdf: 'PDF document',
  html: 'HTML page',
  css: 'Stylesheet',
  ts: 'TypeScript source',
  json: 'JSON file',
};

function treeExercise($) {
  const tree = $('tree');
  const crumbs = $('breadcrumbs');
  const detail = $('tree-detail');
  const result = $('tree-result');
  const nodeOf = new WeakMap();
  let selected;
  let focused;

  /** Builds the <li role="treeitem"> for a node and everything under it. */
  function build(node, parent, level) {
    node.parent = parent;
    node.path = parent ? [parent.path, node.name].filter(Boolean).join('/') : '';
    const slug = node.path ? node.path.replace(/[^a-z0-9]+/gi, '-').toLowerCase() : 'root';
    node.slug = slug;
    const folder = Boolean(node.children);
    node.el = h(
      'li',
      {
        role: 'treeitem',
        class: 'tree-item',
        tabindex: '-1',
        'aria-selected': 'false',
        'aria-expanded': folder ? String(level === 1) : null,
        'data-kind': folder ? 'folder' : 'file',
        dataset: { testid: `tree-item-${slug}` },
      },
      h('span', { class: 'tree-label' }, node.name),
    );
    if (folder) {
      node.group = h(
        'ul',
        { role: 'group', hidden: level === 1 ? null : true },
        node.children.map((child) => build(child, node, level + 1)),
      );
      node.el.append(node.group);
    }
    nodeOf.set(node.el, node);
    return node.el;
  }

  const visible = () =>
    [...tree.querySelectorAll('[role="treeitem"]')]
      .filter((el) => !el.parentElement.closest('[role="group"][hidden]'))
      .map((el) => nodeOf.get(el));

  const isOpen = (node) => node.el.getAttribute('aria-expanded') === 'true';

  function focusNode(node, { move = true } = {}) {
    if (focused) focused.el.tabIndex = -1;
    focused = node;
    node.el.tabIndex = 0;
    if (move) node.el.focus();
  }

  function setOpen(node, open) {
    if (!node.children) return;
    node.el.setAttribute('aria-expanded', String(open));
    node.group.hidden = !open;
    // A collapsed folder takes over the tab stop of anything hidden inside it.
    if (!open && focused && node.group.contains(focused.el)) {
      focusNode(node, { move: node.group.contains(document.activeElement) });
    }
  }

  const ancestors = (node) => {
    const chain = [];
    for (let n = node; n; n = n.parent) chain.unshift(n);
    return chain;
  };

  function describe(node) {
    if (node.children) {
      const n = node.children.length;
      return `Folder with ${n} item${n === 1 ? '' : 's'}.`;
    }
    const ext = node.name.split('.').pop();
    return `${FILE_KINDS[ext] ?? 'File'}.`;
  }

  function select(node) {
    if (selected) selected.el.setAttribute('aria-selected', 'false');
    selected = node;
    node.el.setAttribute('aria-selected', 'true');
    // Make sure every folder above it is open so it can be seen.
    ancestors(node)
      .slice(0, -1)
      .forEach((n) => setOpen(n, true));
    const chain = ancestors(node);
    crumbs.replaceChildren(
      ...chain.map((n, i) =>
        h(
          'li',
          {},
          i === chain.length - 1
            ? h(
                'span',
                { 'aria-current': 'location', dataset: { testid: `breadcrumb-${n.slug}` } },
                n.name,
              )
            : h(
                'button',
                {
                  type: 'button',
                  class: 'crumb',
                  dataset: { testid: `breadcrumb-${n.slug}` },
                  on: {
                    click: () => {
                      select(n);
                      focusNode(n);
                    },
                  },
                },
                n.name,
              ),
        ),
      ),
    );
    detail.textContent = describe(node);
    setOutcome(result, `Selected: ${node.path || TREE.name}.`, node === TREE ? undefined : 'done');
  }

  tree.append(build(TREE, null, 1));
  select(TREE);
  focusNode(TREE, { move: false });

  /** Opens a closed folder; a folder that is already selected opens or closes. */
  function activate(node) {
    if (node.children) {
      if (!isOpen(node)) setOpen(node, true);
      else if (selected === node) setOpen(node, false);
    }
    select(node);
  }

  tree.addEventListener('click', (event) => {
    const el = event.target.closest('[role="treeitem"]');
    if (!el) return;
    const node = nodeOf.get(el);
    activate(node);
    focusNode(node);
  });

  tree.addEventListener('keydown', (event) => {
    const node = focused;
    const items = visible();
    const i = items.indexOf(node);
    switch (event.key) {
      case 'ArrowDown':
        if (i < items.length - 1) focusNode(items[i + 1]);
        break;
      case 'ArrowUp':
        if (i > 0) focusNode(items[i - 1]);
        break;
      case 'ArrowRight':
        if (node.children && !isOpen(node)) setOpen(node, true);
        else if (node.children) focusNode(node.children[0]);
        break;
      case 'ArrowLeft':
        if (node.children && isOpen(node)) setOpen(node, false);
        else if (node.parent) focusNode(node.parent);
        break;
      case 'Home':
        focusNode(items[0]);
        break;
      case 'End':
        focusNode(items[items.length - 1]);
        break;
      case 'Enter':
      case ' ':
        activate(node);
        break;
      default:
        return;
    }
    event.preventDefault();
  });
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    tabsExercise($);
    accordionExercise($);
    carouselExercise($);
    datePickerExercise($);
    autocompleteExercise($);
    wizardExercise($);
    ratingExercise($);
    togglesExercise($);
    treeExercise($);
  },
});
