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
import { h } from '/js/ui.js';

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    const form = $('form');
    const email = $('email');
    const password = $('password');
    const remember = $('remember');
    const submit = $('submit');
    const notice = $('notice');
    const session = $('session');
    const error = $('error');
    const registerLink = $('register-link');
    bindPasswordToggle($('password-toggle'), password);

    const rules = {
      email: {
        input: email,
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
        check: (v) => (!v ? 'Enter your password.' : ''),
      },
    };

    // Messages carried over from other pages.
    const params = new URLSearchParams(location.search);
    const next = safeNext();
    if (params.has('loggedOut')) {
      setNotice(notice, 'success', 'You have logged out.');
    } else if (params.get('registered')) {
      setNotice(notice, 'success', 'Account created. Log in with your new password.');
      email.value = params.get('registered');
    } else if (params.has('next')) {
      setNotice(notice, 'info', `Log in to continue to ${next}.`);
    }
    if (params.has('next')) registerLink.search = `?next=${encodeURIComponent(next)}`;

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      setNotice(error, 'error');
      if (!validate(rules)) return;

      setBusy(submit, true, 'Logging in…');
      try {
        await api.post('/api/auth/login', {
          email: email.value.trim(),
          password: password.value,
          rememberMe: remember.checked,
        });
        location.assign(next);
      } catch (err) {
        setBusy(submit, false);
        password.value = '';
        if (!(err instanceof ApiRequestError)) {
          setNotice(
            error,
            'error',
            'The server could not be reached. Check that TestLab is running and try again.',
          );
        } else if (err.code === 'ACCOUNT_LOCKED') {
          setNotice(
            error,
            'error',
            h('p', {}, h('strong', {}, 'This account is locked. ')),
            h(
              'p',
              {},
              'It was locked after three wrong passwords in a row. Reset the practice data (button at the bottom of the page) to unlock it.',
            ),
          );
        } else if (err.code === 'INVALID_CREDENTIALS') {
          setNotice(
            error,
            'error',
            'Email or password is incorrect. Three wrong passwords in a row lock the account.',
          );
          password.focus();
        } else if (!showApiFieldErrors(rules, err.details)) {
          setNotice(error, 'error', err.message);
        }
      }
    });

    // Clear a field's error as soon as the user edits it.
    for (const rule of Object.values(rules)) {
      rule.input.addEventListener('input', () => clearErrors({ rule }));
    }

    // Already logged in? Say so, with a way onwards or out.
    return api
      .get('/api/auth/session')
      .then(({ authenticated, user }) => {
        if (!authenticated) return;
        const logout = h(
          'button',
          {
            type: 'button',
            class: 'btn btn-small btn-quiet',
            dataset: { testid: 'login-logout' },
            on: {
              click: async () => {
                await api.post('/api/auth/logout');
                setNotice(session, 'info');
                setNotice(notice, 'success', 'You have logged out.');
              },
            },
          },
          'Log out',
        );
        setNotice(
          session,
          'info',
          h(
            'p',
            { dataset: { testid: 'login-current-user' } },
            `You're already logged in as ${user.firstName} ${user.lastName} (${user.email}).`,
          ),
          h(
            'div',
            { class: 'form-actions' },
            h(
              'a',
              { href: next, class: 'btn btn-small', dataset: { testid: 'login-continue-link' } },
              next === '/pages/dashboard.html' ? 'Go to the dashboard' : `Continue to ${next}`,
            ),
            logout,
          ),
        );
      })
      .catch(() => {
        // The check failed (server down): carry on as if logged out.
      });
  },
});
