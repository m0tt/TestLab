import { startPage } from '/js/app.js';
import { h } from '/js/ui.js';

const MENU_CLOSE_DELAY = 300;
const TOOLTIP_DELAY = 500;
const SEQUENCE_WINDOW = 1000;
const COUPON = 'TESTLAB-2026';

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

/** Keeps at most `max` entries in a list, newest first. */
function prependCapped(list, item, max) {
  list.prepend(item);
  while (list.children.length > max) list.lastElementChild.remove();
}

/** The visible label of a menu button, without the submenu arrow. */
const labelOf = (button) => button.firstChild.textContent.trim();

/** Hover menu with a submenu; also opens by click and works from the keyboard. */
function hoverMenuExercise($, $$) {
  const nav = $('hover-nav');
  const result = $('menu-result');
  const roots = $$('menu-root').map((li) => ({
    li,
    button: li.querySelector(':scope > button'),
    menu: li.querySelector(':scope > ul'),
    timer: 0,
    /** A menu opened by a click stays open when the mouse leaves; one opened by hover closes. */
    pinned: false,
  }));
  const rootOf = (li) => roots.find((r) => r.li === li);

  const close = (root) => {
    clearTimeout(root.timer);
    root.pinned = false;
    root.menu.hidden = true;
    root.button.setAttribute('aria-expanded', 'false');
    for (const inner of roots) if (inner !== root && root.menu.contains(inner.li)) close(inner);
  };
  const closeAll = () => roots.forEach(close);

  const open = (root) => {
    clearTimeout(root.timer);
    // Only one menu open per level.
    for (const other of roots) {
      if (other !== root && other.li.parentElement === root.li.parentElement) close(other);
    }
    root.menu.hidden = false;
    root.button.setAttribute('aria-expanded', 'true');
  };

  const firstItem = (root) => root.menu.querySelector('[role="menuitem"]');

  for (const root of roots) {
    root.li.addEventListener('mouseenter', () => open(root));
    root.li.addEventListener('mouseleave', () => {
      if (!root.pinned) root.timer = setTimeout(() => close(root), MENU_CLOSE_DELAY);
    });
    // A click on a menu the mouse has just opened pins it open rather than closing it again.
    root.button.addEventListener('click', () => {
      if (root.menu.hidden) {
        open(root);
        root.pinned = true;
      } else if (!root.pinned) {
        root.pinned = true;
      } else {
        close(root);
      }
    });
    root.button.addEventListener('keydown', (event) => {
      const isTop = root.li.parentElement.parentElement === nav;
      if ((isTop && event.key === 'ArrowDown') || (!isTop && event.key === 'ArrowRight')) {
        event.preventDefault();
        open(root);
        firstItem(root).focus();
      }
    });
  }

  // Leaves: report the path, e.g. "Products › Electronics › Laptops".
  for (const item of nav.querySelectorAll('[role="menuitem"]:not([aria-haspopup])')) {
    item.addEventListener('click', () => {
      const path = [];
      for (
        let li = item.closest('li');
        li && nav.contains(li);
        li = li.parentElement.closest('li')
      ) {
        const root = rootOf(li);
        path.unshift(root ? labelOf(root.button) : labelOf(item));
      }
      setOutcome(result, `You chose ${path.join(' › ')}.`, 'done');
      closeAll();
    });
  }

  nav.addEventListener('keydown', (event) => {
    const current = document.activeElement;
    const menu = current.closest('[role="menu"]');
    if (event.key === 'Escape') {
      const root = menu && roots.find((r) => r.menu === menu);
      if (root) {
        close(root);
        root.button.focus();
      }
    } else if (menu && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      const items = [...menu.querySelectorAll(':scope > li > [role="menuitem"]')];
      const step = event.key === 'ArrowDown' ? 1 : -1;
      items[(items.indexOf(current) + step + items.length) % items.length].focus();
    } else if (menu && event.key === 'ArrowLeft') {
      const root = roots.find((r) => r.menu === menu);
      if (root && root.li.parentElement.parentElement !== nav) {
        close(root);
        root.button.focus();
      }
    }
  });

  document.addEventListener('pointerdown', (event) => {
    if (!nav.contains(event.target)) closeAll();
  });
}

/** A custom tooltip with a show delay; the native title tooltip needs no script. */
function tooltipExercise($) {
  const trigger = $('tooltip-trigger');
  const tooltip = $('tooltip');
  const result = $('tooltip-result');
  const anchor = trigger.parentElement;
  let timer = 0;

  const show = () => {
    clearTimeout(timer);
    tooltip.hidden = false;
    setOutcome(result, 'The tooltip is showing.', 'done');
  };
  const hide = () => {
    clearTimeout(timer);
    if (tooltip.hidden) return;
    tooltip.hidden = true;
    setOutcome(result, 'The tooltip is hidden.');
  };

  anchor.addEventListener('mouseenter', () => {
    clearTimeout(timer);
    timer = setTimeout(show, TOOLTIP_DELAY);
  });
  anchor.addEventListener('mouseleave', () => {
    if (document.activeElement !== trigger) hide();
    else clearTimeout(timer);
  });
  trigger.addEventListener('focus', show);
  trigger.addEventListener('blur', hide);
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hide();
  });
}

