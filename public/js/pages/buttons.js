import { startPage } from '/js/app.js';

const HOLD_MS = 2000;
const MAX_DODGES = 5;

const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

/** Click: counts clicks. */
function clickExercise($) {
  const button = $('click-button');
  const result = $('click-result');
  let count = 0;
  button.addEventListener('click', () => {
    count += 1;
    setOutcome(result, `Clicked ${times(count)}.`, 'done');
  });
}

/** Double-click: a dblclick wins; single clicks are reported until then. */
function doubleClickExercise($) {
  const button = $('dblclick-button');
  const result = $('dblclick-result');
  let doubles = 0;
  button.addEventListener('click', (event) => {
    if (event.detail === 1)
      setOutcome(result, 'That was a single click. Double-click to finish.', 'warn');
  });
  button.addEventListener('dblclick', () => {
    doubles += 1;
    setOutcome(result, `Double-clicked ${times(doubles)}.`, 'done');
  });
}

/** Right-click: the page's own context menu, at the pointer, with arrow-key navigation. */
function contextMenuExercise($) {
  const target = $('context-target');
  const menu = $('context-menu');
  const result = $('context-result');
  const items = [...menu.querySelectorAll('[role="menuitem"]')];

  const close = (returnFocus) => {
    if (menu.hidden) return;
    menu.hidden = true;
    target.setAttribute('aria-expanded', 'false');
    if (returnFocus) target.focus();
  };

  const open = (x, y) => {
    menu.hidden = false;
    target.setAttribute('aria-expanded', 'true');
    // Keep the menu inside the window; it is positioned on the page, so it scrolls with it.
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = `${Math.min(x, innerWidth - width - 8) + scrollX}px`;
    menu.style.top = `${Math.min(y, innerHeight - height - 8) + scrollY}px`;
    items[0].focus();
  };

  target.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    // A keyboard-opened menu (Shift+F10) has no pointer position: open it under the target.
    if (event.clientX === 0 && event.clientY === 0) {
      const rect = target.getBoundingClientRect();
      open(rect.left, rect.bottom + 4);
    } else {
      open(event.clientX, event.clientY);
    }
  });

  target.addEventListener('click', () => {
    setOutcome(result, 'That was a left click. Right-click the file to see its actions.', 'warn');
  });

  for (const item of items) {
    item.addEventListener('click', () => {
      setOutcome(result, `You chose ${item.textContent.trim()}.`, 'done');
      close(true);
    });
  }

  menu.addEventListener('keydown', (event) => {
    const index = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      items[(index + step + items.length) % items.length].focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      items[event.key === 'Home' ? 0 : items.length - 1].focus();
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      close(true);
    }
  });

  document.addEventListener('pointerdown', (event) => {
    if (!menu.contains(event.target)) close(false);
  });
}

/** Click and hold: the mouse (or Space) must stay down for HOLD_MS. */
function holdExercise($) {
  const button = $('hold-button');
  const meter = $('hold-meter');
  const fill = $('hold-fill');
  const result = $('hold-result');
  let started = 0;
  let frame = 0;

  const show = (fraction) => {
    const percent = Math.round(Math.min(fraction, 1) * 100);
    fill.style.width = `${percent}%`;
    meter.setAttribute('aria-valuenow', String(percent));
  };

  const tick = () => {
    const fraction = (performance.now() - started) / HOLD_MS;
    show(fraction);
    if (fraction >= 1) {
      started = 0;
      meter.dataset.state = 'done';
      setOutcome(result, 'Held for 2 seconds. Confirmed.', 'done');
      return;
    }
    frame = requestAnimationFrame(tick);
  };

  const start = () => {
    if (started) return;
    started = performance.now();
    delete meter.dataset.state;
    setOutcome(result, 'Holding…');
    frame = requestAnimationFrame(tick);
  };

  const stop = () => {
    if (!started) return;
    const held = (performance.now() - started) / 1000;
    started = 0;
    cancelAnimationFrame(frame);
    show(0);
    setOutcome(result, `Let go after ${held.toFixed(1)} s. Hold for the full 2 seconds.`, 'warn');
  };

  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    start();
  });
  button.addEventListener('pointerup', stop);
  button.addEventListener('pointercancel', stop);
  button.addEventListener('keydown', (event) => {
    if (event.key === ' ' && !event.repeat) {
      event.preventDefault();
      start();
    }
  });
  button.addEventListener('keyup', (event) => {
    if (event.key === ' ') stop();
  });
  button.addEventListener('blur', stop);
  // A long press on touch screens would otherwise open the browser's menu.
  button.addEventListener('contextmenu', (event) => event.preventDefault());
}

