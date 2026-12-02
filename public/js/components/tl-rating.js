/**
 * `<tl-rating>`: a star rating in an open shadow root.
 *
 *   <tl-rating value="3" max="5" label="Rate this product"></tl-rating>
 *   <tl-rating value="4" readonly label="Average rating"></tl-rating>
 *
 * - Attributes: `value` (0 to max, whole stars), `max` (default 5), `label` (the group's
 *   accessible name, default "Rating"), `readonly`. The `value` property mirrors the attribute.
 * - Inside: a `role="radiogroup"` of star buttons (`role="radio"`, test IDs `rating-star-1`
 *   ... `rating-star-N`, `part="star"`). Arrow keys, Home and End move the rating.
 * - Choosing a star fires a bubbling, composed `change` event with `detail: { value }`.
 *
 * Importing this module defines the element once.
 */
import { applyHardMode } from '../hardmode.js';

const STYLE = `
  :host {
    display: inline-block;
  }
  .stars {
    display: inline-flex;
    gap: 0.15rem;
  }
  .star {
    padding: 0.1rem;
    border: 0;
    border-radius: var(--radius-s, 3px);
    background: none;
    color: var(--rule-strong, #8f9c88);
    font-size: 1.6rem;
    line-height: 1;
    cursor: pointer;
  }
  .star:focus-visible {
    outline: 2px solid var(--inspector, #2b6cdf);
    outline-offset: 1px;
  }
  .star[data-state='on'],
  .star[data-state='preview'] {
    color: var(--inspector, #2b6cdf);
  }
  .star[data-state='preview'] {
    opacity: 0.6;
  }
  .stars[aria-readonly='true'] .star {
    cursor: default;
  }
`;

class TlRating extends HTMLElement {
  static observedAttributes = ['value', 'max', 'label', 'readonly'];

  #root;
  #group;
  #stars = [];

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.#group = document.createElement('div');
    this.#group.className = 'stars';
    this.#group.setAttribute('role', 'radiogroup');
    this.#group.addEventListener('keydown', (event) => this.#onKey(event));
    this.#group.addEventListener('pointerleave', () => this.#paint());
    this.#root.append(style, this.#group);
  }

  connectedCallback() {
    if (this.#stars.length) return;
    this.#build();
    applyHardMode(this.#root);
  }

  attributeChangedCallback(name) {
    if (!this.#stars.length) return;
    if (name === 'max') this.#build();
    else this.#paint();
  }

  get max() {
    const max = Number.parseInt(this.getAttribute('max') ?? '', 10);
    return Number.isInteger(max) && max > 0 ? Math.min(max, 10) : 5;
  }

  get value() {
    const value = Number.parseInt(this.getAttribute('value') ?? '', 10);
    return Number.isInteger(value) ? Math.min(Math.max(value, 0), this.max) : 0;
  }

  set value(value) {
    this.setAttribute('value', String(value));
  }

  get readOnly() {
    return this.hasAttribute('readonly');
  }

  #build() {
    this.#stars = Array.from({ length: this.max }, (_, i) => {
      const n = i + 1;
      const star = document.createElement('button');
      star.type = 'button';
      star.className = 'star';
      star.part = 'star';
      star.textContent = '★';
      star.setAttribute('role', 'radio');
      star.setAttribute('aria-label', `${n} ${n === 1 ? 'star' : 'stars'}`);
      star.dataset.testid = `rating-star-${n}`;
      star.addEventListener('click', () => this.#choose(n));
      star.addEventListener('pointerenter', () => this.#paint(n));
      return star;
    });
    this.#group.replaceChildren(...this.#stars);
    this.#paint();
  }

  /** Draws the stars for the value, or for `preview` while the pointer is over a star. */
  #paint(preview) {
    const { value, readOnly } = this;
    const previewing = Boolean(preview) && !readOnly;
    const lit = previewing ? preview : value;
    this.#group.setAttribute('aria-label', this.getAttribute('label') || 'Rating');
    this.#group.setAttribute('aria-readonly', String(readOnly));
    this.#stars.forEach((star, i) => {
      const n = i + 1;
      star.setAttribute('aria-checked', String(n === value));
      // One tab stop: the chosen star, or the first one when nothing is chosen.
      star.tabIndex = n === (value || 1) ? 0 : -1;
      if (n <= lit) star.dataset.state = previewing ? 'preview' : 'on';
      else delete star.dataset.state;
    });
  }

  #choose(n) {
    if (this.readOnly) return;
    const changed = n !== this.value;
    this.value = n;
    this.#stars[n - 1].focus();
    if (changed)
      this.dispatchEvent(
        new CustomEvent('change', { bubbles: true, composed: true, detail: { value: n } }),
      );
  }

  #onKey(event) {
    const steps = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
    let next;
    if (event.key in steps) next = this.value + steps[event.key];
    else if (event.key === 'Home') next = 1;
    else if (event.key === 'End') next = this.max;
    else return;
    event.preventDefault();
    this.#choose(Math.min(Math.max(next, 1), this.max));
  }
}

if (!customElements.get('tl-rating')) customElements.define('tl-rating', TlRating);
