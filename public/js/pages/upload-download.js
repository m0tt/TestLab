import { startPage } from '/js/app.js';
import { api, ApiRequestError } from '/js/api.js';
import { h, toast } from '/js/ui.js';

/** The drop zone's own rules, checked in the browser before anything is sent. */
const DROP_TYPES = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf'];
const DROP_MAX_BYTES = 1024 * 1024;
const NOTES_DEFAULT = 'Checked the upload page.';

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

/** "415 UNSUPPORTED_FILE_TYPE: File type ".exe" is not allowed (Allowed extensions: …)". */
function describeError(err) {
  if (!(err instanceof ApiRequestError)) return `The upload failed: ${err.message}`;
  const detail = err.details.map((d) => d.message).join('; ');
  return `${err.status} ${err.code}: ${err.message}${detail ? ` (${detail})` : ''}`;
}

function uploadForm(files) {
  const body = new FormData();
  for (const file of files) body.append('file', file);
  return body;
}

/** The table of files uploaded during this visit, shared by the three upload exercises. */
function uploadedList($) {
  const rows = $('uploaded-rows');
  const empty = $('uploaded-empty');
  const result = $('uploaded-result');
  let count = 0;
  let stored = 0;

  const report = (text, state) => {
    const summary = `${plural(stored, 'file')} on the server from this visit.`;
    setOutcome(result, text ? `${text} ${summary}` : summary, state);
  };

  function add(file) {
    count += 1;
    stored += 1;
    const n = count;
    const remove = h(
      'button',
      {
        type: 'button',
        class: 'btn btn-quiet btn-small',
        dataset: { testid: `uploaded-delete-${n}` },
      },
      'Delete',
    );
    const row = h(
      'tr',
      { dataset: { testid: `uploaded-row-${n}` } },
      h('td', {}, String(n)),
      h('td', { dataset: { testid: `uploaded-name-${n}` } }, file.name),
      h('td', {}, file.mimeType),
      h('td', { class: 'num' }, formatBytes(file.size)),
      h(
        'td',
        { class: 'row-actions' },
        h(
          'a',
          {
            class: 'btn btn-quiet btn-small',
            href: file.url,
            download: file.name,
            dataset: { testid: `uploaded-download-${n}` },
            on: { click: () => report(`Downloading ${file.name}.`) },
          },
          'Download',
          h('span', { class: 'visually-hidden' }, ` ${file.name}`),
        ),
        remove,
      ),
    );
    remove.addEventListener('click', async () => {
      remove.disabled = true;
      try {
        await api.delete(file.url);
        row.remove();
        stored -= 1;
        if (stored === 0) rows.append(empty);
        report(`Deleted ${file.name}.`, 'done');
      } catch (err) {
        remove.disabled = false;
        report(`Could not delete ${file.name}: ${describeError(err)}`, 'warn');
      }
    });
    empty.remove();
    rows.prepend(row);
    report(`Stored ${file.name}.`);
  }

  return { add };
}

/** One file through a plain file input; the server's 413/415 answers are shown as they come. */
function singleExercise($, uploaded) {
  const form = $('single-form');
  const input = $('single-input');
  const submit = $('single-submit');
  const result = $('single-result');

  input.addEventListener('change', () => {
    const [file] = input.files;
    submit.disabled = !file;
    if (file) setOutcome(result, `Chosen: ${file.name} (${formatBytes(file.size)}).`);
    else setOutcome(result, 'No file chosen.');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const [file] = input.files;
    if (!file) return;
    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    setOutcome(result, `Uploading ${file.name}…`);
    try {
      const { data } = await api.post('/api/files', uploadForm([file]));
      uploaded.add(data[0]);
      setOutcome(result, `Uploaded ${data[0].name} (${formatBytes(data[0].size)}).`, 'done');
      form.reset();
    } catch (err) {
      setOutcome(result, describeError(err), 'warn');
      submit.disabled = false;
    } finally {
      submit.removeAttribute('aria-busy');
    }
  });
}

/** Several files in one request; the chosen files are listed before sending. */
function multipleExercise($, uploaded) {
  const form = $('multi-form');
  const input = $('multi-input');
  const chosen = $('multi-chosen');
  const submit = $('multi-submit');
  const clear = $('multi-clear');
  const result = $('multi-result');

  const show = () => {
    const files = [...input.files];
    chosen.replaceChildren(
      ...files.map((file, i) =>
        h(
          'li',
          { dataset: { testid: `multi-chosen-${i + 1}` } },
          h('span', { class: 'chosen-name' }, file.name),
          h('span', { class: 'chosen-size' }, formatBytes(file.size)),
        ),
      ),
    );
    chosen.hidden = files.length === 0;
    submit.disabled = files.length === 0;
    clear.disabled = files.length === 0;
    submit.textContent = files.length ? `Upload ${plural(files.length, 'file')}` : 'Upload files';
    return files;
  };

  input.addEventListener('change', () => {
    const files = show();
    setOutcome(
      result,
      files.length ? `${plural(files.length, 'file')} chosen.` : 'No files chosen.',
    );
  });

  clear.addEventListener('click', () => {
    form.reset();
    show();
    setOutcome(result, 'No files chosen.');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const files = [...input.files];
    if (!files.length) return;
    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    setOutcome(result, `Uploading ${plural(files.length, 'file')}…`);
    try {
      const { data } = await api.post('/api/files', uploadForm(files));
      data.forEach((file) => uploaded.add(file));
      setOutcome(result, `Uploaded ${plural(data.length, 'file')}.`, 'done');
      form.reset();
      show();
    } catch (err) {
      setOutcome(result, describeError(err), 'warn');
      submit.disabled = false;
    } finally {
      submit.removeAttribute('aria-busy');
    }
  });
}

