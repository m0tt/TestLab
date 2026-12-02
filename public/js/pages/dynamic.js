import { startPage } from '/js/app.js';
import { request } from '/js/api.js';
import { h } from '/js/ui.js';

const FEED_TOTAL = 100;
const FEED_BATCH = 10;
const GALLERY_SIZE = 12;
const MORE_LIMIT = 6;

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** A random whole number of milliseconds from `min` to `max`. */
const between = (min, max) => Math.round(min + Math.random() * (max - min));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

/** Appears after a delay: the box is created, not unhidden. */
function appearExercise($) {
  const stage = $('appear-stage');
  const start = $('appear-start');
  const result = $('appear-result');
  let box;

  start.addEventListener('click', async () => {
    box?.remove();
    start.disabled = true;
    setOutcome(result, 'Waiting for the box to appear…');
    const ms = between(1000, 5000);
    await wait(ms);
    box = h(
      'div',
      { class: 'late-box', dataset: { testid: 'appear-box' } },
      h('span', {}, 'Here I am.'),
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn-small',
          dataset: { testid: 'appear-button' },
          on: { click: () => setOutcome(result, 'Clicked the late button.', 'done') },
        },
        'Late button',
      ),
    );
    stage.append(box);
    start.disabled = false;
    start.textContent = 'Start again';
    setOutcome(result, `The box appeared after ${seconds(ms)}. Press its button.`);
  });
}

/** Disappears: one box is removed from the DOM, the other only hidden. */
function vanishExercise($) {
  const stage = $('vanish-stage');
  const start = $('vanish-start');
  const removed = $('vanish-removed');
  const hidden = $('vanish-hidden');
  const result = $('vanish-result');
  let run = 0;

  const report = () => {
    const gone = [!removed.isConnected && 'removed', hidden.hidden && 'hidden'].filter(Boolean);
    if (gone.length === 2) {
      setOutcome(result, 'Both boxes are gone: one removed, one hidden.', 'done');
      start.disabled = false;
      start.textContent = 'Start again';
    } else if (gone.length === 1) {
      setOutcome(result, `The ${gone[0]} box is gone. Waiting for the other one…`);
    }
  };

  start.addEventListener('click', () => {
    run += 1;
    const current = run;
    if (!removed.isConnected) stage.insertBefore(removed, hidden);
    hidden.hidden = false;
    start.disabled = true;
    setOutcome(result, 'Both boxes are here. Waiting for them to go…');
    setTimeout(
      () => {
        if (current !== run) return;
        removed.remove();
        report();
      },
      between(1000, 5000),
    );
    setTimeout(
      () => {
        if (current !== run) return;
        hidden.hidden = true;
        report();
      },
      between(1000, 5000),
    );
  });
}

/** Text changes: the same element goes through several texts. */
function textExercise($) {
  const start = $('text-start');
  const status = $('text-status');
  const result = $('text-result');
  const STEPS = ['Queued', 'Building', 'Testing', 'Deployed'];

  start.addEventListener('click', async () => {
    start.disabled = true;
    start.textContent = 'Deploying…';
    status.textContent = 'Not deployed yet';
    delete status.dataset.state;
    setOutcome(result, 'Deploying…');
    const began = performance.now();
    for (const step of STEPS) {
      await wait(between(500, 2000));
      status.textContent = step;
    }
    status.dataset.state = 'done';
    start.disabled = false;
    start.textContent = 'Deploy again';
    setOutcome(result, `Deployed after ${seconds(performance.now() - began)}.`, 'done');
  });
}

/** Spinner, then result: a real slow request to /api/delay/:ms. */
function spinnerExercise($) {
  const start = $('spinner-start');
  const spinner = $('spinner');
  const value = $('spinner-value');
  const result = $('spinner-result');

  start.addEventListener('click', async () => {
    const ms = between(1000, 3000);
    start.disabled = true;
    value.hidden = true;
    spinner.hidden = false;
    setOutcome(result, 'Waiting for the quote…');
    try {
      await request(`/api/delay/${ms}`);
      value.textContent = `Your quote: ${money.format(between(4900, 24900) / 100)}`;
      value.hidden = false;
      setOutcome(result, `Quote ready after ${seconds(ms)}.`, 'done');
    } catch (error) {
      setOutcome(result, `The quote failed: ${error.message}`, 'warn');
    } finally {
      spinner.hidden = true;
      start.disabled = false;
    }
  });
}

const ACTIVITY = [
  'Ada merged a pull request',
  'Grace opened an issue',
  'Linus reviewed a change',
  'Katherine ran the nightly suite',
  'Alex fixed a flaky test',
  'Mia deployed to staging',
  'Noah commented on a bug',
  'Sofia closed a milestone',
];

