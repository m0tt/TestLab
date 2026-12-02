import { startPage } from '/js/app.js';
import { GROUPS } from '/js/catalogue.js';
import { isHardMode } from '/js/hardmode.js';
import { h } from '/js/ui.js';

function entry(page) {
  const content = [
    h('h4', {}, page.title),
    h('p', { class: 'entry-description' }, page.description),
    h('p', { class: 'entry-practise' }, `Practise: ${page.practise}.`),
  ];
  const testid = `page-card-${page.slug}`;
  if (page.built) {
    return h(
      'li',
      {},
      h(
        'a',
        { class: 'entry inspect', href: `/pages/${page.slug}.html`, dataset: { testid } },
        content,
      ),
    );
  }
  return h(
    'li',
    {},
    h(
      'article',
      { class: 'entry', 'aria-disabled': 'true', dataset: { testid } },
      content,
      h('p', { class: 'entry-status' }, 'Not built yet'),
    ),
  );
}

function group(g) {
  const headingId = `group-${g.key}`;
  return h(
    'section',
    { class: 'group', 'aria-labelledby': headingId, dataset: { group: g.key } },
    h('div', { class: 'group-head' }, h('h3', { id: headingId }, g.title), h('p', {}, g.summary)),
    h('ul', { class: 'entries' }, g.pages.map(entry)),
  );
}

const pageCount = (n) => (n === 1 ? '1 page' : `${n} pages`);

startPage({
  init() {
    document.querySelector('[data-hook="catalogue"]').replaceChildren(...GROUPS.map(group));
    document
      .querySelector('[data-hook="group-index"]')
      .replaceChildren(
        ...GROUPS.map((g) =>
          h(
            'li',
            { dataset: { group: g.key } },
            h(
              'a',
              { href: `#group-${g.key}`, dataset: { testid: `group-link-${g.key}` } },
              h('span', { class: 'group-index-name' }, g.title),
              h('span', { class: 'group-index-count' }, pageCount(g.pages.length)),
            ),
          ),
        ),
      );

    const button = document.querySelector('[data-hook="specimen-button"]');
    const result = document.querySelector('[data-hook="specimen-result"]');
    const note = document.querySelector('[data-hook="specimen-note"]');
    let runs = 0;
    result.textContent = 'Not run yet.';
    button.addEventListener('click', () => {
      runs += 1;
      result.dataset.state = 'passed';
      result.textContent = runs === 1 ? 'Ran once, passed.' : `Ran ${runs} times, all passed.`;
    });
    note.textContent = isHardMode()
      ? 'Hard mode has removed the test ID, so the chip shows a role locator instead.'
      : 'The blue chip is the locator a test would use. Switch on Hard mode and it stops working.';
  },
});
