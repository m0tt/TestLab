import { startPage } from '/js/app.js';

startPage({
  init() {
    const result = document.querySelector('[data-hook="slow-result"]');
    const [nav] = performance.getEntriesByType('navigation');
    const asked = new URLSearchParams(location.search).get('ms') ?? '3000';
    if (!nav) {
      result.textContent = `The server was asked to wait ${asked} ms.`;
      return;
    }
    const waited = ((nav.responseStart - nav.requestStart) / 1000).toFixed(1);
    result.textContent = `The server was asked to wait ${asked} ms; the first byte came after ${waited} s.`;
    result.dataset.state = 'done';
  },
});
