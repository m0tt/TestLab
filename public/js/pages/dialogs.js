import { startPage } from '/js/app.js';
import { h, toast } from '/js/ui.js';

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

/** Alert: now, or 2 seconds after the click. */
function alertExercise($) {
  const now = $('alert-button');
  const later = $('alert-delayed-button');
  const result = $('alert-result');

  now.addEventListener('click', () => {
    alert('Hello from TestLab!');
    setOutcome(result, 'The alert was closed.', 'done');
  });
  later.addEventListener('click', () => {
    later.disabled = true;
    setOutcome(result, 'An alert is coming in 2 seconds…');
    setTimeout(() => {
      alert('Sorry I am late!');
      later.disabled = false;
      setOutcome(result, 'The delayed alert was closed.', 'done');
    }, 2000);
  });
}

function confirmExercise($) {
  const button = $('confirm-button');
  const result = $('confirm-result');
  button.addEventListener('click', () => {
    if (confirm('Delete report-2026.pdf?'))
      setOutcome(result, 'You pressed OK: the file is deleted.', 'done');
    else setOutcome(result, 'You pressed Cancel: the file is kept.', 'warn');
  });
}

function promptExercise($) {
  const button = $('prompt-button');
  const result = $('prompt-result');
  button.addEventListener('click', () => {
    const answer = prompt('What is your name?', 'Tester');
    if (answer === null) setOutcome(result, 'You cancelled the prompt.', 'warn');
    else if (!answer.trim()) setOutcome(result, 'You left the name empty.', 'warn');
    else setOutcome(result, `Hello, ${answer.trim()}!`, 'done');
  });
}

/** Native <dialog>: the button's value becomes the dialog's returnValue. */
function nativeDialogExercise($) {
  const open = $('native-open');
  const dialog = $('native-dialog');
  const input = $('native-input');
  const name = $('native-name');
  const result = $('native-result');

  open.addEventListener('click', () => {
    input.value = name.textContent;
    dialog.returnValue = '';
    dialog.showModal();
    input.select();
  });
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'save') {
      const old = name.textContent;
      name.textContent = input.value.trim() || old;
      setOutcome(result, `Renamed from ${old} to ${name.textContent}.`, 'done');
    } else {
      // Cancel button, or Esc (returnValue stays empty).
      setOutcome(
        result,
        dialog.returnValue === 'cancel' ? 'Cancelled with the button.' : 'Closed with Esc.',
        'warn',
      );
    }
    open.focus();
  });
}

/** Custom modal: fade in, focus trap, inert background, Esc and outside click close it. */
function modalExercise($) {
  const open = $('modal-open');
  const backdrop = $('modal-backdrop');
  const modal = $('modal');
  const agree = $('modal-agree');
  const accept = $('modal-accept');
  const decline = $('modal-decline');
  const close = $('modal-close');
  const result = $('modal-result');

  // A modal's backdrop sits on top of everything, so it lives at the end of <body>.
  document.body.append(backdrop);
  const background = () => [...document.body.children].filter((el) => el !== backdrop);
  const focusables = () =>
    [...modal.querySelectorAll('button, input')].filter((el) => !el.disabled);

  const show = () => {
    agree.checked = false;
    accept.disabled = true;
    backdrop.hidden = false;
    for (const el of background()) el.inert = true;
    // Next frame, so the fade-in transition runs from the hidden state.
    requestAnimationFrame(() => {
      backdrop.dataset.state = 'open';
    });
    agree.focus();
  };

  const hide = (text, state) => {
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    delete backdrop.dataset.state;
    for (const el of background()) el.inert = false;
    setOutcome(result, text, state);
    open.focus();
  };

  open.addEventListener('click', show);
  agree.addEventListener('change', () => {
    accept.disabled = !agree.checked;
  });
  accept.addEventListener('click', () => hide('Terms accepted.', 'done'));
  decline.addEventListener('click', () => hide('Terms declined.', 'warn'));
  close.addEventListener('click', () => hide('Closed with the × button.', 'warn'));
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) hide('Closed by clicking outside.', 'warn');
  });
  modal.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      hide('Closed with Esc.', 'warn');
    } else if (event.key === 'Tab') {
      const items = focusables();
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
}

/** Toasts from the shared helper: 2 s, 6 s, and one with an Undo button for 5 s. */
function toastExercise($) {
  const short = $('toast-short');
  const long = $('toast-long');
  const undo = $('toast-undo');
  const result = $('toast-result');

  const timed = (seconds) => () => {
    toast(`This toast goes away in ${seconds} seconds.`, { timeout: seconds * 1000 });
    setOutcome(result, `A ${seconds}-second toast is showing.`);
    setTimeout(() => setOutcome(result, `The ${seconds}-second toast has gone.`), seconds * 1000);
  };
  short.addEventListener('click', timed(2));
  long.addEventListener('click', timed(6));

  undo.addEventListener('click', () => {
    let undone = false;
    const button = h(
      'button',
      {
        type: 'button',
        class: 'toast-action',
        dataset: { testid: 'toast-undo-button' },
        on: {
          click: () => {
            undone = true;
            el.remove();
            setOutcome(result, 'Undone: the file is back.', 'done');
          },
        },
      },
      'Undo',
    );
    const el = toast(h('span', {}, 'File deleted. ', button), { tone: 'success', timeout: 5000 });
    setOutcome(result, 'File deleted. Undo is offered for 5 seconds.');
    setTimeout(() => {
      if (!undone) setOutcome(result, 'Too late to undo: the file stays deleted.', 'warn');
    }, 5000);
  });
}

/** beforeunload: asks before leaving while the note has unsaved changes. */
function unloadExercise($) {
  const note = $('unload-note');
  const save = $('unload-save');
  const result = $('unload-result');
  let saved = '';

  const dirty = () => note.value !== saved;
  const report = () => {
    if (dirty())
      setOutcome(result, 'Unsaved changes: the browser will ask before you leave.', 'warn');
    else setOutcome(result, saved ? 'Note saved. You can leave freely.' : 'No unsaved changes.');
  };

  note.addEventListener('input', report);
  save.addEventListener('click', () => {
    saved = note.value;
    report();
    if (saved) result.dataset.state = 'done';
  });
  addEventListener('beforeunload', (event) => {
    if (!dirty()) return;
    event.preventDefault();
    // Older browsers need returnValue set as well.
    event.returnValue = '';
  });
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    alertExercise($);
    confirmExercise($);
    promptExercise($);
    nativeDialogExercise($);
    modalExercise($);
    toastExercise($);
    unloadExercise($);
  },
});
