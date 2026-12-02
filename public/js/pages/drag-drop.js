import { startPage } from '/js/app.js';

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Task board: native HTML5 drag and drop between three columns. */
function boardExercise($, $$) {
  const columns = $$('column').map((column) => ({
    el: column,
    name: column.querySelector('h3').firstChild.textContent.trim(),
    list: column.querySelector('ul'),
    count: column.querySelector('h3 span'),
  }));
  const result = $('board-result');
  let dragged = null;

  const columnOf = (card) => columns.find((c) => c.list.contains(card));
  const updateCounts = () => {
    for (const c of columns) c.count.textContent = String(c.list.children.length);
  };

  for (const card of columns.flatMap((c) => [...c.list.children])) {
    card.addEventListener('dragstart', (event) => {
      dragged = card;
      card.dataset.state = 'dragging';
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', card.textContent.trim());
    });
    card.addEventListener('dragend', () => {
      delete card.dataset.state;
      for (const c of columns) delete c.el.dataset.state;
      dragged = null;
    });
  }

  for (const column of columns) {
    column.el.addEventListener('dragover', (event) => {
      if (!dragged) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      column.el.dataset.state = 'over';
    });
    column.el.addEventListener('dragleave', (event) => {
      if (!column.el.contains(event.relatedTarget)) delete column.el.dataset.state;
    });
    column.el.addEventListener('drop', (event) => {
      event.preventDefault();
      delete column.el.dataset.state;
      if (!dragged) return;
      const from = columnOf(dragged);
      const title = dragged.textContent.trim();
      if (from === column) {
        setOutcome(result, `“${title}” is already in ${column.name}.`, 'warn');
        return;
      }
      column.list.append(dragged);
      updateCounts();
      setOutcome(result, `Moved “${title}” from ${from.name} to ${column.name}.`, 'done');
    });
  }
}

/** Reorderable list: pointer events (press, move, release) or Alt+Arrow keys. */
function sortableExercise($) {
  const list = $('sortable');
  const result = $('sortable-result');
  const items = [...list.children];
  // "Run the tests" -> "run": the word the outcome uses for each step (the text after the grip).
  const keyOf = new Map(
    items.map((li) => [li, li.lastChild.textContent.trim().split(' ')[0].toLowerCase()]),
  );
  const correct = 'plan, write, run, report';
  let startOrder = '';

  const order = () => [...list.children].map((li) => keyOf.get(li)).join(', ');
  const report = () => {
    const now = order();
    if (now === correct) setOutcome(result, `Correct order: ${now}.`, 'done');
    else setOutcome(result, `Order: ${now}.`);
  };

  for (const item of items) {
    let startY = 0;
    let dragging = false;

    item.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      dragging = true;
      startOrder = order();
      startY = event.clientY;
      item.setPointerCapture(event.pointerId);
      item.dataset.state = 'dragging';
    });

    item.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      // Move the item in the list while the pointer passes the middle of a neighbour.
      for (;;) {
        const before = item.offsetTop;
        const prev = item.previousElementSibling;
        const next = item.nextElementSibling;
        if (prev && event.clientY < prev.getBoundingClientRect().top + prev.offsetHeight / 2) {
          list.insertBefore(item, prev);
        } else if (
          next &&
          event.clientY > next.getBoundingClientRect().top + next.offsetHeight / 2
        ) {
          list.insertBefore(next, item);
        } else {
          break;
        }
        startY += item.offsetTop - before;
      }
      item.style.transform = `translateY(${event.clientY - startY}px)`;
    });

    const drop = () => {
      if (!dragging) return;
      dragging = false;
      item.style.transform = '';
      delete item.dataset.state;
      if (order() !== startOrder) report();
    };
    item.addEventListener('pointerup', drop);
    item.addEventListener('pointercancel', drop);

    item.addEventListener('keydown', (event) => {
      if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
      event.preventDefault();
      if (event.key === 'ArrowUp' && item.previousElementSibling) {
        list.insertBefore(item, item.previousElementSibling);
      } else if (event.key === 'ArrowDown' && item.nextElementSibling) {
        list.insertBefore(item.nextElementSibling, item);
      } else {
        return;
      }
      item.focus();
      report();
    });
  }
}

