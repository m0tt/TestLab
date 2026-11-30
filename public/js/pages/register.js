import { api, ApiRequestError } from '/js/api.js';
import { startPage } from '/js/app.js';
import {
  bindPasswordToggle,
  clearErrors,
  isEmail,
  safeNext,
  setBusy,
  setNotice,
  showApiFieldErrors,
  validate,
} from '/js/forms.js';

/** The same rules the API applies (see passwordField in server/validation.ts). */
const PASSWORD_RULES = {
  length: (v) => v.length >= 8,
  letter: (v) => /[A-Za-z]/.test(v),
  digit: (v) => /\d/.test(v),
};

const required = (label) => (v) =>
  !v.trim()
    ? `Enter your ${label}.`
    : v.trim().length > 100
      ? `Keep your ${label} to 100 characters or fewer.`
      : '';

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    const form = $('form');
    const submit = $('submit');
    const error = $('error');
    const password = $('password');
    const confirm = $('confirm');
    const ruleItems = {
      length: $('rule-length'),
      letter: $('rule-letter'),
      digit: $('rule-digit'),
    };
    bindPasswordToggle($('password-toggle'), password);

    const next = new URLSearchParams(location.search).has('next') ? safeNext() : null;
    if (next) $('login-link').search = `?next=${encodeURIComponent(next)}`;

    const rules = {
      firstName: {
        input: $('first-name'),
        error: $('first-name-error'),
        check: required('first name'),
      },
      lastName: {
        input: $('last-name'),
        error: $('last-name-error'),
        check: required('last name'),
      },
      email: {
        input: $('email'),
        error: $('email-error'),
        check: (v) =>
          !v.trim()
            ? 'Enter your email.'
            : !isEmail(v.trim())
              ? 'Enter a valid email address, like name@example.com.'
              : '',
      },
      password: {
        input: password,
        error: $('password-error'),
        check: (v) =>
          !v
            ? 'Choose a password.'
            : Object.values(PASSWORD_RULES).every((rule) => rule(v))
              ? ''
              : 'The password must meet all three rules above.',
      },
      confirmPassword: {
        input: confirm,
        error: $('confirm-error'),
        check: (v) =>
          !v
            ? 'Type the password again.'
            : v !== password.value
              ? 'The passwords do not match.'
              : '',
      },
      terms: {
        input: $('terms'),
        error: $('terms-error'),
        check: (checked) => (checked ? '' : 'Tick the box to continue.'),
      },
    };

    password.addEventListener('input', () => {
      for (const [name, test] of Object.entries(PASSWORD_RULES)) {
        ruleItems[name].dataset.state = test(password.value) ? 'met' : 'unmet';
      }
    });
    for (const rule of Object.values(rules)) {
      rule.input.addEventListener(rule.input.type === 'checkbox' ? 'change' : 'input', () =>
        clearErrors({ rule }),
      );
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      setNotice(error, 'error');
      if (!validate(rules)) return;

      const email = rules.email.input.value.trim();
      setBusy(submit, true, 'Creating account…');
      try {
        await api.post('/api/auth/register', {
          email,
          password: password.value,
          firstName: rules.firstName.input.value.trim(),
          lastName: rules.lastName.input.value.trim(),
        });
        const params = new URLSearchParams({ registered: email });
        if (next) params.set('next', next);
        location.assign(`/pages/login.html?${params}`);
      } catch (err) {
        setBusy(submit, false);
        if (!(err instanceof ApiRequestError)) {
          setNotice(
            error,
            'error',
            'The server could not be reached. Check that TestLab is running and try again.',
          );
        } else if (err.code === 'EMAIL_TAKEN') {
          showApiFieldErrors(rules, [
            {
              field: 'email',
              message: 'An account with this email already exists. Log in instead.',
            },
          ]);
        } else if (!showApiFieldErrors(rules, err.details)) {
          setNotice(error, 'error', err.message);
        }
      }
    });
  },
});
