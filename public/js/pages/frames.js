import { startPage } from '/js/app.js';

/** The srcdoc frame's whole document. Its paths resolve against this page's URL. */
const SRCDOC = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="/css/base.css" />
    <link rel="stylesheet" href="/css/components.css" />
    <link rel="stylesheet" href="/css/exercises.css" />
    <script src="/js/theme-init.js"></script>
    <script type="module">
      import { startFrame, tellParent } from '/js/frame.js';
      startFrame({
        init() {
          const button = document.querySelector('[data-hook="count"]');
          const result = document.querySelector('[data-hook="result"]');
          let count = 0;
          button.addEventListener('click', () => {
            count += 1;
            result.textContent = 'Count: ' + count;
            result.dataset.state = 'done';
            tellParent({ frame: 'srcdoc', text: String(count) });
          });
        },
      });
    </script>
  </head>
  <body class="frame-doc">
    <h1 class="frame-title" data-testid="srcdoc-title">Written in srcdoc</h1>
    <div class="frame-row">
      <button type="button" class="btn" data-testid="srcdoc-count" data-hook="count">Count</button>
      <p class="outcome" role="status" data-testid="srcdoc-count-result" data-hook="result">Count: 0</p>
    </div>
  </body>
</html>`;

function setOutcome(el, text, state) {
  el.textContent = text;
  if (state) el.dataset.state = state;
  else delete el.dataset.state;
}

/** Carries `?hard=` over to windows this page opens (they have no parent to ask). */
function withHardParam(path) {
  const hard = new URLSearchParams(location.search).get('hard');
  return hard === null ? path : `${path}?hard=${encodeURIComponent(hard)}`;
}

startPage({
  init() {
    const $ = (hook) => document.querySelector(`[data-hook="${hook}"]`);
    const iframeResult = $('iframe-result');
    const nestedResult = $('nested-result');
    const srcdocFrame = $('srcdoc-frame');
    const srcdocResult = $('srcdoc-result');
    const tabLink = $('new-tab-link');
    const tabResult = $('tab-result');
    const popupOpen = $('popup-open');
    const popupResult = $('popup-result');
    let popup = null;
    let popupTimer = 0;
    let popupAnswered = false;

    srcdocFrame.srcdoc = SRCDOC;
    tabLink.href = withHardParam(tabLink.getAttribute('href'));

    addEventListener('message', (event) => {
      if (event.origin !== location.origin || event.data?.source !== 'testlab-frame') return;
      const { frame, text } = event.data;
      if (frame === 'form') setOutcome(iframeResult, `The frame sent: ${text}.`, 'done');
      else if (frame === 'inner')
        setOutcome(nestedResult, `The inner frame says: ${text}.`, 'done');
      else if (frame === 'srcdoc')
        setOutcome(srcdocResult, `The srcdoc frame counted to ${text}.`, 'done');
      else if (frame === 'popup') {
        popupAnswered = true;
        setOutcome(popupResult, `The popup sent: ${text}.`, 'done');
      }
    });

    tabLink.addEventListener('click', () => {
      setOutcome(tabResult, 'Opened a page in a new tab.', 'done');
    });

    popupOpen.addEventListener('click', () => {
      popup = window.open(
        withHardParam('/frames/popup.html'),
        'testlab-popup',
        'popup,width=480,height=420',
      );
      if (!popup) {
        setOutcome(popupResult, 'The browser blocked the popup.', 'warn');
        return;
      }
      popupAnswered = false;
      setOutcome(popupResult, 'The popup is open. Send a message from it.');
      // Watch for the popup closing without sending anything.
      clearInterval(popupTimer);
      popupTimer = setInterval(() => {
        if (!popup.closed) return;
        clearInterval(popupTimer);
        if (!popupAnswered) setOutcome(popupResult, 'The popup closed without a message.', 'warn');
      }, 300);
    });
  },
});
