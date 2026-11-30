/**
 * Page bootstrap. Every page has one module script that calls `startPage`:
 *
 *   import { startPage } from '/js/app.js';
 *   startPage({ init() { const button = document.querySelector('[data-hook="go"]'); ... } });
 *
 * Order: render the shared header and footer, run the page's `init` (grab element references
 * here, synchronously), then apply Hard mode and the "Show test IDs" overlay. Anything the
 * page adds later is handled too. `startPage` resolves once an async `init` has finished.
 */
import { startHardMode, isHardMode } from './hardmode.js';
import { renderLayout } from './layout.js';
import { startXray } from './xray.js';

export async function startPage({ init } = {}) {
  renderLayout();
  const pending = init?.();
  if (isHardMode()) startHardMode();
  startXray();
  await pending;
}
