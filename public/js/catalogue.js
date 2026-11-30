/**
 * Every practice page, grouped by what it trains. The home page is built from this list.
 * When a page is built (M8–M15), set `built: true` so its entry becomes a link.
 * The test ID of each entry is `page-card-<slug>`; the page lives at `/pages/<slug>.html`.
 */
export const GROUPS = [
  {
    title: 'Input',
    summary: 'Typing, clicking, dragging and keyboard work.',
    pages: [
      {
        slug: 'login',
        title: 'Login and accounts',
        description: 'Log in, register, reset a password and reach a protected dashboard.',
        practise: 'good and bad credentials, validation messages, lockout, remember me',
        built: false,
      },
      {
        slug: 'forms',
        title: 'Forms',
        description: 'Every native input type in one form; submitting shows the JSON it sent.',
        practise: 'dates, ranges, selects, checkboxes, radios, disabled and read-only fields',
        built: false,
      },
      {
        slug: 'buttons',
        title: 'Buttons and clicks',
        description: 'Buttons that need a double-click, a right-click, a long press or patience.',
        practise: 'click options, delayed enabling, covered and moving targets',
        built: false,
      },
      {
        slug: 'drag-drop',
        title: 'Drag and drop',
        description: 'Move items between lists, reorder them, drag a slider and resize a box.',
        practise: 'drag and drop, mouse paths, bounding boxes',
        built: false,
      },
      {
        slug: 'mouse-keyboard',
        title: 'Mouse and keyboard',
        description: 'Hover menus, tooltips, a key logger, shortcuts and copy and paste.',
        practise: 'hover, key presses, focus and blur, clipboard',
        built: false,
      },
    ],
  },
  {
    title: 'Data and timing',
    summary: 'Content that is large, sorted, paged or late.',
    pages: [
      {
        slug: 'tables',
        title: 'Tables',
        description: 'Sort, filter, page and edit tables, including one loaded from the API.',
        practise: 'row and cell locators, sorting checks, select all',
        built: false,
      },
      {
        slug: 'dynamic',
        title: 'Dynamic content and waits',
        description: 'Elements that appear, vanish or change after a delay, plus infinite scroll.',
        practise: 'auto-waiting, spinners, lazy loading, progress',
        built: false,
      },
    ],
  },
  {
    title: 'Browser surfaces',
    summary: 'Dialogs, frames, files, storage and the network.',
    pages: [
      {
        slug: 'dialogs',
        title: 'Alerts and dialogs',
        description: 'Native alert, confirm and prompt, a modal, toasts and a leave-page warning.',
        practise: 'dialog handling, modals, transient messages',
        built: false,
      },
      {
        slug: 'frames',
        title: 'Frames and windows',
        description: 'Iframes inside iframes, a srcdoc frame, new tabs and popups.',
        practise: 'frame locators, switching pages and windows',
        built: false,
      },
      {
        slug: 'shadow-dom',
        title: 'Shadow DOM',
        description: 'Open and closed shadow roots, a custom rating element and slots.',
        practise: 'piercing shadow roots, custom elements',
        built: false,
      },
      {
        slug: 'upload-download',
        title: 'Upload and download',
        description: 'Upload one or many files, drop them on a zone and download reports.',
        practise: 'file choosers, upload errors, download events',
        built: false,
      },
      {
        slug: 'storage',
        title: 'Storage and cookies',
        description: 'Set and clear local and session storage, cookies and IndexedDB.',
        practise: 'storage state, cookie assertions',
        built: false,
      },
      {
        slug: 'network',
        title: 'Network and realtime',
        description: 'Slow, failing and flaky requests, a live chat and a live ticker.',
        practise: 'request interception, mocking, WebSockets, server-sent events, permissions',
        built: false,
      },
    ],
  },
  {
    title: 'Whole features',
    summary: 'Several controls working together, end to end.',
    pages: [
      {
        slug: 'widgets',
        title: 'Widgets',
        description: 'Tabs, accordion, carousel, date picker, autocomplete, wizard and tree view.',
        practise: 'composite controls, debounced search, multi-step flows',
        built: false,
      },
      {
        slug: 'shop',
        title: 'Mini shop',
        description: 'Browse products, fill a cart, check out and see your order history.',
        practise: 'end-to-end journeys, API checks after UI actions',
        built: false,
      },
    ],
  },
  {
    title: 'Quality',
    summary: 'Accessibility, visual stability and things that go wrong.',
    pages: [
      {
        slug: 'accessibility',
        title: 'Accessibility and visual',
        description: 'Correct ARIA next to deliberate mistakes, a mobile menu and a stable layout.',
        practise: 'accessibility scans, screenshot comparison, viewports',
        built: false,
      },
      {
        slug: 'broken',
        title: 'Broken things',
        description: 'Broken images and links, console errors, an uncaught exception, a slow page.',
        practise: 'console and network assertions, error detection',
        built: false,
      },
    ],
  },
];

export const PAGES = GROUPS.flatMap((group) => group.pages);
