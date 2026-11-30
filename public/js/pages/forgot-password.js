import { api, ApiRequestError } from '/js/api.js';
import { startPage } from '/js/app.js';
import {
  clearErrors,
  isEmail,
  setBusy,
  setNotice,
  showApiFieldErrors,
  validate,
} from '/js/forms.js';
import { h } from '/js/ui.js';

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    const form = $('form');
    const body = $('body');
    const submit = $('submit');
    const error = $('error');
    const rules = {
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
    };
    rules.email.input.addEventListener('input', () => clearErrors(rules));

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      setNotice(error, 'error');
      if (!validate(rules)) return;
      const email = rules.email.input.value.trim();
      setBusy(submit, true, 'Sending…');
      try {
        await api.post('/api/auth/forgot-password', { email });
        body.replaceChildren(
          h(
            'div',
            {
              class: 'notice',
              'data-tone': 'success',
              role: 'status',
              dataset: { testid: 'forgot-success' },
            },
            h('p', {}, h('strong', {}, 'Check your inbox. ')),
            h('p', {}, `If an account exists for ${email}, a password reset link has been sent.`),
            h('p', {}, 'TestLab is a practice site and does not really send emails.'),
          ),
        );
      } catch (err) {
        setBusy(submit, false);
        if (!(err instanceof ApiRequestError)) {
          setNotice(
            error,
            'error',
            'The server could not be reached. Check that TestLab is running and try again.',
          );
        } else if (!showApiFieldErrors(rules, err.details)) {
          setNotice(error, 'error', err.message);
        }
      }
    });
  },
});
