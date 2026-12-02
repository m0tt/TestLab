/**
 * Bootstrap for the small documents that live inside frames and popups (`/frames/*.html` and
 * the srcdoc frame on the Frames page). They have no header or footer, so they call
 * `startFrame({ init })` instead of `startPage`.
 *
 * Hard mode: a frame's own URL has no `hard` parameter, so the nearest `?hard=` up the chain
 * of parent windows decides (all same-origin), then the saved switch, like a full page.
 */
import { isHardMode, startHardMode } from './hardmode.js';

function hardParam(win) {
  try {
    return new URLSearchParams(win.location.search).get('hard');
  } catch {
    return null; // A cross-origin parent; the site has none.
  }
}

/** Whether Hard mode is on for this frame (see above). */
export function isFrameHardMode() {
  for (let win = window; ; win = win.parent) {
    const param = hardParam(win);
    if (param !== null) return param === '1' || param === 'true';
    if (win === win.parent) break;
  }
  return isHardMode();
}

/** Sends `{ source: 'testlab-frame', ...message }` to the parent page (or the opener). */
export function tellParent(message, target = window.parent) {
  // The target is same-origin, so its origin can be read (this also works from srcdoc).
  if (target && target !== window)
    target.postMessage({ source: 'testlab-frame', ...message }, target.location.origin);
}

export function startFrame({ init } = {}) {
  init?.();
  if (isFrameHardMode()) startHardMode();
}
