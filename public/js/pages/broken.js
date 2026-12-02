import { startPage } from '/js/app.js';
import { h } from '/js/ui.js';

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

/**
 * "What the page caught": console errors and warnings (the originals still reach the console),
 * uncaught errors, unhandled rejections and resources that failed to load.
 */
function createCatcher(list, result) {
  let count = 0;
  const add = (kind, label, text) => {
    count += 1;
    list.append(
      h(
        'li',
        { 'data-kind': kind },
        h('span', { class: 'caught-kind' }, label),
        h('span', { class: 'caught-text' }, text),
      ),
    );
    setOutcome(result, `${count} ${count === 1 ? 'problem' : 'problems'} caught.`, 'warn');
  };

  for (const [level, kind, label] of [
    ['error', 'error', 'Console error'],
    ['warn', 'warning', 'Console warning'],
  ]) {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      original(...args);
      add(kind, label, args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    };
  }
  // Capture phase: a failed <img> fires `error` on itself without bubbling.
  addEventListener(
    'error',
    (event) => {
      if (event.target instanceof HTMLImageElement) {
        add('resource', 'Failed to load', event.target.getAttribute('src'));
      } else if (event.error || event.message) {
        add('exception', 'Uncaught error', event.error?.message ?? event.message);
      }
    },
    true,
  );
  addEventListener('unhandledrejection', (event) =>
    add('rejection', 'Unhandled rejection', event.reason?.message ?? String(event.reason)),
  );

  return {
    add,
    clear() {
      count = 0;
      list.replaceChildren();
      setOutcome(result, 'The list is empty.');
    },
  };
}

/** Reports which images loaded; an image that failed before this ran is still counted. */
function imagesExercise($, catcher) {
  const images = ['image-ok', 'image-missing', 'image-server-error', 'image-wrong-type'].map($);
  const result = $('images-result');
  const settled = (img) =>
    img.complete
      ? Promise.resolve()
      : new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });

  for (const img of images) {
    // Already failed before the catcher was listening: record it now.
    if (img.complete && img.naturalWidth === 0) {
      catcher.add('resource', 'Failed to load', img.getAttribute('src'));
    }
  }
  return Promise.all(images.map(settled)).then(() => {
    const failed = images.filter((img) => img.naturalWidth === 0);
    for (const img of images)
      img.closest('figure').dataset.state = img.naturalWidth ? 'ok' : 'broken';
    setOutcome(
      result,
      `${failed.length} of ${images.length} images failed to load: ${failed.map((img) => img.alt).join('; ')}.`,
      'warn',
    );
  });
}

/** Checks each link: a request per page link, and a look for the anchor's target. */
function linksExercise($) {
  const links = [...$('links').querySelectorAll('a')];
  const check = $('links-check');
  const result = $('links-result');

  check.addEventListener('click', async () => {
    check.disabled = true;
    setOutcome(result, 'Checking…');
    const lines = await Promise.all(
      links.map(async (link) => {
        const href = link.getAttribute('href');
        if (href.startsWith('#')) {
          return document.getElementById(href.slice(1))
            ? `${link.textContent}: found`
            : `${link.textContent}: no such section`;
        }
        try {
          const res = await fetch(href, { method: 'HEAD' });
          return `${link.textContent}: ${res.status}`;
        } catch (err) {
          return `${link.textContent}: ${err.message}`;
        }
      }),
    );
    check.disabled = false;
    setOutcome(result, lines.join('. ') + '.', 'warn');
  });
}

function consoleExercise($) {
  const result = $('console-result');
  $('console-error').addEventListener('click', () => {
    console.error('TestLab: deliberate error from the "Log an error" button');
    setOutcome(result, 'Logged an error.', 'done');
  });
  $('console-warning').addEventListener('click', () => {
    console.warn('TestLab: deliberate warning from the "Log a warning" button');
    setOutcome(result, 'Logged a warning.', 'done');
  });
  $('console-object').addEventListener('click', () => {
    console.error('TestLab: deliberate error with details', {
      code: 'BROKEN_ON_PURPOSE',
      retry: false,
    });
    setOutcome(result, 'Logged an error with an object attached.', 'done');
  });
}

function errorsExercise($) {
  const result = $('errors-result');
  $('errors-throw').addEventListener('click', () => {
    setOutcome(result, 'Threw an error that nothing catches.', 'done');
    // Thrown from a timer so the click handler itself finishes cleanly.
    setTimeout(() => {
      throw new Error('TestLab: deliberate uncaught error from the "Throw an error" button');
    });
  });
  $('errors-reject').addEventListener('click', () => {
    setOutcome(result, 'Rejected a promise that nothing handles.', 'done');
    Promise.reject(
      new Error('TestLab: deliberate unhandled rejection from the "Reject a promise" button'),
    );
  });
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    const catcher = createCatcher($('caught-list'), $('caught-result'));
    $('caught-clear').addEventListener('click', () => catcher.clear());
    linksExercise($);
    consoleExercise($);
    errorsExercise($);

    // What goes wrong on every load, on purpose.
    console.error('TestLab: deliberate console error on page load');
    console.warn('TestLab: deliberate console warning on page load');
    setTimeout(() => {
      throw new Error('TestLab: deliberate uncaught error on page load');
    });

    return imagesExercise($, catcher);
  },
});
