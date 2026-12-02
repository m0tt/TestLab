import { startPage } from '/js/app.js';
import { isEmail, setFieldError } from '/js/forms.js';
import { isDark, setTheme, themeChoice } from '/js/layout.js';
import { h } from '/js/ui.js';

const TASKS = ['Check the login page', 'Retry the flaky upload', 'Read the nightly report'];
const NARROW = matchMedia('(max-width: 767.98px)');

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

/** Three-way theme choice, kept in step with the header switch and the system setting. */
function themeExercise($) {
  const radios = { system: $('theme-system'), light: $('theme-light'), dark: $('theme-dark') };
  const result = $('theme-result');
  const systemDark = matchMedia('(prefers-color-scheme: dark)');

  const show = () => {
    const choice = themeChoice();
    radios[choice].checked = true;
    const shown = isDark() ? 'Dark' : 'Light';
    const system = `your system prefers ${systemDark.matches ? 'dark' : 'light'}`;
    setOutcome(
      result,
      choice === 'system'
        ? `${shown} theme, following the system (${system}).`
        : `${shown} theme, chosen here (${system}).`,
      'done',
    );
  };
  for (const [choice, radio] of Object.entries(radios)) {
    radio.addEventListener('change', () => setTheme(choice));
  }
  document.addEventListener('testlab:themechange', show);
  systemDark.addEventListener('change', show);
  show();
}

/** A polite status for the task count and an assertive alert. */
function liveExercise($) {
  const add = $('live-add');
  const raise = $('live-alert-button');
  const tasks = $('live-tasks');
  const alertBox = $('live-alert');
  const result = $('live-result');
  let count = 0;
  let alerts = 0;

  add.addEventListener('click', () => {
    const text = TASKS[count % TASKS.length];
    count += 1;
    tasks.append(h('li', { dataset: { testid: `live-task-${count}` } }, text));
    setOutcome(
      result,
      `${count} ${count === 1 ? 'task' : 'tasks'} in the list. Added “${text}”.`,
      'done',
    );
  });
  raise.addEventListener('click', () => {
    alerts += 1;
    alertBox.textContent = `Build ${1040 + alerts} failed: 2 tests broke on the checkout page.`;
    alertBox.hidden = false;
  });
}

/** Errors tied to their fields, plus a summary that takes focus and links to each field. */
function formExercise($) {
  const form = $('form');
  const summary = $('form-summary');
  const email = $('form-email');
  const emailError = $('form-email-error');
  const formatError = $('form-format-error');
  const formats = [...form.querySelectorAll('input[type="radio"]')];
  const result = $('form-result');

  const setFormatError = (message) => {
    formatError.textContent = message;
    formatError.hidden = !message;
    for (const radio of formats) {
      if (message) radio.setAttribute('aria-invalid', 'true');
      else radio.removeAttribute('aria-invalid');
    }
  };
  /** A summary link that moves focus to the field (no URL change, so it works in Hard mode). */
  const jumpTo = (field, text) =>
    h(
      'li',
      {},
      h(
        'a',
        {
          href: '#ex-form',
          on: {
            click: (event) => {
              event.preventDefault();
              field.focus();
            },
          },
        },
        text,
      ),
    );

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = email.value.trim();
    const emailMessage = !value
      ? 'Enter your email address.'
      : !isEmail(value)
        ? 'Enter an email address like name@example.com.'
        : '';
    const chosen = formats.find((radio) => radio.checked);
    const formatMessage = chosen ? '' : 'Choose a report format.';
    setFieldError(email, emailError, emailMessage);
    setFormatError(formatMessage);

    const problems = [
      emailMessage && jumpTo(email, emailMessage),
      formatMessage && jumpTo(formats[0], formatMessage),
    ].filter(Boolean);
    if (problems.length) {
      summary.replaceChildren(
        h(
          'p',
          {},
          h(
            'strong',
            {},
            `There ${problems.length === 1 ? 'is 1 problem' : `are ${problems.length} problems`}:`,
          ),
        ),
        h('ul', {}, problems),
      );
      summary.hidden = false;
      summary.focus();
      setOutcome(result, 'Not sent: fix the problems listed above the form.', 'warn');
      return;
    }
    summary.hidden = true;
    setOutcome(result, `Sent: a ${chosen.value.toUpperCase()} report goes to ${value}.`, 'done');
  });
  email.addEventListener('input', () => setFieldError(email, emailError, ''));
  for (const radio of formats) radio.addEventListener('change', () => setFormatError(''));
}

/** A disclosure menu that only exists below 768 px; Esc closes it and returns focus. */
function menuExercise($) {
  const toggle = $('menu-toggle');
  const links = $('menu-links');
  const result = $('menu-result');

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    links.dataset.state = open ? 'open' : 'closed';
  };
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  links.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && NARROW.matches) {
      setOpen(false);
      toggle.focus();
    }
  });
  links.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link) return;
    event.preventDefault();
    setOutcome(result, `You chose “${link.textContent}”.`, 'done');
    if (NARROW.matches) {
      setOpen(false);
      toggle.focus();
    }
  });
  // Back to a wide window: the menu is just links again.
  NARROW.addEventListener('change', () => setOpen(false));
}

/** The mistakes and their fixed versions; `?fixed=1` starts on the fixed one. */
function mistakesExercise($) {
  const toggle = $('fix-toggle');
  const broken = $('mistakes-broken');
  const fixed = $('mistakes-fixed');
  const result = $('bugs-result');
  const fakeButton = $('bug-fake-button');
  const realButton = $('fixed-button');

  const show = (isFixed) => {
    toggle.setAttribute('aria-checked', String(isFixed));
    broken.hidden = isFixed;
    fixed.hidden = !isFixed;
    const url = new URL(location.href);
    if (isFixed) url.searchParams.set('fixed', '1');
    else url.searchParams.delete('fixed');
    history.replaceState(null, '', url);
    setOutcome(
      result,
      isFixed
        ? 'Showing the fixed version. An accessibility scan should find nothing here.'
        : 'Showing the 9 mistakes. A scan finds 8; the div “button” needs a keyboard test.',
      isFixed ? 'done' : 'warn',
    );
  };
  toggle.addEventListener('click', () => show(toggle.getAttribute('aria-checked') !== 'true'));
  fakeButton.addEventListener('click', () =>
    setOutcome(result, 'The div “button” saved the draft (mouse only).', 'warn'),
  );
  realButton.addEventListener('click', () =>
    setOutcome(result, 'The real button saved the draft.', 'done'),
  );
  show(new URLSearchParams(location.search).get('fixed') === '1');
}

/** The screenshot card: variant A unless `?variant=b`. */
function screenshotExercise($) {
  const card = $('shot-card');
  const button = $('shot-button');
  const result = $('shot-result');
  const variant = new URLSearchParams(location.search).get('variant') === 'b' ? 'b' : 'a';
  card.dataset.variant = variant;
  if (variant === 'b') button.textContent = 'Re-run failed';
  // The card itself never changes: only the outcome line answers the click.
  button.addEventListener('click', () =>
    setOutcome(result, 'Rerun requested for the 9 failed tests.', 'done'),
  );
  setOutcome(
    result,
    variant === 'a'
      ? 'Variant A: the reference.'
      : 'Variant B: the failed bar colour, the padding and the button text differ from A.',
    variant === 'a' ? 'done' : 'warn',
  );
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    themeExercise($);
    liveExercise($);
    formExercise($);
    menuExercise($);
    mistakesExercise($);
    screenshotExercise($);
  },
});
