/**
 * "Show test IDs": outlines every element that has a `data-testid` and labels it with the ID,
 * like the browser inspector does. Drawn in a separate layer that ignores the mouse, so it
 * never changes the page's layout or blocks clicks. In Hard mode there are no test IDs, so
 * nothing is drawn.
 */
import { h } from './ui.js';

const STORAGE_KEY = 'testlab.showTestIds';

export function isXrayOn() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

let layer;
let observer;
let frame = 0;

function draw() {
  frame = 0;
  if (!layer) return;
  const boxes = [];
  for (const el of document.querySelectorAll('[data-testid]')) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    boxes.push(
      h(
        'div',
        {
          // Labels go above the box, or below it when there's no room at the top of the page.
          class: rect.top + scrollY < 18 ? 'xray-box xray-box-flip' : 'xray-box',
          style: `left:${rect.left + scrollX}px;top:${rect.top + scrollY}px;width:${rect.width}px;height:${rect.height}px`,
        },
        h('span', { class: 'xray-label' }, el.dataset.testid),
      ),
    );
  }
  layer.replaceChildren(...boxes);
}

const schedule = () => {
  if (!frame) frame = requestAnimationFrame(draw);
};

function start() {
  layer = h('div', { class: 'xray-layer', 'aria-hidden': 'true' });
  document.body.append(layer);
  observer = new MutationObserver((mutations) => {
    if (mutations.some((m) => !layer.contains(m.target))) schedule();
  });
  observer.observe(document.body, { subtree: true, childList: true, attributes: true });
  addEventListener('resize', schedule);
  addEventListener('scroll', schedule, { passive: true, capture: true });
  schedule();
}

function stop() {
  observer?.disconnect();
  removeEventListener('resize', schedule);
  removeEventListener('scroll', schedule, { capture: true });
  layer?.remove();
  layer = undefined;
}

export function setXray(on) {
  try {
    if (on) localStorage.setItem(STORAGE_KEY, '1');
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: the switch still works for this page.
  }
  if (on && !layer) start();
  if (!on && layer) stop();
}

/** Turns the overlay on at page start if it was left on. */
export function startXray() {
  if (isXrayOn()) start();
}