/** Infinite scroll inside its own scroll box, driven by an IntersectionObserver. */
function feedExercise($) {
  const feed = $('feed');
  const list = $('feed-list');
  const loader = $('feed-loader');
  const result = $('feed-result');
  let count = 0;
  let loading = false;

  const append = () => {
    const items = [];
    for (let i = 0; i < FEED_BATCH && count < FEED_TOTAL; i += 1) {
      count += 1;
      items.push(
        h(
          'li',
          { dataset: { testid: `feed-item-${count}` } },
          h('span', { class: 'feed-number' }, `#${count}`),
          ACTIVITY[(count - 1) % ACTIVITY.length],
        ),
      );
    }
    list.append(...items);
  };

  const observer = new IntersectionObserver(
    async ([entry]) => {
      if (!entry.isIntersecting || loading || count >= FEED_TOTAL) return;
      loading = true;
      loader.dataset.state = 'loading';
      await wait(between(600, 1200));
      append();
      loading = false;
      delete loader.dataset.state;
      if (count >= FEED_TOTAL) {
        observer.disconnect();
        loader.dataset.state = 'done';
        loader.textContent = `All ${FEED_TOTAL} items loaded.`;
        setOutcome(result, `All ${FEED_TOTAL} items loaded.`, 'done');
        return;
      }
      setOutcome(result, `Showing ${count} of ${FEED_TOTAL} items.`);
      // The loader may still be in view (a tall box): observe again so it fires once more.
      observer.unobserve(loader);
      observer.observe(loader);
    },
    { root: feed },
  );

  append();
  observer.observe(loader);
}

/** Lazy images: `src` is only set once an image scrolls into the gallery's view. */
function lazyExercise($) {
  const gallery = $('gallery');
  const result = $('lazy-result');
  const categories = ['books', 'clothing', 'electronics', 'home', 'sports'];
  let loaded = 0;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const figure = entry.target;
        observer.unobserve(figure);
        figure.dataset.state = 'loading';
        figure.caption.textContent = `Image ${figure.number} · loading`;
        setTimeout(
          () => {
            figure.image.src = figure.source;
          },
          between(200, 1000),
        );
      }
    },
    { root: gallery, threshold: 0.5 },
  );

  for (let n = 1; n <= GALLERY_SIZE; n += 1) {
    const category = categories[(n - 1) % categories.length];
    const image = h('img', {
      alt: `Image ${n}: ${category}`,
      width: 400,
      height: 300,
      dataset: { testid: `lazy-image-${n}` },
    });
    const caption = h('figcaption', {}, `Image ${n} · waiting`);
    const figure = h(
      'figure',
      { class: 'lazy', 'data-state': 'waiting', dataset: { testid: `lazy-figure-${n}` } },
      h('span', { class: 'lazy-frame' }, image),
      caption,
    );
    Object.assign(figure, {
      image,
      caption,
      number: n,
      source: `/img/products/${category}.svg?image=${n}`,
    });
    image.addEventListener('load', () => {
      figure.dataset.state = 'loaded';
      caption.textContent = `Image ${n} · loaded`;
      loaded += 1;
      setOutcome(
        result,
        `${loaded} of ${GALLERY_SIZE} images loaded.`,
        loaded === GALLERY_SIZE ? 'done' : undefined,
      );
    });
    gallery.append(figure);
    observer.observe(figure);
  }
}

/** Load more: pages of /api/products; the button goes away after the last page. */
function moreExercise($) {
  const list = $('more-list');
  const button = $('more-button');
  const result = $('more-result');
  let page = 0;
  let shown = 0;

  const load = async () => {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = 'Loading…';
    try {
      await wait(between(500, 1500));
      const { data } = await request(`/api/products?page=${page + 1}&limit=${MORE_LIMIT}&sort=id`);
      page += 1;
      shown += data.data.length;
      list.append(
        ...data.data.map((p) =>
          h(
            'li',
            { dataset: { testid: `more-item-${p.id}` } },
            h('span', {}, p.name),
            h('span', { class: 'more-price' }, money.format(p.price)),
          ),
        ),
      );
      const { total, totalPages } = data.pagination;
      if (page >= totalPages) {
        button.hidden = true;
        setOutcome(result, `All ${total} products loaded.`, 'done');
      } else {
        setOutcome(result, `Showing ${shown} of ${total} products.`);
      }
    } catch (error) {
      setOutcome(result, `Loading failed: ${error.message}`, 'warn');
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.textContent = 'Load more';
    }
  };

  button.addEventListener('click', load);
  load();
}

/** Progress bar: uneven steps to 100 %, with Cancel. */
function progressExercise($) {
  const start = $('progress-start');
  const cancel = $('progress-cancel');
  const bar = $('progress-bar');
  const fill = $('progress-fill');
  const value = $('progress-value');
  const result = $('progress-result');
  let percent = 0;
  let timer = 0;

  const show = () => {
    fill.style.width = `${percent}%`;
    bar.setAttribute('aria-valuenow', String(percent));
    value.textContent = `${percent} %`;
  };

  const step = () => {
    percent = Math.min(100, percent + between(5, 15));
    show();
    if (percent === 100) {
      bar.dataset.state = 'done';
      start.disabled = false;
      cancel.disabled = true;
      setOutcome(result, 'Complete.', 'done');
      return;
    }
    timer = setTimeout(step, between(250, 650));
  };

  start.addEventListener('click', () => {
    clearTimeout(timer);
    percent = 0;
    delete bar.dataset.state;
    show();
    start.disabled = true;
    cancel.disabled = false;
    setOutcome(result, 'Working…');
    timer = setTimeout(step, between(250, 650));
  });

  cancel.addEventListener('click', () => {
    clearTimeout(timer);
    start.disabled = false;
    cancel.disabled = true;
    setOutcome(result, `Cancelled at ${percent} %.`, 'warn');
  });
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    appearExercise($);
    vanishExercise($);
    textExercise($);
    spinnerExercise($);
    feedExercise($);
    lazyExercise($);
    moreExercise($);
    progressExercise($);
  },
});
