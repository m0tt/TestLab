/** Helpers shared by the forms on the Login, Register and Forgot password pages. */

/**
 * Shows `message` under a field (or clears it when empty). The error element is the one the
 * input's aria-describedby already points at; pass both, since ids change in Hard mode.
 */
export function setFieldError(input, errorEl, message) {
  errorEl.textContent = message ?? '';
  errorEl.hidden = !message;
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

/**
 * Validates fields with `rules`: `{ name: { input, error, check: (value) => message | '' } }`.
 * Shows every message, focuses the first invalid field and returns whether all passed.
 */
export function validate(rules) {
  let first;
  for (const { input, error, check } of Object.values(rules)) {
    const message = check(input.type === 'checkbox' ? input.checked : input.value);
    setFieldError(input, error, message);
    if (message && !first) first = input;
  }
  first?.focus();
  return !first;
}

/** Shows the API's per-field details (`[{ field, message }]`) on the matching fields. */
export function showApiFieldErrors(rules, details = []) {
  let shown = false;
  for (const { field, message } of details) {
    const rule = rules[field];
    if (!rule) continue;
    setFieldError(rule.input, rule.error, message);
    if (!shown) rule.input.focus();
    shown = true;
  }
  return shown;
}

export function clearErrors(rules) {
  for (const { input, error } of Object.values(rules)) setFieldError(input, error, '');
}

/** Shows or hides a notice element with a message (string or nodes) and a tone. */
export function setNotice(el, tone, ...content) {
  if (!content.length || (content.length === 1 && !content[0])) {
    el.hidden = true;
    el.replaceChildren();
    return;
  }
  el.dataset.tone = tone;
  el.replaceChildren(...content);
  el.hidden = false;
}

/** Wires a Show/Hide button to a password input; its state is aria-pressed. */
export function bindPasswordToggle(button, input) {
  const label = button.querySelector('[data-label]') ?? button;
  button.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(show));
    label.textContent = show ? 'Hide' : 'Show';
    input.focus();
  });
}

/** Puts a submit button into (or out of) its busy state, with a different label meanwhile. */
export function setBusy(button, busy, busyLabel) {
  if (busy) {
    button.dataset.idleLabel = button.textContent;
    button.textContent = busyLabel;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
  } else {
    button.textContent = button.dataset.idleLabel ?? button.textContent;
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

/**
 * Returns the `next` URL parameter if it is a path on this site, otherwise `fallback`.
 * Absolute URLs, protocol-relative `//host` and `/\\host` are refused (no open redirects).
 */
export function safeNext(fallback = '/pages/dashboard.html') {
  const next = new URLSearchParams(location.search).get('next');
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return fallback;
  }
  return next;
}

/** The session has gone (logged out elsewhere, data reset): log in again and come back here. */
export function backToLogin() {
  location.assign(
    `/pages/login.html?next=${encodeURIComponent(location.pathname + location.search)}`,
  );
}

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