/** Enabled after a random 2–5 s. */
function delayedExercise($) {
  const button = $('delayed-button');
  const restart = $('delayed-restart');
  const result = $('delayed-result');
  let timer = 0;

  const arm = () => {
    clearTimeout(timer);
    button.disabled = true;
    setOutcome(result, 'Waiting for the button to be enabled…');
    timer = setTimeout(
      () => {
        button.disabled = false;
        setOutcome(result, 'The button is enabled. Click it.');
      },
      2000 + Math.random() * 3000,
    );
  };

  button.addEventListener('click', () =>
    setOutcome(result, 'Clicked after waiting. Well done.', 'done'),
  );
  restart.addEventListener('click', arm);
  arm();
}

/** The dodging button: jumps away from the mouse, MAX_DODGES times. */
function dodgeExercise($) {
  const arena = $('dodge-arena');
  const button = $('dodge-button');
  const result = $('dodge-result');
  const reset = $('dodge-reset');
  let dodges = 0;
  let caught = false;

  const place = (x, y) => {
    button.style.left = `${x}px`;
    button.style.top = `${y}px`;
  };

  const centre = () => {
    place(
      (arena.clientWidth - button.offsetWidth) / 2,
      (arena.clientHeight - button.offsetHeight) / 2,
    );
  };

  /** Moves to a random spot at least a button's width away from where it was. */
  const jump = () => {
    const maxX = arena.clientWidth - button.offsetWidth;
    const maxY = arena.clientHeight - button.offsetHeight;
    const fromX = button.offsetLeft;
    const fromY = button.offsetTop;
    let x;
    let y;
    let tries = 0;
    do {
      x = Math.random() * maxX;
      y = Math.random() * maxY;
      tries += 1;
    } while (Math.hypot(x - fromX, y - fromY) < button.offsetWidth && tries < 50);
    place(x, y);
  };

  const report = () => {
    if (caught) return;
    const left = MAX_DODGES - dodges;
    setOutcome(
      result,
      left > 0
        ? `Not caught yet. Jumps so far: ${dodges}.`
        : `It gave up after ${MAX_DODGES} jumps and stays put now.`,
    );
  };

  button.addEventListener('pointerenter', (event) => {
    if (caught || event.pointerType !== 'mouse' || dodges >= MAX_DODGES) return;
    dodges += 1;
    jump();
    report();
  });

  button.addEventListener('click', (event) => {
    caught = true;
    // detail is 0 when the click came from the keyboard (or from a script).
    const how =
      event.detail === 0 ? 'without the mouse' : `with the mouse after ${times(dodges)} dodging`;
    setOutcome(result, `Caught it ${how}.`, 'done');
  });

  reset.addEventListener('click', () => {
    dodges = 0;
    caught = false;
    centre();
    report();
  });

  centre();
  addEventListener('resize', () => {
    if (!dodges) centre();
  });
}

/** Three buttons hidden three ways, shown one second after Show buttons. */
function hiddenExercise($) {
  const show = $('hidden-show');
  const displayed = $('hidden-display');
  const visibility = $('hidden-visibility');
  const opacity = $('hidden-opacity');
  const result = $('hidden-result');
  let shown = false;

  show.addEventListener('click', () => {
    show.disabled = true;
    setOutcome(result, 'Showing the buttons in one second…');
    setTimeout(() => {
      shown = true;
      displayed.hidden = false;
      visibility.style.visibility = 'visible';
      opacity.dataset.state = 'shown';
      setOutcome(result, 'The buttons are shown. Click any of them.');
    }, 1000);
  });

  const clicked = (name) => () => setOutcome(result, `Clicked the ${name} button.`, 'done');
  displayed.addEventListener('click', clicked('“Removed from layout”'));
  visibility.addEventListener('click', clicked('“Invisible”'));
  opacity.addEventListener('click', () => {
    if (shown) setOutcome(result, 'Clicked the “See-through” button.', 'done');
    else setOutcome(result, 'Clicked the see-through button while it was still invisible.', 'warn');
  });
}

/** A button under an overlay that intercepts clicks until accepted. */
function overlayExercise($) {
  const button = $('covered-button');
  const overlay = $('overlay');
  const accept = $('overlay-accept');
  const restore = $('overlay-restore');
  const result = $('covered-result');

  button.addEventListener('click', () =>
    setOutcome(result, 'Bought. The click reached the button.', 'done'),
  );
  overlay.addEventListener('click', (event) => {
    if (event.target !== accept)
      setOutcome(result, 'The click landed on the overlay, not the button.', 'warn');
  });
  accept.addEventListener('click', () => {
    overlay.hidden = true;
    setOutcome(result, 'Overlay accepted. The button is free.');
  });
  restore.addEventListener('click', () => {
    overlay.hidden = false;
    setOutcome(result, 'Not bought yet.');
  });
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    clickExercise($);
    doubleClickExercise($);
    contextMenuExercise($);
    holdExercise($);
    delayedExercise($);
    dodgeExercise($);
    hiddenExercise($);
    overlayExercise($);
  },
});
