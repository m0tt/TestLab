/** The shared header (navigation and view switches) and footer, rendered into every page. */
import { api } from './api.js';
import { isHardMode, setHardMode } from './hardmode.js';
import { h, toast } from './ui.js';
import { isXrayOn, setXray } from './xray.js';

const THEME_KEY = 'testlab.theme';

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
let themeSwitch;

export function isDark() {
  const chosen = document.documentElement.dataset.theme;
  if (chosen) return chosen === 'dark';
  return darkQuery.matches;
}

/** The saved choice: 'light', 'dark', or 'system' when none is saved. */
export function themeChoice() {
  const chosen = document.documentElement.dataset.theme;
  return chosen === 'light' || chosen === 'dark' ? chosen : 'system';
}

/**
 * Sets the theme to 'light', 'dark' or 'system' (follow the operating system), saves it, keeps
 * the header's Dark theme switch in step and fires `testlab:themechange` on the document.
 */
export function setTheme(choice) {
  if (choice === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
  try {
    if (choice === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Storage blocked: the theme still changes for this page.
  }
  syncThemeSwitch();
}

function syncThemeSwitch() {
  themeSwitch?.setAttribute('aria-checked', String(isDark()));
  document.dispatchEvent(new CustomEvent('testlab:themechange'));
}

// Following the system: a change there (or an emulated one in a test) changes the page too.
darkQuery.addEventListener('change', () => {
  if (themeChoice() === 'system') syncThemeSwitch();
});

/** An on/off switch: a button with role="switch" whose state is aria-checked. */
function switchButton({ label, testid, checked, onChange }) {
  const button = h(
    'button',
    {
      type: 'button',
      role: 'switch',
      class: 'switch',
      'aria-checked': String(checked),
      dataset: { testid },
      on: {
        click: () => {
          const next = button.getAttribute('aria-checked') !== 'true';
          button.setAttribute('aria-checked', String(next));
          onChange(next);
        },
      },
    },
    h(
      'span',
      { class: 'switch-track', 'aria-hidden': 'true' },
      h('span', { class: 'switch-thumb' }),
    ),
    h('span', { class: 'switch-label' }, label),
  );
  return button;
}

/** The brand mark: a dashed selection box around a solid square (an inspected element). */
function brandMark() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'brand-mark');
  svg.innerHTML =
    '<rect x="1.5" y="1.5" width="21" height="21" rx="2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 2.2"/>' +
    '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor"/>';
  return svg;
}

function navLink(href, text, testid) {
  const here = location.pathname === href || (href === '/' && location.pathname === '/index.html');
  return h(
    'li',
    {},
    h('a', { href, dataset: { testid }, 'aria-current': here ? 'page' : null }, text),
  );
}

function renderHeader() {
  const hard = isHardMode();
  const band = hard
    ? h(
        'div',
        { class: 'hard-band', dataset: { testid: 'hard-mode-banner' } },
        h(
          'div',
          { class: 'wrap hard-band-inner' },
          h(
            'p',
            {},
            h('strong', {}, 'Hard mode is on. '),
            'Test IDs are removed, and every id and class gets a new random name on each load.',
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-small btn-on-hazard',
              dataset: { testid: 'hard-mode-off' },
              on: { click: () => setHardMode(false) },
            },
            'Turn off Hard mode',
          ),
        ),
      )
    : null;

  return h(
    'header',
    { class: 'site-header' },
    band,
    h(
      'div',
      { class: 'wrap site-bar' },
      h(
        'a',
        { href: '/', class: 'brand', dataset: { testid: 'nav-home' } },
        brandMark(),
        'TestLab',
      ),
      h(
        'nav',
        { class: 'site-nav', 'aria-label': 'Main' },
        h(
          'ul',
          {},
          navLink('/#pages', 'Pages', 'nav-pages'),
          navLink('/api-docs', 'API docs', 'nav-api-docs'),
        ),
      ),
      h(
        'div',
        { class: 'site-switches', role: 'group', 'aria-label': 'View options' },
        switchButton({
          label: 'Show test IDs',
          testid: 'show-testids-toggle',
          checked: isXrayOn(),
          onChange: setXray,
        }),
        switchButton({
          label: 'Hard mode',
          testid: 'hard-mode-toggle',
          checked: hard,
          onChange: setHardMode,
        }),
        (themeSwitch = switchButton({
          label: 'Dark theme',
          testid: 'theme-toggle',
          checked: isDark(),
          onChange: (dark) => setTheme(dark ? 'dark' : 'light'),
        })),
      ),
    ),
  );
}

function renderFooter() {
  const version = h('span', { dataset: { testid: 'footer-version' } }, 'Server version unknown');
  api
    .get('/api/health')
    .then((health) => {
      version.textContent = `Server ${health.version}`;
    })
    .catch(() => {
      version.textContent = 'Server not reachable';
    });

  const reset = h(
    'button',
    {
      type: 'button',
      class: 'btn btn-quiet',
      dataset: { testid: 'reset-data-button' },
      on: {
        click: async () => {
          reset.disabled = true;
          try {
            await api.post('/api/reset');
            toast('Practice data reset to the seed data.', { tone: 'success' });
          } catch (err) {
            toast(`Could not reset the data: ${err.message}`, { tone: 'error' });
          } finally {
            reset.disabled = false;
          }
        },
      },
    },
    'Reset practice data',
  );

  return h(
    'footer',
    { class: 'site-footer' },
    h(
      'div',
      { class: 'wrap site-footer-inner' },
      h(
        'p',
        { class: 'site-footer-note' },
        'TestLab is a practice site. Its users, products and orders are made up, and resetting brings them back exactly as they were.',
      ),
      h(
        'ul',
        { class: 'site-footer-links' },
        h(
          'li',
          {},
          h('a', { href: '/api-docs', dataset: { testid: 'footer-api-docs' } }, 'API docs'),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '/api-docs/openapi.yaml', dataset: { testid: 'footer-openapi' } },
            'OpenAPI spec',
          ),
        ),
        h('li', {}, version),
      ),
      reset,
    ),
  );
}

/** Replaces `<div data-slot="header">` and `<div data-slot="footer">` with the real thing. */
export function renderLayout() {
  document.querySelector('[data-slot="header"]')?.replaceWith(renderHeader());
  document.querySelector('[data-slot="footer"]')?.replaceWith(renderFooter());
}