/** Lists every key press in the input with key, code and modifiers. */
function keyLoggerExercise($) {
  const input = $('key-input');
  const log = $('key-log');
  const result = $('key-result');
  const clear = $('key-clear');

  input.addEventListener('keydown', (event) => {
    const modifiers = ['Ctrl', 'Shift', 'Alt', 'Meta'].filter((m) =>
      event.getModifierState(m === 'Ctrl' ? 'Control' : m),
    );
    const key = JSON.stringify(event.key);
    prependCapped(
      log,
      h(
        'tr',
        {},
        h('td', {}, key),
        h('td', {}, event.code),
        h('td', {}, modifiers.join(' + ') || 'none'),
      ),
      10,
    );
    setOutcome(
      result,
      `Last key: ${key} (code ${event.code})${event.repeat ? ', held down' : ''}.`,
      'done',
    );
  });

  clear.addEventListener('click', () => {
    log.replaceChildren();
    setOutcome(result, 'No keys pressed yet.');
    input.focus();
  });
}

/** Page-wide shortcuts, ignored while typing in a text field. */
function shortcutsExercise($) {
  const lamp = $('lamp');
  const lampState = $('lamp-state');
  const help = $('shortcut-help');
  const result = $('shortcut-result');
  let gPressedAt = 0;

  const isTyping = (el) =>
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement ||
    el.isContentEditable ||
    (el instanceof HTMLInputElement &&
      !['checkbox', 'radio', 'button', 'submit', 'range'].includes(el.type));

  document.addEventListener('keydown', (event) => {
    if (isTyping(event.target)) return;

    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.code === 'KeyL') {
      event.preventDefault();
      const on = lamp.dataset.state !== 'on';
      lamp.dataset.state = on ? 'on' : 'off';
      lamp.setAttribute('aria-label', `Lamp, ${on ? 'on' : 'off'}`);
      lampState.textContent = `The lamp is ${on ? 'on' : 'off'}.`;
      setOutcome(
        result,
        `Used ${event.metaKey ? '⌘' : 'Ctrl'} + Shift + L: the lamp is ${on ? 'on' : 'off'}.`,
        'done',
      );
    } else if (event.key === '?') {
      help.hidden = !help.hidden;
      setOutcome(result, `Used ?: the help is ${help.hidden ? 'hidden' : 'showing'}.`, 'done');
    } else if (event.key === 'g' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      gPressedAt = performance.now();
      setOutcome(result, 'Pressed g. Now press h within one second.');
    } else if (event.key === 'h' && gPressedAt) {
      const elapsed = performance.now() - gPressedAt;
      gPressedAt = 0;
      if (elapsed <= SEQUENCE_WINDOW) setOutcome(result, 'Used the sequence g then h.', 'done');
      else setOutcome(result, `Too slow: h came ${(elapsed / 1000).toFixed(1)} s after g.`, 'warn');
    }
  });
}

/** Reports focus moves inside the fields and checks the code on blur. */
function focusExercise($) {
  const form = $('focus-form');
  const code = $('focus-code');
  const codeError = $('focus-code-error');
  const log = $('focus-log');
  const result = $('focus-result');
  const nameOf = (input) => input.labels[0].textContent.trim();

  form.addEventListener('focusin', (event) => {
    prependCapped(log, h('li', {}, `focus: ${nameOf(event.target)}`), 8);
    setOutcome(result, `Focused: ${nameOf(event.target)}.`);
  });
  form.addEventListener('focusout', (event) => {
    prependCapped(log, h('li', {}, `blur: ${nameOf(event.target)}`), 8);
    if (!form.contains(event.relatedTarget)) setOutcome(result, 'Nothing in the form has focus.');
  });

  code.addEventListener('blur', () => {
    const value = code.value.trim();
    const message = value && !/^\d{4}$/.test(value) ? 'Enter exactly four digits, like 2026.' : '';
    codeError.textContent = message;
    codeError.hidden = !message;
    if (message) code.setAttribute('aria-invalid', 'true');
    else code.removeAttribute('aria-invalid');
  });
}

/** Copy with the Clipboard API or the keyboard; paste by key or from the clipboard. */
function clipboardExercise($) {
  const coupon = $('coupon');
  const copyButton = $('copy-button');
  const target = $('paste-target');
  const pasteButton = $('paste-button');
  const result = $('clipboard-result');

  const reportPaste = (text, how) => {
    const matches = text.trim() === COUPON;
    setOutcome(
      result,
      `${how} ${text.length} characters: “${text}”.${matches ? ' That is the coupon code.' : ''}`,
      matches ? 'done' : undefined,
    );
  };

  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(COUPON);
      setOutcome(result, `Copied ${COUPON} to the clipboard.`, 'done');
    } catch (err) {
      setOutcome(
        result,
        `The browser refused to write to the clipboard (${err?.name ?? 'no clipboard API'}). Grant clipboard-write and try again.`,
        'warn',
      );
    }
  });

  document.addEventListener('copy', () => {
    const selection = document.getSelection();
    if (selection && coupon.contains(selection.anchorNode)) {
      setOutcome(result, `You copied “${selection.toString()}” yourself.`, 'done');
    }
  });

  target.addEventListener('paste', (event) => {
    reportPaste(event.clipboardData?.getData('text') ?? '', 'Pasted');
  });

  pasteButton.addEventListener('click', async () => {
    try {
      const text = await navigator.clipboard.readText();
      target.value = text;
      reportPaste(text, 'Read');
    } catch (err) {
      setOutcome(
        result,
        `The browser refused to read the clipboard (${err?.name ?? 'no clipboard API'}). Grant clipboard-read and try again.`,
        'warn',
      );
    }
  });
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    const $$ = (hook) => [...document.querySelectorAll(`[data-hook="${hook}"]`)];
    hoverMenuExercise($, $$);
    tooltipExercise($);
    keyLoggerExercise($);
    shortcutsExercise($);
    focusExercise($);
    clipboardExercise($);
  },
});
