import { request } from '/js/api.js';
import { startPage } from '/js/app.js';
import { bindPasswordToggle, setBusy } from '/js/forms.js';

/**
 * Turns the form into JSON the way a browser would submit it, with types a test can assert
 * on: numbers for number and range inputs, an array for multi-selects and checkbox groups,
 * true/false for a lone checkbox, null for an empty number or an unpicked radio group.
 * Disabled fields and fields without a name are skipped.
 */
function serialize(form) {
  const data = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    const group = form.elements.namedItem(el.name);
    const isGroup = group instanceof RadioNodeList;
    switch (el.type) {
      case 'checkbox':
        if (isGroup) {
          data[el.name] ??= [];
          if (el.checked) data[el.name].push(el.value);
        } else {
          data[el.name] = el.checked;
        }
        break;
      case 'radio':
        if (el.checked) data[el.name] = el.value;
        else data[el.name] ??= null;
        break;
      case 'select-multiple':
        data[el.name] = [...el.selectedOptions].map((o) => o.value);
        break;
      case 'number':
      case 'range':
        data[el.name] = el.value === '' ? null : Number(el.value);
        break;
      case 'submit':
      case 'reset':
      case 'button':
        break;
      default:
        data[el.name] = el.value;
    }
  }
  return data;
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    const form = $('form');
    const submit = $('submit');
    const status = $('status');
    const result = $('result');
    const volume = $('volume');
    const volumeValue = $('volume-value');
    const bio = $('bio');
    const counter = $('bio-counter');
    const all = $('topics-all');
    const topics = [...$('topics').querySelectorAll('input[type="checkbox"]')];
    bindPasswordToggle($('password-toggle'), $('password'));

    const showVolume = () => {
      volumeValue.textContent = volume.value;
    };
    const showCount = () => {
      const max = Number(bio.maxLength);
      counter.textContent = `${bio.value.length} / ${max} characters`;
      counter.dataset.state = bio.value.length >= max ? 'full' : 'ok';
    };
    // "All topics" is checked when every topic is, indeterminate when some are.
    const syncAll = () => {
      const checked = topics.filter((t) => t.checked).length;
      all.checked = checked === topics.length;
      all.indeterminate = checked > 0 && checked < topics.length;
    };

    volume.addEventListener('input', showVolume);
    bio.addEventListener('input', showCount);
    all.addEventListener('change', () => {
      for (const t of topics) t.checked = all.checked;
      syncAll();
    });
    for (const t of topics) t.addEventListener('change', syncAll);

    form.addEventListener('reset', () => {
      // Field values reset after this event, so update the extras on the next task.
      setTimeout(() => {
        showVolume();
        showCount();
        syncAll();
        status.textContent = 'Form cleared. Nothing sent yet.';
        result.hidden = true;
      });
    });

    // The browser validates first; this runs only when every field is valid.
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      setBusy(submit, true, 'Sending…');
      try {
        const { status: code, data } = await request('/api/echo', {
          method: 'POST',
          body: serialize(form),
        });
        status.textContent = `Sent. The server answered ${code} and received this JSON:`;
        result.textContent = JSON.stringify(data.body, null, 2);
        result.hidden = false;
      } catch (err) {
        status.textContent = `Sending failed: ${err.message}`;
        result.hidden = true;
      } finally {
        setBusy(submit, false);
      }
    });

    showVolume();
    showCount();
  },
});