/** Custom slider (role="slider"): pointer drag on the track or thumb, or arrow keys. */
function sliderExercise($) {
  const slider = $('slider');
  const fill = $('slider-fill');
  const thumb = $('slider-thumb');
  const output = $('slider-value');
  const result = $('slider-result');
  let value = 20;

  const set = (next) => {
    value = clamp(Math.round(next), 0, 100);
    slider.setAttribute('aria-valuenow', String(value));
    slider.setAttribute('aria-valuetext', `${value}%`);
    thumb.style.left = `${value}%`;
    fill.style.width = `${value}%`;
    output.textContent = String(value);
    if (value === 75) setOutcome(result, 'Coverage is exactly 75%.', 'done');
    else setOutcome(result, `Coverage is ${value}%.`);
  };

  const fromPointer = (event) => {
    const rect = slider.getBoundingClientRect();
    set(((event.clientX - rect.left) / rect.width) * 100);
  };

  let dragging = false;
  slider.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    dragging = true;
    slider.setPointerCapture(event.pointerId);
    slider.focus();
    fromPointer(event);
  });
  slider.addEventListener('pointermove', (event) => {
    if (dragging) fromPointer(event);
  });
  slider.addEventListener('pointerup', () => {
    dragging = false;
  });
  slider.addEventListener('pointercancel', () => {
    dragging = false;
  });

  const steps = {
    ArrowRight: 1,
    ArrowUp: 1,
    ArrowLeft: -1,
    ArrowDown: -1,
    PageUp: 10,
    PageDown: -10,
  };
  slider.addEventListener('keydown', (event) => {
    if (event.key in steps) set(value + steps[event.key]);
    else if (event.key === 'Home') set(0);
    else if (event.key === 'End') set(100);
    else return;
    event.preventDefault();
  });

  set(value);
}

/** Resizable box: drag the corner handle (pointer events) or use arrow keys on it. */
function resizeExercise($) {
  const box = $('box');
  const size = $('box-size');
  const handle = $('handle');
  const result = $('resize-result');
  const limits = { minW: 120, maxW: 400, minH: 80, maxH: 240 };
  let width = 200;
  let height = 120;

  const set = (w, h) => {
    // Never wider than the stage, so the box fits on small screens too.
    const maxW = Math.min(limits.maxW, box.parentElement.clientWidth - 40);
    width = Math.round(clamp(w, limits.minW, maxW));
    height = Math.round(clamp(h, limits.minH, limits.maxH));
    box.style.width = `${width}px`;
    box.style.height = `${height}px`;
    size.textContent = `${width} × ${height}`;
    const notes = [];
    if (width === limits.minW || height === limits.minH) notes.push('at its minimum');
    if (width === maxW || height === limits.maxH) notes.push('at its maximum');
    setOutcome(
      result,
      `The box is ${width} × ${height} pixels${notes.length ? ` (${notes.join(', ')})` : ''}.`,
    );
  };

  let start = null;
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    handle.setPointerCapture(event.pointerId);
    start = { x: event.clientX, y: event.clientY, width, height };
  });
  handle.addEventListener('pointermove', (event) => {
    if (start) set(start.width + event.clientX - start.x, start.height + event.clientY - start.y);
  });
  handle.addEventListener('pointerup', () => {
    start = null;
  });
  handle.addEventListener('pointercancel', () => {
    start = null;
  });

  handle.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 1 : 10;
    const moves = {
      ArrowRight: [step, 0],
      ArrowLeft: [-step, 0],
      ArrowDown: [0, step],
      ArrowUp: [0, -step],
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const [dw, dh] = moves[event.key];
    set(width + dw, height + dh);
  });

  set(width, height);
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    const $$ = (hook) => [...document.querySelectorAll(`[data-hook="${hook}"]`)];
    boardExercise($, $$);
    sortableExercise($);
    sliderExercise($);
    resizeExercise($);
  },
});
