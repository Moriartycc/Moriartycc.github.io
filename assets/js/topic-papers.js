const diamond = document.querySelector('.research-diamond');
const map = document.getElementById('research-keyword-previews');
const buttons = [...diamond.querySelectorAll('button[data-topic]')];
const panel = document.getElementById('topic-papers');
const title = panel.querySelector('h2');
const list = panel.querySelector('.topic-papers__list');
const cards = [...list.querySelectorAll('[data-paper-topics]')];
const byUrl = new Map(cards.flatMap(card =>
  [...card.querySelectorAll('.publication-card__primary-links a')].map(link => [link.href, card])
));
const stacked = matchMedia('(max-width: 920px) and (min-height: 501px)');
let selected;

// Keep the illustrated walkthroughs out of the homepage's initial download.
async function loadDives() {
  const triggers = [...list.querySelectorAll('.publication-link--dive')];
  if (!triggers.length) return;
  try {
    const response = await fetch(panel.dataset.dives);
    if (!response.ok) throw new Error(response.statusText);
    const template = document.createElement('template');
    template.innerHTML = await response.text();
    const dialogs = [...template.content.querySelectorAll('dialog.paper-dive')];
    if (!triggers.every(t => dialogs.some(d => d.id === t.getAttribute('aria-controls')))) {
      throw new Error('Missing paper walkthrough');
    }
    document.body.append(...dialogs);
    await import('./spectral-dive.js' + new URL(import.meta.url).search);
  } catch {
    // The full publications page also supports direct links to each walkthrough.
    for (const button of triggers) {
      button.hidden = false;
      button.onclick = () => location.assign(panel.dataset.publications + '#deep-dive-' + button.id);
    }
  }
}

let dives;
const prepare = () => { dives ??= loadDives(); };
for (const source of [diamond, map]) {
  source.addEventListener('pointerenter', prepare, { once: true });
  source.addEventListener('focusin', prepare, { once: true });
}
if (location.hash.startsWith('#deep-dive-')) prepare();

function positionSource(starY) {
  if (!selected) return;
  const source = selected === map ? map : diamond;
  const box = panel.getBoundingClientRect();
  const top = document.querySelector('.masthead').getBoundingClientRect().bottom;
  const bottom = stacked.matches ? box.top : innerHeight;
  const inset = stacked.matches ? 0 : Math.max(0, box.right + 16 - source.getBoundingClientRect().left);
  source.style.setProperty('--papers-inset', inset + 'px');
  if (source === map && stacked.matches && starY != null) {
    const sky = map.querySelector('#vos-keyword-map svg').getBoundingClientRect();
    const controls = map.querySelector('.map-controls').offsetHeight;
    const center = (top + controls + bottom) / 2 + 12;
    window.scrollBy({top: sky.top + sky.height * starY - center, behavior: 'instant'});
    return;
  }
  const bounds = source.getBoundingClientRect();
  if (bounds.top < top + 8 || bounds.bottom > bottom - 8) {
    window.scrollBy({ top: bounds.top - top - Math.max(8, (bottom - top - bounds.height) / 2), behavior: 'instant' });
  }
}

function closePapers(restoreFocus = false) {
  if (!selected) return;
  panel.hidden = true;
  if (selected === map) {
    map.classList.remove('is-browsing');
    map.style.removeProperty('--papers-inset');
    if (restoreFocus) map.querySelector('select').focus({preventScroll: true});
    map.dispatchEvent(new Event('papers-closed'));
  } else {
    diamond.classList.remove('is-browsing');
    diamond.style.removeProperty('--papers-inset');
    selected.setAttribute('aria-expanded', 'false');
    if (restoreFocus) selected.focus({ preventScroll: true });
  }
  selected = null;
}

function showPapers(source, label, matches, keyboard, starY) {
  prepare();
  if (selected && selected !== source) closePapers();
  selected = source;
  if (source === map) {
    map.classList.add('is-browsing');
  } else {
    source.setAttribute('aria-expanded', 'true');
    diamond.classList.add('is-browsing');
  }
  title.textContent = label;
  for (const card of cards) {
    card.hidden = !matches.includes(card);
    if (card.classList.contains('is-abstract-open')) card.dispatchEvent(new Event('reset-abstract'));
  }
  // Preserve the map's relevance ranking and the diamond's publication order.
  list.append(...matches);
  panel.hidden = false;
  list.scrollTop = 0;
  positionSource(starY);
  if (keyboard) list.focus({preventScroll: true});
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    list.animate?.([{opacity: .45, transform: 'translateY(5px)'}, {opacity: 1, transform: 'none'}],
      {duration: 170, easing: 'ease-out'});
  }
}

buttons.forEach(button => button.addEventListener('click', event => {
  if (selected === button) return closePapers(true);
  const matches = cards.filter(card => card.dataset.paperTopics.split(' ').includes(button.dataset.topic));
  const label = button.querySelector('strong').innerText.replace(/\n/g, ' · ');
  showPapers(button, label, matches, event.detail === 0);
}));
map.addEventListener('theme-papers', ({detail}) => {
  if (!detail) return closePapers();
  const matches = detail.urls.map(url => byUrl.get(new URL(url, document.baseURI).href)).filter(Boolean);
  showPapers(map, detail.title, matches, detail.keyboard, detail.y);
});
panel.querySelector('.topic-papers__close').addEventListener('click', () => closePapers(true));
let width = innerWidth;
window.addEventListener('resize', () => {
  // Let readers scroll the map without recentering when mobile browser bars move.
  if (width !== innerWidth || !stacked.matches) positionSource();
  width = innerWidth;
}, {passive: true});
// The PDF reader and Deep Dives live outside the panel and manage their own Escape.
function dismissOutside(event) {
  if (!selected || panel.contains(event.target) || buttons.some(b => b.contains(event.target))) return;
  if (!event.target.closest('[data-pdf-reader], dialog, #vos-term-select, .vos-node-wrap, .vos-label, #vos-tooltip')) closePapers();
}
document.addEventListener('click', dismissOutside);
// WebKit can omit click on plain page backgrounds. Scrolling cancels the pointer.
document.addEventListener('pointerup', event => {
  if (event.pointerType === 'touch' || event.pointerType === 'pen') dismissOutside(event);
});
document.addEventListener('keydown', event => {
  if (!selected || event.key !== 'Escape' || event.defaultPrevented) return;
  if (event.target.closest('[data-pdf-reader], dialog')) return;
  closePapers(true);
});
