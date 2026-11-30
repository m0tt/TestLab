/**
 * Hard mode: practise locators without test IDs.
 *
 * Turned on by `?hard=1` in the URL (and off by `?hard=0`), otherwise by the header switch,
 * which is remembered in localStorage. When it is on, for the whole page and anything added
 * later:
 * - `data-testid` and `data-hook` attributes are removed;
 * - every `id` and `class` value is replaced by a random name, new on every page load.
 *
 * Stylesheets are rewritten with the same names, so the page looks the same. Attributes that
 * point at ids (`for`, `aria-labelledby`, `aria-describedby`, `aria-controls`, `list`,
 * `href="#..."` and similar) are rewritten too, so labels and ARIA keep working.
 *
 * Page scripts must hold element references (or query `data-hook` only while their `init`
 * runs) and must not look elements up by id or class.
 */

const STORAGE_KEY = 'testlab.hardMode';
const STRIPPED = ['data-testid', 'data-hook'];
/** Attributes holding one id. */
const ID_REF_ATTRS = [
  'for',
  'list',
  'form',
  'aria-activedescendant',
  'aria-errormessage',
  'popovertarget',
];
/** Attributes holding a space-separated list of ids. */
const ID_LIST_ATTRS = [
  'aria-labelledby',
  'aria-describedby',
  'aria-controls',
  'aria-owns',
  'aria-details',
  'aria-flowto',
  'headers',
];
const OBSERVED = ['id', 'class', 'href', ...STRIPPED, ...ID_REF_ATTRS, ...ID_LIST_ATTRS];

/** Original name → random name, kept for the life of the page. */
const classNames = new Map();
const ids = new Map();
/** Every random name handed out, so names are never mapped twice. */
const generated = new Set();

let started = false;

/** Whether Hard mode is on for this page load. */
export function isHardMode() {
  const param = new URLSearchParams(location.search).get('hard');
  if (param === '1' || param === 'true') return true;
  if (param === '0' || param === 'false') return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Remembers the choice and reloads the page without a `hard` URL parameter. */
export function setHardMode(on) {
  try {
    if (on) localStorage.setItem(STORAGE_KEY, '1');
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: the URL parameter still works.
  }
  const url = new URL(location.href);
  url.searchParams.delete('hard');
  location.assign(url);
}

function randomName() {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const chars = letters + '0123456789';
  let name;
  do {
    name = letters[Math.floor(Math.random() * letters.length)];
    for (let i = 0; i < 6; i++) name += chars[Math.floor(Math.random() * chars.length)];
  } while (generated.has(name));
  generated.add(name);
  return name;
}

function mapName(map, name) {
  if (generated.has(name)) return name;
  let mapped = map.get(name);
  if (!mapped) {
    mapped = randomName();
    map.set(name, mapped);
  }
  return mapped;
}

const mapClass = (name) => mapName(classNames, name);
const mapId = (name) => mapName(ids, name);

/** Sets an attribute only when the value changes (so the observer doesn't loop). */
function setIfChanged(el, attr, value) {
  if (el.getAttribute(attr) !== value) el.setAttribute(attr, value);
}

function processAttribute(el, attr) {
  if (!el.hasAttribute(attr)) return;
  const value = el.getAttribute(attr);
  if (STRIPPED.includes(attr)) {
    el.removeAttribute(attr);
  } else if (attr === 'class') {
    const mapped = value.split(/\s+/).filter(Boolean).map(mapClass).join(' ');
    setIfChanged(el, 'class', mapped);
  } else if (attr === 'id') {
    if (value) setIfChanged(el, 'id', mapId(value));
  } else if (ID_REF_ATTRS.includes(attr)) {
    if (value) setIfChanged(el, attr, mapId(value));
  } else if (ID_LIST_ATTRS.includes(attr)) {
    setIfChanged(el, attr, value.split(/\s+/).filter(Boolean).map(mapId).join(' '));
  } else if (attr === 'href' && value.startsWith('#') && value.length > 1) {
    // Same-page fragment links, including SVG <use href="#...">.
    setIfChanged(el, 'href', `#${mapId(decodeURIComponent(value.slice(1)))}`);
  }
}

function processElement(el) {
  for (const attr of OBSERVED) processAttribute(el, attr);
}

function processTree(root) {
  if (root.nodeType === Node.ELEMENT_NODE) processElement(root);
  for (const el of root.querySelectorAll('*')) processElement(el);
}

/**
 * Renames `.class` and `#id` in a selector, skipping quoted strings (so `[href$=".pdf"]`
 * stays as it is).
 */
function rewriteSelector(selector) {
  let out = '';
  let i = 0;
  while (i < selector.length) {
    const ch = selector[i];
    if (ch === '"' || ch === "'") {
      const end = selector.indexOf(ch, i + 1);
      const stop = end === -1 ? selector.length : end + 1;
      out += selector.slice(i, stop);
      i = stop;
    } else if ((ch === '.' || ch === '#') && /[A-Za-z_-]/.test(selector[i + 1] ?? '')) {
      const match = /^-?[A-Za-z_][\w-]*/.exec(selector.slice(i + 1));
      if (!match) {
        out += ch;
        i += 1;
        continue;
      }
      out += ch + (ch === '.' ? mapClass(match[0]) : mapId(match[0]));
      i += 1 + match[0].length;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

function rewriteRules(rules) {
  for (const rule of rules) {
    if (rule instanceof CSSStyleRule) {
      const rewritten = rewriteSelector(rule.selectorText);
      if (rewritten !== rule.selectorText) rule.selectorText = rewritten;
    }
    // @media, @supports, @layer and nested style rules.
    if (rule.cssRules) rewriteRules(rule.cssRules);
  }
}

function rewriteStyleSheets(sheets) {
  for (const sheet of sheets) {
    try {
      rewriteRules(sheet.cssRules);
    } catch {
      // A cross-origin sheet can't be read; the site has none.
    }
  }
}

function observe(root) {
  new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'attributes') processAttribute(m.target, m.attributeName);
      else
        for (const node of m.addedNodes) if (node.nodeType === Node.ELEMENT_NODE) processTree(node);
    }
  }).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: OBSERVED });
}

/** After renaming ids, scroll to the element the URL fragment pointed at. */
function restoreFragment() {
  const original = decodeURIComponent(location.hash.slice(1));
  if (!original || !ids.has(original)) return;
  document.getElementById(ids.get(original))?.scrollIntoView();
}

/** Applies Hard mode to the document and keeps applying it to whatever is added later. */
export function startHardMode() {
  if (started) return;
  started = true;
  document.documentElement.dataset.hardMode = 'on';
  rewriteStyleSheets(document.styleSheets);
  processTree(document.documentElement);
  observe(document.documentElement);
  restoreFragment();
}

/**
 * Applies Hard mode inside an open shadow root (the document observer can't see into it).
 * Custom elements call this after rendering their shadow DOM; it does nothing when Hard mode
 * is off.
 */
export function applyHardMode(shadowRoot) {
  if (!isHardMode()) return;
  rewriteStyleSheets([...shadowRoot.styleSheets, ...(shadowRoot.adoptedStyleSheets ?? [])]);
  processTree(shadowRoot);
  observe(shadowRoot);
}
