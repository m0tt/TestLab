/** Shared UI helpers: toasts and a tiny element builder. */

/**
 * Builds an element: `h('a', { href: '/', class: 'link', dataset: { testid: 'x' } }, 'Home')`.
 * `on: { click: fn }` adds listeners; other keys become attributes. Children may be strings,
 * nodes, arrays or null.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key === 'on')
      for (const [type, fn] of Object.entries(value)) el.addEventListener(type, fn);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

let region;

function toastRegion() {
  if (!region || !region.isConnected) {
    region = h('div', {
      class: 'toast-region',
      role: 'status',
      'aria-live': 'polite',
      dataset: { testid: 'toast-region' },
    });
    document.body.append(region);
  }
  return region;
}

/**
 * Shows a message in the bottom corner for `timeout` ms (default 4000).
 * `tone` is 'info', 'success' or 'error'. Returns the toast element.
 */
export function toast(message, { tone = 'info', timeout = 4000 } = {}) {
  const el = h('div', { class: 'toast', 'data-tone': tone, dataset: { testid: 'toast' } }, message);
  toastRegion().append(el);
  setTimeout(() => el.remove(), timeout);
  return el;
}