/** Uploads one file with XMLHttpRequest so the upload progress can be shown. */
function sendWithProgress(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/files');
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.responseType = 'json';
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    });
    xhr.addEventListener('load', () => {
      if (xhr.status === 201) resolve(xhr.response.data[0]);
      else reject(new ApiRequestError(xhr.status, xhr.response));
    });
    xhr.addEventListener('error', () => reject(new Error('the connection failed')));
    xhr.send(uploadForm([file]));
  });
}

/** The reason the drop zone refuses a file, or '' when it is fine. */
function dropProblem(file) {
  const dot = file.name.lastIndexOf('.');
  const extension = dot === -1 ? '' : file.name.slice(dot).toLowerCase();
  if (!DROP_TYPES.includes(extension)) return 'Not an image or PDF';
  if (file.size === 0) return 'The file is empty';
  if (file.size > DROP_MAX_BYTES) return `Larger than 1 MB (${formatBytes(file.size)})`;
  return '';
}

function dropExercise($, uploaded) {
  const zone = $('dropzone');
  const browse = $('drop-browse');
  const input = $('drop-input');
  const queue = $('drop-queue');
  const result = $('drop-result');
  let count = 0;
  let pending = Promise.resolve();
  const tally = { uploaded: 0, rejected: 0, failed: 0, waiting: 0 };

  const report = () => {
    const parts = [`${tally.uploaded} uploaded`, `${tally.rejected} rejected`];
    if (tally.failed) parts.push(`${tally.failed} failed`);
    const busy = tally.waiting > 0;
    const text = `${parts.join(', ')}${busy ? `, ${tally.waiting} to go…` : '.'}`;
    setOutcome(result, text, busy ? undefined : tally.rejected || tally.failed ? 'warn' : 'done');
  };

  function addFile(file) {
    count += 1;
    const n = count;
    const problem = dropProblem(file);
    const fill = h('div', { class: 'meter-fill' });
    const bar = h(
      'div',
      {
        class: 'meter',
        role: 'progressbar',
        'aria-label': `Upload of ${file.name}`,
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': '0',
        dataset: { testid: `drop-progress-${n}` },
      },
      fill,
    );
    const status = h('span', { class: 'queue-status', dataset: { testid: `drop-status-${n}` } });
    const item = h(
      'li',
      { class: 'queue-item', dataset: { testid: `drop-file-${n}` } },
      h('span', { class: 'queue-name' }, file.name),
      h('span', { class: 'queue-size' }, formatBytes(file.size)),
      bar,
      status,
    );
    const setState = (state, text) => {
      item.dataset.state = state;
      status.textContent = text;
    };
    const setPercent = (percent) => {
      fill.style.width = `${percent}%`;
      bar.setAttribute('aria-valuenow', String(percent));
    };
    queue.hidden = false;
    queue.prepend(item);

    if (problem) {
      bar.hidden = true;
      setState('rejected', `Rejected: ${problem}`);
      tally.rejected += 1;
      return;
    }

    setState('waiting', 'Waiting');
    tally.waiting += 1;
    // One upload at a time, in the order the files arrived.
    pending = pending.then(async () => {
      setState('uploading', 'Uploading 0 %');
      try {
        const stored = await sendWithProgress(file, (percent) => {
          setPercent(percent);
          status.textContent = `Uploading ${percent} %`;
        });
        setPercent(100);
        setState('uploaded', 'Uploaded');
        tally.uploaded += 1;
        uploaded.add(stored);
      } catch (err) {
        setState('failed', `Failed: ${describeError(err)}`);
        tally.failed += 1;
      }
      tally.waiting -= 1;
      report();
    });
  }

  function accept(files) {
    if (!files.length) return;
    [...files].forEach(addFile);
    report();
  }

  // Dragging over children fires enter/leave on each, so count the nesting depth.
  let depth = 0;
  const hasFiles = (event) => event.dataTransfer?.types.includes('Files');
  zone.addEventListener('dragenter', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth += 1;
    zone.dataset.state = 'over';
  });
  zone.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  zone.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (depth === 0) delete zone.dataset.state;
  });
  zone.addEventListener('drop', (event) => {
    event.preventDefault();
    depth = 0;
    delete zone.dataset.state;
    accept(event.dataTransfer?.files ?? []);
  });

  // A file dropped anywhere else would make the browser open it and leave the page.
  for (const type of ['dragover', 'drop']) {
    document.addEventListener(type, (event) => {
      if (hasFiles(event) && !zone.contains(event.target)) {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
      }
    });
  }

  browse.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    accept(input.files);
    input.value = '';
  });
}

function reportsExercise($) {
  const list = $('reports');
  const result = $('reports-result');
  list.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link) return;
    const name = new URL(link.href).pathname.split('/').pop();
    setOutcome(result, `Started downloading ${name}.`, 'done');
  });
}

function notesExercise($) {
  const text = $('notes-text');
  const save = $('notes-save');
  const result = $('notes-result');
  text.value = NOTES_DEFAULT;

  save.addEventListener('click', () => {
    const blob = new Blob([text.value], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = h('a', { href: url, download: 'notes.txt', hidden: true });
    document.body.append(link);
    link.click();
    link.remove();
    // Give the browser a moment to start the download before the URL goes away.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setOutcome(result, `Saved notes.txt (${formatBytes(blob.size)}).`, 'done');
    toast('notes.txt saved', { tone: 'success' });
  });
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    const uploaded = uploadedList($);
    singleExercise($, uploaded);
    multipleExercise($, uploaded);
    dropExercise($, uploaded);
    reportsExercise($);
    notesExercise($);
  },
});
