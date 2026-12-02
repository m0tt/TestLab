import { startPage } from '/js/app.js';
import { applyHardMode } from '/js/hardmode.js';
import '/js/components/tl-rating.js';

const COUPON = 'SAVE10';

/** Shared look for the shadow roots: page stylesheets don't reach inside, tokens do. */
const SHADOW_STYLE = `
  :host { display: block; }
  .box {
    display: grid;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1.5px dashed var(--inspector);
    border-radius: var(--radius-m);
    background: var(--inspector-fill);
  }
  .tag {
    --mono: 1;
    font-size: var(--step--1);
    color: var(--inspector);
  }
  label { display: grid; gap: var(--space-1); font-weight: 600; }
  .row { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: end; }
  input {
    min-height: 2.4rem;
    padding: var(--space-1) var(--space-3);
    border: 1.5px solid var(--rule-strong);
    border-radius: var(--radius-m);
    background: var(--sheet);
    color: var(--ink);
    font: inherit;
  }
  button {
    min-height: 2.4rem;
    padding: var(--space-1) var(--space-4);
    border: 1.5px solid var(--ink);
    border-radius: var(--radius-m);
    background: var(--ink);
    color: var(--sheet);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  button:hover { background: var(--inspector); border-color: var(--inspector); color: var(--inspector-ink); }
  input:focus-visible, button:focus-visible { outline: 2px solid var(--inspector); outline-offset: 2px; }
  p { margin: 0; }
  p[data-state='done'] { color: var(--pass); font-weight: 600; }
  p[data-state='warn'] { color: var(--fail); font-weight: 600; }
`;

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

/** Parses an HTML string into a fragment. */
function fragment(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

/**
 * Renders the coupon form into `root` (open or closed), test IDs prefixed with `prefix`.
 * Reports to the result inside the root and to `outside`.
 */
function couponForm(root, prefix, kind, outside) {
  root.append(
    fragment(`
      <style>${SHADOW_STYLE}</style>
      <form class="box">
        <span class="tag">#shadow-root (${kind})</span>
        <div class="row">
          <label>Coupon code
            <input name="code" autocomplete="off" data-testid="${prefix}-input" />
          </label>
          <button type="submit" data-testid="${prefix}-apply">Apply</button>
        </div>
        <p role="status" data-testid="${prefix}-inner-result">No coupon yet.</p>
      </form>`),
  );
  const form = root.querySelector('form');
  const input = root.querySelector('input');
  const inner = root.querySelector('p');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const code = input.value.trim().toUpperCase();
    const [text, state] = !code
      ? ['Type a coupon code first.', 'warn']
      : code === COUPON
        ? [`Coupon ${COUPON} applied: 10% off.`, 'done']
        : [`Unknown coupon: ${input.value.trim()}.`, 'warn'];
    setOutcome(inner, text, state);
    setOutcome(outside, text, state);
  });
  applyHardMode(root);
}

/** Shadow inside shadow: an open root whose content holds a second open root. */
function nestedShadow(host, outside) {
  const outer = host.attachShadow({ mode: 'open' });
  outer.append(
    fragment(`
      <style>${SHADOW_STYLE}</style>
      <div class="box">
        <span class="tag">#shadow-root (open)</span>
        <div data-testid="nested-inner-host"></div>
      </div>`),
  );
  const innerHost = outer.querySelector('div > div');
  const inner = innerHost.attachShadow({ mode: 'open' });
  inner.append(
    fragment(`
      <style>${SHADOW_STYLE}</style>
      <div class="box">
        <span class="tag">#shadow-root (open), inside another</span>
        <div class="row"><button type="button" data-testid="nested-shadow-button">Press me</button></div>
      </div>`),
  );
  let presses = 0;
  inner.querySelector('button').addEventListener('click', () => {
    presses += 1;
    setOutcome(
      outside,
      `Pressed the button two shadow roots deep ${presses === 1 ? 'once' : `${presses} times`}.`,
      'done',
    );
  });
  applyHardMode(outer);
  applyHardMode(inner);
}

/**
 * `<tl-panel>`: a panel with `title`, default and `actions` slots. Fallback content shows when
 * a slot gets nothing. Its Collapse button lives in the shadow root; it fires `panel-toggle`.
 */
class TlPanel extends HTMLElement {
  #root;

  connectedCallback() {
    if (this.#root) return;
    this.#root = this.attachShadow({ mode: 'open' });
    this.#root.append(
      fragment(`
        <style>
          :host { display: block; }
          .panel {
            border: 1px solid var(--rule-strong);
            border-radius: var(--radius-m);
            background: var(--sheet);
          }
          header, footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: var(--space-3);
            padding: var(--space-3) var(--space-4);
          }
          header { border-bottom: 1px solid var(--rule); }
          footer { border-top: 1px solid var(--rule); }
          .body { padding: var(--space-3) var(--space-4); }
          .body[hidden] { display: none; }
          ::slotted(h3) { font-size: var(--step-1); }
          .fallback { color: var(--graphite); font-style: italic; font-size: var(--step--1); }
          .collapse {
            padding: var(--space-1) var(--space-3);
            border: 1.5px solid var(--rule-strong);
            border-radius: var(--radius-m);
            background: transparent;
            color: var(--ink);
            font: inherit;
            font-size: var(--step--1);
            font-weight: 600;
            cursor: pointer;
          }
          .collapse:focus-visible { outline: 2px solid var(--inspector); outline-offset: 2px; }
        </style>
        <section class="panel">
          <header>
            <slot name="title"><h3>Untitled</h3></slot>
            <button type="button" class="collapse" aria-expanded="true" data-testid="panel-collapse">
              Collapse
            </button>
          </header>
          <div class="body"><slot></slot></div>
          <footer>
            <slot name="actions"><span class="fallback" data-testid="panel-fallback-text">No actions here.</span></slot>
          </footer>
        </section>`),
    );
    const button = this.#root.querySelector('.collapse');
    const body = this.#root.querySelector('.body');
    button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? 'Collapse' : 'Expand';
      body.hidden = !open;
      this.dispatchEvent(new CustomEvent('panel-toggle', { bubbles: true, detail: { open } }));
    });
    applyHardMode(this.#root);
  }
}

if (!customElements.get('tl-panel')) customElements.define('tl-panel', TlPanel);

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);

    couponForm($('open-host').attachShadow({ mode: 'open' }), 'open', 'open', $('open-result'));
    // Closed: the page keeps the only reference to the root.
    couponForm(
      $('closed-host').attachShadow({ mode: 'closed' }),
      'closed',
      'closed',
      $('closed-result'),
    );
    nestedShadow($('nested-host'), $('nested-result'));

    const rating = $('rating');
    const ratingResult = $('rating-result');
    rating.addEventListener('change', (event) => {
      setOutcome(ratingResult, `You rated it ${event.detail.value} of ${rating.max}.`, 'done');
    });

    const slotsResult = $('slots-result');
    $('panel-archive').addEventListener('click', () => {
      setOutcome(slotsResult, 'Archive pressed: a slotted button in the light DOM.', 'done');
    });
    for (const panel of document.querySelectorAll('tl-panel')) {
      panel.addEventListener('panel-toggle', (event) => {
        const title = panel.querySelector('[slot="title"]').textContent;
        setOutcome(
          slotsResult,
          `${title} ${event.detail.open ? 'expanded' : 'collapsed'} from inside its shadow root.`,
        );
      });
    }
  },
});
